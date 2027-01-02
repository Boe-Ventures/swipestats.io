import { adjacentPairs, getMedian } from "../meta-utils.service";
import {
  deriveKnownSenderMetrics,
  tinderUploaderResponseGapsSeconds,
  type KnownSenderMetrics,
} from "../profile/messages.service";
import type { MessageInsert } from "@/server/db/schema";

export type HingeMetricMessage = {
  id?: string | null;
  sentDate: Date;
  messageType: string;
  order?: number | null;
  sender?: MessageInsert["sender"];
};

export type HingeMatchConversationMetrics = {
  totalMessageCount: number;
  initialMessageAt: Date | null;
  lastMessageAt: Date | null;
  textCount: number;
  gifCount: number;
  gestureCount: number;
  otherMessageTypeCount: number;
  conversationDurationDays: number | null;
  longestGapHours: number | null;
} & KnownSenderMetrics;

export type HingeProfileConversationMetrics = {
  conversationCount: number;
  conversationsWithMessages: number;
  ghostedCount: number;
  averageResponseTimeSeconds: number | null;
  meanResponseTimeSeconds: number | null;
  medianConversationDurationDays: number | null;
  longestConversationDays: number | null;
  averageMessagesPerConversation: number | null;
  medianMessagesPerConversation: number | null;
};

function compareMessages(
  left: HingeMetricMessage,
  right: HingeMetricMessage,
): number {
  return (
    left.sentDate.getTime() - right.sentDate.getTime() ||
    (left.order ?? 0) - (right.order ?? 0) ||
    (left.id ?? "").localeCompare(right.id ?? "")
  );
}

function roundedMedian(values: number[]): number | null {
  return values.length > 0 ? Math.round(getMedian(values)) : null;
}

function getMessageGapSeconds(messages: HingeMetricMessage[]): number[] {
  const ordered = [...messages].sort(compareMessages);
  return adjacentPairs(ordered).map(([previous, message]) =>
    Math.floor(
      (message.sentDate.getTime() - previous.sentDate.getTime()) / 1000,
    ),
  );
}

/**
 * Derive the durable match fields from the persisted message facts.
 *
 * REVIEW(provider assumption): matches.json chat rows only contain the
 * uploader's own messages. Inter-message gaps are therefore cadence gaps, not
 * measured reply latency, and `lastMessageFrom` can only be USER when a chat
 * exists. These calculations intentionally mirror the repair SQL. CSV threads
 * mark every message sent or received, so they get both sides' stats.
 */
export function deriveHingeMatchConversationMetrics(
  messages: HingeMetricMessage[],
): HingeMatchConversationMetrics {
  const ordered = [...messages].sort(compareMessages);
  const first = ordered[0];
  const last = ordered.at(-1);
  const gapSeconds = getMessageGapSeconds(ordered);

  const textCount = ordered.filter(
    (message) => message.messageType === "TEXT",
  ).length;
  const gifCount = ordered.filter(
    (message) => message.messageType === "GIF",
  ).length;
  const gestureCount = ordered.filter(
    (message) => message.messageType === "GESTURE",
  ).length;

  return {
    totalMessageCount: ordered.length,
    initialMessageAt: first?.sentDate ?? null,
    lastMessageAt: last?.sentDate ?? null,
    textCount,
    gifCount,
    gestureCount,
    otherMessageTypeCount: ordered.length - textCount - gifCount - gestureCount,
    conversationDurationDays:
      first && last
        ? Math.floor(
            (last.sentDate.getTime() - first.sentDate.getTime()) / 86_400_000,
          )
        : null,
    longestGapHours:
      gapSeconds.length > 0
        ? Math.floor(Math.max(...gapSeconds) / 3_600)
        : null,
    ...(deriveKnownSenderMetrics(ordered) ?? {
      responseTimeMedianSeconds: null,
      messageImbalanceRatio: null,
      didMatchReply: null,
      lastMessageFrom: ordered.length > 0 ? "USER" : null,
      userMessageCount: null,
      matchMessageCount: null,
      matchResponseTimeMedianSeconds: null,
    }),
  };
}

/** Aggregate the same match derivation used at insert/update time. */
export function deriveHingeProfileConversationMetrics(
  allMatches: { messages: HingeMetricMessage[] }[],
): HingeProfileConversationMetrics {
  // Profile stats stay on the uploader's side, like Tinder, so CSV profiles
  // with received messages stay comparable with matches.json ones.
  const matches = allMatches.map((match) => ({
    messages: match.messages.filter((message) => message.sender !== "match"),
  }));
  const matchMetrics = matches.map((match) =>
    deriveHingeMatchConversationMetrics(match.messages),
  );
  const withMessages = matchMetrics.filter(
    (metrics) => metrics.totalMessageCount > 0,
  );
  const responseMedians = allMatches.flatMap(({ messages }) => {
    const median =
      deriveKnownSenderMetrics(messages)?.responseTimeMedianSeconds;
    return median == null ? [] : [median];
  });
  const durations = withMessages.flatMap((metrics) =>
    metrics.conversationDurationDays === null
      ? []
      : [metrics.conversationDurationDays],
  );
  const messageCounts = withMessages.map(
    (metrics) => metrics.totalMessageCount,
  );
  const pooledReplyGaps = allMatches.flatMap(({ messages }) =>
    tinderUploaderResponseGapsSeconds(messages),
  );

  return {
    conversationCount: matchMetrics.length,
    conversationsWithMessages: withMessages.length,
    ghostedCount: matchMetrics.length - withMessages.length,
    averageResponseTimeSeconds: roundedMedian(responseMedians),
    meanResponseTimeSeconds:
      pooledReplyGaps.length > 0
        ? Math.round(
            pooledReplyGaps.reduce((total, value) => total + value, 0) /
              pooledReplyGaps.length,
          )
        : null,
    medianConversationDurationDays: roundedMedian(durations),
    longestConversationDays:
      durations.length > 0 ? Math.max(...durations) : null,
    averageMessagesPerConversation:
      messageCounts.length > 0
        ? messageCounts.reduce((total, value) => total + value, 0) /
          messageCounts.length
        : null,
    medianMessagesPerConversation: roundedMedian(messageCounts),
  };
}

/** PostgreSQL-compatible inclusive UTC calendar-day span. */
export function getInclusiveUtcCalendarDays(from: Date, to: Date): number {
  const fromUtc = Date.UTC(
    from.getUTCFullYear(),
    from.getUTCMonth(),
    from.getUTCDate(),
  );
  const toUtc = Date.UTC(
    to.getUTCFullYear(),
    to.getUTCMonth(),
    to.getUTCDate(),
  );

  return Math.max(1, Math.floor((toUtc - fromUtc) / 86_400_000) + 1);
}
