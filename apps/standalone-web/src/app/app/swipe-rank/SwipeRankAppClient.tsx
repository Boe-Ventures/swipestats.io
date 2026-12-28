"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ImageIcon,
  UserRound,
} from "lucide-react";

import { AppLogo } from "@/components/AppLogo";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/components/ui/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { useDomain } from "@/domain/react";
import {
  swipeRankIntoShort,
  swipeRankPercent,
  swipeRankPhotosLabel,
  swipeRankPlaceLabel,
  swipeRankWhoLabel,
} from "@/lib/swipe-rank/entry-labels";
import {
  formatMatchYield,
  formatSwipeRankPeriodLabel,
  swipeRankPeriodKey,
  type SwipeRankPeriodKind,
} from "@/lib/swipe-rank/format";
import type { PublicSwipeRankEntry } from "@/server/services/swipe-rank/public.service";
import { FieldHistogram } from "@/app/(marketing)/leaderboard/FieldHistogram";

import {
  rankedTopShare,
  useSwipeRankSeasons,
  type SwipeRankSeason,
} from "./useSwipeRankSeasons";

/*
 * A port of the canvas board "AppSwipeRank" (SwipeRank in the app): the
 * owner's rank up top, the board with their row pinned, and their season
 * history beside it. There is no all-time season, so the length switch stops
 * at Year.
 */

type Period = SwipeRankSeason["period"];
type View = "top" | "around" | "peers";
type Who = "ALL" | "MALE" | "FEMALE";

const KINDS: { value: SwipeRankPeriodKind; label: string }[] = [
  { value: "MONTH", label: "Month" },
  { value: "QUARTER", label: "Quarter" },
  { value: "YEAR", label: "Year" },
];

const VIEWS: { value: View; label: string }[] = [
  { value: "top", label: "Top of the board" },
  { value: "around", label: "Around you" },
  { value: "peers", label: "Your peers" },
];

const WHO: { value: Who; label: string }[] = [
  { value: "ALL", label: "Everyone" },
  { value: "MALE", label: "Men" },
  { value: "FEMALE", label: "Women" },
];

const HISTORY_TITLE: Record<SwipeRankPeriodKind, string> = {
  MONTH: "Your last six months",
  QUARTER: "Your last six quarters",
  YEAR: "Your years",
};

const n = (value: number) => value.toLocaleString("en-US");

/** "MALE interested in FEMALE" → "men into women". */
function peerLabel(definition: string) {
  const word: Record<string, string> = {
    MALE: "men",
    FEMALE: "women",
    MORE: "everyone",
    UNKNOWN: "unknown",
  };
  return definition
    .replace(" interested in ", " into ")
    .replace(/\b(MALE|FEMALE|MORE|UNKNOWN)\b/g, (g) => word[g] ?? g);
}

/* ------------------------------------------------------------ controls */

function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "inline-flex gap-0.5 rounded-full border p-[3px]",
        className,
      )}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            "text-muted-foreground min-h-[38px] rounded-full px-3.5 text-sm leading-none font-medium transition-colors",
            value === option.value && "bg-foreground text-background",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function StepButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="text-foreground hover:bg-muted grid size-[38px] place-items-center rounded-full transition-colors disabled:pointer-events-none disabled:opacity-30"
    >
      {children}
    </button>
  );
}

/** Steps through the published seasons, newest first in `seasons`. */
function SeasonStepper({
  seasons,
  index,
  onChange,
}: {
  seasons: SwipeRankSeason[];
  index: number;
  onChange: (index: number) => void;
}) {
  const season = seasons[index];
  if (!season) return null;
  return (
    <div
      role="group"
      aria-label="Season"
      className="bg-background inline-flex items-center rounded-full border p-[3px]"
    >
      <StepButton
        label="Earlier season"
        disabled={index >= seasons.length - 1}
        onClick={() => onChange(index + 1)}
      >
        <ChevronLeft className="size-4" aria-hidden />
      </StepButton>
      <span
        aria-live="polite"
        className="flex min-w-[168px] items-center justify-center gap-2 px-1 text-sm leading-none font-semibold"
      >
        {formatSwipeRankPeriodLabel(season.period)}
        {index === 0 && (
          <span className="ss-mono bg-primary/10 text-primary rounded-full px-1.5 py-1 text-[10px] leading-none">
            Latest
          </span>
        )}
      </span>
      <StepButton
        label="Later season"
        disabled={index === 0}
        onClick={() => onChange(index - 1)}
      >
        <ChevronRight className="size-4" aria-hidden />
      </StepButton>
    </div>
  );
}

