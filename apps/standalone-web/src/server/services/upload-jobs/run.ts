/**
 * Works off the background jobs that uploads queue (`queue.ts`).
 *
 * Claims are atomic, a claim its job never finished is taken over, and three
 * failed attempts end in FAILED. A pass that ran out of time after saving
 * something is not an attempt, even when one of its items failed.
 */
import { and, asc, eq, lt, or, sql } from "drizzle-orm";

import { db, withTransaction } from "@/server/db";
import { uploadJobTable } from "@/server/db/schema";
import type { UploadJobKind } from "./queue";

/** Longer than any cron's maxDuration, so a live job is never taken over. */
const STALE_CLAIM_MS = 15 * 60_000;
const MAX_ATTEMPTS = 3;

export type UploadJob = typeof uploadJobTable.$inferSelect;

/** Claims the longest-waiting profile, or a claim its job never finished. */
async function claimNext(kind: UploadJobKind, quietMs: number) {
  const now = new Date();
  const ready = and(
    eq(uploadJobTable.kind, kind),
    or(
      and(
        eq(uploadJobTable.status, "PENDING"),
        lt(uploadJobTable.queuedAt, new Date(now.getTime() - quietMs)),
      ),
      and(
        eq(uploadJobTable.status, "RUNNING"),
        lt(uploadJobTable.claimedAt, new Date(now.getTime() - STALE_CLAIM_MS)),
      ),
    ),
  );
  return withTransaction(async (tx) => {
    const [next] = await tx
      .select({ id: uploadJobTable.id })
      .from(uploadJobTable)
      .where(ready)
      .orderBy(asc(uploadJobTable.queuedAt))
      .limit(1)
      .for("update", { skipLocked: true });
    if (!next) return null;
    const [job] = await tx
      .update(uploadJobTable)
      .set({
        // Counted up front, so a job that crashes the function also runs out.
        status: sql`CASE WHEN ${uploadJobTable.attempts} >= ${MAX_ATTEMPTS}
          THEN 'FAILED' ELSE 'RUNNING' END::upload_job_status`,
        attempts: sql`${uploadJobTable.attempts} + 1`,
        claimedAt: now,
      })
      .where(eq(uploadJobTable.id, next.id))
      .returning();
    return job ?? null;
  });
}

/** False once a new upload or a takeover has given the profile to a later run. */
export async function stillClaimed(job: UploadJob) {
  const [row] = await db
    .select({ id: uploadJobTable.id })
    .from(uploadJobTable)
    .where(heldClaim(job));
  return row !== undefined;
}

function heldClaim(job: UploadJob) {
  return and(
    eq(uploadJobTable.id, job.id),
    eq(uploadJobTable.status, "RUNNING"),
    eq(uploadJobTable.claimedAt, job.claimedAt!),
  );
}

/** Only the holder of this exact claim may settle the job. */
async function settle(
  job: UploadJob,
  values: Partial<
    Pick<UploadJob, "status" | "attempts" | "queuedAt" | "lastError">
  >,
) {
  await db.update(uploadJobTable).set(values).where(heldClaim(job));
}

/** Works through queued profiles of one kind within a time budget. */
export async function runUploadJobs(input: {
  kind: UploadJobKind;
  budgetMs: number;
  /** Time one step of work may take. No step starts with less than this. */
  stepMs: number;
  /** How long a profile must have been quiet before its job starts. */
  quietMs: number;
  /**
   * Does one profile. Not finished means it ran out of time, and progressed
   * means it saved something that the next pass will not repeat. Paused means
   * a service is down or over its limit, so the run stops and no attempt counts.
   */
  work: (
    job: UploadJob,
    lastStart: number,
  ) => Promise<{
    finished: boolean;
    progressed: boolean;
    paused?: boolean;
    errors: string[];
  }>;
}) {
  const counts = { done: 0, deferred: 0, retrying: 0, failed: 0, paused: 0 };
  const lastStart = Date.now() + input.budgetMs - input.stepMs;
  while (Date.now() < lastStart) {
    const job = await claimNext(input.kind, input.quietMs);
    if (!job) break;
    if (job.status === "FAILED") {
      counts.failed += 1;
      continue;
    }
    let finished = true;
    let progressed = false;
    let paused: boolean | undefined;
    let errors: string[];
    try {
      ({ finished, progressed, paused, errors } = await input.work(
        job,
        lastStart,
      ));
    } catch (error) {
      errors = [errorText(error)];
    }
    const lastError = errors.join(" ").slice(0, 1_000) || null;
    if (paused) {
      // Goes to the back, so one bad profile cannot block the queue for good.
      await settle(job, {
        status: "PENDING",
        attempts: job.attempts - 1,
        queuedAt: new Date(),
        lastError,
      });
      counts.paused += 1;
      break;
    } else if (!finished && (progressed || errors.length === 0)) {
      // Out of time, not a failure: the finished steps are already saved.
      await settle(job, {
        status: "PENDING",
        attempts: job.attempts - 1,
        lastError,
      });
      counts.deferred += 1;
      break;
    } else if (errors.length > 0) {
      const exhausted = job.attempts >= MAX_ATTEMPTS;
      // Queuing it again puts the next attempt behind another quiet period.
      await settle(job, {
        status: exhausted ? "FAILED" : "PENDING",
        queuedAt: new Date(),
        lastError,
      });
      counts[exhausted ? "failed" : "retrying"] += 1;
      console.error("[upload-job] attempt failed", {
        kind: input.kind,
        jobId: job.id,
        attempts: job.attempts,
        error: lastError,
      });
    } else {
      await settle(job, { status: "DONE", lastError: null });
      counts.done += 1;
    }
  }
  return counts;
}

export function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

/** How many profiles wait, run, finished or gave up. */
export async function countUploadJobs(kind: UploadJobKind) {
  const rows = await db
    .select({
      status: uploadJobTable.status,
      count: sql<number>`count(*)::int`,
    })
    .from(uploadJobTable)
    .where(eq(uploadJobTable.kind, kind))
    .groupBy(uploadJobTable.status);
  return Object.fromEntries(rows.map((row) => [row.status, row.count]));
}
