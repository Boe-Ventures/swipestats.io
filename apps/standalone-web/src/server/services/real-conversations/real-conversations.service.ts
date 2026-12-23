import { waitUntil } from "@vercel/functions";
import { and, asc, eq, inArray, isNotNull, lt, or, sql } from "drizzle-orm";

import { env } from "@/env";
import {
  REAL_CONVERSATION_VERSION,
  type MatchConversationEstimate,
  type RealConversationsStatus,
} from "@/lib/real-conversations/contract";
import { db } from "@/server/db";
import { matchTable, messageTable, profileMetaTable } from "@/server/db/schema";
import { classifyThreads, type ClassifyBatch } from "./classifier";
import {
  buildModelThread,
  classifyThreadByRule,
  hashModelThread,
  type ThreadMessage,
  type ThreadSource,
} from "./thread-input";

export type RealConversationProvider = "TINDER" | "HINGE";

/** A RUNNING claim older than this is treated as abandoned. */
const STALE_CLAIM_MS = 15 * 60_000;
/** Failed attempts before a profile stops retrying (status FAILED). */
const MAX_FAILED_ATTEMPTS = 3;
/** Model threads per persisted step; progress survives a killed function. */
const THREADS_PER_STEP = 120;
const ESTIMATE_WRITE_CHUNK = 200;

type MetaRow = {
  id: string;
  tinderProfileId: string | null;
  hingeProfileId: string | null;
};

export type RealConversationRunResult =
  | { status: "skipped"; reason: string }
  | { status: "deferred"; classified: number; remaining: number }
  | {
      status: "ready";
      twoWay: number;
      oneWay: number;
      unclear: number;
      modelThreads: number;
      reusedThreads: number;
    }
  | { status: "failed"; error: string };

function metaProvider(meta: MetaRow): {
  provider: RealConversationProvider;
  profileId: string;
} {
  if (meta.tinderProfileId) {
    return { provider: "TINDER", profileId: meta.tinderProfileId };
  }
  if (meta.hingeProfileId) {
    return { provider: "HINGE", profileId: meta.hingeProfileId };
  }
  throw new Error(`profile_meta ${meta.id} has no provider profile`);
}

/**
 * Load each match the uploader wrote to, with their own messages, whether the
 * match replied, and the stored receipt.
 */
export async function loadThreadSources(
  provider: RealConversationProvider,
  profileId: string,
): Promise<Array<ThreadSource & { stored: MatchConversationEstimate | null }>> {
  const matchProfileColumn =
    provider === "TINDER"
      ? matchTable.tinderProfileId
      : matchTable.hingeProfileId;
  const rows = await db
    .select({
      matchId: messageTable.matchId,
      content: messageTable.content,
      messageType: messageTable.messageType,
      sentDate: messageTable.sentDate,
      order: messageTable.order,
      sender: messageTable.sender,
      weMet: matchTable.weMet,
      stored: matchTable.conversationEstimate,
    })
    .from(messageTable)
    .innerJoin(matchTable, eq(messageTable.matchId, matchTable.id))
    .where(eq(matchProfileColumn, profileId));

  const byMatch = new Map<
    string,
    ThreadSource & { stored: MatchConversationEstimate | null }
  >();
  // An export either holds both sides or only the uploader's. With no match
  // message anywhere, a quiet chat says nothing about replies.
  const hasBothSides = rows.some((row) => row.sender === "match");
  const replied = new Set(
    rows.flatMap((row) => (row.sender === "match" ? [row.matchId] : [])),
  );
  const unknown = new Set(
    rows.flatMap((row) => (row.sender === "unknown" ? [row.matchId] : [])),
  );
  for (const row of rows) {
    if (row.sender === "match") continue;
    const message: ThreadMessage = {
      content: row.content,
      messageType: row.messageType,
      sentDate: row.sentDate,
      order: row.order,
    };
    const existing = byMatch.get(row.matchId);
    if (existing) {
      existing.messages.push(message);
    } else {
      byMatch.set(row.matchId, {
        matchId: row.matchId,
        messages: [message],
        replied: replied.has(row.matchId)
          ? true
          : hasBothSides && !unknown.has(row.matchId)
            ? false
            : null,
        weMetAnswer: row.weMet?.did_meet_subject ?? null,
        stored: row.stored,
      });
    }
  }
  return [...byMatch.values()];
}

