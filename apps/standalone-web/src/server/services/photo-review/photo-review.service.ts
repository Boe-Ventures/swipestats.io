/**
 * Stores originals, and makes and reviews blurred copies, after an upload.
 *
 * Uploads queue the profile and /api/cron/photo-review runs this. Every photo
 * ends as APPROVED, NEEDS_REVIEW or SOURCE_UNAVAILABLE. Until then, and unless
 * approved, only its owner can see it. OWNER_ONLY photos get no blurred copy.
 *
 * A photo the uploader saw blurred before sending it is approved, unless Jev
 * is set up and flags it. Claude checks the flagged ones, and every photo the
 * server blurred from a link, because nobody has looked at those.
 */
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";

import { env } from "@/env";
import { db } from "@/server/db";
import { mediaTable } from "@/server/db/schema";
import { BROWSER_BLUR_MODEL } from "@/server/services/profile/blurred-photo.service";
import {
  errorText,
  runUploadJobs,
  type UploadJob,
} from "@/server/services/upload-jobs/run";
import {
  approveImages,
  prepareSourceImage,
  reviewAndSaveImages,
  type PreparedSwipeRankImage,
  type SourceMediaRow,
} from "@/server/services/swipe-rank/image-anonymization.service";
import { photoNeedsReview } from "./screen-photo";
import { storeOriginals } from "./store-originals";

const PHOTOS_PER_STEP = 3;
/** Bounds what one crafted export can cost. Later photos stay private. */
const MAX_PHOTOS_PER_PROFILE = 100;
const DIRECTORY = "photos/reviewed";

interface PendingPhoto extends SourceMediaRow {
  seenBlurred: boolean;
}

async function pendingPhotos(job: UploadJob): Promise<PendingPhoto[]> {
  const rows = await db
    .select({
      id: mediaTable.id,
      // The browser's blurred copy is the better source: provider links expire.
      url: sql<string>`COALESCE(${mediaTable.swipeRankAnonymizedUrl}, ${mediaTable.url})`,
      model: mediaTable.swipeRankAnonymizationModel,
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
  return rows.map(({ id, url, model }) => ({
    id,
    url,
    seenBlurred: model === BROWSER_BLUR_MODEL,
  }));
}

async function needsClaude(photo: PendingPhoto, image: PreparedSwipeRankImage) {
  if (!photo.seenBlurred) return true;
  return env.TYPESAFE_API_KEY
    ? photoNeedsReview(image.buffer, env.TYPESAFE_API_KEY)
    : false;
}

/** Reviews three photos at a time. One bad photo never blocks the others. */
async function reviewProfile(job: UploadJob, lastStart: number) {
  const photos = await pendingPhotos(job);
  const errors: string[] = [];
  let progressed = false;
  for (let start = 0; start < photos.length; start += PHOTOS_PER_STEP) {
    if (Date.now() > lastStart) return { finished: false, progressed, errors };
    const cleared: PreparedSwipeRankImage[] = [];
    const flagged: PreparedSwipeRankImage[] = [];
    for (const photo of photos.slice(start, start + PHOTOS_PER_STEP)) {
      try {
        const image = await prepareSourceImage(photo);
        if (!image) continue;
        ((await needsClaude(photo, image)) ? flagged : cleared).push(image);
      } catch (error) {
        errors.push(errorText(error));
      }
    }
    for (const [images, save] of [
      [cleared, approveImages],
      [flagged, reviewAndSaveImages],
    ] as const) {
      if (images.length === 0) continue;
      try {
        await save(images, DIRECTORY);
        progressed = true;
      } catch (error) {
        errors.push(errorText(error));
      }
    }
  }
  return { finished: true, progressed, errors };
}

/** Originals first, because their links expire. */
async function workOnPhotos(job: UploadJob, lastStart: number) {
  const originals = await storeOriginals(job, lastStart);
  if (!originals.finished) return originals;
  const review = await reviewProfile(job, lastStart);
  return {
    finished: review.finished,
    progressed: originals.progressed || review.progressed,
    errors: [...originals.errors, ...review.errors],
  };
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
    work: workOnPhotos,
  });
}
