/**
 * What we spend on AI for each paid plan per calendar month (UTC), in millionths
 * of a dollar: about $6 for monthly plans and $2 for lifetime. Change the
 * allowance here and nowhere else. People only ever see a percentage.
 */
export const AI_BUDGET_MICROS = {
  monthly: 6_000_000,
  lifetime: 2_000_000,
} as const;

/** What a call was for, saved with its cost. */
export type AiFeature =
  | "chat"
  | "stats_roast"
  | "profile_roast"
  | "photo_roast"
  | "dating_life_roast"
  | "photo_analysis"
  | "compose_profile"
  | "prompt_suggestions"
  | "real_conversations";

export type AiUsage = { percentLeft: number; resetsAt: string };

/** Rounds up, so 0 always means used up. */
export function aiPercentLeft(spentMicros: number, budgetMicros: number) {
  const left = Math.max(0, budgetMicros - spentMicros);
  return Math.ceil((left * 100) / budgetMicros);
}

/** "January 1": the reset is at midnight UTC, so format it in UTC. */
export function aiResetDay(resetsAt: string) {
  return new Date(resetsAt).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function aiLimitMessage({ resetsAt }: Pick<AiUsage, "resetsAt">) {
  return `You have used all of this month's AI. It resets on ${aiResetDay(resetsAt)}.`;
}
