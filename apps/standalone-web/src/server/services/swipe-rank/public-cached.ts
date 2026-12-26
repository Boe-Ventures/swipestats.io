import { unstable_cache } from "next/cache";

import {
  SWIPE_RANK_PUBLIC_CACHE_NAMESPACE,
  SWIPE_RANK_PUBLIC_CACHE_TAG,
} from "./public-cache";
import {
  getPublicSwipeRankDistribution,
  getPublicSwipeRankLeaderboard,
  listPublicSwipeRankPeriods,
} from "./public.service";

/**
 * Cached public SwipeRank reads, shared by the router and server-rendered
 * pages so both hit the same cache entries. Publishing clears the tag.
 */
export const cachedPublicSwipeRankLeaderboard = unstable_cache(
  getPublicSwipeRankLeaderboard,
  ["swipe-rank-public-leaderboard-v9", SWIPE_RANK_PUBLIC_CACHE_NAMESPACE],
  { revalidate: 60, tags: [SWIPE_RANK_PUBLIC_CACHE_TAG] },
);

export const cachedPublicSwipeRankDistribution = unstable_cache(
  getPublicSwipeRankDistribution,
  ["swipe-rank-public-distribution-v4", SWIPE_RANK_PUBLIC_CACHE_NAMESPACE],
  { revalidate: 300, tags: [SWIPE_RANK_PUBLIC_CACHE_TAG] },
);

export const cachedPublicSwipeRankPeriods = unstable_cache(
  listPublicSwipeRankPeriods,
  ["swipe-rank-public-periods-v4", SWIPE_RANK_PUBLIC_CACHE_NAMESPACE],
  { revalidate: 300, tags: [SWIPE_RANK_PUBLIC_CACHE_TAG] },
);
