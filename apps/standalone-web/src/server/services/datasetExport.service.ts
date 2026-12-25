import { and, eq } from "drizzle-orm";
import { put } from "@vercel/blob";
import { createGzip } from "node:zlib";
import { PassThrough, Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";

import { env } from "@/env";
import { db } from "@/server/db";
import {
  serializeResearchProfile,
  RESEARCH_DATASET_VERSION,
} from "@/lib/research/dataset-contract";
import { datasetExportTable } from "@/server/db/schema";
import {
  countDatasetProfiles,
  loadDatasetProfiles,
  pickDatasetProfiles,
  type DatasetMember,
} from "@/server/services/research/dataset-profiles";
import { createId } from "@/server/db/utils";
import {
  DATASET_PRODUCTS,
  type DatasetTier,
} from "@/server/services/lemonSqueezy.service";
import { toError } from "@/lib/utils/guards";
import { trackServerEvent } from "@/server/services/analytics.service";

export async function ensureDatasetExportForLicense(input: {
  licenseKey: string;
  licenseKeyId?: string;
  orderId?: string;
  tier: DatasetTier;
  quantity: number;
  customerEmail?: string;
  expiresAt?: Date | null;
}) {
  const existingExport = await db.query.datasetExportTable.findFirst({
    where: eq(datasetExportTable.licenseKey, input.licenseKey),
  });

  if (existingExport) {
    return { exportRecord: existingExport, created: false };
  }

  const product = DATASET_PRODUCTS[input.tier];

  try {
    const records = await db
      .insert(datasetExportTable)
      .values({
        id: createId("dex"),
        licenseKey: input.licenseKey,
        licenseKeyId: input.licenseKeyId,
        orderId: input.orderId,
        tier: input.tier,
        profileCount: product.profileCount * input.quantity,
        recency: product.recency,
        customerEmail: input.customerEmail,
        expiresAt: input.expiresAt ?? undefined,
        maxDownloads: 3,
        status: "PENDING",
      })
      .returning();

    return { exportRecord: records[0] ?? null, created: true };
  } catch (error) {
    // Handles webhook/request races when the same license is provisioned twice.
    const existing = await db.query.datasetExportTable.findFirst({
      where: eq(datasetExportTable.licenseKey, input.licenseKey),
    });

    if (existing) {
      return { exportRecord: existing, created: false };
    }

    throw error;
  }
}

/**
 * Generate a dataset export for a given export record.
 *
 * Processes bounded profile batches to stay below Neon's HTTP response limit.
 * Outputs JSONL (one JSON object per line) so researchers can stream-parse
 * large datasets without loading the entire file into memory.
 */
export async function generateDatasetForExport(
  exportId: string,
): Promise<void> {
  let exportRecord: typeof datasetExportTable.$inferSelect | undefined;
  let ownsGeneration = false;

  try {
    // Get the export record
    exportRecord = await db.query.datasetExportTable.findFirst({
      where: eq(datasetExportTable.id, exportId),
    });

    if (!exportRecord) {
      throw new Error(`Export record ${exportId} not found`);
    }

    // Update status to GENERATING
    const claimed = await db
      .update(datasetExportTable)
      .set({ status: "GENERATING" })
      .where(
        and(
          eq(datasetExportTable.id, exportId),
          eq(datasetExportTable.status, "PENDING"),
        ),
      )
      .returning({ id: datasetExportTable.id });
    if (!claimed.length) return;
    ownsGeneration = true;

    // Get random profiles based on tier and recency
    const profiles = await pickDatasetProfiles(
      exportRecord.profileCount,
      exportRecord.recency,
    );

    if (profiles.length !== exportRecord.profileCount) {
      throw new Error(
        `Requested ${exportRecord.profileCount} profiles, but only ${profiles.length} are available. Please contact support.`,
      );
    }

    const profileIds = profiles.map((p) => p.id);

    const startTime = Date.now();
    const date = new Date().toISOString().split("T")[0]; // YYYY-MM-DD
    const pathname = `datasets/${exportRecord.tier.toLowerCase()}/${date}/${exportId}.jsonl.gz`;

    let rawSize = 0;
    let compressedSize = 0;
    const jsonlStream = Readable.from(
      streamDatasetJsonl({
        exportId,
        exportRecord,
        profiles,
        startTime,
      }),
      { objectMode: false },
    );
    const rawSizeCounter = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        rawSize += chunk.length;
        callback(null, chunk);
      },
    });
    const compressedSizeCounter = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        compressedSize += chunk.length;
        callback(null, chunk);
      },
    });
    const uploadBody = new PassThrough();

    console.log(
      `[dataset-export] ${exportId} - streaming gzip upload to blob...`,
    );
    const uploadPromise = put(pathname, uploadBody, {
      access: "public",
      contentType: "application/gzip",
      addRandomSuffix: false,
      allowOverwrite: true,
      multipart: true,
    }).catch((error) => {
      uploadBody.destroy(toError(error));
      throw error;
    });
    const streamPromise = pipeline(
      jsonlStream,
      rawSizeCounter,
      createGzip(),
      compressedSizeCounter,
      uploadBody,
    );
    const [blobResult] = await Promise.all([uploadPromise, streamPromise]);

    const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
    const rawMB = (rawSize / 1024 / 1024).toFixed(1);
    const gzMB = (compressedSize / 1024 / 1024).toFixed(1);
    console.log(
      `[dataset-export] ${exportId} - done! ${profiles.length} profiles, ${rawMB}MB raw, ${gzMB}MB gzipped, ${totalTime}s total`,
    );

    // Update export record with success
    await db
      .update(datasetExportTable)
      .set({
        status: "READY",
        blobUrl: blobResult.url,
        blobSize: compressedSize,
        profileIds: profileIds,
        generatedAt: new Date(),
      })
      .where(eq(datasetExportTable.id, exportId));

    trackServerEvent(`dataset_export:${exportId}`, "dataset_export_ready", {
      exportId,
      tier: exportRecord.tier,
      profileCount: profiles.length,
      recency: exportRecord.recency,
      blobSize: rawSize,
      compressedSize,
      generationTimeSeconds: Number(totalTime),
    });
  } catch (error) {
    console.error(`Failed to generate dataset ${exportId}:`, error);

    if (!ownsGeneration) throw error;

    // Update status to FAILED with error message
    const errorMessage = error instanceof Error ? error.message : String(error);
    await db
      .update(datasetExportTable)
      .set({
        status: "FAILED",
        errorMessage: errorMessage,
      })
      .where(eq(datasetExportTable.id, exportId))
      .catch((updateError) => {
        console.error("Failed to update status to FAILED:", updateError);
      });

    if (exportRecord) {
      trackServerEvent(`dataset_export:${exportId}`, "dataset_export_failed", {
        exportId,
        tier: exportRecord.tier,
        profileCount: exportRecord.profileCount,
        recency: exportRecord.recency,
        errorMessage,
      });
    }

    throw error;
  }
}

