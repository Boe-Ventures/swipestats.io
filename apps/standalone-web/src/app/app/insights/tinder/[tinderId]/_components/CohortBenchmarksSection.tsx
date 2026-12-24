"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { ArrowRight, SlidersHorizontal } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { cn } from "@/components/ui/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatMatchYield,
  formatSwipeRankPeriodLabel,
  swipeRankPeriodKey,
} from "@/lib/swipe-rank/format";
import { SWIPE_RANK_LIVE } from "@/lib/swipe-rank/launch";
import { useDomain } from "@/domain/react";
import { useSubscription } from "@/hooks/useSubscription";
import { useUpgrade } from "@/contexts/UpgradeContext";

import { useTinderProfile } from "../TinderProfileProvider";

type Gender = "MALE" | "FEMALE" | "OTHER" | "MORE" | "UNKNOWN";
type CohortMode = "GLOBAL" | "PEER";

interface PercentileDistribution {
  p10: number | null;
  p25: number | null;
  p50: number | null;
  p75: number | null;
  p90: number | null;
  sampleSize: number | null;
  suppressed: boolean;
}

interface ComparisonPlacement {
  rank: number | null;
  fieldSize: number | null;
  percentile: number | null;
  includedInCohort: boolean;
  isHypothetical: boolean;
  suppressed: boolean;
}

const FALLBACK_PERIOD = {
  kind: "MONTH",
  start: "2000-01-01",
  end: "2000-02-01",
} as const;

function isGender(value: string | null): value is Gender {
  return (
    value === "MALE" ||
    value === "FEMALE" ||
    value === "OTHER" ||
    value === "MORE" ||
    value === "UNKNOWN"
  );
}

function formatPercent(value: number | null) {
  if (value === null) return "N/A";
  return (
    (value * 100).toLocaleString(undefined, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }) + "%"
  );
}

function formatNumber(value: number | null) {
  if (value === null) return "N/A";
  return value.toLocaleString(undefined, {
    minimumFractionDigits: value < 10 ? 1 : 0,
    maximumFractionDigits: 1,
  });
}

/**
 * One number: yours, where it falls in the field, and how many you beat. The
 * bar is filled to your percentile, so its middle is the median.
 */
function BenchmarkRow({
  label,
  value,
  distribution,
  placement,
  suppressed,
  format,
}: {
  label: string;
  value: number | null;
  distribution: PercentileDistribution;
  placement: ComparisonPlacement;
  suppressed: boolean;
  format: (value: number | null) => string;
}) {
  const percentile =
    placement.percentile === null ? null : Math.round(placement.percentile);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-6 gap-y-4 border-b px-4 py-5 sm:px-6 lg:grid-cols-[150px_110px_minmax(0,1fr)_150px] lg:items-center lg:py-6">
      <div className="lg:contents">
        <h3 className="text-sm font-semibold">{label}</h3>
        <p className="text-[28px] leading-9 font-bold tracking-tight tabular-nums">
          {format(value)}
        </p>
      </div>

      {!suppressed && (
        <div className="order-last col-span-2 lg:order-none lg:col-span-1">
          <div className="bg-muted relative h-2 rounded-full">
            {percentile !== null && (
              <div
                className="bg-primary absolute inset-y-0 left-0 rounded-full"
                style={{ width: `${percentile}%` }}
              />
            )}
            <div className="bg-foreground absolute -top-[5px] left-1/2 h-[18px] w-0.5 -translate-x-1/2" />
          </div>
          <div className="text-muted-foreground mt-2.5 grid grid-cols-3 font-mono text-xs tabular-nums">
            <span>Lowest</span>
            <span className="text-center">
              Middle {format(distribution.p50)}
            </span>
            <span className="text-right">
              Top 10% {format(distribution.p90)}
            </span>
          </div>
        </div>
      )}

      {percentile !== null &&
        placement.rank !== null &&
        placement.fieldSize !== null && (
          <div className="text-right lg:col-start-4">
            <p className="text-muted-foreground text-sm whitespace-nowrap">
              {placement.isHypothetical ? "Would be higher" : "Higher"} than{" "}
              {percentile}%
            </p>
            <p className="text-muted-foreground font-mono text-xs tabular-nums">
              #{placement.rank.toLocaleString()} of{" "}
              {placement.fieldSize.toLocaleString()}
            </p>
          </div>
        )}
    </div>
  );
}

function BenchmarkNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-muted-foreground border-b px-4 py-3.5 text-sm sm:px-6">
      {children}
    </p>
  );
}

function BenchmarkRowsSkeleton() {
  return (
    <div>
      {[0, 1, 2].map((row) => (
        <div key={row} className="border-b px-4 py-6 sm:px-6">
          <Skeleton className="h-12 w-full" />
        </div>
      ))}
    </div>
  );
}

export function CohortBenchmarksSection() {
  const { isSubscribed, isLoading } = useSubscription();
  const { openUpgradeModal } = useUpgrade();

  if (isLoading) {
    return <Skeleton className="h-48 w-full rounded-xl" />;
  }

  if (!isSubscribed) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <SlidersHorizontal className="h-5 w-5" />
            How you compare
            <Badge variant="secondary">Plus</Badge>
          </CardTitle>
          <CardDescription>
            See how your match rate, like rate, and swipe activity compare with
            other profiles, globally or by gender and interest.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button onClick={() => openUpgradeModal({ tier: "PLUS" })}>
            Unlock comparisons with Plus
          </Button>
        </CardContent>
      </Card>
    );
  }

  return <PaidCohortBenchmarks />;
}

function PaidCohortBenchmarks() {
  const domain = useDomain();
  const { tinderId } = useTinderProfile();
  const [selectedPeriodKey, setSelectedPeriodKey] = useState("");
  const [cohortMode, setCohortMode] = useState<CohortMode>("GLOBAL");

  const inventory = useQuery(
    domain.swipeRank.availablePeriods.queryOptions({
      input: { tinderId },
      ...{
        staleTime: 5 * 60 * 1_000,
        refetchOnWindowFocus: true,
      },
    }),
  );
  const periods = inventory.data?.periods ?? [];
  const selected =
    periods.find(
      (item) => swipeRankPeriodKey(item.period) === selectedPeriodKey,
    ) ?? periods[0];
  const peerFilters =
    selected && isGender(selected.gender) && isGender(selected.interestedIn)
      ? {
          gender: selected.gender,
          interestedIn: selected.interestedIn,
        }
      : null;
  const effectiveMode =
    cohortMode === "PEER" && peerFilters ? "PEER" : "GLOBAL";
  const benchmark = useQuery(
    domain.swipeRank.benchmark.queryOptions({
      input: {
        tinderId,
        period: selected?.period ?? FALLBACK_PERIOD,
        filters:
          effectiveMode === "PEER" ? (peerFilters ?? undefined) : undefined,
      },
      ...{
        enabled: Boolean(selected),
        staleTime: 5 * 60 * 1_000,
        refetchOnWindowFocus: true,
      },
    }),
  );

  if (inventory.isLoading) {
    return (
      <Card className="gap-0 overflow-hidden py-0">
        <div className="border-b p-4 sm:p-6">
          <Skeleton className="h-7 w-48" />
        </div>
        <BenchmarkRowsSkeleton />
      </Card>
    );
  }

  if (inventory.isError) {
    return (
      <Card id="how-you-compare">
        <CardHeader>
          <CardTitle>How you compare</CardTitle>
          <CardDescription>
            Your comparison could not be loaded right now.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (!selected) {
    return (
      <Card id="how-you-compare">
        <CardHeader>
          <CardTitle>How you compare</CardTitle>
          <CardDescription>
            Your first comparison appears when the month is over.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const data = benchmark.data;
  const { minimumRateDenominator, minimumActiveDays } = data?.eligibility ?? {};
  const rows = data
    ? ([
        ["Match rate", "matchYield", formatMatchYield],
        ["Like rate", "likeRate", formatPercent],
        ["Swipes a day", "swipesPerActiveDay", formatNumber],
      ] as const)
    : [];

  return (
    <Card
      id="how-you-compare"
      className="scroll-mt-20 gap-0 overflow-hidden py-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b p-4 sm:p-6">
        <div>
          <CardTitle>How you compare</CardTitle>
          <CardDescription className="mt-1">
            {[
              data?.cohort.sampleSize != null && !data.insufficientSample
                ? `${data.cohort.sampleSize.toLocaleString()} Tinder profiles`
                : "Tinder profiles",
              periods.length === 1 &&
                formatSwipeRankPeriodLabel(selected.period),
            ]
              .filter(Boolean)
              .join(", ")}
          </CardDescription>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {periods.length > 1 && (
            <Select
              aria-label="Comparison month"
              className="w-full sm:w-[180px]"
              value={swipeRankPeriodKey(selected.period)}
              onValueChange={(next) =>
                next !== null && setSelectedPeriodKey(next)
              }
              options={periods.map((item) => ({
                value: swipeRankPeriodKey(item.period),
                label: formatSwipeRankPeriodLabel(item.period),
              }))}
            />
          )}
          {(
            [
              ["GLOBAL", "Everyone"],
              ["PEER", "People like you"],
            ] as const
          ).map(([mode, label]) => (
            <Button
              key={mode}
              type="button"
              className={cn(
                "flex-1 sm:flex-none",
                effectiveMode === mode &&
                  "border-foreground bg-foreground text-background hover:bg-foreground hover:text-background dark:border-foreground dark:bg-foreground dark:hover:bg-foreground",
              )}
              aria-pressed={effectiveMode === mode}
              variant="outline"
              disabled={mode === "PEER" && !peerFilters}
              onClick={() => setCohortMode(mode)}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>

      {benchmark.isLoading && <BenchmarkRowsSkeleton />}

      {benchmark.isError && (
        <BenchmarkNote>This month could not be loaded.</BenchmarkNote>
      )}

      {data && (
        <>
          {rows.map(([label, metric, format]) => (
            <BenchmarkRow
              key={metric}
              label={label}
              value={data.target.values[metric]}
              distribution={data.cohort.metrics[metric]}
              placement={data.target.placements[metric]}
              suppressed={data.cohort.metrics[metric].suppressed}
              format={format}
            />
          ))}

          {data.insufficientSample && (
            <BenchmarkNote>
              Fewer than {data.minimumPrivateSampleSize.toLocaleString()} people
              are in this group, so only your own numbers are shown.
            </BenchmarkNote>
          )}

          {data.target.excludedFromSwipeRank ? (
            <BenchmarkNote>
              This profile is not in SwipeRank, so it has no place here.
            </BenchmarkNote>
          ) : !data.target.eligibility.eligible ? (
            <BenchmarkNote>
              You need more activity in this month to get a place.
            </BenchmarkNote>
          ) : null}

          {data.target.hasQualityAnomaly && (
            <BenchmarkNote>
              The totals in this month&apos;s export look unusual. They are
              shown as Tinder reported them.
            </BenchmarkNote>
          )}

          <div className="flex items-center justify-between gap-4 px-4 py-3.5 text-sm sm:px-6">
            <span className="text-muted-foreground">
              {minimumRateDenominator?.toLocaleString()} right swipes and{" "}
              {minimumActiveDays?.toLocaleString()} active days to be counted
            </span>
            {SWIPE_RANK_LIVE && (
              <Link
                href="/app/swipe-rank"
                className="text-primary inline-flex shrink-0 items-center gap-1 font-semibold hover:underline"
              >
                SwipeRank
                <ArrowRight aria-hidden className="size-4" />
              </Link>
            )}
          </div>
        </>
      )}
    </Card>
  );
}
