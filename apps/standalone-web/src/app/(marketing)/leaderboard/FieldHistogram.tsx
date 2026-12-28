"use client";

import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";

import { cn } from "@/components/ui/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { useDomain } from "@/domain/react";
import type { PublicLeaderboardFilters } from "@/lib/swipe-rank/public-filters";
import {
  formatSwipeRankPeriodLabel,
  type SwipeRankPeriodKind,
} from "@/lib/swipe-rank/format";
import type { PublicSwipeRankDistributionBin } from "@/server/services/swipe-rank/public.service";

const STALE_TIME = 5 * 60 * 1_000;

/** A match rate in percent, read as matches per 100 likes. */
function rate(value: number) {
  return value.toLocaleString("en-US", { maximumFractionDigits: 1 });
}

function bandLabel({ fromPercent, toPercent }: PublicSwipeRankDistributionBin) {
  return toPercent === null ? `${fromPercent}+` : `${fromPercent}–${toPercent}`;
}

/**
 * One published season as a handful of match rate groups, with the share of
 * players in each, the median player's group and optionally the viewer's own.
 */
export function FieldHistogram({
  period,
  filters,
  youPercent = null,
  wrap = (node) => node,
}: {
  period: { kind: SwipeRankPeriodKind; start: string; end: string };
  filters?: PublicLeaderboardFilters;
  /** The viewer's own match rate in percent, when they have one. */
  youPercent?: number | null;
  /** Frames the chart; skipped along with it when the field is hidden. */
  wrap?: (node: ReactNode) => ReactNode;
}) {
  const domain = useDomain();
  const distribution = useQuery(
    domain.swipeRank.publicDistribution.queryOptions({
      input: { period, filters },
      staleTime: STALE_TIME,
    }),
  );

  if (distribution.isLoading) {
    return wrap(<Skeleton className="h-64 w-full" />);
  }
  const data = distribution.data;
  if (
    !data?.ready ||
    data.suppressed ||
    !data.bins ||
    !data.matchingCount ||
    data.medianPercent === undefined ||
    data.top10FromPercent === undefined
  ) {
    return null;
  }

  const { bins, matchingCount } = data;
  const tallest = Math.max(1, ...bins.map((bin) => bin.count));
  const bandOf = (value: number) =>
    bins.filter((bin) => value >= bin.fromPercent).length - 1;
  const youBand = youPercent === null ? -1 : bandOf(youPercent);
  const middleBand = bandOf(data.medianPercent);

  const stats = [
    ...(youPercent === null
      ? []
      : [{ label: "You", value: rate(youPercent), you: true }]),
    { label: "Middle player", value: rate(data.medianPercent), you: false },
    { label: "Top 10%", value: `${rate(data.top10FromPercent)}+`, you: false },
  ];

  return wrap(
    <figure className="m-0 flex flex-col gap-6">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="text-[17px] font-bold tracking-[-0.01em]">
          Matches per 100 likes
        </span>
        <span className="text-muted-foreground font-mono text-[11px]">
          {formatSwipeRankPeriodLabel(period)} ·{" "}
          {matchingCount.toLocaleString("en-US")} players
        </span>
      </figcaption>

      <div className="flex flex-col gap-x-12 gap-y-8 lg:flex-row">
        <dl className="flex gap-x-8 gap-y-5 lg:w-36 lg:flex-none lg:flex-col">
          {stats.map((stat) => (
            <div key={stat.label}>
              <dt className="text-muted-foreground text-xs">{stat.label}</dt>
              <dd
                className={cn(
                  "m-0 text-[26px] leading-tight font-bold tracking-[-0.02em] tabular-nums",
                  stat.you && "text-primary",
                )}
              >
                {stat.value}
              </dd>
            </div>
          ))}
        </dl>

        <div className="min-w-0 flex-1">
          <ol
            aria-label="Share of players by matches per 100 likes"
            className="m-0 flex list-none gap-1.5 p-0 sm:gap-2.5"
          >
            {bins.map((bin, index) => {
              const you = index === youBand;
              const tag = you ? "You" : index === middleBand ? "Middle" : null;
              return (
                <li
                  key={bin.fromPercent}
                  className="flex min-w-0 flex-1 flex-col text-center"
                >
                  <div className="flex h-48 flex-col justify-end">
                    {tag && (
                      <span
                        className={cn(
                          "text-muted-foreground text-xs font-semibold",
                          you && "text-primary",
                        )}
                      >
                        {tag}
                      </span>
                    )}
                    <span className="mb-1.5 text-sm font-semibold tabular-nums">
                      {Math.round((bin.count / matchingCount) * 100)}%
                    </span>
                    <span
                      aria-hidden
                      className={cn(
                        "rounded-t-md",
                        you ? "bg-primary" : "bg-foreground/15",
                      )}
                      // 75% leaves room for the labels above the tallest bar.
                      style={{
                        height: `${Math.max(1, (bin.count / tallest) * 75)}%`,
                      }}
                    />
                  </div>
                  <span className="text-muted-foreground border-t pt-2 font-mono text-[11px] whitespace-nowrap">
                    {bandLabel(bin)}
                  </span>
                </li>
              );
            })}
          </ol>
          <p className="text-muted-foreground m-0 mt-2 text-center text-xs">
            Share of players in each group
          </p>
        </div>
      </div>
    </figure>,
  );
}
