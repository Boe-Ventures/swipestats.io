/**
 * Makes and reviews blurred photo copies after an upload.
 *
 * Uploads queue the profile and /api/cron/photo-review runs this. Every photo
 * ends as APPROVED, NEEDS_REVIEW or SOURCE_UNAVAILABLE. Until then, and unless
 * approved, only its owner can see it.
 */
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";

import { env } from "@/env";
import { db } from "@/server/db";
import { mediaTable } from "@/server/db/schema";
import {
  errorText,
  runUploadJobs,
  type UploadJob,
} from "@/server/services/upload-jobs/run";
import {
  prepareSourceImage,
  reviewAndSaveImages,
  type PreparedSwipeRankImage,
  type SourceMediaRow,
} from "@/server/services/swipe-rank/image-anonymization.service";

const PHOTOS_PER_STEP = 3;
/** Bounds what one crafted export can cost. Later photos stay private. */
const MAX_PHOTOS_PER_PROFILE = 100;

async function pendingPhotos(job: UploadJob): Promise<SourceMediaRow[]> {
  return db
    .select({
      id: mediaTable.id,
      // The browser's blurred copy is the better source: provider links expire.
      url: sql<string>`COALESCE(${mediaTable.swipeRankAnonymizedUrl}, ${mediaTable.url})`,
    })
    .from(mediaTable)
    .where(
      and(
        job.tinderProfileId
          ? eq(mediaTable.tinderProfileId, job.tinderProfileId)
          : eq(mediaTable.hingeProfileId, job.hingeProfileId!),
        inArray(mediaTable.type, ["image", "photo"]),
        isNull(mediaTable.swipeRankImageReviewStatus),
      ),
    )
    .orderBy(asc(mediaTable.id))
    .limit(MAX_PHOTOS_PER_PROFILE);
}

/** Reviews three photos at a time. One bad photo never blocks the others. */
async function reviewProfile(job: UploadJob, lastStart: number) {
  const photos = await pendingPhotos(job);
  const errors: string[] = [];
  let progressed = false;
  for (let start = 0; start < photos.length; start += PHOTOS_PER_STEP) {
    if (Date.now() > lastStart) return { finished: false, progressed, errors };
    const images: PreparedSwipeRankImage[] = [];
    for (const photo of photos.slice(start, start + PHOTOS_PER_STEP)) {
      try {
        const image = await prepareSourceImage(photo);
        if (image) images.push(image);
      } catch (error) {
        errors.push(errorText(error));
      }
    }
    if (images.length === 0) continue;
    try {
      await reviewAndSaveImages(images, "photos/reviewed");
      progressed = true;
    } catch (error) {
      errors.push(errorText(error));
    }
  }
  return { finished: true, progressed, errors };
}

/** Cron entry point. */
export async function processPhotoReviews(input: { budgetMs: number }) {
  if (!env.ANTHROPIC_API_KEY)
    return { done: 0, deferred: 0, retrying: 0, failed: 0, paused: 0 };
  return runUploadJobs({
    kind: "PHOTOS",
    budgetMs: input.budgetMs,
    stepMs: 120_000,
    // The browser sends its blurred copies after the profile is saved.
    quietMs: 5 * 60_000,
    work: reviewProfile,
  });
}
