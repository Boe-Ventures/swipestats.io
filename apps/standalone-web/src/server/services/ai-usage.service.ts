import { and, eq, gte, sql } from "drizzle-orm";
import type { LanguageModelUsage } from "ai";
import type { OnAiUsage } from "@/lib/ai/generate-structured";
import type { AiModelId } from "@/lib/ai/models";
import { aiCostMicros } from "@/lib/ai/prices";
import {
  AI_BUDGET_MICROS,
  aiLimitMessage,
  aiPercentLeft,
  type AiFeature,
  type AiUsage,
} from "@/lib/ai/usage";
import { db, type TransactionClient } from "@/server/db";
import { aiUsageTable, type User } from "@/server/db/schema";
import { DomainError } from "@/server/domains/error";

type Payer = Pick<User, "id" | "isLifetime">;
type Reader = Pick<TransactionClient, "select">;

/** What a paid account has left this calendar month. */
export async function getAiUsage(
  client: Reader,
  user: Payer,
  now = new Date(),
): Promise<AiUsage> {
  const [year, month] = [now.getUTCFullYear(), now.getUTCMonth()];
  const [row] = await client
    .select({
      spent: sql<number>`coalesce(sum(${aiUsageTable.costMicros}), 0)`.mapWith(
        Number,
      ),
    })
    .from(aiUsageTable)
    .where(
      and(
        eq(aiUsageTable.userId, user.id),
        gte(aiUsageTable.createdAt, new Date(Date.UTC(year, month, 1))),
      ),
    );
  return {
    percentLeft: aiPercentLeft(
      row?.spent ?? 0,
      AI_BUDGET_MICROS[user.isLifetime ? "lifetime" : "monthly"],
    ),
    resetsAt: new Date(Date.UTC(year, month + 1, 1)).toISOString(),
  };
}

/**
 * Refuse a new call once the month's budget is spent. The cost is only known
 * afterwards, so the last call can go slightly over. That is fine.
 */
export async function assertAiBudgetLeft(client: Reader, user: Payer) {
  const usage = await getAiUsage(client, user);
  if (usage.percentLeft === 0)
    throw new DomainError({
      code: "TOO_MANY_REQUESTS",
      message: aiLimitMessage(usage),
    });
}

/** Save one model call. A failed save is logged and never breaks the reply. */
export async function recordAiUsage(
  userId: string,
  feature: AiFeature,
  model: AiModelId,
  usage: LanguageModelUsage,
) {
  try {
    await db.insert(aiUsageTable).values({
      userId,
      feature,
      model,
      inputTokens: usage.inputTokens ?? 0,
      outputTokens: usage.outputTokens ?? 0,
      cacheReadTokens: usage.inputTokenDetails.cacheReadTokens ?? 0,
      cacheWriteTokens: usage.inputTokenDetails.cacheWriteTokens ?? 0,
      costMicros: aiCostMicros(model, usage),
    });
  } catch (error) {
    console.error("[ai-usage] could not save usage", { feature, model, error });
  }
}

/**
 * Check the budget, then run a feature that reports its usage. Wrap only the
 * model call, not cached reads.
 */
export async function withAiBudget<T>(
  user: Payer,
  feature: AiFeature,
  run: (onUsage: OnAiUsage) => Promise<T>,
): Promise<T> {
  await assertAiBudgetLeft(db, user);
  return run((model, usage) => recordAiUsage(user.id, feature, model, usage));
}
