"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";

import {
  formatMatchYield,
  formatSwipeRankPeriodLabel,
  formatSwipeRankTopShare,
} from "@/lib/swipe-rank/format";
import { SeasonBars } from "@/app/app/swipe-rank/SeasonBars";
import {
  rankedTopShare,
  useSwipeRankSeasons,
} from "@/app/app/swipe-rank/useSwipeRankSeasons";

/** Latest monthly SwipeRank for the newest Tinder upload; hidden until one is ranked. */
export function SwipeRankTile({ tinderId }: { tinderId: string }) {
  const { latest, previous, seasons } = useSwipeRankSeasons(tinderId, "MONTH");
  const topShare = rankedTopShare(latest);
  const placement = latest?.placement;
  if (!latest || !placement || topShare === null) return null;

  const previousRank =
    rankedTopShare(previous) === null
      ? null
      : (previous?.placement?.global.rank ?? null);
  const change =
    previousRank === null || placement.global.rank === null
      ? null
      : previousRank - placement.global.rank;

  const stats = [
    { k: "Match rate", v: formatMatchYield(placement.matchRate) },
    {
      k: "Among peers",
      v:
        placement.peer.rank === null
          ? "N/A"
          : `#${placement.peer.rank.toLocaleString()} of ${placement.peer.fieldSize.toLocaleString()}`,
    },
    {
      k: previous
        ? `Since ${formatSwipeRankPeriodLabel(previous.period).split(" ")[0]}`
        : "Last season",
      v:
        change === null
          ? "N/A"
          : `${change > 0 ? "+" : ""}${change.toLocaleString()} places`,
    },
  ];

  return (
    <section className="space-y-4" aria-labelledby="dashboard-swipe-rank">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2
          id="dashboard-swipe-rank"
          className="dark:text-foreground text-[26px] font-bold tracking-[-0.03em] text-gray-900"
        >
          SwipeRank
        </h2>
        <span className="dark:text-muted-foreground font-mono text-[11px] font-medium tracking-[0.07em] text-gray-500 uppercase">
          Tinder · {formatSwipeRankPeriodLabel(latest.period)}
        </span>
      </div>
      <Link
        href="/app/swipe-rank"
        className="dark:border-border dark:bg-card dark:hover:bg-muted/40 flex flex-wrap items-center gap-x-10 gap-y-5 rounded-2xl border border-gray-200 bg-white px-7 py-6 transition-colors hover:bg-gray-50"
      >
        <span className="flex min-w-[180px] flex-1 flex-col gap-2">
          <span className="dark:text-foreground text-5xl leading-none font-bold tracking-[-0.04em] text-gray-900 tabular-nums">
            {formatSwipeRankTopShare(topShare)}
          </span>
          <span className="dark:text-muted-foreground font-mono text-[11px] tracking-[0.07em] text-gray-500 uppercase">
            #{placement.global.rank?.toLocaleString()} of{" "}
            {placement.global.fieldSize.toLocaleString()} eligible
          </span>
        </span>
        <span className="grid min-w-[300px] flex-[2] grid-cols-3 gap-4">
          {stats.map((stat) => (
            <span key={stat.k} className="flex flex-col gap-1.5">
              <span className="dark:text-muted-foreground font-mono text-[10.5px] tracking-[0.05em] text-gray-500 uppercase">
                {stat.k}
              </span>
              <span className="dark:text-foreground text-[20px] font-bold tracking-[-0.02em] text-gray-900 tabular-nums">
                {stat.v}
              </span>
            </span>
          ))}
        </span>
        <SeasonBars seasons={seasons} className="h-11 flex-none" />
        <ArrowRight
          className="dark:text-muted-foreground h-[18px] w-[18px] flex-none text-gray-400"
          aria-hidden
        />
      </Link>
    </section>
  );
}
