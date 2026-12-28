import type {
  TinderProfile,
  TinderUsage,
  ProfileMeta,
} from "@/server/db/schema";

/** Daily rows as public answers hold them: the day the age goes up is the birthday. */
export type PublicTinderUsage = Omit<TinderUsage, "userAgeThisDay">;

/**
 * Public comparison projection with usage data and aggregate metadata.
 * Note: profileMeta is an array from the DB relation, but we typically only store one
 */
export type TinderProfileWithUsage = Pick<TinderProfile, "tinderId"> & {
  usage: PublicTinderUsage[];
  profileMeta: ProfileMeta[]; // Array from many() relation
};

/**
 * Helper to get the global profile meta (first/only item in the array)
 */
export function getGlobalMeta(
  profile: TinderProfileWithUsage,
): ProfileMeta | null {
  return profile.profileMeta?.[0] ?? null;
}
