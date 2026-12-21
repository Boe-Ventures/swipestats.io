"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { formatDistanceToNow } from "date-fns";
import { ArrowRight, Plus, RefreshCw, ShieldCheck } from "lucide-react";

import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/components/ui/lib/utils";
import { PlatformRequestDialog } from "@/components/inquiries/PlatformRequestDialog";
import type { RouterOutputs } from "@/domain/react";
import {
  formatSwipeRankPeriodLabel,
  formatSwipeRankTopShare,
} from "@/lib/swipe-rank/format";
import { getProviderConfig } from "@/app/app/profile-compare/[id]/provider-config";
import { ProviderIconChip } from "@/app/app/profile-compare/[id]/provider-icon-chip";
import { SeasonBars } from "@/app/app/swipe-rank/SeasonBars";
import {
  rankedTopShare,
  useSwipeRankSeasons,
} from "@/app/app/swipe-rank/useSwipeRankSeasons";

export type UploadedProfiles = RouterOutputs["user"]["getUploadedProfiles"];

type Provider = "TINDER" | "HINGE" | "RAYA";

const PROVIDER_NAMES: Record<Provider, string> = {
  TINDER: "Tinder",
  HINGE: "Hinge",
  RAYA: "Raya",
};

export const cardClass =
  "bg-card border-border rounded-[18px] border shadow-[0_1px_2px_oklch(0.2_0.02_286/0.04)]";

export const kickerClass =
  "text-muted-foreground font-mono text-[10.5px] font-medium tracking-[0.07em] uppercase";

const formatCount = (value: number | null | undefined) =>
  value == null ? "N/A" : value.toLocaleString();

const formatRate = (value: number | null | undefined) =>
  value == null ? "N/A" : `${(value * 100).toFixed(1)}%`;

const updatedLabel = (date: Date) =>
  `Updated ${formatDistanceToNow(new Date(date), { addSuffix: true })}`;

export function SectionTitle({
  children,
  aside,
}: {
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 className="text-foreground text-xl font-bold tracking-[-0.02em]">
        {children}
      </h2>
      {aside}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-[64px]">
      <div className={kickerClass}>{label}</div>
      <div className="text-foreground mt-0.5 text-xl font-bold tracking-[-0.02em] tabular-nums">
        {value}
      </div>
    </div>
  );
}

function AppRow({
  provider,
  updatedAt,
  stats,
  insightHref,
  updateHref,
  children,
}: {
  provider: Provider;
  updatedAt: Date;
  stats: { label: string; value: string }[];
  insightHref: string;
  updateHref: string;
  children?: ReactNode;
}) {
  return (
    <div className="border-border border-t first:border-t-0">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4.5 py-4">
        <ProviderIconChip
          config={getProviderConfig(provider)}
          className="size-9 rounded-[10px]"
        />
        <div className="min-w-[150px] flex-1">
          <div className="text-foreground text-base font-semibold">
            {PROVIDER_NAMES[provider]}
          </div>
          <div className="text-muted-foreground mt-0.5 font-mono text-xs">
            {updatedLabel(updatedAt)}
          </div>
        </div>
        <div className="flex gap-7">
          {stats.map((stat) => (
            <Stat key={stat.label} {...stat} />
          ))}
        </div>
        <div className="ml-auto flex gap-2">
          <ButtonLink href={insightHref} size="sm">
            Insights
            <ArrowRight className="size-4" />
          </ButtonLink>
          <ButtonLink
            href={updateHref}
            size="icon"
            variant="outline"
            className="size-8"
            aria-label={`Update ${PROVIDER_NAMES[provider]} data`}
          >
            <RefreshCw className="size-4" />
          </ButtonLink>
        </div>
      </div>
      {children}
    </div>
  );
}

