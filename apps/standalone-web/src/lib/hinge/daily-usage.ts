import type { Match } from "@/server/db/schema";
import type { HingeInsightsInteraction } from "@/lib/types/hinge-profile";
import { classifyPersistedHingeMatchOrigins } from "@/lib/utils/hingeLifecycleStats";
import type { HingeCsvActivity } from "./csv-activity";

/**
 * One Hinge day in the same shape as `tinder_usage`, so both providers share
 * one activity chart and one aggregator. Likes include roses; passes are CSV
 * skips (JSON exports have none); an active day counts as one app open.
 * Matches are JSON only: CSV has no match event, so its conversations count
 * as conversations and never as matches (docs/ops/hinge-csv-exports.md).
 */
export type HingeDailyUsage = {
  dateStamp: Date;
  dateStampRaw: string;
  matches: number;
  swipeLikes: number;
  swipePasses: number;
  swipesCombined: number;
  appOpens: number;
  messagesSent: number;
  messagesReceived: number;
  roses: number;
  conversations: number;
  /** Matches on this day that a sent like of yours is known to have started. */
  likedMatches: number;
  source: "json" | "csv";
};

export type HingeJsonMatchInput = Pick<
  Match,
  "id" | "matchedAt" | "likedAt"
> & {
  messages: { sentDate: Date }[];
};

export type HingeJsonInteractionInput = HingeInsightsInteraction;

export type HingeInsightsSeries = {
  usage: HingeDailyUsage[];
  /** Epoch seconds of each counted like, for a local-time heatmap. */
  likeTimes: number[];
  /** Your messages in each counted conversation. */
  conversationLengths: number[];
  /** Who liked first, one per counted match; sums to the match total. */
  origins: { yourLike: number; theirLike: number; notRecorded: number };
  /** First day with a received message, or null when none was exported. */
  messagesReceivedFrom: string | null;
};

const dayKey = (date: Date) => date.toISOString().slice(0, 10);

function emptyDay(date: string, source: HingeDailyUsage["source"]) {
  return {
    dateStamp: new Date(`${date}T00:00:00Z`),
    dateStampRaw: date,
    matches: 0,
    swipeLikes: 0,
    swipePasses: 0,
    swipesCombined: 0,
    appOpens: 1,
    messagesSent: 0,
    messagesReceived: 0,
    roses: 0,
    conversations: 0,
    likedMatches: 0,
    source,
  } satisfies HingeDailyUsage;
}

/**
 * Merge JSON and CSV Hinge history into one daily series without summing the
 * two formats: every day from the first to the last CSV event comes from CSV,
 * and JSON fills only the days outside that window.
 */
export function buildHingeInsightsSeries({
  matches,
  interactions,
  csvActivity,
}: {
  matches: HingeJsonMatchInput[];
  interactions: HingeJsonInteractionInput[];
  csvActivity: HingeCsvActivity | null;
}): HingeInsightsSeries {
  const days = new Map<string, HingeDailyUsage>();
  const likeTimes: number[] = [];
  const conversationLengths: number[] = [];
  const origins = { yourLike: 0, theirLike: 0, notRecorded: 0 };
  let messagesReceivedFrom: string | null = null;

  const csvEvents = csvActivity?.events ?? [];
  const csvKeys = csvEvents.map((event) => dayKey(new Date(event.timestamp)));
  const csvFirst = csvKeys.reduce<string | null>(
    (min, key) => (min === null || key < min ? key : min),
    null,
  );
  const csvLast = csvKeys.reduce<string | null>(
    (max, key) => (max === null || key > max ? key : max),
    null,
  );
  const coveredByCsv = (key: string) =>
    csvFirst !== null && csvLast !== null && key >= csvFirst && key <= csvLast;

  const day = (key: string, source: HingeDailyUsage["source"]) => {
    const existing = days.get(key);
    if (existing) return existing;
    const created = emptyDay(key, source);
    days.set(key, created);
    return created;
  };

  // CSV: no match event exists, so a conversation's first message marks it.
  const conversationStart = new Map<string, string>();
  const conversationSent = new Map<string, number>();
  csvEvents.forEach((event, index) => {
    const key = csvKeys[index] ?? dayKey(new Date(event.timestamp));
    const bucket = day(key, "csv");
    switch (event.kind) {
      case "LIKE":
        bucket.swipeLikes++;
        likeTimes.push(Math.floor(Date.parse(event.timestamp) / 1000));
        break;
      case "ROSE":
        bucket.swipeLikes++;
        bucket.roses++;
        likeTimes.push(Math.floor(Date.parse(event.timestamp) / 1000));
        break;
      case "SKIP":
        bucket.swipePasses++;
        break;
      case "MESSAGE_SENT":
      case "VOICE_NOTE_SENT":
        bucket.messagesSent++;
        break;
      case "MESSAGE_RECEIVED":
      case "VOICE_NOTE_RECEIVED":
        bucket.messagesReceived++;
        if (messagesReceivedFrom === null || key < messagesReceivedFrom)
          messagesReceivedFrom = key;
        break;
      case "BLOCK":
        break;
    }
    if (event.conversationId) {
      const start = conversationStart.get(event.conversationId);
      if (start === undefined || key < start)
        conversationStart.set(event.conversationId, key);
      if (event.kind === "MESSAGE_SENT" || event.kind === "VOICE_NOTE_SENT")
        conversationSent.set(
          event.conversationId,
          (conversationSent.get(event.conversationId) ?? 0) + 1,
        );
    }
  });
  for (const [conversationId, key] of conversationStart) {
    const bucket = day(key, "csv");
    bucket.conversations++;
    conversationLengths.push(conversationSent.get(conversationId) ?? 0);
  }

  // JSON: only days the CSV window does not cover.
  for (const interaction of interactions) {
    const key = dayKey(interaction.timestamp);
    if (coveredByCsv(key)) continue;
    const bucket = day(key, "json");
    if (interaction.type === "LIKE_SENT") {
      bucket.swipeLikes++;
      likeTimes.push(Math.floor(interaction.timestamp.getTime() / 1000));
    }
  }
  // Missing legacy evidence stays unknown rather than becoming their like.
  const matchOrigins = classifyPersistedHingeMatchOrigins(
    interactions,
    matches,
  );
  for (const match of matches) {
    for (const message of match.messages) {
      const key = dayKey(message.sentDate);
      if (!coveredByCsv(key)) day(key, "json").messagesSent++;
    }
    if (!match.matchedAt) continue;
    const key = dayKey(match.matchedAt);
    if (coveredByCsv(key)) continue;
    const bucket = day(key, "json");
    bucket.matches++;
    const origin = matchOrigins.get(match.id);
    if (origin === "OUTBOUND_LIKE") {
      origins.yourLike++;
      bucket.likedMatches++;
    } else if (origin === "INBOUND_LIKE") origins.theirLike++;
    else origins.notRecorded++;
    if (match.messages.length > 0) {
      bucket.conversations++;
      conversationLengths.push(match.messages.length);
    }
  }

  const usage = [...days.values()]
    .map((entry) => ({
      ...entry,
      swipesCombined: entry.swipeLikes + entry.swipePasses,
    }))
    .sort((a, b) => a.dateStampRaw.localeCompare(b.dateStampRaw));

  return {
    usage,
    likeTimes,
    conversationLengths,
    origins,
    messagesReceivedFrom,
  };
}
