import { formatDistance } from "date-fns";
import he from "he";
import { nanoid } from "nanoid";
import { z } from "zod";

import type { TinderJsonMatch } from "@/lib/interfaces/TinderDataJSON";
import {
  tinderMessageReactionSchema,
  type TinderMessageReaction,
} from "@/lib/interfaces/TinderDataJSON.schema";
import type {
  MatchInsert,
  MessageInsert,
  MessageType,
} from "@/server/db/schema";
import { adjacentPairs, getMedian } from "../meta-utils.service";

/**
 * Determines message type from Tinder JSON message
 */
function getMessageType(msg: TinderJsonMatch["messages"][number]): MessageType {
  if (!msg.type) return "TEXT";
  switch (msg.type) {
    case "gif":
      return "GIF";
    case "gesture":
      return "GESTURE";
    case "contact_card":
      return "CONTACT_CARD";
    case "activity":
      return "ACTIVITY";
    case "1":
      return "TEXT"; // Number type actually represents text
    case 1:
      return "TEXT";
    case "vibes":
      return "OTHER";
    default:
      return "OTHER";
  }
}

type SenderMetricMessage = Pick<MessageInsert, "sentDate"> &
  Partial<Pick<MessageInsert, "sender">>;
type TinderMetricMessage = Pick<MessageInsert, "messageType"> &
  SenderMetricMessage;

export type TinderMatchDerivedMetrics = Pick<
  MatchInsert,
  | "totalMessageCount"
  | "initialMessageAt"
  | "lastMessageAt"
  | "textCount"
  | "gifCount"
  | "gestureCount"
  | "otherMessageTypeCount"
  | "responseTimeMedianSeconds"
  | "conversationDurationDays"
  | "messageImbalanceRatio"
  | "longestGapHours"
  | "didMatchReply"
  | "lastMessageFrom"
  | "userMessageCount"
  | "matchMessageCount"
  | "matchResponseTimeMedianSeconds"
>;

function sortBySentDate<T extends Pick<MessageInsert, "sentDate">>(
  input: readonly T[],
): T[] {
  return [...input].sort((a, b) => a.sentDate.getTime() - b.sentDate.getTime());
}

/** Validated blob reactions for storage; null when there are none. */
export function storedTinderReactions(
  reactions: unknown,
): TinderMessageReaction[] | null {
  const parsed = z.array(tinderMessageReactionSchema).safeParse(reactions);
  return parsed.success && parsed.data.length > 0 ? parsed.data : null;
}

/** True when every stored row has a sender, including historical estimates. */
export function hasKnownTinderSenders(
  messages: readonly Partial<Pick<MessageInsert, "sender">>[],
): boolean {
  return (
    messages.length > 0 &&
    messages.every((m) => m.sender === "user" || m.sender === "match")
  );
}

/**
 * Messages the uploader wrote. Rows with an unknown sender are counted as the
 * uploader's, which is what every Tinder export held before late 2026.
 */
export function tinderUploaderMessages<
  T extends Partial<Pick<MessageInsert, "sender">>,
>(messages: readonly T[]): T[] {
  return messages.filter((m) => m.sender !== "match");
}

/**
 * Seconds a side took to answer the other side: the gap before each message
 * that follows a message from the other person.
 */
function replyGapsSeconds(
  ordered: readonly SenderMetricMessage[],
  responder: "user" | "match",
): number[] {
  return adjacentPairs(ordered)
    .filter(
      ([previous, message]) =>
        message.sender === responder && previous.sender !== responder,
    )
    .map(([previous, message]) =>
      Math.floor(
        (message.sentDate.getTime() - previous.sentDate.getTime()) / 1000,
      ),
    );
}

/**
 * The uploader's response gaps. With known senders these are reply times to
 * the match. Without them they are gaps between the uploader's own messages,
 * the legacy cadence measure, which is not reply latency.
 */
export function tinderUploaderResponseGapsSeconds(
  input: readonly TinderMetricMessage[],
): number[] {
  const ordered = sortBySentDate(input);
  if (hasKnownTinderSenders(ordered)) return replyGapsSeconds(ordered, "user");
  return adjacentPairs(ordered).map(([previous, message]) =>
    Math.floor(
      (message.sentDate.getTime() - previous.sentDate.getTime()) / 1000,
    ),
  );
}

function medianSecondsOrNull(values: number[]): number | null {
  return values.length > 0 ? Math.round(getMedian(values)) : null;
}

