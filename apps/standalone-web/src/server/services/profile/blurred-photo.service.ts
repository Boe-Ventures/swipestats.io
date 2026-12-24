/**
 * Stores a profile photo that the uploader's browser face-blurred
 * (`@/lib/face-blur/blur-faces-in-browser`) as that media row's blurred copy.
 *
 * The copy waits for the privacy review like a server-made one:
 * `swipeRankImageReviewStatus` stays null, so `profile.getMedia` and the
 * SwipeRank board show it only after review approves it. For Tinder the
 * review uses this copy as its source instead of the provider URL, which
 * expires. Each save queues that review (`photo-review.service`).
 */

import { and, eq, inArray, or, type SQL } from "drizzle-orm";
import sharp from "sharp";

import { db, withTransaction, type TransactionClient } from "@/server/db";
import {
  hingeProfileTable,
  mediaTable,
  tinderProfileTable,
} from "@/server/db/schema";
import { DomainError } from "@/server/domains/error";
import { queueUploadJob } from "@/server/services/upload-jobs/queue";
import {
  deleteBlob,
  isTrustedVercelBlobUrl,
  uploadBlob,
} from "@/server/services/blob.service";

export const BROWSER_BLUR_MODEL = "browser-mediapipe";
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_DIMENSION = 2048;

export type BlurredPhotoProvider = "tinder" | "hinge";

const BLURRED_ONLY_PATH = "tinder-photos/blurred-only/";

/**
 * True for a photo saved without its original: the stored file is the blurred
 * copy itself. With `userId`, only for files that user uploaded.
 */
export function isBlurredOnlyUrl(url: string, userId = "") {
  return (
    isTrustedVercelBlobUrl(url) &&
    new URL(url).pathname.startsWith(
      `/${BLURRED_ONLY_PATH}${userId ? `${userId}/` : ""}`,
    )
  );
}

/** Re-encodes so only plain JPEG pixels are stored, with no metadata. */
async function cleanJpeg(jpegBase64: string): Promise<Buffer> {
  const source = Buffer.from(jpegBase64, "base64");
  if (source.byteLength === 0 || source.byteLength > MAX_IMAGE_BYTES) {
    throw new DomainError({ code: "BAD_REQUEST", message: "Invalid image" });
  }
  try {
    return await sharp(source)
      .rotate()
      .resize(MAX_DIMENSION, MAX_DIMENSION, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 88 })
      .toBuffer();
  } catch {
    throw new DomainError({ code: "BAD_REQUEST", message: "Invalid image" });
  }
}

/**
 * Stores a blurred photo before its profile is saved, for an upload that
 * leaves the originals out. The export is sent with this URL in place of the
 * provider's, so the original link never reaches the server.
 */
export async function storeBlurredOnlyPhoto(userId: string, jpeg: string) {
  const blob = await uploadBlob(
    `${BLURRED_ONLY_PATH}${userId}/photo.jpg`,
    await cleanJpeg(jpeg),
    { access: "public", addRandomSuffix: true, contentType: "image/jpeg" },
  );
  return { url: blob.url };
}

async function ownerOf(provider: BlurredPhotoProvider, profileId: string) {
  const profile =
    provider === "tinder"
      ? await db.query.tinderProfileTable.findFirst({
          where: eq(tinderProfileTable.tinderId, profileId),
          columns: { userId: true },
        })
      : await db.query.hingeProfileTable.findFirst({
          where: eq(hingeProfileTable.hingeId, profileId),
          columns: { userId: true },
        });
  return profile?.userId ?? null;
}

export async function saveBrowserBlurredPhoto(input: {
  userId: string;
  provider: BlurredPhotoProvider;
  /** The tinderId or hingeId. */
  profileId: string;
  /** The media row's provider URL, as sent in the upload. */
  url: string;
  jpegBase64: string;
  faceCount: number;
}) {
  if ((await ownerOf(input.provider, input.profileId)) !== input.userId) {
    throw new DomainError({ code: "NOT_FOUND", message: "Profile not found" });
  }

  // Re-uploads can leave more than one row for the same photo URL.
  const rows = await db.query.mediaTable.findMany({
    where: and(
      input.provider === "tinder"
        ? eq(mediaTable.tinderProfileId, input.profileId)
        : eq(mediaTable.hingeProfileId, input.profileId),
      eq(mediaTable.url, input.url),
    ),
    columns: {
      id: true,
      swipeRankAnonymizedUrl: true,
      swipeRankImageReviewStatus: true,
    },
  });
  if (rows.length === 0) {
    throw new DomainError({ code: "NOT_FOUND", message: "Photo not found" });
  }
  // A reviewed copy is kept.
  const pending = rows.filter(
    (row) => row.swipeRankImageReviewStatus !== "APPROVED",
  );
  if (pending.length === 0) {
    return { saved: false as const };
  }

  const buffer = await cleanJpeg(input.jpegBase64);
  const blob = await uploadBlob(
    `${input.provider}-photos/blurred/${input.profileId}/${pending[0]!.id}.jpg`,
    buffer,
    { access: "public", addRandomSuffix: true, contentType: "image/jpeg" },
  );
  await withTransaction(async (tx) => {
    await tx
      .update(mediaTable)
      .set({
        swipeRankAnonymizedUrl: blob.url,
        swipeRankAnonymizedAt: new Date(),
        swipeRankAnonymizationModel: BROWSER_BLUR_MODEL,
        swipeRankAnonymizedFaceCount: Math.max(0, Math.round(input.faceCount)),
        swipeRankImageReviewStatus: null,
        swipeRankImageReviewNote: null,
      })
      .where(
        inArray(
          mediaTable.id,
          pending.map((row) => row.id),
        ),
      );
    await queueUploadJob(tx, "PHOTOS", input.provider, input.profileId);
  });
  await deleteBlurredCopies(
    pending.flatMap((row) =>
      row.swipeRankAnonymizedUrl ? [row.swipeRankAnonymizedUrl] : [],
    ),
  );
  return { saved: true as const };
}

/**
 * Deletes media rows and collects their stored blurred copies into `orphans`.
 * Pass `orphans` to `deleteBlurredCopies` once the transaction has committed,
 * so a withdrawn or replaced photo leaves no copy behind.
 */
export async function deleteMediaRowsInTx(
  tx: TransactionClient,
  where: SQL,
  orphans: string[],
): Promise<number> {
  const removed = await tx.delete(mediaTable).where(where).returning({
    url: mediaTable.url,
    blurredUrl: mediaTable.swipeRankAnonymizedUrl,
  });
  for (const row of removed) {
    if (row.blurredUrl) orphans.push(row.blurredUrl);
    // Review stores its own copy, so the uploaded file is a second one.
    if (isBlurredOnlyUrl(row.url) && row.url !== row.blurredUrl) {
      orphans.push(row.url);
    }
  }
  return removed.length;
}

/** Duplicate rows of a photo share one file, so it stays until the last goes. */
export async function deleteBlurredCopies(urls: readonly string[]) {
  const unique = [...new Set(urls)];
  if (unique.length === 0) return;
  const rows = await db
    .select({
      url: mediaTable.url,
      blurredUrl: mediaTable.swipeRankAnonymizedUrl,
    })
    .from(mediaTable)
    .where(
      or(
        inArray(mediaTable.url, unique),
        inArray(mediaTable.swipeRankAnonymizedUrl, unique),
      ),
    );
  const used = new Set(rows.flatMap((row) => [row.url, row.blurredUrl]));
  for (const url of unique) {
    if (used.has(url)) continue;
    await deleteBlob(url).catch(() => undefined);
  }
}
