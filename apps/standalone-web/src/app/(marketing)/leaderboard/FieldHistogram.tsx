"use client";

import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";

import { cn } from "@/components/ui/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { useDomain } from "@/domain/react";
import type { PublicLeaderboardFilters } from "@/lib/swipe-rank/public-filters";
import type { SwipeRankPeriodKind } from "@/lib/swipe-rank/format";
import type { PublicSwipeRankDistribution } from "@/server/services/swipe-rank/public.service";

const STALE_TIME = 5 * 60 * 1_000;

function percent(value: number) {
  return `${value.toLocaleString(undefined, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}

/**
 * The published field of one season as binned match rates, with the median,
 * the top 10% and top 1% lines, and optionally the viewer's own rate.
 */
export function FieldHistogram({
  period,
  filters,
  youPercent,
  className,
  wrap = (node) => node,
}: {
  period: { kind: SwipeRankPeriodKind; start: string; end: string };
  filters?: PublicLeaderboardFilters;
  /** The viewer's own match rate in percent, when they have one. */
  youPercent?: number | null;
  className?: string;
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
    return wrap(<Skeleton className={cn("h-48 w-full", className)} />);
  }
  const data = distribution.data;
  if (!data || !isShowable(data)) return null;
  return wrap(
    <FieldHistogramChart
      data={data}
      youPercent={youPercent}
      className={className}
    />,
  );
}

function isShowable(data: PublicSwipeRankDistribution) {
  return !(
    !data?.ready ||
    data.suppressed ||
    !data.bins ||
    data.medianPercent === undefined ||
    data.top10FromPercent === undefined ||
    data.top1FromPercent === undefined
  );
}

/**
 * Draws a distribution already in hand, for server-rendered pages. Renders
 * nothing when the field is hidden or too small.
 */
export function FieldHistogramChart({
  data,
  youPercent,
  title,
  className,
  compact = false,
}: {
  data: PublicSwipeRankDistribution;
  youPercent?: number | null;
  /** Overrides the default caption title. */
  title?: string;
  className?: string;
  /** A shorter chart with no stats row, for cards. */
  compact?: boolean;
}) {
  if (
    !isShowable(data) ||
    !data.bins ||
    data.medianPercent === undefined ||
    data.top10FromPercent === undefined ||
    data.top1FromPercent === undefined
  ) {
    return null;
  }

  const { bins, binWidthPercent = 2 } = data;
  const tallest = Math.max(1, ...bins.map((bin) => bin.count));
  const last = bins[bins.length - 1]!;
  /** Horizontal position of a rate, as a share of the chart's width. */
  const x = (value: number) => {
    const band =
      value >= last.fromPercent ? bins.length - 0.5 : value / binWidthPercent;
    return `${(band / bins.length) * 100}%`;
  };
  const you =
    youPercent === null || youPercent === undefined ? null : youPercent;
  const youBin =
    you === null
      ? -1
      : bins.findIndex(
          (bin) =>
            you >= bin.fromPercent &&
            (bin.toPercent === null || you < bin.toPercent),
        );

  const lines = [
    { key: "median", label: "Median", value: data.medianPercent },
    { key: "top10", label: "Top 10% from", value: data.top10FromPercent },
    { key: "top1", label: "Top 1% from", value: data.top1FromPercent },
  ];
  const summary = [
    `Match rates of ${data.matchingCount?.toLocaleString()} ranked profiles.`,
    ...lines.map((line) => `${line.label} ${percent(line.value)}.`),
    you === null ? "" : `Yours is ${percent(you)}.`,
  ].join(" ");

  return (
    <figure className={cn("space-y-3", className)}>
      <figcaption
        data-compact={compact}
        className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 data-[compact=true]:hidden"
      >
        <span className="text-[17px] font-bold tracking-[-0.01em]">
          {title ?? (you === null ? "The field" : "Where you sit in the field")}
        </span>
        <span className="text-muted-foreground font-mono text-[11px]">
          {data.matchingCount?.toLocaleString()} profiles · {binWidthPercent}
          -point bands
        </span>
      </figcaption>

      <div
        className={cn("relative", compact ? "h-24" : "h-36")}
        role="img"
        aria-label={summary}
      >
        <div className="absolute inset-0 flex items-end gap-[2px]">
          {bins.map((bin, index) => (
            <span
              key={bin.fromPercent}
              title={`${bin.fromPercent}${bin.toPercent === null ? "%+" : ` to ${bin.toPercent}%`}: ${bin.count.toLocaleString()} profiles`}
              className={cn(
                "flex-1 rounded-t-[3px]",
                index === youBin
                  ? "bg-primary"
                  : bin.fromPercent >= data.top10FromPercent!
                    ? "bg-foreground/45"
                    : "bg-foreground/15",
              )}
              style={{
                height: `${bin.count === 0 ? 0 : Math.max(4, (bin.count / tallest) * 100)}%`,
              }}
            />
          ))}
        </div>
        {lines.map((line) => (
          <span
            key={line.key}
            aria-hidden
            className="border-foreground/40 absolute top-0 bottom-0 border-l border-dashed"
            style={{ left: x(line.value) }}
          />
        ))}
        {you !== null && (
          <span
            aria-hidden
            className="bg-primary absolute top-0 bottom-0 w-0.5"
            style={{ left: x(you) }}
          />
        )}
      </div>

      <div className="text-muted-foreground flex justify-between font-mono text-[11px]">
        <span>0%</span>
        <span>Match rate</span>
        <span>{last.fromPercent}%+</span>
      </div>

      <dl
        data-compact={compact}
        className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm data-[compact=true]:hidden sm:grid-cols-4"
      >
        {lines.map((line) => (
          <div key={line.key}>
            <dt className="text-muted-foreground text-xs">{line.label}</dt>
            <dd className="font-semibold tabular-nums">
              {percent(line.value)}
            </dd>
          </div>
        ))}
        {you !== null && (
          <div>
            <dt className="text-muted-foreground text-xs">You</dt>
            <dd className="text-primary font-semibold tabular-nums">
              {percent(you)}
            </dd>
          </div>
        )}
      </dl>
    </figure>
  );
}