/** Compute Tinder match metrics from validated, chronologically sortable rows. */
export function computeTinderMatchDerivedMetrics(
  input: TinderMetricMessage[],
  exportHasReplies = false,
): TinderMatchDerivedMetrics {
  const messages = sortBySentDate(input);
  const totalMessageCount = messages.length;
  const firstMessageSentAt = messages[0]?.sentDate;
  const lastMessageSentAt = messages.at(-1)?.sentDate;

  const messageCounts = messages.reduce(
    (acc, message) => {
      acc[message.messageType] = (acc[message.messageType] ?? 0) + 1;
      return acc;
    },
    {} as Partial<Record<MessageType, number>>,
  );

  const gapsSeconds = adjacentPairs(messages).map(([previous, message]) =>
    Math.floor(
      (message.sentDate.getTime() - previous.sentDate.getTime()) / 1000,
    ),
  );
  const conversationDurationDays =
    firstMessageSentAt && lastMessageSentAt
      ? Math.floor(
          (lastMessageSentAt.getTime() - firstMessageSentAt.getTime()) /
            (1000 * 60 * 60 * 24),
        )
      : null;

  const shared = {
    totalMessageCount,
    initialMessageAt: firstMessageSentAt,
    lastMessageAt: lastMessageSentAt,
    textCount: messageCounts.TEXT ?? 0,
    gifCount: messageCounts.GIF ?? 0,
    gestureCount: messageCounts.GESTURE ?? 0,
    otherMessageTypeCount:
      (messageCounts.CONTACT_CARD ?? 0) +
      (messageCounts.ACTIVITY ?? 0) +
      (messageCounts.OTHER ?? 0),
    conversationDurationDays,
    longestGapHours:
      gapsSeconds.length > 0
        ? Math.floor(Math.max(...gapsSeconds) / 3600)
        : null,
  };

  if (!hasKnownTinderSenders(messages)) {
    // REVIEW(provider assumption): rows without a sender come from exports
    // that held only the uploader's messages, or from blobs that dropped the
    // author. Treat them as the uploader's: "response time" is then the gap
    // between the uploader's own messages, and reply behavior is unknown.
    return {
      ...shared,
      responseTimeMedianSeconds: medianSecondsOrNull(gapsSeconds),
      messageImbalanceRatio: null,
      didMatchReply: null,
      lastMessageFrom: totalMessageCount > 0 ? "USER" : null,
      userMessageCount: null,
      matchMessageCount: null,
      matchResponseTimeMedianSeconds: null,
    };
  }

  const metrics = knownSenderMetrics(messages);
  // Older Tinder files omit incoming messages. We know who sent each
  // exported message, but cannot conclude that every opener went unanswered.
  if (!exportHasReplies && metrics.matchMessageCount === 0) {
    return {
      ...shared,
      ...metrics,
      matchMessageCount: null,
      didMatchReply: null,
      messageImbalanceRatio: null,
    };
  }
  return { ...shared, ...metrics };
}

export type KnownSenderMetrics = Pick<
  TinderMatchDerivedMetrics,
  | "responseTimeMedianSeconds"
  | "messageImbalanceRatio"
  | "didMatchReply"
  | "lastMessageFrom"
  | "userMessageCount"
  | "matchMessageCount"
  | "matchResponseTimeMedianSeconds"
>;

/**
 * Direction stats for a conversation whose every message has a known sender
 * (Tinder and Hinge share them). Null when any sender is unknown.
 */
export function deriveKnownSenderMetrics(
  input: readonly SenderMetricMessage[],
): KnownSenderMetrics | null {
  const messages = sortBySentDate(input);
  return hasKnownTinderSenders(messages) ? knownSenderMetrics(messages) : null;
}

function knownSenderMetrics(
  messages: readonly SenderMetricMessage[],
): KnownSenderMetrics {
  const totalMessageCount = messages.length;
  const userMessageCount = messages.filter((m) => m.sender === "user").length;
  const matchMessageCount = totalMessageCount - userMessageCount;
  const firstUserIndex = messages.findIndex((m) => m.sender === "user");
  return {
    responseTimeMedianSeconds: medianSecondsOrNull(
      replyGapsSeconds(messages, "user"),
    ),
    messageImbalanceRatio: userMessageCount / totalMessageCount,
    // Whether the match answered the uploader. Null when the uploader never
    // wrote, since there was nothing to answer.
    didMatchReply:
      firstUserIndex === -1
        ? null
        : messages.slice(firstUserIndex + 1).some((m) => m.sender === "match"),
    lastMessageFrom: messages.at(-1)?.sender === "match" ? "MATCH" : "USER",
    userMessageCount,
    matchMessageCount,
    matchResponseTimeMedianSeconds: medianSecondsOrNull(
      replyGapsSeconds(messages, "match"),
    ),
  };
}

