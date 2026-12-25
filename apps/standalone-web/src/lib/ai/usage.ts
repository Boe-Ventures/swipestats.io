/**
 * How many AI uses each paid plan gets per calendar month (UTC). A chat reply
 * or a roast is one use. Change the allowance here and nowhere else.
 */
export const AI_USES_PER_MONTH = { monthly: 100, lifetime: 30 } as const;

export type AiUsage = { limit: number; left: number; resetsAt: string };

/** "January 1": the reset is at midnight UTC, so format it in UTC. */
export function aiResetDay(resetsAt: string) {
  return new Date(resetsAt).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function aiLimitMessage({ limit, resetsAt }: AiUsage) {
  return `You have used all ${limit} AI uses this month. They reset on ${aiResetDay(resetsAt)}.`;
}
