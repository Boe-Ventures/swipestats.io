import { asc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { z } from "zod";

import { digest } from "@/lib/research/anonymization/policy";
import type { TransactionClient } from "@/server/db";
import { matchTable, messageTable } from "@/server/db/schema";
import { recomputeProfileMetaInTx } from "@/server/services/profile/additive.service";
import { computeTinderMatchDerivedMetrics } from "@/server/services/profile/messages.service";

/**
 * Moves message senders and redacted text from the test copy to another
 * database. Runbook: docs/ops/move-research-results.md.
 */

const stateSchema = z.object({
  receipt: z.unknown(),
  messages: z.array(
    z.object({
      id: z.string(),
      sender: z.enum(["user", "match", "unknown"]),
      senderSource: z.enum(["export", "inferred"]).nullable(),
      sanitized: z.string().nullable(),
    }),
  ),
});
type ChatState = z.infer<typeof stateSchema>;

export const movedChatSchema = z.object({
  id: z.string(),
  /** Digest of everything that must be the same in both databases. */
  source: z.string(),
  to: stateSchema,
  /** Set in an undo file: the values that must still be there. */
  from: stateSchema.optional(),
});
export type MovedChat = z.infer<typeof movedChatSchema>;

export type Outcome =
  | "moved"
  | "already"
  | "missing"
  | "chat-changed"
  | "exact-sender-differs"
  | "newer-redaction"
  | "changed-since-move";

async function readChats(tx: TransactionClient, where: SQL | undefined) {
  const chats = await tx.query.matchTable.findMany({
    where,
    orderBy: asc(matchTable.id),
    columns: {
      id: true,
      tinderProfileId: true,
      hingeProfileId: true,
      textRedaction: true,
    },
    with: {
      messages: {
        orderBy: asc(messageTable.id),
        columns: {
          id: true,
          content: true,
          order: true,
          sentDate: true,
          sentDateRaw: true,
          messageType: true,
          sender: true,
          senderSource: true,
          contentSanitized: true,
        },
      },
    },
  });
  return chats.map((chat) => ({
    id: chat.id,
    source: digest([
      chat.tinderProfileId,
      chat.hingeProfileId,
      chat.messages.map((message) => [
        message.id,
        message.content,
        message.order,
        message.sentDateRaw,
        message.messageType,
      ]),
    ]),
    state: {
      receipt: chat.textRedaction,
      messages: chat.messages.map((message) => ({
        id: message.id,
        sender: message.sender,
        senderSource: message.senderSource,
        sanitized: message.contentSanitized,
      })),
    } satisfies ChatState,
    metricMessages: chat.messages,
  }));
}

/** A profile's chats that hold a known sender or a finished redaction. */
export async function readResults(
  tx: TransactionClient,
  owner: SQL,
): Promise<MovedChat[]> {
  const chats = await readChats(tx, owner);
  return chats
    .filter(
      ({ state }) =>
        state.receipt !== null ||
        state.messages.some((message) => message.sender !== "unknown"),
    )
    .map(({ id, source, state }) => ({ id, source, to: state }));
}

const completedAt = (receipt: unknown) =>
  z.object({ completedAt: z.string() }).safeParse(receipt).data?.completedAt ??
  "";

function compare(
  chat: MovedChat,
  current: { source: string; state: ChatState } | undefined,
): Outcome {
  if (!current) return "missing";
  if (current.source !== chat.source) return "chat-changed";
  if (digest(current.state) === digest(chat.to)) return "already";
  if (chat.from)
    return digest(current.state) === digest(chat.from)
      ? "moved"
      : "changed-since-move";
  // `source` covers the ordered message IDs, so both lists line up.
  const exactDiffers = current.state.messages.some(
    (message, index) =>
      message.senderSource === "export" &&
      message.sender !== chat.to.messages[index]?.sender,
  );
  if (exactDiffers) return "exact-sender-differs";
  return completedAt(current.state.receipt) > completedAt(chat.to.receipt)
    ? "newer-redaction"
    : "moved";
}

/** An exact sender already in the database stays marked as exact. */
function keepExactSources(chat: MovedChat, current: ChatState): MovedChat {
  if (chat.from) return chat;
  const messages = chat.to.messages.map((message, index) => {
    const now = current.messages[index];
    return now?.senderSource === "export" && now.sender === message.sender
      ? { ...message, senderSource: now.senderSource }
      : message;
  });
  return { ...chat, to: { ...chat.to, messages } };
}

/**
 * Applies one profile's chats inside the caller's transaction. Chats that are
 * not the same as in the test copy are left alone and counted. `saveUndo` runs
 * before the first write.
 */
export async function applyResults(
  tx: TransactionClient,
  owner: { tinderId: string } | { hingeId: string },
  chats: MovedChat[],
  options: { write: boolean; saveUndo: (undo: MovedChat[]) => Promise<void> },
): Promise<Record<string, number>> {
  const ids = chats.map((chat) => chat.id);
  // Hold the rows so an upload cannot change a chat between check and write.
  if (options.write)
    await tx
      .select({ id: matchTable.id })
      .from(matchTable)
      .where(inArray(matchTable.id, ids))
      .orderBy(asc(matchTable.id))
      .for("update");
  const current = new Map(
    (await readChats(tx, inArray(matchTable.id, ids))).map((chat) => [
      chat.id,
      chat,
    ]),
  );
  const outcomes: Record<string, number> = {};
  const undo: MovedChat[] = [];
  const senderChanged = new Set<string>();
  for (const stored of chats) {
    const now = current.get(stored.id);
    const chat = now ? keepExactSources(stored, now.state) : stored;
    const outcome = compare(chat, now);
    outcomes[outcome] = (outcomes[outcome] ?? 0) + 1;
    if (outcome !== "moved" || !now) continue;
    undo.push({
      id: chat.id,
      source: chat.source,
      from: chat.to,
      to: now.state,
    });
    if (
      now.state.messages.some(
        (message, index) => message.sender !== chat.to.messages[index]?.sender,
      )
    )
      senderChanged.add(chat.id);
  }
  if (!options.write || undo.length === 0) return outcomes;
  await options.saveUndo(undo);

  for (let start = 0; start < undo.length; start += 200) {
    const batch = undo
      .slice(start, start + 200)
      .flatMap(({ id, from }) => (from ? [{ id, ...from }] : []));
    await tx.execute(sql`
      UPDATE message SET sender = x.sender::"MessageSender",
        sender_source = x."senderSource"::"MessageSenderSource",
        content_sanitized = x.sanitized
      FROM jsonb_to_recordset(${JSON.stringify(batch.flatMap((chat) => chat.messages))}::jsonb)
        AS x(id text, sender text, "senderSource" text, sanitized text)
      WHERE message.id = x.id`);
    await tx.execute(sql`
      UPDATE "match" SET text_redaction = nullif(x.receipt, 'null'::jsonb)
      FROM jsonb_to_recordset(${JSON.stringify(batch.map(({ id, receipt }) => ({ id, receipt })))}::jsonb)
        AS x(id text, receipt jsonb)
      WHERE "match".id = x.id`);
  }

  if (senderChanged.size > 0 && "tinderId" in owner) {
    for (const chat of undo) {
      if (!senderChanged.has(chat.id)) continue;
      const now = current.get(chat.id);
      if (!now) continue;
      const messages = now.metricMessages.map((message, index) => ({
        ...message,
        sender: chat.from?.messages[index]?.sender ?? message.sender,
      }));
      await tx
        .update(matchTable)
        .set(computeTinderMatchDerivedMetrics(messages))
        .where(eq(matchTable.id, chat.id));
    }
    await recomputeProfileMetaInTx(tx, owner.tinderId);
  }
  return outcomes;
}
