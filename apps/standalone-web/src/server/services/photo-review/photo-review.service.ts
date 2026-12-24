/**
 * Makes and reviews blurred photo copies after an upload.
 *
 * Uploads queue the profile (`queue.ts`) and /api/cron/photo-review runs this.
 * Every photo ends as APPROVED, NEEDS_REVIEW or SOURCE_UNAVAILABLE. Until
 * then, and unless approved, only its owner can see it.
 */
import { and, asc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";

import { env } from "@/env";
import { db, withTransaction } from "@/server/db";
import { mediaTable, photoReviewTable } from "@/server/db/schema";
import {
  prepareSourceImage,
  reviewAndSaveImages,
  type PreparedSwipeRankImage,
  type SourceMediaRow,
} from "@/server/services/swipe-rank/image-anonymization.service";

/** The browser sends its blurred copies after the profile is saved. */
const QUIET_MS = 5 * 60_000;
/** Longer than the cron's maxDuration, so a live job is never taken over. */
const STALE_CLAIM_MS = 15 * 60_000;
const MAX_ATTEMPTS = 3;
const PHOTOS_PER_STEP = 3;
/** Bounds what one crafted export can cost. Later photos stay private. */
const MAX_PHOTOS_PER_PROFILE = 100;
const MIN_STEP_MS = 120_000;

type Job = typeof photoReviewTable.$inferSelect;

/** Claims the longest-waiting profile, or a claim its job never finished. */
async function claimNext(now: Date): Promise<Job | null> {
  const ready = or(
    and(
      eq(photoReviewTable.status, "PENDING"),
      lt(photoReviewTable.queuedAt, new Date(now.getTime() - QUIET_MS)),
    ),
    and(
      eq(photoReviewTable.status, "RUNNING"),
      lt(photoReviewTable.claimedAt, new Date(now.getTime() - STALE_CLAIM_MS)),
    ),
  );
  return withTransaction(async (tx) => {
    const [next] = await tx
      .select({ id: photoReviewTable.id })
      .from(photoReviewTable)
      .where(ready)
      .orderBy(asc(photoReviewTable.queuedAt))
      .limit(1)
      .for("update", { skipLocked: true });
    if (!next) return null;
    const [job] = await tx
      .update(photoReviewTable)
      .set({
        // Counted up front, so a job that crashes the function also runs out.
        status: sql`CASE WHEN ${photoReviewTable.attempts} >= ${MAX_ATTEMPTS}
          THEN 'FAILED' ELSE 'RUNNING' END::photo_review_status`,
        attempts: sql`${photoReviewTable.attempts} + 1`,
        claimedAt: now,
      })
      .where(eq(photoReviewTable.id, next.id))
      .returning();
    return job ?? null;
  });
}

/** Only the holder of this exact claim may settle the job. */
async function settle(
  job: Job,
  values: Partial<Pick<Job, "status" | "attempts" | "queuedAt" | "lastError">>,
) {
  await db
    .update(photoReviewTable)
    .set(values)
    .where(
      and(
        eq(photoReviewTable.id, job.id),
        eq(photoReviewTable.status, "RUNNING"),
        eq(photoReviewTable.claimedAt, job.claimedAt!),
      ),
    );
}

async function pendingPhotos(job: Job): Promise<SourceMediaRow[]> {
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
async function reviewProfile(job: Job, deadline: number) {
  const photos = await pendingPhotos(job);
  const errors: string[] = [];
  const failed = (error: unknown) =>
    errors.push(error instanceof Error ? error.message : String(error));
  for (let start = 0; start < photos.length; start += PHOTOS_PER_STEP) {
    if (Date.now() > deadline - MIN_STEP_MS) return { finished: false, errors };
    const images: PreparedSwipeRankImage[] = [];
    for (const photo of photos.slice(start, start + PHOTOS_PER_STEP)) {
      try {
        const image = await prepareSourceImage(photo);
        if (image) images.push(image);
      } catch (error) {
        failed(error);
      }
    }
    if (images.length === 0) continue;
    try {
      await reviewAndSaveImages(images, "photos/reviewed");
    } catch (error) {
      failed(error);
    }
  }
  return { finished: true, errors };
}

/** Cron entry point: works through queued profiles within a time budget. */
export async function processPhotoReviews(input: { budgetMs: number }) {
  const counts = { done: 0, deferred: 0, retrying: 0, failed: 0 };
  if (!env.ANTHROPIC_API_KEY) return counts;
  const deadline = Date.now() + input.budgetMs;
  while (Date.now() < deadline - MIN_STEP_MS) {
    const job = await claimNext(new Date());
    if (!job) break;
    if (job.status === "FAILED") {
      counts.failed += 1;
      continue;
    }
    let finished = true;
    let errors: string[];
    try {
      ({ finished, errors } = await reviewProfile(job, deadline));
    } catch (error) {
      errors = [error instanceof Error ? error.message : String(error)];
    }
    if (errors.length > 0) {
      const lastError = errors.join(" ").slice(0, 1_000);
      const exhausted = job.attempts >= MAX_ATTEMPTS;
      // Queuing it again puts the next attempt behind another quiet period.
      await settle(job, {
        status: exhausted ? "FAILED" : "PENDING",
        queuedAt: new Date(),
        lastError,
      });
      counts[exhausted ? "failed" : "retrying"] += 1;
      console.error("[photo-review] attempt failed", {
        jobId: job.id,
        attempts: job.attempts,
        error: lastError,
      });
    } else if (finished) {
      await settle(job, { status: "DONE", lastError: null });
      counts.done += 1;
    } else {
      // Out of time, not a failure: the reviewed photos are already saved.
      await settle(job, { status: "PENDING", attempts: job.attempts - 1 });
      counts.deferred += 1;
      break;
    }
  }
  return counts;
}

/** How many profiles wait, run, finished or gave up. */
export async function countPhotoReviews() {
  const rows = await db
    .select({
      status: photoReviewTable.status,
      count: sql<number>`count(*)::int`,
    })
    .from(photoReviewTable)
    .groupBy(photoReviewTable.status);
  return Object.fromEntries(rows.map((row) => [row.status, row.count]));
}
