/**
 * Backfill `message.sender` for Tinder profiles saved before sender tracking.
 *
 * Plan and rules: docs/ops/message-sender-backfill.md.
 *
 * Dry-run by default: reads archived blobs and the database, writes nothing,
 * and sends nothing to any model. It prints counts and writes a per-profile
 * report (IDs and counts only, no message text) under .migration/.
 *
 *   bun --env-file=.env.local src/scripts/backfill/tinder-message-senders.ts \
 *     [--recent N] [--profile TINDER_ID] [--concurrency 4]
 *
 * Exact pass (blobs that still carry `from` and hold match messages):
 *   ... --apply --confirm-host=<database host>
 *
 * Both passes also restore emoji reactions from blobs saved before the
 * strict allowlist (until 13 August 2026), which kept them.
 *
 * Inferred pass: rows found in a blob without `from` uploaded on or after
 * 8 July 2026, when Tinder exports became two-sided. It sends conversation
 * text to the model, so it needs the owner's approval:
 *   ... --classify [--apply --confirm-host=<database host>]
 */
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

import { and, eq, inArray, isNotNull, ne, or, sql } from "drizzle-orm";
import { z } from "zod";

import { AI_MODELS } from "@/lib/ai/models";
import { generateStructured } from "@/lib/ai/generate-structured";
import { db, withTransaction } from "@/server/db";
import {
  matchTable,
  messageTable,
  originalAnonymizedFileTable,
  tinderProfileTable,
  tinderUsageTable,
} from "@/server/db/schema";
import { fetchBlobJson } from "@/server/services/blob.service";
import { recomputeProfileMetaInTx } from "@/server/services/profile/additive.service";
import { queueTextRedactionInTx } from "@/server/services/research/queue";
import { computeTinderMatchDerivedMetrics } from "@/server/services/profile/messages.service";
import type { TinderMessageReaction } from "@/lib/interfaces/TinderDataJSON.schema";

/**
 * First upload day of two-sided Tinder exports in our archive (dev scan,
 * 2026-12-20: every fresh export was single-sided through 7 July, most were
 * two-sided from 8 July). Blobs without `from` uploaded since then most
 * likely hold both sides with the author removed.
 */
const TWO_SIDED_EXPORTS_SINCE = new Date("2026-07-08T00:00:00Z");

type Sender = "user" | "match";

const { values: args } = parseArgs({
  options: {
    recent: { type: "string" },
    profile: { type: "string" },
    concurrency: { type: "string", default: "4" },
    apply: { type: "boolean", default: false },
    classify: { type: "boolean", default: false },
    "confirm-host": { type: "string" },
  },
});

// `db` and `withTransaction` both connect through DATABASE_URL, so that is the
// host every write goes to and the one --confirm-host must name.
const databaseHost = new URL(process.env.DATABASE_URL ?? "").hostname;
if (args.apply && args["confirm-host"] !== databaseHost) {
  throw new Error(
    `--apply writes to ${databaseHost}. Pass --confirm-host=${databaseHost} to proceed.`,
  );
}

// ── Blob reading ────────────────────────────────────────────────────────────

const looseBlobSchema = z.object({
  User: z.object({ birth_date: z.string(), create_date: z.string() }),
  Messages: z.array(
    z.object({
      messages: z.array(
        z.object({
          from: z.string().optional(),
          sender: z.enum(["user", "match"]).optional(),
          message: z.string().optional(),
          sent_date: z.string(),
          reactions: z.array(z.unknown()).optional(),
        }),
      ),
    }),
  ),
});

type BlobKind =
  | "two-sided-from" // raw `from` survives and holds match messages: exact
  | "two-sided-sender" // already has `sender`: saved by the new extractor
  | "single-sided" // every recorded author is the uploader
  | "no-from"; // author dropped: inference may be needed

function messageKey(sentDate: string | Date, contentRaw: string): string {
  const ms =
    typeof sentDate === "string" ? Date.parse(sentDate) : sentDate.getTime();
  return `${ms}|${contentRaw}`;
}

