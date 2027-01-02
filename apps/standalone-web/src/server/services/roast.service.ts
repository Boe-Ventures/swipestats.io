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

type RoastConversationSides = ReturnType<
  typeof import("./real-conversations/summary").summarizeChats
>;

export function conversationSidesPromptLines(
  sides: RoastConversationSides | null | undefined,
) {
  if (!sides) return "";
  return `
Measured chat stats (times in seconds, excluding partial and inferred threads): ${JSON.stringify(sides.measured)}
Empty exported threads: ${sides.empty}. These can be missing incoming messages.
Saved AI estimates from analyzed chats only: ${JSON.stringify(sides.aiEstimates)}. Treat as estimates. An agreed meeting does not establish a date happened.`;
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
6. Use replies only from measured chat stats. Never infer ghosting or intent from silence.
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
