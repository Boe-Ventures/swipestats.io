import type { UIMessage } from "ai";
import { isRecord } from "@/lib/utils/guards";
import { and, eq, sql } from "drizzle-orm";
import { withAdvisoryLockTransaction } from "@/server/db";
import {
  assistantDailyUsageTable,
  userTable,
  assistantThreadTable,
} from "@/server/db/schema";
import { AI_MODELS } from "@/lib/ai/models";
import { db } from "@/server/db";
import type { AssistantRun } from "@/lib/assistant";
import { canAccessFeature } from "@/server/services/gating.service";
import { DomainError } from "@/server/domains/error";
import {
  ASSISTANT_DAILY_LIMIT,
  ASSISTANT_LEASE_MS,
  ASSISTANT_MAX_MESSAGES,
  type assistantRequestSchema,
} from "@/lib/assistant";
import type { z } from "zod";

export async function beginAssistantTurn(
  userId: string,
  input: z.infer<typeof assistantRequestSchema>,
) {
  return withAdvisoryLockTransaction(`assistant:${userId}`, async (tx) => {
    const [thread] = await tx
      .select()
      .from(assistantThreadTable)
      .where(
        and(
          eq(assistantThreadTable.id, input.threadId),
          eq(assistantThreadTable.userId, userId),
        ),
      );
    if (!thread)
      throw new DomainError({
        code: "NOT_FOUND",
        message: "Conversation not found.",
      });
    if (thread.version !== input.version)
      throw new DomainError({
        code: "CONFLICT",
        message: "This conversation changed. Reload it before sending again.",
      });
    if (
      thread.activeTurnId &&
      thread.activeAt &&
      Date.now() - thread.activeAt.getTime() < ASSISTANT_LEASE_MS
    )
      throw new DomainError({
        code: "CONFLICT",
        message: "A reply is still being saved. Try again in a moment.",
      });
    const messages = [...thread.messages];
    if (input.retry) {
      const last = messages.at(-1);
      if (last?.role === "assistant") {
        // Keep completed tools so retrying never forgets a successful event write.
        const tools = last.parts.filter(
          (part) =>
            part.type.startsWith("tool-") &&
            "state" in part &&
            ["output-available", "output-error", "output-denied"].includes(
              String(part.state),
            ),
        );
        if (tools.length)
          messages[messages.length - 1] = { ...last, parts: tools };
        else messages.pop();
      }
      if (!messages.some((message) => message.role === "user"))
        throw new DomainError({
          code: "BAD_REQUEST",
          message: "There is no question to retry.",
        });
    } else if (input.message) {
      if (messages.some((message) => message.id === input.message!.id))
        throw new DomainError({
          code: "CONFLICT",
          message: "This message was already sent. Reload the conversation.",
        });
      messages.push({
        id: input.message.id,
        role: "user",
        parts: [{ type: "text", text: input.message.text }],
      });
    }
    if (
      messages.length > ASSISTANT_MAX_MESSAGES ||
      JSON.stringify(messages).length > 160_000
    )
      throw new DomainError({
        code: "BAD_REQUEST",
        message: "This conversation is full. Start a new chat to keep going.",
      });
    const [user] = await tx
      .select()
      .from(userTable)
      .where(eq(userTable.id, userId));
    if (!user || user.isAnonymous)
      throw new DomainError({
        code: "FORBIDDEN",
        message: "Create a free account to try Ask SwipeStats.",
      });
    const paid = canAccessFeature(user, "aiRoast");
    const usedAt = user.assistantFreeReplyUsedAt;
    if (!paid && usedAt) {
      const [pending] = await tx
        .select({ id: assistantThreadTable.id })
        .from(assistantThreadTable)
        .where(
          and(
            eq(assistantThreadTable.userId, userId),
            eq(assistantThreadTable.activeAt, usedAt),
          ),
        );
      if (pending && Date.now() - usedAt.getTime() < ASSISTANT_LEASE_MS)
        throw new DomainError({
          code: "CONFLICT",
          message:
            "Your free reply is still being generated. Return to that conversation in a moment.",
        });
    }
    const turnId = crypto.randomUUID();
    if (!paid && usedAt) {
      const upgradeMessage: UIMessage = {
        id: turnId,
        role: "assistant",
        parts: [{ type: "data-upgrade", data: { reason: "free-reply-used" } }],
      };
      await tx
        .update(assistantThreadTable)
        .set({
          messages: [...messages, upgradeMessage],
          title:
            thread.messages.length === 0
              ? (input.message?.text.slice(0, 80) ?? thread.title)
              : thread.title,
          activeTurnId: null,
          activeAt: null,
          lastRun: null,
          updatedAt: new Date(),
          version: thread.version + 1,
        })
        .where(eq(assistantThreadTable.id, thread.id));
      return {
        kind: "upgrade" as const,
        messages,
        turnId,
        threadId: thread.id,
        isFreeTrial: false,
      };
    }
    const day = new Date().toISOString().slice(0, 10);
    const [usage] = await tx
      .select()
      .from(assistantDailyUsageTable)
      .where(
        and(
          eq(assistantDailyUsageTable.userId, userId),
          eq(assistantDailyUsageTable.day, day),
        ),
      );
    if ((usage?.turns ?? 0) >= ASSISTANT_DAILY_LIMIT)
      throw new DomainError({
        code: "TOO_MANY_REQUESTS",
        message: "You have reached today's 60 replies. Come back tomorrow.",
      });
    await tx
      .insert(assistantDailyUsageTable)
      .values({ userId, day, turns: 1 })
      .onConflictDoUpdate({
        target: [assistantDailyUsageTable.userId, assistantDailyUsageTable.day],
        set: { turns: sql`${assistantDailyUsageTable.turns} + 1` },
      });
    const startedAt = new Date();
    const run: AssistantRun = {
      turnId,
      model: AI_MODELS.assistant,
      status: "running",
      startedAt: startedAt.toISOString(),
      steps: 0,
      toolCalls: 0,
    };
    if (!paid) {
      await tx
        .update(userTable)
        .set({ assistantFreeReplyUsedAt: startedAt })
        .where(eq(userTable.id, userId));
    }
    await tx
      .update(assistantThreadTable)
      .set({
        messages,
        title:
          thread.messages.length === 0
            ? (input.message?.text.slice(0, 80) ?? thread.title)
            : thread.title,
        activeTurnId: turnId,
        activeAt: startedAt,
        lastRun: run,
        updatedAt: new Date(),
        version: thread.version + 1,
      })
      .where(eq(assistantThreadTable.id, thread.id));
    return {
      kind: "model" as const,
      messages,
      turnId,
      threadId: thread.id,
      isFreeTrial: !paid,
      run,
    };
  });
}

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

