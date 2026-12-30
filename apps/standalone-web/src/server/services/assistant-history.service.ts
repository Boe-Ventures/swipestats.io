import type { UIMessage } from "ai";
import { and, eq } from "drizzle-orm";
import type { z } from "zod";

import {
  ASSISTANT_MAX_MESSAGES,
  type assistantRequestSchema,
} from "@/lib/assistant";
import { db } from "@/server/db";
import { assistantThreadTable, userTable } from "@/server/db/schema";
import { DomainError } from "@/server/domains/error";
import { assertAiBudgetLeft } from "@/server/services/ai-usage.service";
import { canAccessFeature } from "@/server/services/gating.service";

/**
 * Loads the saved conversation and adds the new question. Nothing is written
 * until the reply is done. Sending a question again replaces it and everything
 * after it, which is how "Try again" works.
 */
export async function startAssistantReply(
  userId: string,
  { threadId, message }: z.infer<typeof assistantRequestSchema>,
) {
  const thread = await db.query.assistantThreadTable.findFirst({
    where: and(
      eq(assistantThreadTable.id, threadId),
      eq(assistantThreadTable.userId, userId),
    ),
  });
  if (!thread)
    throw new DomainError({
      code: "NOT_FOUND",
      message: "Conversation not found.",
    });
  const user = await db.query.userTable.findFirst({
    where: eq(userTable.id, userId),
  });
  if (!user || user.isAnonymous)
    throw new DomainError({
      code: "FORBIDDEN",
      message: "Create a free account to try Ask SwipeStats.",
    });
  const asked = thread.messages.findIndex(({ id }) => id === message.id);
  const messages: UIMessage[] = [
    ...thread.messages.slice(0, asked === -1 ? undefined : asked),
    {
      id: message.id,
      role: "user",
      parts: [{ type: "text", text: message.text }],
    },
  ];
  if (
    messages.length > ASSISTANT_MAX_MESSAGES ||
    JSON.stringify(messages).length > 160_000
  )
    throw new DomainError({
      code: "BAD_REQUEST",
      message: "This conversation is full. Start a new chat to keep going.",
    });
  const paid = canAccessFeature(user, "aiRoast");
  if (!paid && user.assistantFreeReplyUsedAt)
    return {
      kind: "upgrade" as const,
      // Retrying must not replace the free answer with the upgrade card.
      messages: asked === -1 ? messages : thread.messages,
    };
  // Free accounts too: failed replies leave the free one, but they cost money.
  await assertAiBudgetLeft(db, user);
  return { kind: paid ? ("paid" as const) : ("free" as const), messages };
}

/** Unfinished tool calls would break the next turn. */
function replayableMessages(messages: UIMessage[]) {
  return messages
    .map((message) => ({
      ...message,
      parts: message.parts.filter((part) => {
        if (part.type === "text") return Boolean(part.text.trim());
        if (part.type === "data-upgrade") return true;
        if (
          "state" in part &&
          (part.type.startsWith("tool-") || part.type === "dynamic-tool")
        )
          return ["output-available", "output-error", "output-denied"].includes(
            String(part.state),
          );
        return false;
      }),
    }))
    .filter((message) => message.parts.length > 0);
}

/**
 * Saves the conversation once, when its reply has ended. A stopped or failed
 * reply keeps what arrived. The free reply counts only if there was an answer.
 */
export async function saveAssistantReply(
  userId: string,
  threadId: string,
  completed: UIMessage[],
  isFreeReply = false,
) {
  const messages = replayableMessages(completed);
  const question = messages[0]?.parts.find((part) => part.type === "text");
  await db
    .update(assistantThreadTable)
    .set({
      messages,
      title: question?.text.slice(0, 80),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(assistantThreadTable.id, threadId),
        eq(assistantThreadTable.userId, userId),
      ),
    );
  const last = messages.at(-1);
  if (
    isFreeReply &&
    last?.role === "assistant" &&
    last.parts.some((part) => part.type === "text")
  )
    await db
      .update(userTable)
      .set({ assistantFreeReplyUsedAt: new Date() })
      .where(eq(userTable.id, userId));
}