const reactionSchema = z.object({
  emoji: z.string().min(1).max(32),
  count: z.number().int().min(0).max(1000),
  by: z.array(z.string()),
});

/** Reactions with reactors mapped to a side; raw labels and saved sides both work. */
function readReactions(raw: unknown[] | undefined): TinderMessageReaction[] {
  return (raw ?? []).flatMap((reaction) => {
    const parsed = reactionSchema.safeParse(reaction);
    if (!parsed.success) return [];
    const by = parsed.data.by.map(
      (who): Sender => (who === "You" || who === "user" ? "user" : "match"),
    );
    return [{ emoji: parsed.data.emoji, count: parsed.data.count, by }];
  });
}

function readBlob(json: unknown) {
  const blob = looseBlobSchema.parse(json);
  const senders = new Map<string, Sender[]>();
  const reactions = new Map<string, TinderMessageReaction[]>();
  const keys = new Set<string>();
  let withFrom = 0;
  let withSender = 0;
  let matchAuthored = 0;
  for (const match of blob.Messages) {
    for (const message of match.messages) {
      const key = messageKey(message.sent_date, message.message ?? "");
      keys.add(key);
      const messageReactions = readReactions(message.reactions);
      if (messageReactions.length > 0) reactions.set(key, messageReactions);
      let sender: Sender | undefined;
      if (message.from !== undefined) {
        withFrom++;
        sender = message.from === "You" ? "user" : "match";
      } else if (message.sender) {
        withSender++;
        sender = message.sender;
      }
      if (!sender) continue;
      if (sender === "match") matchAuthored++;
      const list = senders.get(key) ?? [];
      list.push(sender);
      senders.set(key, list);
    }
  }
  const kind: BlobKind =
    withSender > 0
      ? "two-sided-sender"
      : withFrom === 0
        ? "no-from"
        : matchAuthored > 0
          ? "two-sided-from"
          : "single-sided";
  return { blob, kind, senders, reactions, keys };
}

// ── Per-profile work ────────────────────────────────────────────────────────

type ProfileReport = {
  tinderId: string;
  blobs: Partial<Record<BlobKind | "unreadable" | "other-profile", number>>;
  correctableRows: number;
  exact: { user: number; match: number; ambiguous: number; unmatched: number };
  reactions: number;
  inference: {
    candidate: boolean;
    // The old 1.1x stored-vs-usage rule, kept only for comparison.
    usageRuleCandidate: boolean;
    overlap: { stored: number; sent: number; received: number };
    conversations: number;
    messages: number;
    approxInputTokens: number;
  } | null;
  inferred?: {
    user: number;
    match: number;
    usageAgreement: number | null;
  };
};

async function correctableRows(tinderId: string) {
  return db
    .select({
      id: messageTable.id,
      matchId: messageTable.matchId,
      sentDateRaw: messageTable.sentDateRaw,
      contentRaw: messageTable.contentRaw,
      content: messageTable.content,
      order: messageTable.order,
      reactions: messageTable.reactions,
    })
    .from(messageTable)
    .where(
      and(
        eq(messageTable.tinderProfileId, tinderId),
        or(
          eq(messageTable.sender, "unknown"),
          eq(messageTable.senderSource, "inferred"),
        ),
      ),
    );
}

/**
 * Stored rows vs Tinder's own counts on the days both cover. Single-sided
 * storage sits near `sent`; two-sided storage near `sent + received`. Sums
 * over many days absorb the UTC vs local-day shift between the two sources.
 */
