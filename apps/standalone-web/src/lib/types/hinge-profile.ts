import type { HingeCsvSummary } from "@/lib/hinge/csv-activity";
import type { HingeInsightsSeries } from "@/lib/hinge/daily-usage";
import type {
  HingeProfile,
  Match,
  Message,
  ProfileMeta,
  HingeInteraction,
} from "@/server/db/schema";

export type HingeInsightsMessage = Pick<Message, "sentDate">;

export type HingeInsightsMatch = Pick<Match, "id" | "matchedAt" | "likedAt"> & {
  messages: HingeInsightsMessage[];
};

export type HingeInsightsInteraction = Pick<
  HingeInteraction,
  "type" | "timestamp" | "matchId" | "threadOrigin" | "threadState"
>;

/**
 * Full Hinge profile with stats and related data for insights display
 */
export type HingeProfileWithStats = Pick<
  HingeProfile,
  "hingeId" | "gender" | "ageAtUpload" | "selfieVerified" | "country"
> & {
  /** Matches the owner met. */
  dates: number;
  csvSummary: HingeCsvSummary | null;
  insights: HingeInsightsSeries;
  matches: HingeInsightsMatch[];
  interactions: HingeInsightsInteraction[];
  profileMeta: ProfileMeta[];
};

/**
 * Helper to get the global profile meta (first/only item in the array)
 */
export function getGlobalMeta(
  profile: HingeProfileWithStats,
): ProfileMeta | null {
  return profile.profileMeta?.[0] ?? null;
}
