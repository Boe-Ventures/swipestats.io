"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Trophy } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatSwipeRankPeriodLabel,
  formatSwipeRankTopShare,
} from "@/lib/swipe-rank/format";
import { useDomain } from "@/domain/react";

import { useTinderProfile } from "../TinderProfileProvider";

const FALLBACK_PERIOD = {
  kind: "MONTH",
  start: "2000-01-01",
  end: "2000-02-01",
} as const;

const n = (v: number) => v.toLocaleString("en-US");

function peerLabel(definition: string) {
  return definition.replace(/\b(MALE|FEMALE)\b/g, (g) =>
    g === "MALE" ? "men" : "women",
  );
}

/** A field larger than this is drawn to scale instead of one mark each. */
const MAX_MARKS = 72;

/** The field standing in line, first place on the left, with you stood out. */
function RankLineUp({
  rank,
  fieldSize,
  tieCount,
}: {
  rank: number;
  fieldSize: number;
  tieCount: number | null;
}) {
  const marks = Math.min(fieldSize, MAX_MARKS);
  const you =
    fieldSize <= 1
      ? 0
      : Math.round(((rank - 1) / (fieldSize - 1)) * (marks - 1));
  // Everyone sharing your rank counts as level with you, not behind.
  const behind = fieldSize - rank - ((tieCount ?? 1) - 1);
  return (
    <div className="mt-auto flex flex-col gap-2">
      <div className="flex h-9 items-end justify-between" aria-hidden>
        {Array.from({ length: marks }, (_, i) => (
          <span
            key={i}
            className={cn(
              "h-4.5 w-0.75 rounded-full",
              i < you ? "bg-muted-foreground/70" : "bg-border",
              i === you && "bg-primary h-9 w-1.25",
            )}
          />
        ))}
      </div>
      <div className="ss-mono text-muted-foreground flex justify-between text-xs">
        <span>{n(rank - 1)} ahead</span>
        <span>{n(behind)} behind</span>
      </div>
    </div>
  );
}

function RankCell({
  label,
  placement,
  field,
}: {
  label: string;
  placement: {
    rank: number | null;
    fieldSize: number;
    topShare: number | null;
    tieCount: number | null;
  };
  field: string;
}) {
  const top = formatSwipeRankTopShare(placement.topShare);
  const { rank, fieldSize } = placement;
  return (
    <div className="flex min-w-0 flex-col gap-3 p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="ss-label text-[11px]">{label}</p>
        {top && (
          <Badge variant="outline" className="font-medium">
            {top}
          </Badge>
        )}
      </div>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="ss-num text-4xl font-bold tracking-tight">
          {rank === null ? "N/A" : `#${n(rank)}`}
        </span>
        <span className="ss-mono text-muted-foreground truncate text-xs">
          of {n(fieldSize)} · {field}
        </span>
      </p>
      {rank !== null && (
        <RankLineUp
          rank={rank}
          fieldSize={fieldSize}
          tieCount={placement.tieCount}
        />
      )}
    </div>
  );
}

/**
 * The latest published SwipeRank month as one strip: peer and global rank
 * with where you sit in each field, and the month's own numbers. The full
 * history and other months live on the SwipeRank page.
 */
export function SwipeRankCard() {
  const domain = useDomain();
  const { tinderId } = useTinderProfile();
  const inventory = useQuery(
    domain.swipeRank.availablePeriods.queryOptions({
      input: { tinderId },
      staleTime: 5 * 60 * 1_000,
    }),
  );
  const latest = inventory.data?.periods[0];
  const placement = useQuery(
    domain.swipeRank.placement.queryOptions({
      input: { tinderId, period: latest?.period ?? FALLBACK_PERIOD },
      enabled: Boolean(latest),
      staleTime: 5 * 60 * 1_000,
    }),
  );
  const p = placement.data;

  if (inventory.isLoading || (latest && placement.isLoading)) {
    return <Skeleton className="h-44 w-full rounded-xl" />;
  }
  if (inventory.isError || placement.isError) return null;

  const header = (
    <div className="flex items-center justify-between gap-4">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
          <Trophy className="size-5 self-center text-amber-500" />
          SwipeRank
        </h2>
        {p && (
          <span className="ss-mono text-muted-foreground text-xs whitespace-nowrap">
            {formatSwipeRankPeriodLabel(p.period)}
          </span>
        )}
      </div>
      <Link
        href="/app/swipe-rank"
        className="text-primary flex shrink-0 items-center gap-1 text-sm font-semibold hover:underline"
      >
        Open the board
        <ArrowRight className="size-3.5" />
      </Link>
    </div>
  );

  let body: React.ReactNode;
  if (!latest || !p) {
    body = (
      <p className="text-muted-foreground p-5 text-sm">
        Your first rank appears once a full month is published.
      </p>
    );
  } else if (p.excludedFromSwipeRank) {
    body = (
      <p className="text-muted-foreground p-5 text-sm">
        This profile is not included in SwipeRank. Your insights stay available;
        it is left out of published ranks.
      </p>
    );
  } else if (!p.eligible) {
    body = (
      <p className="text-muted-foreground p-5 text-sm">
        {formatSwipeRankPeriodLabel(p.period)} needs{" "}
        {n(p.eligibility.minimumRateDenominator)} right swipes and{" "}
        {p.eligibility.minimumActiveDays} active days. You had{" "}
        {n(p.matchRateDenominator)} and {n(p.activeDays)}.
      </p>
    );
  } else {
    body = (
      <div className="grid divide-y md:grid-cols-[1fr_1fr_minmax(220px,0.7fr)] md:divide-x md:divide-y-0">
        <RankCell
          label="Peer rank"
          placement={p.peer}
          field={peerLabel(p.peer.definition)}
        />
        <RankCell label="Global rank" placement={p.global} field="profiles" />
        <dl className="bg-muted/40 flex flex-col justify-center px-5 py-3 text-sm">
          {[
            ["Right swipes", n(p.matchRateDenominator)],
            ["Matches", n(p.matchRateNumerator)],
            ["Active days", `${n(p.activeDays)} of ${n(p.observedDays)}`],
          ].map(([k, v]) => (
            <div
              key={k}
              className="flex items-center justify-between border-b py-2.5 last:border-0"
            >
              <dt>{k}</dt>
              <dd className="ss-mono">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    );
  }

  return (
    <section className="flex flex-col gap-3">
      {header}
      <Card className="gap-0 overflow-hidden py-0">{body}</Card>
    </section>
  );
}