export async function* streamDatasetJsonl({
  exportId,
  exportRecord,
  profiles,
  startTime,
}: {
  exportId: string;
  exportRecord: typeof datasetExportTable.$inferSelect;
  profiles: DatasetMember[];
  startTime: number;
}): AsyncGenerator<string> {
  yield `${JSON.stringify({
    type: "metadata",
    exportId,
    tier: exportRecord.tier,
    profileCount: profiles.length,
    generatedAt: new Date().toISOString(),
    version: RESEARCH_DATASET_VERSION,
    includesMessageContent: false,
    format: "jsonl",
    recency: exportRecord.recency,
  })}\n`;

  // A few queries per batch instead of per profile. Keep usage payloads
  // bounded and let the upload stream apply backpressure between batches.
  const batchSize = 25;
  for (let i = 0; i < profiles.length; i += batchSize) {
    const batch = await loadDatasetProfiles(profiles.slice(i, i + batchSize));
    for (const profile of batch) {
      const line = serializeResearchProfile({
        ...profile,
        idSecret: env.RESEARCH_ID_SECRET ?? env.BETTER_AUTH_SECRET ?? "",
      });
      yield `${JSON.stringify(line)}\n`;
    }

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(
      `[dataset-export] ${exportId} - batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(profiles.length / batchSize)} done (${i + batch.length}/${profiles.length} profiles, ${elapsed}s)`,
    );
  }

  yield `${JSON.stringify({
    type: "citation",
    text:
      'SwipeStats.io Dating App Dataset. Please cite as: "SwipeStats.io Dating App Dataset, ' +
      new Date().getFullYear() +
      ", " +
      profiles.length +
      ' Profiles"',
  })}\n`;
}

export async function assertDatasetAvailability(tier: DatasetTier) {
  const product = DATASET_PRODUCTS[tier];
  if ((await countDatasetProfiles()) < product.profileCount) {
    throw new Error(
      "This dataset size is currently unavailable. Please choose a smaller package or contact support.",
    );
  }
}
