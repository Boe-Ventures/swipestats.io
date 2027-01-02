import { waitUntil } from "@vercel/functions";
import { and, eq, gt, sql } from "drizzle-orm";

import { JEV_MODEL } from "@/lib/ai/models";
import { hasMet } from "@/lib/message-stats";
import type {
  AiConversationVerdict,
  RealConversationsStatus,
} from "@/lib/real-conversations/contract";
import { db, withTransaction } from "@/server/db";
import { matchTable, profileMetaTable } from "@/server/db/schema";
import { recordAiUsage } from "@/server/services/ai-usage.service";
import type { Chat } from "./chat-input";
import { analyzeChat } from "./classifier";

export type RealConversationProvider = "TINDER" | "HINGE";

/** Longer than a function can live, so an older run has died. */
const RUN_TIMEOUT_MS = 15 * 60_000;
const CHATS_AT_ONCE = 20;
const VERDICT_WRITE_CHUNK = 500;

function profileMetaEq(provider: RealConversationProvider, profileId: string) {
  return eq(
    provider === "TINDER"
      ? profileMetaTable.tinderProfileId
      : profileMetaTable.hingeProfileId,
    profileId,
  );
}

/** Every chat the uploader wrote in, with the messages of both people. */
export async function loadChats(
  provider: RealConversationProvider,
  profileId: string,
) {
  const matches = await db.query.matchTable.findMany({
    where: eq(
      provider === "TINDER"
        ? matchTable.tinderProfileId
        : matchTable.hingeProfileId,
      profileId,
    ),
    columns: {
      id: true,
      outcome: true,
      matchMessageCount: true,
      aiConversationVerdict: true,
    },
    with: {
      messages: {
        columns: {
          sender: true,
          senderSource: true,
          content: true,
          messageType: true,
          sentDate: true,
          order: true,
        },
      },
    },
  });
  return matches.flatMap((match) => {
    const messages = match.messages;
    if (!messages.some((m) => m.sender !== "match")) return [];
    const inferred = messages.some((m) => m.senderSource === "inferred");
    // A reply in another upload says nothing about this chat.
    const chat: Chat = {
      matchId: match.id,
      messages,
      fileHasBothSides:
        match.matchMessageCount !== null &&
        messages.every((m) => m.sender !== "unknown"),
      met: hasMet({ outcome: match.outcome }),
      inferred,
    };
    return [{ ...chat, prior: match.aiConversationVerdict }];
  });
}

type Run = {
  metaId: string;
  startedAt: Date;
  userId: string;
  provider: RealConversationProvider;
  profileId: string;
  apiKey: string;
};

/** A re-upload replaces the profile_meta row, so an old run can't touch it. */
function isThisRun({ metaId, startedAt }: Run) {
  return and(
    eq(profileMetaTable.id, metaId),
    eq(profileMetaTable.realConversationsStatus, "RUNNING"),
    eq(profileMetaTable.realConversationsStartedAt, startedAt),
  );
}

/** Reads every chat, then saves all verdicts and the totals, or nothing. */
export async function runRealConversations(run: Run) {
  let inputTokens = 0;
  try {
    const chats = await loadChats(run.provider, run.profileId);
    const verdicts: Array<{ matchId: string } & AiConversationVerdict> = [];
    const changed: typeof verdicts = [];
    for (let start = 0; start < chats.length; start += CHATS_AT_ONCE) {
      await Promise.all(
        chats.slice(start, start + CHATS_AT_ONCE).map(async (chat) => {
          const { stamp, inputTokens: used } = await analyzeChat(
            chat,
            chat.prior,
            run.apiKey,
          );
          inputTokens += used;
          const row = { matchId: chat.matchId, ...stamp };
          verdicts.push(row);
          if (stamp !== chat.prior) changed.push(row);
        }),
      );
    }

    const count = (verdict: AiConversationVerdict["verdict"]) =>
      verdicts.filter((row) => row.verdict === verdict).length;
    await withTransaction(async (tx) => {
      const saved = await tx
        .update(profileMetaTable)
        .set({
          realConversationsStatus: "READY",
          realConversationsCount: count("TWO_WAY"),
          realConversationsUnclearCount: count("UNCLEAR"),
        })
        .where(isThisRun(run))
        .returning({ id: profileMetaTable.id });
      if (saved.length === 0) return;
      for (let i = 0; i < changed.length; i += VERDICT_WRITE_CHUNK) {
        const rows = changed
          .slice(i, i + VERDICT_WRITE_CHUNK)
          .map(
            ({ matchId, ...stamp }) =>
              sql`(${matchId}, ${JSON.stringify(stamp)})`,
          );
        await tx.execute(sql`
          UPDATE ${matchTable}
          SET ai_conversation_verdict = v.stamp::jsonb
          FROM (VALUES ${sql.join(rows, sql`, `)}) AS v(id, stamp)
          WHERE ${matchTable.id} = v.id
        `);
      }
    });
  } catch (error) {
    console.error("[real-conversations] run failed", {
      metaId: run.metaId,
      error: error instanceof Error ? error.message : String(error),
    });
    await db
      .update(profileMetaTable)
      .set({ realConversationsStatus: "FAILED" })
      .where(isThisRun(run));
  } finally {
    // Paid for, whether or not the run finished.
    if (inputTokens > 0) {
      await recordAiUsage(run.userId, "real_conversations", JEV_MODEL, {
        inputTokens,
      });
    }
  }
}

/** The run's state for one profile, or null when it has no profile_meta. */
export async function readRealConversationsState(
  provider: RealConversationProvider,
  profileId: string,
): Promise<{
  status: RealConversationsStatus | null;
  count: number | null;
  unclear: number | null;
  conversationsWithMessages: number;
} | null> {
  const [row] = await db
    .select({
      status: profileMetaTable.realConversationsStatus,
      startedAt: profileMetaTable.realConversationsStartedAt,
      count: profileMetaTable.realConversationsCount,
      unclear: profileMetaTable.realConversationsUnclearCount,
      conversationsWithMessages: profileMetaTable.conversationsWithMessages,
    })
    .from(profileMetaTable)
    .where(profileMetaEq(provider, profileId))
    .limit(1);
  if (!row) return null;
  const { startedAt, ...state } = row;
  const died =
    state.status === "RUNNING" &&
    (!startedAt || startedAt.getTime() < Date.now() - RUN_TIMEOUT_MS);
  return died ? { ...state, status: "FAILED" } : state;
}

/**
 * Starts a run after the response, replacing any earlier result. A second
 * click while one is running does nothing. The caller has checked ownership,
 * plan and AI budget.
 */
export async function startRealConversations(input: {
  provider: RealConversationProvider;
  profileId: string;
  userId: string;
  apiKey: string;
}) {
  const startedAt = new Date();
  const [claimed] = await db
    .update(profileMetaTable)
    .set({
      realConversationsStatus: "RUNNING",
      realConversationsStartedAt: startedAt,
    })
    .where(
      and(
        profileMetaEq(input.provider, input.profileId),
        // Null-safe: a profile that never ran has neither value.
        sql`(${and(
          eq(profileMetaTable.realConversationsStatus, "RUNNING"),
          gt(
            profileMetaTable.realConversationsStartedAt,
            new Date(startedAt.getTime() - RUN_TIMEOUT_MS),
          ),
        )}) IS NOT TRUE`,
      ),
    )
    .returning({ metaId: profileMetaTable.id });
  if (claimed) {
    waitUntil(runRealConversations({ ...input, ...claimed, startedAt }));
  }
  return readRealConversationsState(input.provider, input.profileId);
}