function parseMessageTimestamp(sentDate: string): number {
  const timestamp = Date.parse(sentDate);
  if (!Number.isFinite(timestamp)) {
    throw new Error(`Invalid Tinder message sent_date: ${sentDate}`);
  }
  return timestamp;
}

/** Transforms Tinder matches and both sides' messages into database rows. */
export function createMessagesAndMatches(
  tjms: TinderJsonMatch[],
  tinderProfileId: string,
): {
  matchesInput: MatchInsert[];
  messagesInput: MessageInsert[];
} {
  console.log(`   💬 Processing ${tjms.length} raw matches from JSON...`);
  const sortedMatches = [...tjms].reverse().map((match) => ({
    ...match,
    messages: [...match.messages].sort(
      (a, b) =>
        parseMessageTimestamp(a.sent_date) - parseMessageTimestamp(b.sent_date),
    ),
  }));

  const matchesInput: MatchInsert[] = [];
  const messagesInput: MessageInsert[] = [];

  const exportHasReplies = sortedMatches.some((chat) =>
    chat.messages.some((message) => message.sender === "match"),
  );
  sortedMatches.forEach((tjm, matchIndex) => {
    const matchId = nanoid();
    const matchMessages = tjm.messages.map((message, messageIndex) => {
      const timestampOfCurrentMessage = parseMessageTimestamp(
        message.sent_date,
      );
      const previousMessage = tjm.messages[messageIndex - 1];
      const timestampOfPreviousMessage = previousMessage
        ? parseMessageTimestamp(previousMessage.sent_date)
        : undefined;
      const content = message.message ? he.decode(message.message) : "";

      return {
        id: nanoid(),
        messageType: getMessageType(message),
        sender: message.sender ?? "unknown",
        senderSource: message.sender ? "export" : null,
        reactions: storedTinderReactions(message.reactions),
        gifDescription: message.gif_description ?? null,
        to: message.to,
        sentDate: new Date(timestampOfCurrentMessage),
        sentDateRaw: message.sent_date,
        content,
        charCount: content.length,
        contentRaw: message.message ?? "",
        type: message.type === undefined ? undefined : String(message.type),
        gifUrl: message.fixed_height ?? null,
        matchId,
        tinderProfileId,
        hingeProfileId: null,
        order: messageIndex,
        timeSinceLastMessage:
          timestampOfPreviousMessage === undefined
            ? 0
            : Math.floor(
                (timestampOfCurrentMessage - timestampOfPreviousMessage) / 1000,
              ),
        timeSinceLastMessageRelative:
          timestampOfPreviousMessage === undefined
            ? null
            : formatDistance(
                timestampOfPreviousMessage,
                timestampOfCurrentMessage,
              ),
        language: null,
        emotionScore: null,
        contentSanitized: null,
      } satisfies MessageInsert;
    });

    const metrics = computeTinderMatchDerivedMetrics(
      matchMessages,
      exportHasReplies,
    );
    matchesInput.push({
      id: matchId,
      tinderMatchId: tjm.match_id,
      tinderProfileId,
      order: matchIndex,
      ...metrics,
      primaryLanguage: null,
      languages: [],
      engagementScore: null,
      outcome: null,
      weMet: null,
      like: null,
      match: null,
      likedAt: null,
      matchedAt: null,
      hingeProfileId: null,
    });
    messagesInput.push(...matchMessages);
  });

  // Calculate statistics
  const matchesWithMessages = matchesInput.filter(
    (m) => m.totalMessageCount > 0,
  ).length;
  const matchesWithoutMessages = matchesInput.length - matchesWithMessages;
  const totalMessages = messagesInput.length;
  const avgMessagesPerMatch =
    matchesWithMessages > 0
      ? (totalMessages / matchesWithMessages).toFixed(1)
      : "0";

  console.log(`   💬 Match breakdown:`);
  console.log(
    `      - ${matchesWithMessages} matches with messages (avg ${avgMessagesPerMatch} msgs/match)`,
  );
  console.log(`      - ${matchesWithoutMessages} matches with no messages`);

  return {
    matchesInput,
    messagesInput,
  };
}