/** SwipeRank ranks the Tinder profile, so it lives inside the Tinder row. */
function SwipeRankStrip({ tinderId }: { tinderId: string }) {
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
  const since = previous
    ? formatSwipeRankPeriodLabel(previous.period).split(" ")[0]
    : null;
  const detail = [
    placement.global.rank === null
      ? null
      : `#${placement.global.rank.toLocaleString()} of ${placement.global.fieldSize.toLocaleString()}`,
    change === null || !since
      ? null
      : `${change > 0 ? "+" : ""}${change.toLocaleString()} since ${since}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Link
      href="/app/swipe-rank"
      className="bg-brand-50/60 border-brand-100 hover:bg-brand-50 dark:bg-primary/10 dark:border-primary/20 dark:hover:bg-primary/15 mx-4.5 mb-4 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border px-4 py-3 transition-colors sm:ml-[68px]"
    >
      <span className="min-w-0 flex-1">
        <span className={cn(kickerClass, "text-primary")}>
          SwipeRank · {formatSwipeRankPeriodLabel(latest.period)}
        </span>
        <span className="mt-1 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <span className="text-foreground text-[26px] leading-none font-extrabold tracking-[-0.04em] whitespace-nowrap tabular-nums">
            {formatSwipeRankTopShare(topShare)}
          </span>
          {detail ? (
            <span className="text-muted-foreground font-mono text-xs">
              {detail}
            </span>
          ) : null}
        </span>
      </span>
      <SeasonBars seasons={seasons} className="h-9 flex-none" />
      <span className="text-primary flex items-center gap-1.5 text-sm font-semibold">
        Board
        <ArrowRight className="size-3.5" />
      </span>
    </Link>
  );
}

function AddRow({ provider }: { provider: Provider }) {
  return (
    <div className="border-border flex items-center gap-4 border-t px-4.5 py-4 first:border-t-0">
      <ProviderIconChip
        config={getProviderConfig(provider)}
        className="size-9 rounded-[10px]"
      />
      <div className="flex-1">
        <div className="text-foreground text-base font-semibold">
          {PROVIDER_NAMES[provider]}
        </div>
        <div className="text-muted-foreground mt-0.5 font-mono text-xs">
          Not added
        </div>
      </div>
      <ButtonLink
        href={`/upload?provider=${provider.toLowerCase()}`}
        size="sm"
        variant="outline"
      >
        <Plus className="size-4" />
        Add {PROVIDER_NAMES[provider]}
      </ButtonLink>
    </div>
  );
}

/** One list of every supported app: stats where uploaded, an add button where not. */
export function DashboardApps({ profiles }: { profiles: UploadedProfiles }) {
  const tinder = profiles.tinder[0];
  const hinge = profiles.hinge[0];
  const raya = profiles.raya[0];

  return (
    <section className="flex min-w-0 flex-col gap-3">
      <SectionTitle
        aside={
          <span className="text-muted-foreground flex items-center gap-1.5 font-mono text-xs">
            <ShieldCheck className="size-3.5" />
            Identifiers stripped before upload
          </span>
        }
      >
        Your apps
      </SectionTitle>
      <div className={cn(cardClass, "overflow-hidden")}>
        {tinder ? (
          <AppRow
            provider="TINDER"
            updatedAt={tinder.updatedAt}
            insightHref={`/insights/tinder/${tinder.tinderId}`}
            updateHref="/upload/tinder?update=true"
            stats={[
              {
                label: "Matches",
                value: formatCount(tinder.stats?.matchesTotal),
              },
              {
                label: "Match rate",
                value: formatRate(tinder.stats?.matchRate),
              },
            ]}
          >
            <SwipeRankStrip tinderId={tinder.tinderId} />
          </AppRow>
        ) : (
          <AddRow provider="TINDER" />
        )}
        {hinge ? (
          <AppRow
            provider="HINGE"
            updatedAt={hinge.updatedAt}
            insightHref={`/insights/hinge/${hinge.hingeId}`}
            updateHref="/upload/hinge?update=true"
            stats={[
              {
                label: "Matches",
                value: formatCount(hinge.stats?.matchesTotal),
              },
              {
                label: "Messages",
                value: formatCount(hinge.stats?.messagesSentTotal),
              },
            ]}
          />
        ) : (
          <AddRow provider="HINGE" />
        )}
        {raya ? (
          <AppRow
            provider="RAYA"
            updatedAt={raya.updatedAt}
            insightHref={`/insights/raya/${raya.rayaId}`}
            updateHref="/upload/raya"
            stats={[
              {
                label: "Matches",
                value: formatCount(raya.stats.matchesTotal),
              },
              {
                label: "Match rate",
                value: formatRate(raya.stats.matchRate),
              },
            ]}
          />
        ) : (
          <AddRow provider="RAYA" />
        )}
        <div className="border-border bg-muted/40 flex items-center justify-between gap-3 border-t px-4.5 py-3">
          <span className="text-muted-foreground text-[13.5px]">
            On Bumble, Feeld or another app?
          </span>
          <PlatformRequestDialog
            trigger={
              <button
                type="button"
                className="text-primary flex items-center gap-1.5 text-sm font-semibold hover:underline"
              >
                Request it
                <ArrowRight className="size-3.5" />
              </button>
            }
          />
        </div>
      </div>
    </section>
  );
}

/** Rendered for the names in the header line, in the order shown above. */
export function uploadedSummary(profiles: UploadedProfiles) {
  const present = [
    { name: "Tinder", updatedAt: profiles.tinder[0]?.updatedAt },
    { name: "Hinge", updatedAt: profiles.hinge[0]?.updatedAt },
    { name: "Raya", updatedAt: profiles.raya[0]?.updatedAt },
  ].flatMap(({ name, updatedAt }) =>
    updatedAt ? [{ name, time: +new Date(updatedAt) }] : [],
  );
  if (present.length === 0) return null;
  const names = present.map(({ name }) => name);
  const list =
    names.length > 1
      ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
      : names[0];
  const newest = Math.max(...present.map(({ time }) => time));
  return `${list} · last upload ${formatDistanceToNow(newest, { addSuffix: true })}`;
}