export async function checkpointAssistantTurn(
  userId: string,
  threadId: string,
  turnId: string,
  messages: UIMessage[],
  run: AssistantRun,
) {
  // A checkpoint cannot finish a lease or overwrite a newer turn.
  await db
    .update(assistantThreadTable)
    .set({
      messages: replayableMessages(messages),
      lastRun: run,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(assistantThreadTable.id, threadId),
        eq(assistantThreadTable.userId, userId),
        eq(assistantThreadTable.activeTurnId, turnId),
      ),
    );
}

export async function finishAssistantTurn(
  userId: string,
  threadId: string,
  turnId: string,
  messages?: UIMessage[],
  failed = false,
  run?: AssistantRun,
) {
  await withAdvisoryLockTransaction(`assistant:${userId}`, async (tx) => {
    const [thread] = await tx
      .select()
      .from(assistantThreadTable)
      .where(
        and(
          eq(assistantThreadTable.id, threadId),
          eq(assistantThreadTable.userId, userId),
          eq(assistantThreadTable.activeTurnId, turnId),
        ),
      );
    if (!thread) return;
    const completedRun: AssistantRun | null =
      run ??
      (thread.lastRun
        ? {
            ...thread.lastRun,
            status: failed ? "failed" : "completed",
            finishedAt: new Date().toISOString(),
          }
        : null);
    const replayable = replayableMessages(messages ?? thread.messages);
    const lastQuestion = replayable.reduce(
      (last, message, index) => (message.role === "user" ? index : last),
      -1,
    );
    const hasReply = replayable
      .slice(lastQuestion + 1)
      .some(
        (message) =>
          message.role === "assistant" &&
          message.parts.some(
            (part) => part.type === "text" && part.text.trim(),
          ),
      );
    // Keep usage/status with the saved answer, without another run or event table.
    const last = replayable.at(-1);
    if (last?.role === "assistant" && completedRun)
      last.metadata = {
        ...(isRecord(last.metadata) ? last.metadata : {}),
        run: completedRun,
      };
    await tx
      .update(assistantThreadTable)
      .set({
        messages: replayable,
        activeTurnId: null,
        activeAt: null,
        lastRun: completedRun,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(assistantThreadTable.id, threadId),
          eq(assistantThreadTable.activeTurnId, turnId),
        ),
      );
    // A provider failure should not use someone's only complimentary reply.
    if (failed && !hasReply && thread.activeAt)
      await tx
        .update(userTable)
        .set({ assistantFreeReplyUsedAt: null })
        .where(
          and(
            eq(userTable.id, userId),
            eq(userTable.assistantFreeReplyUsedAt, thread.activeAt),
          ),
        );
  });
}