async function storedVsUsage(tinderId: string) {
  const rows = await db.execute<{
    stored: number;
    sent: number;
    received: number;
  }>(sql`
    WITH stored AS (
      SELECT to_char(${messageTable.sentDate}, 'YYYY-MM-DD') AS day, count(*)::int AS n
      FROM ${messageTable} WHERE ${messageTable.tinderProfileId} = ${tinderId}
      GROUP BY 1)
    SELECT coalesce(sum(stored.n), 0)::int AS stored,
      coalesce(sum(u.messages_sent), 0)::int AS sent,
      coalesce(sum(u.messages_received), 0)::int AS received
    FROM stored JOIN ${tinderUsageTable} u
      ON u.tinder_profile_id = ${tinderId} AND left(u.date_stamp_raw, 10) = stored.day`);
  const row = rows.rows[0] ?? { stored: 0, sent: 0, received: 0 };
  const stored = Number(row.stored);
  const sent = Number(row.sent);
  const received = Number(row.received);
  // Single-sided storage stays within a few percent of `sent` (dev dry-run:
  // 1.02x to 1.04x); two-sided storage ran 1.17x and up. Exports drop some
  // conversations, so two-sided storage often stays below sent + received.
  const twoSided = stored >= sent * 1.1 + 5;
  return { stored, sent, received, twoSided };
}

const classificationSchema = z.object({
  senders: z.array(z.enum(["user", "match"])),
});

/**
 * Best-effort direction for one conversation without `from`. The model sees
 * only this conversation's ordered messages and relative timing.
 */
async function classifyConversation(
  messages: Array<{ content: string; sentDateRaw: string }>,
): Promise<Sender[] | null> {
  const lines = messages
    .map((m, i) => `${i}. [${m.sentDateRaw}] ${m.content.slice(0, 400)}`)
    .join("\n");
  const result = await generateStructured({
    schema: classificationSchema,
    name: "MessageSenders",
    description: "Who wrote each message in a two-person dating chat.",
    model: AI_MODELS.haiku,
    temperature: 0,
    logTag: "[backfill] sender inference",
    prompt: `This is one Tinder conversation between the account owner ("user") and one match ("match"), in time order. Label who wrote each line. Use turn-taking, questions and answers, and timing. Return exactly ${messages.length} labels.\n\n${lines}`,
  });
  return result.senders.length === messages.length ? result.senders : null;
}

async function usageAgreement(
  tinderId: string,
  inferred: Array<{ sentDateRaw: string; sender: Sender }>,
): Promise<number | null> {
  const usage = await db
    .select({
      day: tinderUsageTable.dateStampRaw,
      sent: tinderUsageTable.messagesSent,
      received: tinderUsageTable.messagesReceived,
    })
    .from(tinderUsageTable)
    .where(eq(tinderUsageTable.tinderProfileId, tinderId));
  const byDay = new Map(usage.map((u) => [u.day.slice(0, 10), u]));
  let compared = 0;
  let agree = 0;
  const counts = new Map<string, { user: number; match: number }>();
  for (const row of inferred) {
    const day = new Date(Date.parse(row.sentDateRaw))
      .toISOString()
      .slice(0, 10);
    const c = counts.get(day) ?? { user: 0, match: 0 };
    c[row.sender]++;
    counts.set(day, c);
  }
  for (const [day, c] of counts) {
    const u = byDay.get(day);
    if (!u) continue;
    compared++;
    // Tinder's counts include chats no longer in the export, so stored counts
    // should not exceed them on either side.
    if (c.user <= u.sent && c.match <= u.received) agree++;
  }
  return compared > 0 ? agree / compared : null;
}

async function applySenders(
  tinderId: string,
  updates: Map<string, Sender>,
  source: "export" | "inferred",
  matchIds: Set<string>,
) {
  await withTransaction(async (tx) => {
    for (const sender of ["user", "match"] as const) {
      const ids = [...updates]
        .filter(([, s]) => s === sender)
        .map(([id]) => id);
      for (let i = 0; i < ids.length; i += 1000) {
        // Only rows still correctable: a re-upload that set an exact sender
        // while this ran must win over this pass.
        await tx
          .update(messageTable)
          .set({ sender, senderSource: source })
          .where(
            and(
              eq(messageTable.tinderProfileId, tinderId),
              inArray(messageTable.id, ids.slice(i, i + 1000)),
              or(
                eq(messageTable.sender, "unknown"),
                eq(messageTable.senderSource, "inferred"),
              ),
            ),
          );
      }
    }
    for (const matchId of matchIds) {
      const messages = await tx.query.messageTable.findMany({
        where: eq(messageTable.matchId, matchId),
        columns: { sentDate: true, messageType: true, sender: true },
      });
      await tx
        .update(matchTable)
        .set(computeTinderMatchDerivedMetrics(messages))
        .where(eq(matchTable.id, matchId));
    }
    await recomputeProfileMetaInTx(tx, tinderId);
    // Research text leaves out rows the match wrote, so these conversations'
    // redaction receipts are stale. Requeue them, as a re-upload does.
    await queueTextRedactionInTx(tx, "TINDER", [tinderId]);
  });
}

