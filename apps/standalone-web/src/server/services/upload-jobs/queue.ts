import { createId } from "@/server/db/utils";
import type { TransactionClient } from "@/server/db";
import { uploadJobTable } from "@/server/db/schema";

export type UploadJobKind = (typeof uploadJobTable.$inferSelect)["kind"];

/**
 * Queues background work for a profile, in the same transaction as the change
 * that needs it. Queuing again restarts the wait and takes the profile back
 * from a running job, so data that arrives late is never left out.
 */
export async function queueUploadJob(
  tx: TransactionClient,
  kind: UploadJobKind,
  provider: "tinder" | "hinge",
  profileId: string,
) {
  const tinder = provider === "tinder";
  const queued = {
    status: "PENDING" as const,
    attempts: 0,
    queuedAt: new Date(),
    claimedAt: null,
    lastError: null,
  };
  await tx
    .insert(uploadJobTable)
    .values({
      id: createId("uploadJob"),
      kind,
      ...(tinder
        ? { tinderProfileId: profileId }
        : { hingeProfileId: profileId }),
      ...queued,
    })
    .onConflictDoUpdate({
      target: [
        uploadJobTable.kind,
        tinder ? uploadJobTable.tinderProfileId : uploadJobTable.hingeProfileId,
      ],
      set: queued,
    });
}
