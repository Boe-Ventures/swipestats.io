import { createId } from "@/server/db/utils";
import type { TransactionClient } from "@/server/db";
import { photoReviewTable } from "@/server/db/schema";

export type PhotoReviewProvider = "tinder" | "hinge";

/**
 * Queues a profile's photos for review, in the same transaction as the photo
 * change. Queuing again restarts the wait and takes the profile back from a
 * running job, so photos that arrive late are never left out.
 */
export async function queuePhotoReview(
  tx: TransactionClient,
  provider: PhotoReviewProvider,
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
    .insert(photoReviewTable)
    .values({
      id: createId("photoReview"),
      ...(tinder
        ? { tinderProfileId: profileId }
        : { hingeProfileId: profileId }),
      ...queued,
    })
    .onConflictDoUpdate({
      target: tinder
        ? photoReviewTable.tinderProfileId
        : photoReviewTable.hingeProfileId,
      set: queued,
    });
}