/** Reactions only fill rows that have none, so a re-upload's set wins. */
async function applyReactions(updates: Map<string, TinderMessageReaction[]>) {
  await withTransaction(async (tx) => {
    for (const [id, reactions] of updates) {
      await tx
        .update(messageTable)
        .set({ reactions })
        .where(
          and(eq(messageTable.id, id), sql`${messageTable.reactions} IS NULL`),
        );
    }
  });
}

type Owner = { tinderId: string; birthDate: Date; createDate: Date };
type ArchivedBlob = { url: string; createdAt: Date };

const SAME_ACCOUNT_TOLERANCE_MS = 3 * 60 * 60 * 1000;

/**
 * Whether an archived blob is this owner's current Tinder account. Many saved
 * profiles hold birth and create dates shifted by the CET/CEST offset (1 to 2
 * hours) from their own blobs, so an exact instant match misses them. Within
 * one user's archives, two accounts created within 3 hours are not plausible.
 */
function isOwnersAccount(
  owner: Owner,
  user: { birth_date: string; create_date: string },
): boolean {
  const near = (stored: Date, raw: string) =>
    Math.abs(Date.parse(raw) - stored.getTime()) <= SAME_ACCOUNT_TOLERANCE_MS;
  return (
    near(owner.birthDate, user.birth_date) &&
    near(owner.createDate, user.create_date)
  );
}