async function writeEstimates(
  rows: Array<{ matchId: string; estimate: MatchConversationEstimate }>,
) {
  for (let start = 0; start < rows.length; start += ESTIMATE_WRITE_CHUNK) {
    const chunk = rows.slice(start, start + ESTIMATE_WRITE_CHUNK);
    await db.execute(sql`
      UPDATE ${matchTable}
      SET conversation_estimate = v.estimate::jsonb
      FROM (VALUES ${sql.join(
        chunk.map(
          (row) => sql`(${row.matchId}, ${JSON.stringify(row.estimate)})`,
        ),
        sql`, `,
      )}) AS v(id, estimate)
      WHERE ${matchTable.id} = v.id
    `);
  }
}

/** Plan the work: rule verdicts, reusable receipts and model threads. */
export function planThreads(
  sources: Array<ThreadSource & { stored: MatchConversationEstimate | null }>,
  now: Date,
) {
  const settled = new Map<string, MatchConversationEstimate>();
  const changed: Array<{
    matchId: string;
    estimate: MatchConversationEstimate;
  }> = [];
  const needsModel: Array<{
    key: string;
    thread: ReturnType<typeof buildModelThread>;
    inputHash: string;
  }> = [];
  let reused = 0;

  for (const source of sources) {
    const thread = buildModelThread(source.messages);
    const inputHash = hashModelThread(thread);
    const stored = source.stored;
    if (
      stored &&
      stored.version === REAL_CONVERSATION_VERSION &&
      stored.inputHash === inputHash &&
      // A guess gives way once the export shows who replied.
      (source.replied === null || stored.method === "BOTH_SIDES")
    ) {
      settled.set(source.matchId, stored);
      reused += 1;
      continue;
    }
    const ruled = classifyThreadByRule(source, inputHash, now);
    if (ruled) {
      settled.set(source.matchId, ruled);
      changed.push({ matchId: source.matchId, estimate: ruled });
      continue;
    }
    needsModel.push({ key: source.matchId, thread, inputHash });
  }
  return { settled, changed, needsModel, reused };
}

export function summarizeEstimates(
  estimates: Iterable<MatchConversationEstimate>,
) {
  let twoWay = 0;
  let oneWay = 0;
  let unclear = 0;
  for (const estimate of estimates) {
    if (estimate.verdict === "TWO_WAY") twoWay += 1;
    else if (estimate.verdict === "ONE_WAY") oneWay += 1;
    else unclear += 1;
  }
  return { twoWay, oneWay, unclear };
}

async function claimMeta(metaId: string, now: Date) {
  const staleBefore = new Date(now.getTime() - STALE_CLAIM_MS);
  const [claimed] = await db
    .update(profileMetaTable)
    .set({
      realConversationsStatus: "RUNNING",
      realConversationsClaimedAt: now,
    })
    .where(
      and(
        eq(profileMetaTable.id, metaId),
        or(
          eq(profileMetaTable.realConversationsStatus, "PENDING"),
          and(
            eq(profileMetaTable.realConversationsStatus, "RUNNING"),
            lt(profileMetaTable.realConversationsClaimedAt, staleBefore),
          ),
        ),
      ),
    )
    .returning({
      id: profileMetaTable.id,
      tinderProfileId: profileMetaTable.tinderProfileId,
      hingeProfileId: profileMetaTable.hingeProfileId,
      attempts: profileMetaTable.realConversationsAttempts,
    });
  return claimed ?? null;
}

/** Only the holder of this exact claim may write the profile aggregate. */
function ownsClaim(metaId: string, claimedAt: Date) {
  return and(
    eq(profileMetaTable.id, metaId),
    eq(profileMetaTable.realConversationsStatus, "RUNNING"),
    eq(profileMetaTable.realConversationsClaimedAt, claimedAt),
  );
}

/**
 * Estimate real conversations for one profile_meta row.
 *
 * The aggregate is written only to the row that was claimed. A re-upload
 * replaces profile_meta with a fresh PENDING row, so a job racing an upload
 * can never stamp an estimate computed from old matches onto new totals.
 */
