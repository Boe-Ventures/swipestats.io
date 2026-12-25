import type { ProfileMeta } from "@/server/db/schema";
import { AI_MODELS } from "@/lib/ai/models";
import {
  generateStructured,
  type OnAiUsage,
} from "@/lib/ai/generate-structured";
import {
  statsRoastSchema,
  type StatsRoastResult,
} from "@/lib/ai/roast-schemas";
import { TONE_PERSONA, type RoastTone } from "./roast-tone";
import { getProviderMeta } from "./providers";

/** Sonnet writes sharper comedy and reasons about percentiles better than Haiku. */
export const STATS_ROAST_MODEL = AI_MODELS.sonnet;

/** The stats-roast output shape (single source of truth: `roast-schemas.ts`). */
export type RoastOutput = StatsRoastResult;

/**
 * One metric's standing vs the user's cohort. The roast uses these so it knows
 * what's actually good vs bad - otherwise it dunks on elite numbers as if they
 * were failures (e.g. a top-10% match yield read as "a coin flip").
 */
export interface RoastBenchmark {
  /** Human metric name, e.g. "Match yield". */
  label: string;
  /** Formatted value as shown to the user, e.g. "19.9%". */
  valueLabel: string;
  /** Where they land vs cohort, e.g. "top 10%" / "above the median" / "bottom 25%". */
  bucket: string;
  /** Who the cohort is, e.g. "men on Tinder". */
  cohortLabel: string;
}

export interface RoastInput {
  onUsage: OnAiUsage;
  profileMeta: ProfileMeta;
  tone: RoastTone;
  gender?: string;
  dataProvider?: string;
  /** Cohort percentile context - when present, the roast is benchmark-aware. */
  benchmarks?: RoastBenchmark[];
  /** Both sides of the conversations, when the export carried them. */
  conversationSides?: RoastConversationSides | null;
}

/** Aggregates over conversations whose every message has a known sender. */
export interface RoastConversationSides {
  conversations: number;
  /** Conversations where the uploader wrote and the match answered. */
  matchReplied: number;
  /** Conversations where the uploader wrote at least once. */
  uploaderWrote: number;
  /** Conversations where the match sent the last message. */
  matchSentLast: number;
  uploaderMessages: number;
  matchMessages: number;
  /** Median of per-conversation median reply times, in seconds. */
  uploaderReplySecondsMedian: number | null;
  matchReplySecondsMedian: number | null;
}

function formatDuration(seconds: number | null): string {
  if (seconds === null) return "N/A";
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  if (seconds < 86_400) return `${(seconds / 3600).toFixed(1)} h`;
  return `${(seconds / 86_400).toFixed(1)} days`;
}

/** Prompt lines describing both sides, or none when senders are unknown. */
export function conversationSidesPromptLines(
  sides: RoastConversationSides | null | undefined,
): string {
  if (!sides || sides.conversations === 0) return "";
  const replyRate =
    sides.uploaderWrote > 0
      ? ((sides.matchReplied / sides.uploaderWrote) * 100).toFixed(0)
      : "N/A";
  return `
Both sides of their chats (${sides.conversations} conversations where the export held the match's messages too):
- Messages they wrote vs received in those chats: ${sides.uploaderMessages.toLocaleString()} vs ${sides.matchMessages.toLocaleString()}
- Matches who answered them: ${sides.matchReplied} of ${sides.uploaderWrote} they messaged (${replyRate}%)
- Chats where the match had the last word: ${sides.matchSentLast}
- Their typical reply time: ${formatDuration(sides.uploaderReplySecondsMedian)}; their matches' typical reply time: ${formatDuration(sides.matchReplySecondsMedian)}`;
}

/** Fact-backed distribution subset used by stats-roast prompts. */
export interface RoastBenchmarkDistribution {
  matchRateP10: number | null;
  matchRateP25: number | null;
  matchRateP50: number | null;
  matchRateP75: number | null;
  matchRateP90: number | null;
  likeRateP10: number | null;
  likeRateP25: number | null;
  likeRateP50: number | null;
  likeRateP75: number | null;
  likeRateP90: number | null;
  swipesPerDayP10: number | null;
  swipesPerDayP25: number | null;
  swipesPerDayP50: number | null;
  swipesPerDayP75: number | null;
  swipesPerDayP90: number | null;
}

/** Where a value lands in a P10–P90 distribution, as plain English. */
function percentileBucket(
  value: number,
  d: {
    p10: number | null;
    p25: number | null;
    p50: number | null;
    p75: number | null;
    p90: number | null;
  },
): string | null {
  if (d.p50 == null) return null; // no usable distribution
  if (d.p90 != null && value >= d.p90) return "top 10%";
  if (d.p75 != null && value >= d.p75) return "top 25%";
  if (value >= d.p50) return "above the median (top half)";
  if (d.p25 != null && value >= d.p25) return "bottom half";
  return "bottom 25%";
}

/**
 * Turn a user's ProfileMeta + their cohort's percentile distribution into the
 * handful of benchmarks the roast cares about (match yield, like rate, activity).
 * Skips any metric the cohort has no distribution for.
 */
