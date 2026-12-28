import { cn } from "@/components/ui/lib/utils";
import {
  formatSwipeRankPeriodLabel,
  formatSwipeRankTopShare,
  swipeRankPeriodKey,
} from "@/lib/swipe-rank/format";

import { rankedTopShare, type SwipeRankSeason } from "./useSwipeRankSeasons";

/**
 * Oldest to newest, left to right. A taller bar is a better rank; the newest
 * season is the only one in the primary colour.
 */
export function SeasonBars({
  seasons,
  className,
  barClassName,
}: {
  seasons: SwipeRankSeason[];
  className?: string;
  barClassName?: string;
}) {
  const ordered = [...seasons].reverse();
  const label = ordered
    .map((season) => {
      const share = formatSwipeRankTopShare(rankedTopShare(season));
      return `${formatSwipeRankPeriodLabel(season.period)}: ${share ?? "not ranked"}`;
    })
    .join(", ");

  return (
    <div
      role="img"
      aria-label={label}
      className={cn("flex items-end gap-1", className)}
    >
      {ordered.map((season, index) => {
        const share = rankedTopShare(season);
        const newest = index === ordered.length - 1;
        return (
          <span
            key={swipeRankPeriodKey(season.period)}
            className={cn(
              "w-2 rounded-[2px]",
              newest ? "bg-primary" : "bg-muted-foreground/35",
              share === null && "bg-muted-foreground/15",
              barClassName,
            )}
            style={{
              height: `${share === null ? 8 : Math.max(8, 100 - share)}%`,
            }}
          />
        );
      })}
    </div>
  );
}
