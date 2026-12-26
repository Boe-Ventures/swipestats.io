"use client";

import { useQueries, useQuery } from "@tanstack/react-query";

import { useDomain } from "@/domain/react";
import type { SwipeRankPeriodKind } from "@/lib/swipe-rank/format";

const SEASON_COUNT = 6;
const STALE_TIME = 5 * 60 * 1_000;

/**
 * The owner's latest published seasons of one kind, newest first, each with
 * its frozen placement. Ineligible or excluded seasons keep their facts but
 * carry no rank.
 */
export function useSwipeRankSeasons(
  tinderId: string | undefined,
  kind: SwipeRankPeriodKind,
) {
  const domain = useDomain();
  const inventory = useQuery(
    domain.swipeRank.availablePeriods.queryOptions({
      input: { tinderId: tinderId ?? "" },
      ...{ enabled: Boolean(tinderId), staleTime: STALE_TIME },
    }),
  );
  const items = (inventory.data?.periods ?? [])
    .filter((item) => item.period.kind === kind)
    .slice(0, SEASON_COUNT);

  const placements = useQueries({
    queries: items.map((item) =>
      domain.swipeRank.placement.queryOptions({
        input: { tinderId: tinderId ?? "", period: item.period },
        ...{ enabled: Boolean(tinderId), staleTime: STALE_TIME },
      }),
    ),
  });

  const seasons = items.map((item, index) => ({
    ...item,
    placement: placements[index]?.data ?? null,
  }));

  return {
    isLoading:
      inventory.isLoading || placements.some((query) => query.isLoading),
    isError: inventory.isError || placements.some((query) => query.isError),
    hasAnySeason: (inventory.data?.periods.length ?? 0) > 0,
    seasons,
    latest: seasons[0] ?? null,
    previous: seasons[1] ?? null,
  };
}

export type SwipeRankSeason = ReturnType<
  typeof useSwipeRankSeasons
>["seasons"][number];

/** Global top share for a ranked season, or null when it has no rank. */
export function rankedTopShare(season: SwipeRankSeason | null) {
  if (!season?.rankEligible || !season.placement) return null;
  return season.placement.global.topShare;
}