async function processProfile(
  owner: Owner,
  blobs: ArchivedBlob[],
): Promise<ProfileReport> {
  const { tinderId } = owner;
  const report: ProfileReport = {
    tinderId,
    blobs: {},
    correctableRows: 0,
    exact: { user: 0, match: 0, ambiguous: 0, unmatched: 0 },
    reactions: 0,
    inference: null,
  };
  const rows = await correctableRows(tinderId);
  report.correctableRows = rows.length;
  if (rows.length === 0) return report;

  // Exact senders from every archived blob that still holds `from`.
  // Repeated uploads can include verified outgoing history in an older file.
  // Only revisit one-sided accounts when they also have a post-switch upload.
  const mayHaveReplies = blobs.some(
    ({ createdAt }) => createdAt >= TWO_SIDED_EXPORTS_SINCE,
  );
  const exactByKey = new Map<string, Set<Sender>>();
  const reactionsByKey = new Map<string, TinderMessageReaction[]>();
  // Rows in a post-switch blob that lost `from`: the inference candidates.
  const lostSenderKeys = new Set<string>();
  for (const { url, createdAt } of blobs) {
    let parsed;
    try {
      parsed = readBlob(await fetchBlobJson(url));
    } catch {
      report.blobs.unreadable = (report.blobs.unreadable ?? 0) + 1;
      continue;
    }
    if (!isOwnersAccount(owner, parsed.blob.User)) {
      // An export of another Tinder account the same user uploaded earlier.
      report.blobs["other-profile"] = (report.blobs["other-profile"] ?? 0) + 1;
      continue;
    }
    report.blobs[parsed.kind] = (report.blobs[parsed.kind] ?? 0) + 1;
    for (const [key, reactions] of parsed.reactions)
      if (!reactionsByKey.has(key)) reactionsByKey.set(key, reactions);
    if (parsed.kind === "no-from" && createdAt >= TWO_SIDED_EXPORTS_SINCE)
      for (const key of parsed.keys) lostSenderKeys.add(key);
    if (
      parsed.kind === "no-from" ||
      (parsed.kind === "single-sided" && !mayHaveReplies)
    )
      continue;
    for (const [key, senders] of parsed.senders) {
      const set = exactByKey.get(key) ?? new Set<Sender>();
      for (const s of senders) set.add(s);
      exactByKey.set(key, set);
    }
  }

  const exact = new Map<string, Sender>();
  const exactMatchIds = new Set<string>();
  const leftover: typeof rows = [];
  for (const row of rows) {
    const set = exactByKey.get(messageKey(row.sentDateRaw, row.contentRaw));
    if (!set) {
      report.exact.unmatched++;
      leftover.push(row);
    } else if (set.size > 1) {
      report.exact.ambiguous++;
      leftover.push(row);
    } else {
      const [sender] = [...set] as [Sender];
      exact.set(row.id, sender);
      exactMatchIds.add(row.matchId);
      report.exact[sender]++;
    }
  }
  if (args.apply && exact.size > 0) {
    await applySenders(tinderId, exact, "export", exactMatchIds);
  }

  const reactionUpdates = new Map<string, TinderMessageReaction[]>();
  for (const row of rows) {
    const reactions = reactionsByKey.get(
      messageKey(row.sentDateRaw, row.contentRaw),
    );
    if (reactions && !row.reactions) reactionUpdates.set(row.id, reactions);
  }
  report.reactions = reactionUpdates.size;
  if (args.apply && reactionUpdates.size > 0) {
    await applyReactions(reactionUpdates);
  }

  // Inference candidates: rows with no exact source that appear in a blob
  // without `from` uploaded after Tinder exports became two-sided.
  const candidates = leftover.filter((row) =>
    lostSenderKeys.has(messageKey(row.sentDateRaw, row.contentRaw)),
  );
  if (candidates.length > 0) {
    const overlap = await storedVsUsage(tinderId);
    const byMatch = new Map<string, typeof rows>();
    for (const row of candidates) {
      const list = byMatch.get(row.matchId) ?? [];
      list.push(row);
      byMatch.set(row.matchId, list);
    }
    // A one-message conversation can still be the match's opener.
    const conversations = [...byMatch.values()];
    const chars = conversations
      .flat()
      .reduce((sum, m) => sum + Math.min(m.content.length, 400) + 40, 0);
    report.inference = {
      candidate: true,
      usageRuleCandidate: overlap.twoSided,
      overlap: {
        stored: overlap.stored,
        sent: overlap.sent,
        received: overlap.received,
      },
      conversations: conversations.length,
      messages: conversations.reduce((sum, m) => sum + m.length, 0),
      approxInputTokens: Math.round(chars / 4) + conversations.length * 80,
    };

    if (args.classify) {
      const inferred = new Map<string, Sender>();
      const inferredRows: Array<{ sentDateRaw: string; sender: Sender }> = [];
      for (const conversation of conversations) {
        const ordered = [...conversation].sort((a, b) => a.order - b.order);
        const labels = await classifyConversation(ordered);
        if (!labels) continue;
        ordered.forEach((row, i) => {
          const sender = labels[i]!;
          inferred.set(row.id, sender);
          inferredRows.push({ sentDateRaw: row.sentDateRaw, sender });
        });
      }
      report.inferred = {
        user: inferredRows.filter((r) => r.sender === "user").length,
        match: inferredRows.filter((r) => r.sender === "match").length,
        usageAgreement: await usageAgreement(tinderId, inferredRows),
      };
      if (args.apply && inferred.size > 0) {
        await applySenders(
          tinderId,
          inferred,
          "inferred",
          new Set(conversations.map((c) => c[0]!.matchId)),
        );
      }
    }
  }
  return report;
}

// ── Main ────────────────────────────────────────────────────────────────────

