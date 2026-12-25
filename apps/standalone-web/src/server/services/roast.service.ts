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

export interface RoastInput {
  onUsage: OnAiUsage;
  profileMeta: ProfileMeta;
  tone: RoastTone;
  gender?: string;
  dataProvider?: string;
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

export async function generateRoast(input: RoastInput): Promise<RoastOutput> {
  const {
    profileMeta,
    tone,
    gender,
    dataProvider = "TINDER",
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

(No cohort benchmark available - judge the numbers on their own merits and avoid assuming a number is "bad" without context.)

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