/* ------------------------------------------------------------ page */

export function SwipeRankAppClient() {
  const domain = useDomain();
  const [kind, setKind] = useState<SwipeRankPeriodKind>("MONTH");
  const [seasonIndex, setSeasonIndex] = useState(0);
  // Bumped by "Open the full board" in the side panel.
  const [fullBoardRequest, setFullBoardRequest] = useState(0);
  const profiles = useQuery(
    domain.user.getUploadedProfiles.queryOptions({ input: undefined }),
  );
  const tinderId = profiles.data?.tinder[0]?.tinderId;
  const ranks = useSwipeRankSeasons(tinderId, kind);
  const publicPeriods = useQuery(
    domain.swipeRank.publicAvailablePeriods.queryOptions({
      enabled: profiles.isSuccess && !tinderId,
    }),
  );

  const pickKind = (next: SwipeRankPeriodKind) => {
    setKind(next);
    setSeasonIndex(0);
  };

  if (profiles.isLoading || (tinderId && ranks.isLoading)) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-4 w-56" />
        <Skeleton className="h-12 w-2/3" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (!tinderId) {
    const latestPublic =
      publicPeriods.data?.periods.find((p) => p.period.kind === "MONTH")
        ?.period ?? publicPeriods.data?.periods[0]?.period;
    return (
      <div className="flex flex-col gap-10">
        <Header
          title="Upload your Tinder data to get a SwipeRank."
          actions={
            <ButtonLink href="/upload/tinder?source=swiperank_app" size="lg">
              Upload Tinder data
            </ButtonLink>
          }
        />
        {latestPublic && (
          <Board period={latestPublic} tinderId={null} peerText={null} />
        )}
      </div>
    );
  }

  const { seasons } = ranks;
  const index = Math.min(seasonIndex, Math.max(0, seasons.length - 1));
  const season = seasons[index] ?? null;
  const previous = seasons[index + 1] ?? null;
  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      <Segmented
        label="Season length"
        options={KINDS}
        value={kind}
        onChange={pickKind}
      />
      <SeasonStepper
        seasons={seasons}
        index={index}
        onChange={setSeasonIndex}
      />
    </div>
  );

  return (
    <div className="flex flex-col gap-7">
      <OwnerHeader
        kind={kind}
        season={season}
        previous={previous}
        hasAnySeason={ranks.hasAnySeason}
        failed={ranks.isError}
        controls={controls}
      />
      {season && (
        <div className="flex flex-wrap items-start gap-8">
          <div className="min-w-0 flex-[999_1_640px]">
            <Board
              period={season.period}
              tinderId={tinderId}
              fullBoardRequest={fullBoardRequest}
              peerText={
                season.placement
                  ? peerLabel(season.placement.peer.definition)
                  : null
              }
            />
          </div>
          <aside className="flex max-w-[380px] min-w-0 flex-[1_1_300px] flex-col gap-5">
            <History
              kind={kind}
              seasons={seasons}
              index={index}
              onSelect={setSeasonIndex}
            />
            <TopWithPhotos
              period={season.period}
              onOpenBoard={() => setFullBoardRequest((count) => count + 1)}
            />
          </aside>
        </div>
      )}
      {season?.placement && (
        <FieldHistogram
          period={season.period}
          youPercent={
            season.placement.matchRate === null
              ? null
              : season.placement.matchRate * 100
          }
          wrap={(node) => (
            <section className="bg-background rounded-[14px] border p-[22px]">
              {node}
            </section>
          )}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------ header */

function Header({
  title,
  sub,
  actions,
}: {
  title: string;
  sub?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-5">
      <div className="flex max-w-[680px] min-w-0 flex-[1_1_420px] flex-col gap-4">
        <p className="ss-label m-0 flex items-center gap-2">
          <AppLogo app="tinder" />
          Tinder
        </p>
        <h1 className="ss-title text-[clamp(32px,3.2vw,46px)]">{title}</h1>
        {sub && <p className="ss-body m-0">{sub}</p>}
      </div>
      {actions}
    </div>
  );
}

const TITLE = "SwipeRank";

function OwnerHeader({
  kind,
  season,
  previous,
  hasAnySeason,
  failed,
  controls,
}: {
  kind: SwipeRankPeriodKind;
  season: SwipeRankSeason | null;
  previous: SwipeRankSeason | null;
  hasAnySeason: boolean;
  failed: boolean;
  controls: React.ReactNode;
}) {
  if (failed) {
    return (
      <Header
        title={TITLE}
        sub="SwipeRank could not be loaded right now."
        actions={controls}
      />
    );
  }
  const placement = season?.placement;
  if (!season || !placement) {
    return (
      <Header
        title={TITLE}
        sub={
          hasAnySeason
            ? "No ranked season of this length yet. Ranks publish on the 1st, for the season that just closed."
            : "Your first rank appears after a full month is published, on the 1st."
        }
        actions={controls}
      />
    );
  }

  const label = formatSwipeRankPeriodLabel(season.period);
  if (season.excludedFromSwipeRank) {
    return (
      <Header
        title={TITLE}
        sub="This profile is left out of published ranks and benchmarks. Your activity and private insights are unchanged."
        actions={controls}
      />
    );
  }

  const topShare = rankedTopShare(season);
  if (topShare === null) {
    return (
      <div className="flex flex-col gap-6">
        <Header
          title={TITLE}
          sub={
            season.eligibility.reason === "MATCHES_EXCEED_LIKES"
              ? "Not ranked: your export shows more matches than right swipes in at least one season, so this profile stays off every board."
              : `Not ranked in ${label}. A ${kind.toLowerCase()} needs at least ${n(season.eligibility.minimumRateDenominator)} right swipes and ${season.eligibility.minimumActiveDays} active days.`
          }
          actions={controls}
        />
        <Cells
          cells={[
            {
              k: "Right swipes",
              v: `${n(placement.matchRateDenominator)} / ${n(season.eligibility.minimumRateDenominator)}`,
            },
            {
              k: "Active days",
              v: `${placement.activeDays} / ${season.eligibility.minimumActiveDays}`,
            },
            {
              k: "Match rate",
              v: formatMatchYield(placement.matchRate),
              rose: true,
            },
            { k: "Matches", v: n(placement.matchRateNumerator) },
          ]}
        />
      </div>
    );
  }

  const topNow = Math.max(1, Math.round(topShare));
  const before = rankedTopShare(previous);
  const topBefore = before === null ? null : Math.max(1, Math.round(before));
  const previousLabel = previous
    ? formatSwipeRankPeriodLabel(previous.period)
    : null;
  const previousRank =
    before === null ? null : (previous?.placement?.global.rank ?? null);
  // Compare shares, not places: #10 of 65 is a worse rank than #85 of 1,270.
  const shareChange = topBefore === null ? null : topBefore - topNow;

  return (
    <div className="flex flex-col gap-6">
      <Header title={TITLE} actions={controls} />
      <Cells
        cells={[
          {
            k: "Your rank",
            v: `#${placement.global.rank === null ? "N/A" : n(placement.global.rank)}`,
            d: `of ${n(placement.global.fieldSize)} · Top ${topNow}%`,
          },
          {
            k: "Match rate",
            v: formatMatchYield(placement.matchRate),
            d: `${n(placement.matchRateNumerator)} m / ${n(placement.matchRateDenominator)} rs`,
            rose: true,
          },
          {
            k: "Among your peers",
            v:
              placement.peer.rank === null
                ? "N/A"
                : `#${n(placement.peer.rank)}`,
            d: `of ${n(placement.peer.fieldSize)} · ${peerLabel(placement.peer.definition)}`,
          },
          {
            k: previousLabel ? `Since ${previousLabel}` : "Since last season",
            v:
              shareChange === null
                ? "N/A"
                : `${shareChange > 0 ? "+" : ""}${n(shareChange)}`,
            d:
              previousRank === null || !previous?.placement
                ? "No ranked season before this one"
                : `points · was #${n(previousRank)} of ${n(previous.placement.global.fieldSize)}`,
            trend:
              topBefore === null
                ? undefined
                : { from: `Top ${topBefore}%`, to: `Top ${topNow}%` },
          },
        ]}
      />
    </div>
  );
}

function Cells({
  cells,
}: {
  cells: {
    k: string;
    v: string;
    d?: string;
    rose?: boolean;
    /** A before → after line, e.g. "Top 12% → Top 8%". */
    trend?: { from: string; to: string };
  }[];
}) {
  return (
    <div
      className={cn(
        "ss-cells grid-cols-1 sm:grid-cols-2",
        cells.length === 4
          ? "xl:grid-cols-4"
          : cells.length === 3 && "sm:grid-cols-3",
      )}
    >
      {cells.map((cell) => (
        <div key={cell.k} className="flex flex-col gap-2 px-[22px] py-5">
          <p className="ss-label m-0">{cell.k}</p>
          <p className={cn("ss-num m-0 text-4xl", cell.rose && "text-primary")}>
            {cell.v}
          </p>
          {cell.d && (
            <p className="ss-mono text-muted-foreground m-0 text-xs">
              {cell.d}
            </p>
          )}
          {cell.trend && (
            <p className="ss-mono m-0 flex items-center gap-1.5 text-xs">
              <span className="text-muted-foreground">{cell.trend.from}</span>
              <ArrowRight
                className="text-muted-foreground size-3"
                aria-label="to"
              />
              <span className="font-semibold">{cell.trend.to}</span>
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------ board */

const ROW =
  "grid grid-cols-[36px_minmax(0,1fr)_72px] items-center gap-3 border-t px-4 py-2.5 min-h-16 sm:grid-cols-[64px_minmax(0,1fr)_110px_200px_44px]";

interface BoardRow {
  entry: PublicSwipeRankEntry;
  /** Global rank, or the rank among your peers on the peers tab. */
  rank: number;
  you: boolean;
  /** Muted strip above this row, e.g. "87 more · your row is pinned". */
  gap?: string;
}

function Board({
  period,
  tinderId,
  peerText,
  fullBoardRequest = 0,
}: {
  period: Period;
  tinderId: string | null;
  peerText: string | null;
  fullBoardRequest?: number;
}) {
  const domain = useDomain();
  const [view, setView] = useState<View>("top");
  const [who, setWho] = useState<Who>("ALL");
  const [page, setPage] = useState<number | null>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const gender = who === "ALL" ? undefined : who;
  const owner = Boolean(tinderId);
  const full = page !== null || !owner;

  // The owner's slice of the board; on the full board it only supplies which
  // row is theirs.
  const ownerBoard = useQuery(
    domain.swipeRank.ownerBoard.queryOptions({
      input: {
        tinderId: tinderId ?? "",
        period,
        view: full ? "top" : view,
        gender,
      },
      enabled: owner,
    }),
  );
  const publicBoard = useQuery(
    domain.swipeRank.publicLeaderboard.queryOptions({
      input: {
        period,
        page: page ?? 1,
        filters: gender ? { gender } : undefined,
      },
      enabled: view === "top",
    }),
  );

  const seasonTop = useQuery(
    domain.swipeRank.publicLeaderboard.queryOptions({
      input: { period, page: 1 },
    }),
  );

  let rows: BoardRow[] = [];
  let loading = false;
  if (view === "top" && full) {
    loading = publicBoard.isLoading;
    const youKey = ownerBoard.data?.youKey;
    const shown = owner
      ? publicBoard.data?.entries
      : publicBoard.data?.entries.slice(0, 8);
    rows = (shown ?? []).map((entry) => ({
      entry,
      rank: entry.rank,
      you: entry.entryKey === youKey,
    }));
  } else if (ownerBoard.data) {
    const data = ownerBoard.data;
    rows = data.entries.map((entry) => ({
      entry,
      rank: view === "peers" ? entry.fieldRank : entry.rank,
      you: entry.entryKey === data.youKey,
    }));
    if (data.pinned && data.youPosition !== null) {
      const between = data.youPosition - data.entries.length - 1;
      rows.push({
        entry: data.pinned,
        rank: view === "peers" ? data.pinned.fieldRank : data.pinned.rank,
        you: true,
        gap:
          between > 0
            ? view === "peers"
              ? `${n(between)} more · ${peerText ?? "your peers"}`
              : `${n(between)} more · your row is pinned`
            : undefined,
      });
    }
  } else {
    loading = ownerBoard.isLoading;
  }

  // Bars are read against the season's number one, as on the board.
  const best = Math.max(
    1,
    seasonTop.data?.entries[0]?.matchYieldPercent ?? 0,
    ...rows.map((row) => row.entry.matchYieldPercent),
  );
  const totalPages = publicBoard.data?.totalPages ?? 0;
  const matching =
    publicBoard.data?.matchingCount ?? ownerBoard.data?.matchingCount ?? null;
  const goTo = (next: number | null) => {
    setPage(next);
    tableRef.current?.scrollIntoView({ block: "start" });
  };

  useEffect(() => {
    if (fullBoardRequest === 0) return;
    setView("top");
    setPage(1);
    tableRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [fullBoardRequest]);

  return (
    <div className="flex flex-col" id="board">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div role="group" aria-label="View" className="flex gap-1">
          {(owner ? VIEWS : VIEWS.slice(0, 1)).map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={view === option.value}
              onClick={() => {
                setView(option.value);
                setPage(null);
              }}
              className={cn(
                "text-muted-foreground min-h-11 px-2 text-[13px] leading-none font-medium whitespace-nowrap shadow-[inset_0_-2px_0_transparent] sm:px-3.5 sm:text-sm",
                view === option.value &&
                  "text-foreground shadow-[inset_0_-2px_0_var(--primary)]",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        {view !== "peers" && (
          <Segmented
            label="Who"
            options={WHO}
            value={who}
            onChange={(next) => {
              setWho(next);
              setPage((current) => (current === null ? null : 1));
            }}
            className="mb-1.5"
          />
        )}
      </div>
      <div
        ref={tableRef}
        className="bg-background scroll-mt-6 overflow-x-auto rounded-[14px] border"
      >
        <div className="sm:min-w-[600px]">
          <div className={cn(ROW, "ss-label min-h-11 border-t-0 text-[11px]")}>
            <span>Rank</span>
            <span>Dater</span>
            <span className="max-sm:hidden">Into</span>
            <span>Match rate</span>
            <span className="max-sm:hidden" />
          </div>
          {loading &&
            Array.from({ length: 6 }, (_, i) => (
              <div key={i} className={ROW}>
                <Skeleton className="h-5 w-8" />
                <Skeleton className="h-10 w-56 max-w-full" />
                <Skeleton className="h-4 w-14 max-sm:hidden" />
                <Skeleton className="h-6 w-40 max-w-full" />
                <span className="max-sm:hidden" />
              </div>
            ))}
          {!loading && rows.length === 0 && (
            <p className="text-muted-foreground m-0 border-t px-5 py-8 text-sm">
              {view === "around"
                ? "Your row is not on this board for this season."
                : "No rows to show for this season yet."}
            </p>
          )}
          {rows.map((row) => (
            <BoardLine
              key={`${row.entry.entryKey}${row.you ? ":you" : ""}`}
              row={row}
              best={best}
            />
          ))}
          {view === "top" && owner && rows.length > 0 && (
            <div className="bg-muted/50 flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3">
              {page === null ? (
                <>
                  <span className="ss-mono text-muted-foreground text-xs">
                    {matching === null
                      ? "The top of the board"
                      : `The top 8 of ${n(matching)}`}
                  </span>
                  <PageButton onClick={() => goTo(1)}>
                    Show the full board
                  </PageButton>
                </>
              ) : (
                <>
                  <span className="ss-mono text-muted-foreground text-xs">
                    Page {page} of {Math.max(1, totalPages)}
                  </span>
                  <div className="flex gap-2">
                    <PageButton
                      disabled={page <= 1}
                      onClick={() => goTo(page - 1)}
                    >
                      Previous
                    </PageButton>
                    <PageButton
                      disabled={page >= totalPages}
                      onClick={() => goTo(page + 1)}
                    >
                      Next
                    </PageButton>
                    <PageButton onClick={() => goTo(null)}>
                      Show less
                    </PageButton>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PageButton({
  children,
  disabled,
  onClick,
}: {
  children: React.ReactNode;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="bg-background hover:bg-muted h-9 rounded-md border px-3.5 text-sm font-medium disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function BoardLine({ row, best }: { row: BoardRow; best: number }) {
  const { entry, you, rank } = row;
  return (
    <>
      {row.gap && (
        <div className="bg-muted border-t px-5 py-2.5">
          <span className="ss-mono text-muted-foreground text-xs">
            {row.gap}
          </span>
        </div>
      )}
      <div
        className={cn(
          ROW,
          you &&
            "bg-[color-mix(in_oklch,var(--primary)_7%,var(--background))] shadow-[inset_3px_0_0_var(--primary)]",
        )}
      >
        <span className="ss-num pl-1 text-lg">{n(rank)}</span>
        <div className="flex min-w-0 items-center gap-3">
          <Avatar entry={entry} />
          <div className="min-w-0">
            <p
              className={cn(
                "m-0 truncate text-[15px]",
                you ? "font-bold" : "font-semibold",
              )}
            >
              {you && "You · "}
              {swipeRankWhoLabel(entry)} · {swipeRankPlaceLabel(entry)}
            </p>
            <p
              className={cn(
                "ss-mono m-0 mt-0.5 text-xs",
                you ? "text-primary" : "text-muted-foreground",
              )}
            >
              {n(entry.matches)} m / {n(entry.rightSwipes)} rs
            </p>
          </div>
        </div>
        <span className="text-muted-foreground text-[13px] max-sm:hidden">
          {swipeRankIntoShort(entry)}
        </span>
        <div className="flex flex-col gap-1.5">
          <span className={cn("ss-num text-lg", you && "text-primary")}>
            {swipeRankPercent(entry.matchYieldPercent)}
          </span>
          <div className="bg-muted h-[5px] overflow-hidden rounded-full">
            <i
              className="bg-primary block h-full rounded-full"
              style={{
                width: `${Math.min(100, (entry.matchYieldPercent / best) * 100)}%`,
              }}
            />
          </div>
        </div>
        {you ? (
          <Link
            href="/app/dashboard"
            aria-label="Open my insights"
            className="text-muted-foreground hover:bg-muted hover:text-foreground grid size-11 place-items-center rounded-lg max-sm:hidden"
          >
            <ArrowRight className="size-[18px]" aria-hidden />
          </Link>
        ) : (
          <span className="max-sm:hidden" />
        )}
      </div>
    </>
  );
}

/* ------------------------------------------------------------ aside */

function Avatar({ entry }: { entry: PublicSwipeRankEntry }) {
  const photo = entry.blurredPhotoUrls[0];
  return (
    <div
      className="bg-muted text-muted-foreground relative grid size-10 flex-none place-items-center overflow-hidden rounded-full"
      title={
        entry.photoCount
          ? `${swipeRankPhotosLabel(entry.photoCount)} on this profile`
          : "No photos shared"
      }
    >
      {photo ? (
        <Image src={photo} alt="" fill sizes="40px" className="object-cover" />
      ) : (
        <UserRound className="size-[18px]" aria-hidden />
      )}
    </div>
  );
}

function History({
  kind,
  seasons,
  index,
  onSelect,
}: {
  kind: SwipeRankPeriodKind;
  seasons: SwipeRankSeason[];
  index: number;
  onSelect: (index: number) => void;
}) {
  return (
    <div className="bg-background flex flex-col gap-1.5 rounded-[14px] border p-[22px] pb-4">
      <p className="m-0 mb-2 font-semibold">
        {seasons.length < 2 ? "Your seasons" : HISTORY_TITLE[kind]}
      </p>
      {seasons
        .map((season, i) => ({ season, i }))
        .reverse()
        .map(({ season, i }) => {
          const share = rankedTopShare(season);
          const selected = i === index;
          return (
            <button
              key={swipeRankPeriodKey(season.period)}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(i)}
              className={cn(
                "-mx-2 grid grid-cols-[72px_minmax(0,1fr)_76px] items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors",
                selected ? "bg-muted" : "hover:bg-muted/60",
              )}
            >
              <span
                className={cn(
                  "ss-mono text-xs",
                  selected
                    ? "text-foreground font-semibold"
                    : "text-muted-foreground",
                )}
              >
                {shortPeriod(season.period)}
              </span>
              <span className="bg-muted-foreground/15 block h-2 overflow-hidden rounded-full">
                <i
                  className={cn(
                    "block h-full rounded-full",
                    selected ? "bg-primary" : "bg-primary/55",
                  )}
                  style={{
                    width: `${share === null ? 0 : Math.max(2, 100 - share)}%`,
                  }}
                />
              </span>
              <span
                className={cn(
                  "ss-num text-right text-[15px]",
                  share === null && "text-muted-foreground text-xs font-medium",
                )}
              >
                {share === null
                  ? "Not ranked"
                  : `Top ${Math.max(1, Math.round(share))}%`}
              </span>
            </button>
          );
        })}
    </div>
  );
}

/** "Nov 2026", "Q3 2026", "2025". */
function shortPeriod(period: Period) {
  const label = formatSwipeRankPeriodLabel(period);
  if (period.kind !== "MONTH") return label;
  const [month, year] = label.split(" ");
  return `${month?.slice(0, 3)} ${year}`;
}

const PHOTO_SLOTS = 3;
const PHOTO_SCAN = 10;

interface TopPhoto {
  entry: PublicSwipeRankEntry;
  photo: string;
}

function TopWithPhotos({
  period,
  onOpenBoard,
}: {
  period: Period;
  onOpenBoard: () => void;
}) {
  const domain = useDomain();
  const board = useQuery(
    domain.swipeRank.publicLeaderboard.queryOptions({
      input: { period, page: 1 },
    }),
  );
  const top = board.data?.entries.slice(0, PHOTO_SCAN) ?? [];
  const withPhotos: TopPhoto[] = top.flatMap((entry) => {
    const photo = entry.blurredPhotoUrls[0];
    return photo ? [{ entry, photo }] : [];
  });
  const slots = Array.from(
    { length: PHOTO_SLOTS },
    (_, i) => withPhotos[i] ?? null,
  );
  if (!board.isLoading && withPhotos.length === 0) return null;

  return (
    <div className="bg-background flex flex-col gap-3.5 rounded-[14px] border p-[22px]">
      <div className="flex items-baseline justify-between gap-2">
        <p className="m-0 font-semibold">Top profiles</p>
        {!board.isLoading && (
          <span className="ss-mono text-muted-foreground text-xs">
            {withPhotos.length} of the top {top.length}
          </span>
        )}
      </div>
      <div className="grid grid-cols-3 grid-rows-2 gap-2">
        {board.isLoading
          ? [
              <Skeleton
                key="lead"
                className="col-span-2 row-span-2 aspect-[4/5] rounded-[10px]"
              />,
              <Skeleton key="a" className="rounded-[10px]" />,
              <Skeleton key="b" className="rounded-[10px]" />,
            ]
          : slots.map((slot, i) =>
              slot ? (
                <PhotoTile key={slot.entry.entryKey} lead={i === 0} {...slot} />
              ) : (
                <PhotoPlaceholder key={`empty-${i}`} lead={i === 0} />
              ),
            )}
      </div>
      <p className="text-muted-foreground m-0 text-[13px] leading-[19px]">
        Faces blurred. Profiles without photos still rank.
      </p>
      <div>
        <PageButton onClick={onOpenBoard}>Open the full board</PageButton>
      </div>
    </div>
  );
}

function PhotoTile({ entry, photo, lead }: TopPhoto & { lead: boolean }) {
  return (
    <figure
      className={cn(
        "bg-muted relative m-0 overflow-hidden rounded-[10px]",
        lead ? "col-span-2 row-span-2 aspect-[4/5]" : "min-h-0",
      )}
    >
      <Image
        src={photo}
        alt={`Face-blurred photo, ${swipeRankWhoLabel(entry)}, rank ${entry.rank}`}
        fill
        sizes={lead ? "240px" : "120px"}
        className="object-cover"
      />
      <span className="ss-mono bg-background text-foreground absolute top-1.5 left-1.5 rounded-full px-1.5 py-1 text-[11px] leading-none">
        #{entry.rank}
      </span>
      <figcaption
        className={cn(
          "absolute inset-x-0 bottom-0 bg-linear-to-t from-black/75 to-transparent text-white",
          lead ? "px-3 pt-8 pb-2.5" : "px-2 pt-5 pb-1.5",
        )}
      >
        {lead && (
          <span className="block truncate text-[13px] font-semibold">
            {swipeRankWhoLabel(entry)} · {swipeRankPlaceLabel(entry)}
          </span>
        )}
        <span className={cn("ss-mono block", lead ? "text-xs" : "text-[11px]")}>
          {swipeRankPercent(entry.matchYieldPercent)}
        </span>
      </figcaption>
    </figure>
  );
}

function PhotoPlaceholder({ lead }: { lead: boolean }) {
  return (
    <div
      aria-hidden
      className={cn(
        "text-muted-foreground/60 grid place-items-center rounded-[10px] border border-dashed",
        lead ? "col-span-2 row-span-2 aspect-[4/5]" : "min-h-0",
      )}
    >
      <ImageIcon className={lead ? "size-7" : "size-4"} strokeWidth={1.5} />
    </div>
  );
}