async function main() {
  const archives = await db
    .select({
      blobUrl: originalAnonymizedFileTable.blobUrl,
      userId: originalAnonymizedFileTable.userId,
      createdAt: originalAnonymizedFileTable.createdAt,
    })
    .from(originalAnonymizedFileTable)
    .where(
      and(
        eq(originalAnonymizedFileTable.dataProvider, "TINDER"),
        isNotNull(originalAnonymizedFileTable.blobUrl),
      ),
    )
    .orderBy(sql`${originalAnonymizedFileTable.createdAt} desc`);

  // Blobs per owning profile. A user owns at most one Tinder profile.
  const owners = await db
    .select({
      tinderId: tinderProfileTable.tinderId,
      userId: tinderProfileTable.userId,
      birthDate: tinderProfileTable.birthDate,
      createDate: tinderProfileTable.createDate,
    })
    .from(tinderProfileTable)
    .where(
      and(
        isNotNull(tinderProfileTable.userId),
        args.profile
          ? eq(tinderProfileTable.tinderId, args.profile)
          : ne(tinderProfileTable.tinderId, ""),
      ),
    );
  const profileByUser = new Map(owners.map((o) => [o.userId!, o]));
  const blobsByProfile = new Map<
    string,
    { owner: Owner; blobs: ArchivedBlob[] }
  >();
  for (const archive of archives) {
    const owner = profileByUser.get(archive.userId);
    if (!owner || !archive.blobUrl) continue;
    const entry = blobsByProfile.get(owner.tinderId) ?? { owner, blobs: [] };
    entry.blobs.push({ url: archive.blobUrl, createdAt: archive.createdAt });
    blobsByProfile.set(owner.tinderId, entry);
  }
  let profiles = [...blobsByProfile.values()];
  if (args.recent) profiles = profiles.slice(0, Number(args.recent));

  const reports: ProfileReport[] = [];
  const concurrency = Math.max(1, Number(args.concurrency));
  let next = 0;
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (next < profiles.length) {
        const { owner, blobs } = profiles[next++]!;
        const { tinderId } = owner;
        try {
          reports.push(await processProfile(owner, blobs));
        } catch (error) {
          console.warn(
            JSON.stringify({
              event: "profile-failed",
              tinderId,
              reason: error instanceof Error ? error.message : "unknown",
            }),
          );
        }
        if (reports.length % 25 === 0) {
          console.log(`  ${reports.length}/${profiles.length} profiles`);
        }
      }
    }),
  );

  const sum = (pick: (r: ProfileReport) => number) =>
    reports.reduce((total, r) => total + pick(r), 0);
  const blobKinds: Record<string, number> = {};
  for (const r of reports)
    for (const [kind, n] of Object.entries(r.blobs))
      blobKinds[kind] = (blobKinds[kind] ?? 0) + n;
  const inference = reports.filter((r) => r.inference?.candidate);
  const summary = {
    mode: args.apply ? "apply" : "dry-run",
    classify: args.classify,
    databaseHost,
    profilesScanned: reports.length,
    profilesWithCorrectableRows: reports.filter((r) => r.correctableRows > 0)
      .length,
    blobKinds,
    exact: {
      profiles: reports.filter((r) => r.exact.user + r.exact.match > 0).length,
      user: sum((r) => r.exact.user),
      match: sum((r) => r.exact.match),
      ambiguous: sum((r) => r.exact.ambiguous),
      unmatchedInExactProfiles: sum((r) =>
        r.exact.user + r.exact.match > 0 ? r.exact.unmatched : 0,
      ),
    },
    reactions: sum((r) => r.reactions),
    inference: {
      candidateProfiles: inference.length,
      usageRuleCandidateProfiles: inference.filter(
        (r) => r.inference?.usageRuleCandidate,
      ).length,
      conversations: inference.reduce(
        (t, r) => t + (r.inference?.conversations ?? 0),
        0,
      ),
      messages: inference.reduce((t, r) => t + (r.inference?.messages ?? 0), 0),
      approxInputTokens: inference.reduce(
        (t, r) => t + (r.inference?.approxInputTokens ?? 0),
        0,
      ),
    },
  };
  console.log(JSON.stringify(summary, null, 2));

  const dir = path.resolve(
    process.cwd(),
    "../../.migration/message-sender-backfill",
  );
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, `report-${new Date().toISOString()}.json`);
  await writeFile(file, JSON.stringify({ summary, reports }, null, 2));
  console.log(`Per-profile report: ${file}`);
}

await main();
process.exit(0);
