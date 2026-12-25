import { and, eq, gte, sql } from "drizzle-orm";
import {
  aiLimitMessage,
  AI_USES_PER_MONTH,
  type AiUsage,
} from "@/lib/ai/usage";
import {
  db,
  withAdvisoryLockTransaction,
  type TransactionClient,
} from "@/server/db";
import { assistantDailyUsageTable, type User } from "@/server/db/schema";
import { DomainError } from "@/server/domains/error";

/** Chat turns and roasts share this lock, so they cannot overspend together. */
export const aiUseLock = (userId: string) => `assistant:${userId}`;

const isoDay = (date: Date) => date.toISOString().slice(0, 10);

/** What a paid account has left this calendar month. */
export async function getAiUsage(
  client: Pick<TransactionClient, "select">,
  user: Pick<User, "id" | "isLifetime">,
  now = new Date(),
): Promise<AiUsage> {
  const [year, month] = [now.getUTCFullYear(), now.getUTCMonth()];
  const [row] = await client
    .select({
      used: sql<number>`coalesce(sum(${assistantDailyUsageTable.turns}), 0)`.mapWith(
        Number,
      ),
    })
    .from(assistantDailyUsageTable)
    .where(
      and(
        eq(assistantDailyUsageTable.userId, user.id),
        gte(
          assistantDailyUsageTable.day,
          isoDay(new Date(Date.UTC(year, month, 1))),
        ),
      ),
    );
  const limit = AI_USES_PER_MONTH[user.isLifetime ? "lifetime" : "monthly"];
  return {
    limit,
    left: Math.max(0, limit - (row?.used ?? 0)),
    resetsAt: new Date(Date.UTC(year, month + 1, 1)).toISOString(),
  };
}

export async function assertAiUseLeft(
  tx: TransactionClient,
  user: Pick<User, "id" | "isLifetime">,
) {
  const usage = await getAiUsage(tx, user);
  if (usage.left === 0)
    throw new DomainError({
      code: "TOO_MANY_REQUESTS",
      message: aiLimitMessage(usage),
    });
}

export async function recordAiUse(
  tx: TransactionClient,
  userId: string,
  at: Date,
) {
  await tx
    .insert(assistantDailyUsageTable)
    .values({ userId, day: isoDay(at), turns: 1 })
    .onConflictDoUpdate({
      target: [assistantDailyUsageTable.userId, assistantDailyUsageTable.day],
      set: { turns: sql`${assistantDailyUsageTable.turns} + 1` },
    });
}

/** Give a use back when the model produced nothing. */
export async function refundAiUse(
  client: Pick<TransactionClient, "update"> | Pick<typeof db, "update">,
  userId: string,
  at: Date,
) {
  await client
    .update(assistantDailyUsageTable)
    .set({ turns: sql`greatest(${assistantDailyUsageTable.turns} - 1, 0)` })
    .where(
      and(
        eq(assistantDailyUsageTable.userId, userId),
        eq(assistantDailyUsageTable.day, isoDay(at)),
      ),
    );
}

/** Run one roast as one AI use. Wrap only the model call, not cached reads. */
export async function withAiUse<T>(
  user: Pick<User, "id" | "isLifetime">,
  run: () => Promise<T>,
): Promise<T> {
  const at = new Date();
  await withAdvisoryLockTransaction(aiUseLock(user.id), async (tx) => {
    await assertAiUseLeft(tx, user);
    await recordAiUse(tx, user.id, at);
  });
  try {
    return await run();
  } catch (error) {
    await refundAiUse(db, user.id, at);
    throw error;
  }
}