export function buildRoastBenchmarks(
  profileMeta: ProfileMeta,
  cohort: RoastBenchmarkDistribution,
  cohortLabel: string,
): RoastBenchmark[] {
  const out: RoastBenchmark[] = [];

  const matchBucket = percentileBucket(profileMeta.matchRate, {
    p10: cohort.matchRateP10,
    p25: cohort.matchRateP25,
    p50: cohort.matchRateP50,
    p75: cohort.matchRateP75,
    p90: cohort.matchRateP90,
  });
  if (matchBucket) {
    out.push({
      label: "Match yield",
      valueLabel: `${(profileMeta.matchRate * 100).toFixed(1)}%`,
      bucket: matchBucket,
      cohortLabel,
    });
  }

  const likeBucket = percentileBucket(profileMeta.likeRate, {
    p10: cohort.likeRateP10,
    p25: cohort.likeRateP25,
    p50: cohort.likeRateP50,
    p75: cohort.likeRateP75,
    p90: cohort.likeRateP90,
  });
  if (likeBucket) {
    out.push({
      label: "Like rate (how often they swipe right)",
      valueLabel: `${(profileMeta.likeRate * 100).toFixed(1)}%`,
      bucket: likeBucket,
      cohortLabel,
    });
  }

  const activityBucket = percentileBucket(profileMeta.swipesPerDay, {
    p10: cohort.swipesPerDayP10,
    p25: cohort.swipesPerDayP25,
    p50: cohort.swipesPerDayP50,
    p75: cohort.swipesPerDayP75,
    p90: cohort.swipesPerDayP90,
  });
  if (activityBucket) {
    out.push({
      label: "Swipes per active day",
      valueLabel: profileMeta.swipesPerDay.toFixed(1),
      bucket: activityBucket,
      cohortLabel,
    });
  }

  return out;
}

export async function generateRoast(input: RoastInput): Promise<RoastOutput> {
  const {
    profileMeta,
    tone,
    gender,
    dataProvider = "TINDER",
    benchmarks = [],
    conversationSides,
  } = input;
  const sidesBlock = conversationSidesPromptLines(conversationSides);

  const providerName = getProviderMeta(dataProvider).name;

  const matchRatePct = (profileMeta.matchRate * 100).toFixed(1);
  const likeRatePct = (profileMeta.likeRate * 100).toFixed(1);
  const notMessagedRatePct =
    profileMeta.conversationCount > 0
      ? (
          (profileMeta.ghostedCount / profileMeta.conversationCount) *
          100
        ).toFixed(1)
      : "0";
  const totalSwipes =
    profileMeta.swipeLikesTotal + profileMeta.swipePassesTotal;

  const [firstBenchmark] = benchmarks;
  const benchmarkBlock = firstBenchmark
    ? `\nHOW THEY RANK vs other ${firstBenchmark.cohortLabel} (this is the truth - respect it):
${benchmarks
  .map((b) => `- ${b.label}: ${b.valueLabel} - ${b.bucket} of their cohort`)
  .join("\n")}

CRITICAL: do NOT roast strong numbers as if they were bad. A top-10%/top-25% stat is genuinely impressive - acknowledge it. The funniest, sharpest roast targets the CONTRADICTIONS (e.g. elite match yield but few matches messaged; tons of matches but barely messages), not the good stats themselves.`
    : `\n(No cohort benchmark available - judge the numbers on their own merits and avoid assuming a number is "bad" without context.)`;

  const prompt = `You are ${TONE_PERSONA[tone]}

You have someone's ${providerName} dating app statistics and your job is to roast them - data-driven and punchy.

Here are their stats:
- Total swipes: ${totalSwipes.toLocaleString()} (${profileMeta.swipeLikesTotal.toLocaleString()} likes, ${profileMeta.swipePassesTotal.toLocaleString()} passes)
- Like rate (how often they swipe right): ${likeRatePct}%
- Match yield (matches per recorded right swipe): ${matchRatePct}%
- Total matches: ${profileMeta.matchesTotal.toLocaleString()}
- Days active on app: ${profileMeta.daysActive}
- Swipes per active day: ${profileMeta.swipesPerDay.toFixed(1)}
- Total app opens: ${profileMeta.appOpensTotal.toLocaleString()}
- Messages sent (daily Usage aggregate): ${profileMeta.messagesSentTotal.toLocaleString()}
- Messages received (daily Usage aggregate): ${profileMeta.messagesReceivedTotal.toLocaleString()}
- Conversation records with an exported message: ${profileMeta.conversationsWithMessages}
- Matches with no exported messages from the uploader: ${profileMeta.ghostedCount} (${notMessagedRatePct}% not messaged)
- Avg exported messages per messaged record: ${profileMeta.averageMessagesPerConversation?.toFixed(1) ?? "N/A"}
${gender ? `- Gender: ${gender}` : ""}${sidesBlock}
${benchmarkBlock}

Roast rules:
1. Reference specific numbers - that's what makes it land
2. Draw absurd but accurate conclusions from the data
3. Compare to relatable everyday things (e.g., "you've spent more time on ${providerName} than...")
4. Keep each line to ONE punchy sentence under 140 characters - no rambling
5. Vary the angle across the lines (pickiness, match yield, matches not messaged, app addiction, messaging)
6. ${sidesBlock ? "Reply and last-word stats come only from the chats listed under both sides; never infer them for other chats" : `Never infer replies or ghosting: this ${providerName} export holds only the uploader's message bodies`}
7. Make the headline the single sharpest, most shareable line

For the "Real Talk" insights, be genuinely helpful - what would actually move the needle for someone with these stats and this ranking?`;

  return generateStructured({
    normalizeCopy: true,
    schema: statsRoastSchema,
    name: "DatingStatsRoast",
    description:
      "A punchy, data-driven roast of someone's dating-app stats: a score, a one-line verdict, roast lines, and real-talk tips.",
    model: STATS_ROAST_MODEL,
    temperature: 0.9,
    onUsage: input.onUsage,
    logTag: "[roast] stats roast",
    prompt,
  });
}
