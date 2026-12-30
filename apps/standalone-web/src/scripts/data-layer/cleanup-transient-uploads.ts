import {
  cleanupCandidates,
  cleanupTransientUploadsBatch,
} from "@/server/services/transient-upload.service";

import { hasFlag, printHeading, printJson } from "./utils";

async function main(): Promise<void> {
  const apply = hasFlag("--apply");
  const now = new Date();
  const candidates = await cleanupCandidates(now);

  printHeading("Transient provider-upload cleanup");
  printJson({
    mode: apply ? "apply" : "dry-run",
    asOf: now.toISOString(),
    candidateCount: candidates.length,
    byStatus: Object.fromEntries(
      ["ISSUED", "UPLOADED", "PROCESSING", "COMMITTED"].map((status) => [
        status,
        candidates.filter((row) => row.status === status).length,
      ]),
    ),
    cleanupErrorCount: candidates.filter((row) => row.lastCleanupError).length,
  });

  if (!apply) {
    printJson(
      candidates.slice(0, 25).map((row) => ({
        id: row.id,
        provider: row.dataProvider,
        status: row.status,
        expiresAt: row.expiresAt.toISOString(),
        hasBoundUrl: Boolean(row.blobUrl),
        cleanupAttempts: row.cleanupAttempts,
        hasCleanupError: Boolean(row.lastCleanupError),
      })),
    );
    return;
  }

  const summary = await cleanupTransientUploadsBatch({ limit: 100, now });
  printJson(summary);
  if (summary.failed > 0) process.exitCode = 1;
}

if (import.meta.main) {
  await main();
}
