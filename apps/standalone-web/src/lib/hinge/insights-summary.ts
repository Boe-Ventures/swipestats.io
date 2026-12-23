import type { HingeDailyUsage } from "./daily-usage";

export type HingeUsageSummary = {
  likes: number;
  roses: number;
  skips: number;
  matches: number;
  conversations: number;
  /** Conversations in counted matches, the base for match to conversation. */
  matchedConversations: number;
  messagesSent: number;
  messagesReceived: number;
  activeDays: number;
  /** False when every day came from a CSV, which has no match data. */
  matchesRecorded: boolean;
  /** Likes from exports that record matches (JSON), the match-rate base. */
  matchableLikes: number;
  likedMatches: number;
  /** Matches your likes started, over those likes; null when unknowable. */
  matchRate: number | null;
  firstDay: string | null;
  lastDay: string | null;
};

/** Totals for the headline, stat cells and funnel, from the daily series. */
export function summarizeHingeUsage(
  usage: HingeDailyUsage[],
): HingeUsageSummary {
  const total = {
    likes: 0,
    roses: 0,
    skips: 0,
    matches: 0,
    conversations: 0,
    matchedConversations: 0,
    messagesSent: 0,
    messagesReceived: 0,
    matchableLikes: 0,
    likedMatches: 0,
  };
  for (const day of usage) {
    total.likes += day.swipeLikes;
    total.roses += day.roses;
    total.skips += day.swipePasses;
    total.matches += day.matches;
    total.conversations += day.conversations;
    total.messagesSent += day.messagesSent;
    total.messagesReceived += day.messagesReceived;
    if (day.source === "json") {
      total.matchableLikes += day.swipeLikes;
      total.matchedConversations += day.conversations;
    }
    total.likedMatches += day.likedMatches;
  }
  return {
    ...total,
    activeDays: usage.length,
    matchesRecorded: usage.some((day) => day.source === "json"),
    matchRate:
      total.matchableLikes > 0
        ? total.likedMatches / total.matchableLikes
        : null,
    firstDay: usage[0]?.dateStampRaw ?? null,
    lastDay: usage.at(-1)?.dateStampRaw ?? null,
  };
}

export function formatPercent(value: number | null, digits = 1): string {
  return value === null ? "N/A" : `${(value * 100).toFixed(digits)}%`;
}