export async function estimateRealConversationsForMeta(input: {
  metaId: string;
  classifyBatch?: ClassifyBatch;
  /** Stop between steps after this many milliseconds and resume later. */
  budgetMs?: number;
  now?: () => Date;
}): Promise<RealConversationRunResult> {
  const now = input.now ?? (() => new Date());
  if (!input.classifyBatch && !env.ANTHROPIC_API_KEY) {
    return { status: "skipped", reason: "ANTHROPIC_API_KEY is not set" };
  }
  const startedAt = now();
  const claimedAt = new Date(startedAt.getTime());
  const claimed = await claimMeta(input.metaId, claimedAt);
  if (!claimed) return { status: "skipped", reason: "not pending" };

  try {
    const { provider, profileId } = metaProvider(claimed);
    const sources = await loadThreadSources(provider, profileId);
    const plan = planThreads(sources, startedAt);
    await writeEstimates(plan.changed);

    let remaining = plan.needsModel;
    while (remaining.length > 0) {
      if (
        input.budgetMs !== undefined &&
        now().getTime() - startedAt.getTime() > input.budgetMs
      ) {
        // Hand the profile back; persisted receipts are reused next run.
        await db
          .update(profileMetaTable)
          .set({ realConversationsStatus: "PENDING" })
          .where(ownsClaim(claimed.id, claimedAt));
        return {
          status: "deferred",
          classified: plan.needsModel.length - remaining.length,
          remaining: remaining.length,
        };
      }
      const step = remaining.slice(0, THREADS_PER_STEP);
      remaining = remaining.slice(THREADS_PER_STEP);
      const estimates = await classifyThreads({
        threads: step,
        classifyBatch: input.classifyBatch,
        now: now(),
      });
      const rows = [...estimates].map(([matchId, estimate]) => ({
        matchId,
        estimate,
      }));
      await writeEstimates(rows);
      for (const row of rows) plan.settled.set(row.matchId, row.estimate);
    }

    const summary = summarizeEstimates(plan.settled.values());
    await db
      .update(profileMetaTable)
      .set({
        realConversationsStatus: "READY",
        realConversationsCount: summary.twoWay,
        realConversationsUnclearCount: summary.unclear,
        realConversationsVersion: REAL_CONVERSATION_VERSION,
        realConversationsComputedAt: now(),
      })
      .where(ownsClaim(claimed.id, claimedAt));
    return {
      status: "ready",
      ...summary,
      modelThreads: plan.needsModel.length,
      reusedThreads: plan.reused,
    };
  } catch (error) {
    const attempts = claimed.attempts + 1;
    await db
      .update(profileMetaTable)
      .set({
        realConversationsStatus:
          attempts >= MAX_FAILED_ATTEMPTS ? "FAILED" : "PENDING",
        realConversationsAttempts: attempts,
      })
      .where(ownsClaim(claimed.id, claimedAt));
    console.error("[real-conversations] estimate failed", {
      metaId: claimed.id,
      attempts,
      error: error instanceof Error ? error.message : String(error),
    });
    return {
      status: "failed",
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

async function findMetaId(
  provider: RealConversationProvider,
  profileId: string,
) {
  const column =
    provider === "TINDER"
      ? profileMetaTable.tinderProfileId
      : profileMetaTable.hingeProfileId;
  const [row] = await db
    .select({ id: profileMetaTable.id })
    .from(profileMetaTable)
    .where(eq(column, profileId))
    .limit(1);
  return row?.id ?? null;
}

export type RealConversationsState = {
  status: RealConversationsStatus | null;
  count: number | null;
  unclear: number | null;
  conversationsWithMessages: number;
  /** Chats with a saved verdict so far, while a run is under way. */
  read: number | null;
};

/** The estimate state for one profile, or null when it has no profile_meta. */
export async function readRealConversationsState(
  provider: RealConversationProvider,
  profileId: string,
): Promise<RealConversationsState | null> {
  const column =
    provider === "TINDER"
      ? profileMetaTable.tinderProfileId
      : profileMetaTable.hingeProfileId;
  const [row] = await db
    .select({
      status: profileMetaTable.realConversationsStatus,
      count: profileMetaTable.realConversationsCount,
      unclear: profileMetaTable.realConversationsUnclearCount,
      conversationsWithMessages: profileMetaTable.conversationsWithMessages,
    })
    .from(profileMetaTable)
    .where(eq(column, profileId))
    .limit(1);
  if (!row) return null;
  if (row.status !== "PENDING" && row.status !== "RUNNING") {
    return { ...row, read: null };
  }
  // Every step saves its receipts, so they are the progress.
  const read = await db.$count(
    matchTable,
    and(
      eq(
        provider === "TINDER"
          ? matchTable.tinderProfileId
          : matchTable.hingeProfileId,
        profileId,
      ),
      sql`${matchTable.conversationEstimate}->>'version' = ${REAL_CONVERSATION_VERSION}`,
    ),
  );
  return { ...row, read };
}

export function realConversationsAvailable() {
  return Boolean(env.ANTHROPIC_API_KEY);
}

/**
 * A failed attempt goes back to PENDING. Try again right away instead of
 * leaving the owner waiting for the hourly cron; saved verdicts are reused.
 * The last allowed failure marks the row FAILED, so the next claim is skipped.
 */
async function runRequestedEstimate(metaId: string) {
  const deadline = Date.now() + 600_000;
  let result: RealConversationRunResult;
  do {
    result = await estimateRealConversationsForMeta({
      metaId,
      budgetMs: Math.max(0, deadline - Date.now()),
    });
  } while (result.status === "failed");
}

/**
 * The owner asked for an estimate: mark it PENDING and run it after the
 * response. Callers must have checked ownership. A READY or in-flight estimate
 * is left alone, so repeated clicks never pay twice. The hourly cron picks up
 * a job that dies before it finishes.
 */
export async function requestRealConversationEstimate(
  provider: RealConversationProvider,
  profileId: string,
): Promise<RealConversationsState | null> {
  const metaId = await findMetaId(provider, profileId);
  if (!metaId) return null;
  await requestRealConversationEstimates([metaId]);
  const state = await readRealConversationsState(provider, profileId);
  if (state?.status === "PENDING") {
    const job = runRequestedEstimate(metaId).catch((error: unknown) => {
      console.error("[real-conversations] requested estimate crashed", error);
    });
    try {
      waitUntil(job);
    } catch {
      // Outside a Vercel request context the promise simply runs detached.
    }
  }
  return state;
}

/** Profiles waiting for an estimate, oldest recompute first. */
export async function listPendingRealConversationMeta(limit: number) {
  const staleBefore = new Date(Date.now() - STALE_CLAIM_MS);
  const rows = await db
    .select({ id: profileMetaTable.id })
    .from(profileMetaTable)
    .where(
      or(
        eq(profileMetaTable.realConversationsStatus, "PENDING"),
        and(
          eq(profileMetaTable.realConversationsStatus, "RUNNING"),
          isNotNull(profileMetaTable.realConversationsClaimedAt),
          lt(profileMetaTable.realConversationsClaimedAt, staleBefore),
        ),
      ),
    )
    .orderBy(asc(profileMetaTable.computedAt))
    .limit(limit);
  return rows.map((row) => row.id);
}

/** Cron entry point: work through pending profiles within a time budget. */
export async function processPendingRealConversations(input: {
  limit: number;
  budgetMs: number;
}) {
  const startedAt = Date.now();
  const metaIds = await listPendingRealConversationMeta(input.limit);
  const counts = { ready: 0, deferred: 0, failed: 0, skipped: 0 };
  for (const metaId of metaIds) {
    const left = input.budgetMs - (Date.now() - startedAt);
    if (left <= 30_000) break;
    const result = await estimateRealConversationsForMeta({
      metaId,
      budgetMs: left - 30_000,
    });
    counts[result.status] += 1;
  }
  return { requested: metaIds.length, ...counts };
}

/** Mark rows as requested (unrequested or failed only); used by the owner request and the backfill. */
export async function requestRealConversationEstimates(metaIds: string[]) {
  if (metaIds.length === 0) return 0;
  const updated = await db
    .update(profileMetaTable)
    .set({ realConversationsStatus: "PENDING", realConversationsAttempts: 0 })
    .where(
      and(
        inArray(profileMetaTable.id, metaIds),
        or(
          sql`${profileMetaTable.realConversationsStatus} IS NULL`,
          eq(profileMetaTable.realConversationsStatus, "FAILED"),
        ),
      ),
    )
    .returning({ id: profileMetaTable.id });
  return updated.length;
}
