"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import {
  parseAsBoolean,
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryStates,
} from "nuqs";
import {
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  Ban,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Eye,
  ExternalLink,
  Filter,
  Loader2,
  RotateCcw,
  Sparkles,
  Trophy,
} from "lucide-react";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { CheckboxField } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectRoot,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/components/ui/lib/utils";
import { GENDERS } from "@/server/db/constants";
import {
  DEFAULT_SWIPE_RANK_PERIOD_KIND,
  formatMatchYield,
  formatSwipeRankPeriodLabel,
  swipeRankPeriodKey,
} from "@/lib/swipe-rank/format";
import { formatSwipeRankOrientation } from "@/lib/swipe-rank/orientation";
import { useDomain, type RouterInputs } from "@/domain/react";

import { AdminPhotoStack } from "../_components/AdminPhotoStack";
import { CopyId } from "../_components/CopyId";
import { resolveLeaderboardQuickJumps } from "../../(marketing)/leaderboard/period-options";

type AdminFilters = NonNullable<
  RouterInputs["swipeRank"]["adminAvailablePeriods"]["filters"]
>;

type GenderFilter = NonNullable<AdminFilters["gender"]> | "ALL";

type DraftFilters = {
  gender: GenderFilter;
  interestedIn: GenderFilter;
  ageMin: string;
  ageMax: string;
  country: string;
  region: string;
  city: string;
};

type ModerationTarget = {
  providerProfileId: string;
  excluded: boolean;
};

const EMPTY_FILTERS: DraftFilters = {
  gender: "ALL",
  interestedIn: "ALL",
  ageMin: "",
  ageMax: "",
  country: "",
  region: "",
  city: "",
};

/** The cohort filters in the URL, named as the API takes them. */
const COHORT_PARAMS = {
  gender: parseAsStringLiteral(GENDERS),
  interestedIn: parseAsStringLiteral(GENDERS),
  orientation: parseAsStringLiteral(["STRAIGHT", "GAY"] as const),
  ageMin: parseAsInteger,
  ageMax: parseAsInteger,
  country: parseAsString,
  region: parseAsString,
  city: parseAsString,
};

const VIEW_PARAMS = {
  period: parseAsString,
  review: parseAsStringLiteral([
    "ALL",
    "UNREVIEWED",
    "CLEAR",
    "NEEDS_REVIEW",
    "EXCLUDE_RECOMMENDED",
  ] as const).withDefault("ALL"),
  media: parseAsBoolean.withDefault(false),
  page: parseAsInteger.withDefault(1),
};

const PERCENTILE_BANDS = [1, 5, 10, 25, 50, 100] as const;

function percentileBand(rank: number, fieldSize: number): number {
  return (
    PERCENTILE_BANDS.find(
      (limit) => rank <= Math.max(1, Math.floor((fieldSize * limit) / 100)),
    ) ?? 100
  );
}

function normalizedFilters(draft: DraftFilters) {
  return {
    gender: draft.gender === "ALL" ? null : draft.gender,
    interestedIn: draft.interestedIn === "ALL" ? null : draft.interestedIn,
    ageMin: draft.ageMin ? Number(draft.ageMin) : null,
    ageMax: draft.ageMax ? Number(draft.ageMax) : null,
    country: draft.country.trim() || null,
    region: draft.region.trim() || null,
    city: draft.city.trim() || null,
  };
}

export default function AdminSwipeRankPage() {
  const domain = useDomain();
  const [cohort, setCohort] = useQueryStates(COHORT_PARAMS);
  const [view, setView] = useQueryStates(VIEW_PARAMS);
  const { review: aiReview, media: hasMedia, page } = view;
  const filters: AdminFilters = {
    gender: cohort.gender ?? undefined,
    interestedIn: cohort.interestedIn ?? undefined,
    orientation: cohort.orientation ?? undefined,
    ageMin: cohort.ageMin ?? undefined,
    ageMax: cohort.ageMax ?? undefined,
    country: cohort.country ?? undefined,
    region: cohort.region ?? undefined,
    city: cohort.city ?? undefined,
  };
  // What is typed in the form. It reaches the URL on Apply.
  const [draft, setDraft] = useState<DraftFilters>({
    gender: cohort.gender ?? "ALL",
    interestedIn: cohort.interestedIn ?? "ALL",
    ageMin: cohort.ageMin?.toString() ?? "",
    ageMax: cohort.ageMax?.toString() ?? "",
    country: cohort.country ?? "",
    region: cohort.region ?? "",
    city: cohort.city ?? "",
  });
  const [filterError, setFilterError] = useState<string | null>(null);
  const [moderationTarget, setModerationTarget] =
    useState<ModerationTarget | null>(null);
  const [exclusionReason, setExclusionReason] = useState("");
  const limit = 50;

  const exclusionsQuery = useQuery(
    domain.swipeRank.adminExclusions.queryOptions(),
  );

  const periodsQuery = useQuery(
    domain.swipeRank.adminAvailablePeriods.queryOptions({
      input: { filters },
      placeholderData: keepPreviousData,
    }),
  );
  const periods = periodsQuery.data?.periods ?? [];

  // The period in the URL, or the best default when there is none or it isn't
  // available for these filters.
  const selectedPeriod =
    periods.find((item) => swipeRankPeriodKey(item.period) === view.period) ??
    periods.find(
      (item) =>
        item.period.kind === DEFAULT_SWIPE_RANK_PERIOD_KIND &&
        item.eligibleCount > 0,
    ) ??
    periods.find((item) => item.eligibleCount > 0) ??
    periods[0];
  const selectedPeriodKey = selectedPeriod
    ? swipeRankPeriodKey(selectedPeriod.period)
    : "";
  const quickJumps = useMemo(
    () =>
      resolveLeaderboardQuickJumps(
        periods.filter((item) => item.eligibleCount > 0),
      ),
    [periods],
  );

  const leaderboardQuery = useQuery(
    domain.swipeRank.adminLeaderboard.queryOptions({
      input: {
        period: selectedPeriod?.period ?? {
          kind: DEFAULT_SWIPE_RANK_PERIOD_KIND,
          start: "2000-01-01",
          end: "2000-02-01",
        },
        filters,
        aiReview,
        hasMedia,
        page,
        limit,
      },
      enabled: Boolean(selectedPeriod),
      // The list stays up, and the page in place, while a filter loads.
      placeholderData: keepPreviousData,
    }),
  );

  const exclusionMutation = useMutation(
    domain.swipeRank.setAdminExclusion.mutationOptions({
      onSuccess: async () => {
        setModerationTarget(null);
        setExclusionReason("");
        await Promise.all([
          exclusionsQuery.refetch(),
          periodsQuery.refetch(),
          leaderboardQuery.refetch(),
        ]);
      },
    }),
  );

  const reviewMutation = useMutation(
    domain.swipeRank.reviewAdminProfile.mutationOptions({
      onSuccess: async () => {
        await Promise.all([
          exclusionsQuery.refetch(),
          periodsQuery.refetch(),
          leaderboardQuery.refetch(),
        ]);
      },
    }),
  );

  function openModeration(target: ModerationTarget) {
    exclusionMutation.reset();
    setExclusionReason("");
    setModerationTarget(target);
  }

  function submitModeration() {
    if (!moderationTarget) return;
    exclusionMutation.mutate({
      providerProfileId: moderationTarget.providerProfileId,
      excluded: moderationTarget.excluded,
      reason: moderationTarget.excluded ? exclusionReason.trim() : undefined,
    });
  }

  function applyFilters() {
    const next = normalizedFilters(draft);
    if (
      next.ageMin !== null &&
      next.ageMax !== null &&
      next.ageMin > next.ageMax
    ) {
      setFilterError("Minimum age cannot be greater than maximum age.");
      return;
    }

    setFilterError(null);
    void setCohort(next);
    void setView({ page: null });
  }

  function clearFilters() {
    setDraft(EMPTY_FILTERS);
    void setCohort(null);
    setFilterError(null);
    void setView({ page: null });
  }

  // Without a period, the kept data belongs to the previous filters.
  const leaderboard = selectedPeriod ? leaderboardQuery.data : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <ButtonLinkBack />
          <h1 className="dark:text-foreground mt-2 flex items-center gap-3 text-3xl font-bold text-gray-900">
            <Trophy className="h-8 w-8 text-amber-500" />
            SwipeRank Explorer
          </h1>
          <p className="dark:text-muted-foreground mt-2 max-w-3xl text-gray-600">
            Private exploration over versioned Tinder facts and published closed
            seasons. Observed match rate is matches divided by right swipes and
            is never capped at 100%.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Filter className="h-4 w-4" />
            Dynamic cohort filters
          </CardTitle>
          <CardDescription>
            Every filter changes both the eligible sample and the exact rank.
            Location matches are case-insensitive and exact.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <FilterSelect
              label="Gender"
              value={draft.gender}
              onChange={(gender) => setDraft((value) => ({ ...value, gender }))}
            />
            <FilterSelect
              label="Interested in"
              value={draft.interestedIn}
              onChange={(interestedIn) =>
                setDraft((value) => ({ ...value, interestedIn }))
              }
            />
            <FilterInput
              label="Minimum age"
              type="number"
              value={draft.ageMin}
              onChange={(ageMin) => setDraft((value) => ({ ...value, ageMin }))}
            />
            <FilterInput
              label="Maximum age"
              type="number"
              value={draft.ageMax}
              onChange={(ageMax) => setDraft((value) => ({ ...value, ageMax }))}
            />
            <FilterInput
              label="Country"
              value={draft.country}
              onChange={(country) =>
                setDraft((value) => ({ ...value, country }))
              }
            />
            <FilterInput
              label="Region"
              value={draft.region}
              onChange={(region) => setDraft((value) => ({ ...value, region }))}
            />
            <FilterInput
              label="City"
              value={draft.city}
              onChange={(city) => setDraft((value) => ({ ...value, city }))}
            />
            <div className="flex items-end gap-2">
              <Button onClick={applyFilters}>Apply filters</Button>
              <Button variant="outline" onClick={clearFilters}>
                Clear
              </Button>
            </div>
          </div>
          {filterError && (
            <p className="text-sm text-red-600 dark:text-red-400">
              {filterError}
            </p>
          )}
        </CardContent>
      </Card>

      {(exclusionsQuery.data?.length ?? 0) > 0 && (
        <Card className="border-amber-200 dark:border-amber-800">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Ban className="h-4 w-4 text-amber-700 dark:text-amber-400" />
              Held from SwipeRank
            </CardTitle>
            <CardDescription>
              Manual bans and Sonnet review holds are reversible. Facts stay
              available here while profiles remain outside public fields and
              benchmarks until an administrator restores them.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {exclusionsQuery.data?.map((entry) => (
              <div
                key={entry.profileId}
                className="flex flex-col gap-3 rounded-lg border bg-amber-50/50 p-3 sm:flex-row sm:items-center sm:justify-between dark:bg-amber-950/50"
              >
                <div className="flex min-w-0 items-start gap-3">
                  {entry.photos.length > 0 && (
                    <div className="shrink-0">
                      <p className="dark:text-muted-foreground mb-1 text-[10px] font-medium tracking-wide text-gray-500 uppercase">
                        Originals
                      </p>
                      <AdminPhotoStack
                        photos={entry.photos}
                        tinderId={entry.providerProfileId}
                      />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {" "}
                      <Link
                        href={`/admin/insights/tinder/${entry.providerProfileId}`}
                        className="block truncate font-mono text-xs text-blue-700 hover:underline dark:text-blue-400"
                      >
                        {entry.providerProfileId}
                      </Link>
                      <CopyId id={entry.providerProfileId} iconOnly />
                    </div>
                    <p className="dark:text-foreground mt-1 text-sm text-gray-800">
                      {entry.reason}
                    </p>
                    <p className="dark:text-muted-foreground mt-1 text-xs text-gray-500">
                      {entry.excludedAt
                        ? new Date(entry.excludedAt).toLocaleString()
                        : "Unknown time"}{" "}
                      · {entry.excludedBy ?? "Unknown actor"}
                    </p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="shrink-0 gap-2"
                  onClick={() =>
                    openModeration({
                      providerProfileId: entry.providerProfileId,
                      excluded: false,
                    })
                  }
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restore
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card className="gap-0 overflow-hidden py-0">
        {quickJumps.length > 0 && (
          <div className="dark:via-card dark:to-background border-b bg-gradient-to-r from-rose-50/80 via-white to-slate-50 px-5 py-4 dark:from-rose-950/80">
            <div className="mb-3 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-rose-500" />
              <p className="dark:text-foreground text-sm font-semibold text-slate-900">
                Quick jumps
              </p>
              <p className="dark:text-muted-foreground text-xs text-slate-500">
                The leaderboards worth opening first
              </p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {quickJumps.map((jump) => {
                const Icon = CalendarDays;
                const key = swipeRankPeriodKey(jump.period);
                const active = key === selectedPeriodKey;
                return (
                  <button
                    key={jump.key}
                    type="button"
                    className={cn(
                      "group dark:bg-card flex items-center gap-3 rounded-xl border bg-white px-3 py-2.5 text-left shadow-sm transition hover:border-rose-200 hover:bg-rose-50/30 dark:hover:border-rose-800 dark:hover:bg-rose-950/30",
                      active &&
                        "border-rose-300 bg-rose-50/60 dark:border-rose-800 dark:bg-rose-950/60",
                    )}
                    onClick={() => {
                      void setView({ period: key, page: null });
                    }}
                  >
                    <span
                      className={cn(
                        "dark:bg-muted dark:text-muted-foreground flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500",
                        active && "dark:bg-card bg-white text-rose-500",
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">
                        {jump.label}
                      </span>
                      <span className="dark:text-muted-foreground block truncate text-xs text-slate-500">
                        {formatSwipeRankPeriodLabel(jump.period)}
                      </span>
                    </span>
                    <ArrowRight className="dark:text-muted-foreground h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5" />
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <CardContent className="flex flex-wrap items-end justify-between gap-4 p-5">
          <div className="flex flex-wrap gap-4">
            <div>
              <label
                htmlFor="swipe-rank-period"
                className="dark:text-muted-foreground mb-2 block text-sm font-medium text-gray-700"
              >
                Available period
              </label>
              <SelectRoot
                value={selectedPeriodKey}
                onValueChange={(value) => {
                  if (value === null) return;
                  void setView({ period: value, page: null });
                }}
                disabled={periods.length === 0}
              >
                <SelectTrigger id="swipe-rank-period">
                  <SelectValue placeholder="Select a period">
                    {selectedPeriod &&
                      formatSwipeRankPeriodLabel(selectedPeriod.period)}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {periods.map((item) => (
                    <SelectItem
                      key={swipeRankPeriodKey(item.period)}
                      value={swipeRankPeriodKey(item.period)}
                      disabled={item.eligibleCount === 0}
                    >
                      {formatSwipeRankPeriodLabel(item.period)} ·{" "}
                      {item.eligibleCount.toLocaleString()} eligible
                    </SelectItem>
                  ))}
                </SelectContent>
              </SelectRoot>
            </div>
            <div>
              <label
                htmlFor="swipe-rank-ai-review"
                className="dark:text-muted-foreground mb-2 block text-sm font-medium text-gray-700"
              >
                Sonnet review
              </label>
              <Select
                value={aiReview}
                onValueChange={(value) => {
                  if (value === null) return;
                  void setView({ review: value, page: null });
                }}
                id="swipe-rank-ai-review"
                options={[
                  { value: "ALL", label: "All profiles" },
                  { value: "UNREVIEWED", label: "Unreviewed" },
                  { value: "NEEDS_REVIEW", label: "Needs review" },
                  {
                    value: "EXCLUDE_RECOMMENDED",
                    label: "Exclusion recommended",
                  },
                  { value: "CLEAR", label: "Clear" },
                ]}
              />
            </div>
            <QuickFilter
              label="Gender"
              value={cohort.gender}
              options={[
                { value: "MALE", label: "Men" },
                { value: "FEMALE", label: "Women" },
              ]}
              onChange={(gender) => {
                setDraft((value) => ({ ...value, gender: gender ?? "ALL" }));
                void setCohort({ gender });
                void setView({ page: null });
              }}
            />
            <QuickFilter
              label="Orientation"
              value={cohort.orientation}
              options={[
                { value: "STRAIGHT", label: "Straight" },
                { value: "GAY", label: "Gay" },
              ]}
              onChange={(orientation) => {
                void setCohort({ orientation });
                void setView({ page: null });
              }}
            />
            <CheckboxField
              label="Has media"
              className="self-end"
              checked={hasMedia}
              onCheckedChange={(checked) => {
                void setView({ media: checked, page: null });
              }}
            />
          </div>

          {leaderboard && (
            <div className="flex flex-wrap gap-2 text-sm">
              <Badge variant="secondary">
                {leaderboard.fieldSize.toLocaleString()} eligible
              </Badge>
              <Badge variant="outline">
                {leaderboard.totalFactCount.toLocaleString()} facts
              </Badge>
              <Badge variant="outline">
                Minimum {leaderboard.eligibility.minimumRateDenominator} right
                swipes · {leaderboard.eligibility.minimumActiveDays} active days
              </Badge>
            </div>
          )}
        </CardContent>
      </Card>

      {(periodsQuery.isLoading || leaderboardQuery.isLoading) && (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="dark:text-muted-foreground h-8 w-8 animate-spin text-gray-400" />
        </div>
      )}

      {(periodsQuery.isError || leaderboardQuery.isError) && (
        <Card className="border-red-200 dark:border-red-800">
          <CardContent className="flex gap-3 p-5 text-sm text-red-800 dark:text-red-200">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            SwipeRank facts could not be loaded. Confirm the migration and a
            completed fact build are present.
          </CardContent>
        </Card>
      )}

      {!periodsQuery.isLoading && periods.length === 0 && (
        <Card>
          <CardContent className="dark:text-muted-foreground p-10 text-center text-gray-500">
            No SwipeRank periods are available for this cohort yet.
          </CardContent>
        </Card>
      )}

      {leaderboard && leaderboard.entries.length > 0 && (
        <Card className="gap-0 overflow-hidden py-0">
          <CardHeader className="border-b bg-slate-950 py-5 text-white">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <CardTitle>
                  {formatSwipeRankPeriodLabel(leaderboard.period)} leaderboard
                </CardTitle>
                <CardDescription className="dark:text-muted-foreground mt-1 text-slate-400">
                  Exact ranks in the filtered sample, grouped into percentile
                  bands.
                </CardDescription>
              </div>
              <p className="dark:text-muted-foreground text-xs text-slate-400">
                As of{" "}
                {leaderboard.asOf
                  ? new Date(leaderboard.asOf).toLocaleString()
                  : "unknown"}
              </p>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table className="min-w-[1380px]">
                <TableHeader>
                  <TableRow className="dark:bg-background/80 dark:hover:bg-background/80 bg-slate-50/80 hover:bg-slate-50/80">
                    <TableHead className="w-20">Rank</TableHead>
                    <TableHead>Profile & images</TableHead>
                    <TableHead>Orientation</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead className="text-right">
                      Observed match rate
                    </TableHead>
                    <TableHead className="text-right">
                      Matches / right swipes
                    </TableHead>
                    <TableHead className="text-right">Activity</TableHead>
                    <TableHead className="w-24">Quality</TableHead>
                    <TableHead className="w-72">Sonnet review</TableHead>
                    <TableHead className="dark:bg-card sticky right-0 z-10 w-28 border-l bg-white shadow-[-8px_0_12px_-12px_rgba(15,23,42,0.35)]">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {leaderboard.entries.map((entry, index) => {
                    const band = percentileBand(
                      entry.rank,
                      leaderboard.fieldSize,
                    );
                    const previous = leaderboard.entries[index - 1];
                    const previousBand = previous
                      ? percentileBand(previous.rank, leaderboard.fieldSize)
                      : null;
                    const showBand = band !== previousBand;
                    return (
                      <Fragment key={entry.profileId}>
                        {showBand && (
                          <TableRow className="dark:bg-background dark:hover:bg-background border-y bg-slate-50 hover:bg-slate-50">
                            <TableCell
                              colSpan={10}
                              className="py-2 font-mono text-[11px] tracking-[0.12em] uppercase"
                            >
                              <span className="dark:text-foreground font-bold text-slate-900">
                                {band === 100 ? "Full field" : `Top ${band}%`}
                              </span>
                              <span className="dark:text-muted-foreground ml-3 text-slate-400">
                                up to{" "}
                                {Math.min(
                                  leaderboard.fieldSize,
                                  Math.max(
                                    1,
                                    Math.floor(
                                      (leaderboard.fieldSize * band) / 100,
                                    ),
                                  ),
                                ).toLocaleString()}{" "}
                                entries
                              </span>
                            </TableCell>
                          </TableRow>
                        )}
                        <TableRow className="dark:bg-card h-[88px] bg-white hover:bg-rose-50/30 dark:hover:bg-rose-950/30">
                          <TableCell>
                            <p
                              className={cn(
                                "flex h-10 min-w-10 items-center justify-center rounded-xl border font-bold tabular-nums",
                                entry.rank === 1
                                  ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                                  : entry.rank === 2
                                    ? "dark:border-border dark:bg-card dark:text-muted-foreground border-slate-300 bg-white text-slate-700"
                                    : entry.rank === 3
                                      ? "border-orange-200 bg-orange-50 text-orange-800 dark:border-orange-800 dark:bg-orange-950/40 dark:text-orange-200"
                                      : "border-transparent",
                              )}
                            >
                              {entry.rank <= 3
                                ? entry.rank.toLocaleString()
                                : `#${entry.rank.toLocaleString()}`}
                            </p>
                            {entry.tieCount > 1 && (
                              <p className="dark:text-muted-foreground text-xs text-gray-500">
                                {entry.tieCount}-way tie
                              </p>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex min-w-56 items-center gap-3">
                              <AdminPhotoStack
                                photos={entry.photos}
                                tinderId={entry.providerProfileId}
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  {" "}
                                  <Link
                                    href={`/admin/insights/tinder/${entry.providerProfileId}`}
                                    target="_blank"
                                    className="inline-flex max-w-48 items-center gap-1 truncate font-mono text-xs text-blue-700 hover:underline dark:text-blue-400"
                                  >
                                    {entry.providerProfileId}
                                    <ExternalLink className="h-3 w-3 shrink-0" />
                                  </Link>
                                  <CopyId
                                    id={entry.providerProfileId}
                                    iconOnly
                                  />
                                </div>
                                <p className="dark:text-muted-foreground mt-1 text-xs text-gray-500">
                                  {entry.photoCount > 0
                                    ? `${entry.photoCount.toLocaleString()} photos, ${entry.anonymizedPhotoCount.toLocaleString()} blurred for SwipeRank`
                                    : "No photos in the export"}
                                </p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-sm">
                            <Badge
                              variant="outline"
                              title="Inferred from current gender and interested-in preference"
                            >
                              {formatSwipeRankOrientation(
                                entry.gender,
                                entry.interestedIn,
                              )}
                            </Badge>
                            <p className="dark:text-muted-foreground text-xs text-gray-500">
                              {entry.gender
                                ? entry.gender.charAt(0) +
                                  entry.gender.slice(1).toLowerCase()
                                : "Unknown"}
                              , age {entry.ageInPeriod ?? "N/A"}
                            </p>
                          </TableCell>
                          <TableCell className="text-sm">
                            {[entry.city, entry.region, entry.country]
                              .filter(Boolean)
                              .join(", ") || "N/A"}
                          </TableCell>
                          <TableCell className="text-right">
                            <p className="font-semibold tabular-nums">
                              {formatMatchYield(entry.matchRate)}
                            </p>
                          </TableCell>
                          <TableCell className="text-right text-sm tabular-nums">
                            {entry.matchRateNumerator.toLocaleString()} /{" "}
                            {entry.matchRateDenominator.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right text-sm">
                            <p>{entry.activeDays} active days</p>
                            <p className="dark:text-muted-foreground text-xs text-gray-500">
                              {entry.observedDays} observed
                            </p>
                          </TableCell>
                          <TableCell>
                            {entry.hasQualityAnomaly ? (
                              <Badge
                                title={entry.qualityFlags.join(", ")}
                                className="bg-amber-100 text-amber-900 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-950/40"
                              >
                                Review
                              </Badge>
                            ) : (
                              <Badge variant="outline">Clean</Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            {entry.aiReview ? (
                              <div className="max-w-72 space-y-1.5">
                                <Badge
                                  title={`${entry.aiReview.model} · ${new Date(entry.aiReview.reviewedAt).toLocaleString()}`}
                                  className={cn(
                                    entry.aiReview.verdict === "CLEAR" &&
                                      "bg-emerald-100 text-emerald-900 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-200 dark:hover:bg-emerald-950/40",
                                    entry.aiReview.verdict === "NEEDS_REVIEW" &&
                                      "bg-amber-100 text-amber-900 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-950/40",
                                    entry.aiReview.verdict ===
                                      "EXCLUDE_RECOMMENDED" &&
                                      "bg-red-100 text-red-900 hover:bg-red-100 dark:bg-red-950/40 dark:text-red-200 dark:hover:bg-red-950/40",
                                  )}
                                >
                                  {entry.aiReview.verdict === "CLEAR"
                                    ? "Clear"
                                    : entry.aiReview.verdict === "NEEDS_REVIEW"
                                      ? "Needs review"
                                      : "Exclude suggested"}
                                  {" · "}
                                  {Math.round(entry.aiReview.confidence * 100)}%
                                </Badge>
                                <p
                                  className="dark:text-muted-foreground line-clamp-3 text-xs leading-5 text-gray-600"
                                  title={`${entry.aiReview.summary}\n\n${entry.aiReview.recommendedAction}`}
                                >
                                  {entry.aiReview.summary}
                                </p>
                              </div>
                            ) : (
                              <Badge variant="outline">Unreviewed</Badge>
                            )}
                          </TableCell>
                          <TableCell className="dark:bg-card sticky right-0 z-[1] border-l bg-white shadow-[-8px_0_12px_-12px_rgba(15,23,42,0.35)]">
                            <div className="flex flex-col gap-2">
                              <ButtonLink
                                href={`/admin/insights/tinder/${entry.providerProfileId}`}
                                target="_blank"
                                variant="outline"
                                size="xs"
                                className="gap-1.5"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                View
                              </ButtonLink>
                              <Button
                                variant="outline"
                                size="xs"
                                className="gap-1.5 text-violet-800 dark:text-violet-200"
                                disabled={
                                  reviewMutation.isPending &&
                                  reviewMutation.variables?.profileId ===
                                    entry.profileId
                                }
                                onClick={() =>
                                  reviewMutation.mutate({
                                    profileId: entry.profileId,
                                    force: true,
                                  })
                                }
                              >
                                {reviewMutation.isPending &&
                                reviewMutation.variables?.profileId ===
                                  entry.profileId ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Sparkles className="h-3.5 w-3.5" />
                                )}
                                Review
                              </Button>
                              <Button
                                variant="outline"
                                size="xs"
                                className="gap-1.5 text-amber-800 dark:text-amber-200"
                                onClick={() =>
                                  openModeration({
                                    providerProfileId: entry.providerProfileId,
                                    excluded: true,
                                  })
                                }
                              >
                                <Ban className="h-3.5 w-3.5" />
                                Ban
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {reviewMutation.isError && (
        <p className="text-sm text-red-700 dark:text-red-400">
          Sonnet review failed: {reviewMutation.error.message}
        </p>
      )}

      {leaderboard?.fieldSize === 0 && (
        <Card>
          <CardContent className="dark:text-muted-foreground p-10 text-center text-gray-500">
            This period has facts, but no profiles meet the eligibility
            thresholds inside the selected cohort.
          </CardContent>
        </Card>
      )}

      {(leaderboard?.fieldSize ?? 0) > 0 && leaderboard && (
        <div className="flex items-center justify-between">
          <p className="dark:text-muted-foreground text-sm text-gray-500">
            Page {leaderboard.page} of {Math.max(leaderboard.totalPages, 1)}
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => void setView({ page: Math.max(1, page - 1) })}
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= leaderboard.totalPages}
              onClick={() => void setView({ page: page + 1 })}
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      <AlertDialog
        open={moderationTarget !== null}
        onOpenChange={(open) => {
          if (!open && !exclusionMutation.isPending) {
            setModerationTarget(null);
            setExclusionReason("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {moderationTarget?.excluded
                ? "Ban from SwipeRank?"
                : "Restore to SwipeRank?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {moderationTarget?.excluded
                ? "The profile’s data and facts stay intact for review, but future published seasons and benchmarks will exclude it."
                : "Future published seasons and benchmarks can include this profile again."}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <p className="dark:bg-background rounded-md bg-gray-50 p-2 font-mono text-xs break-all">
            {moderationTarget?.providerProfileId}
          </p>

          {moderationTarget?.excluded && (
            <div>
              <label
                htmlFor="swipe-rank-exclusion-reason"
                className="mb-2 block text-sm font-medium"
              >
                Review reason
              </label>
              <Textarea
                id="swipe-rank-exclusion-reason"
                value={exclusionReason}
                maxLength={500}
                placeholder="Why should this profile be excluded?"
                onChange={(event) => setExclusionReason(event.target.value)}
              />
              <p className="dark:text-muted-foreground mt-1 text-right text-xs text-gray-500">
                {exclusionReason.trim().length}/500
              </p>
            </div>
          )}

          {exclusionMutation.isError && (
            <p className="text-sm text-red-700 dark:text-red-400">
              {exclusionMutation.error.message}
            </p>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={exclusionMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <Button
              type="button"
              variant={moderationTarget?.excluded ? "destructive" : "default"}
              disabled={
                exclusionMutation.isPending ||
                (moderationTarget?.excluded === true &&
                  exclusionReason.trim().length < 3)
              }
              onClick={submitModeration}
            >
              {exclusionMutation.isPending
                ? "Saving…"
                : moderationTarget?.excluded
                  ? "Ban profile"
                  : "Restore profile"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ButtonLinkBack() {
  return (
    <Link href="/admin">
      <Button variant="ghost" size="sm" className="gap-2">
        <ArrowLeft className="h-4 w-4" />
        Back to Dashboard
      </Button>
    </Link>
  );
}

/** Applies on click. Clicking the active choice shows everyone again. */
function QuickFilter<Value extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string | null;
  options: { value: Value; label: string }[];
  onChange: (value: Value | null) => void;
}) {
  return (
    <div>
      <p className="dark:text-muted-foreground mb-2 text-sm font-medium text-gray-700">
        {label}
      </p>
      <ToggleGroup<Value>
        variant="outline"
        aria-label={label}
        value={options.flatMap((o) => (o.value === value ? [o.value] : []))}
        onValueChange={([next]) => onChange(next ?? null)}
      >
        {options.map((option) => (
          <ToggleGroupItem key={option.value} value={option.value}>
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: GenderFilter;
  onChange: (value: GenderFilter) => void;
}) {
  const controlId = `swipe-rank-${label.toLowerCase().replaceAll(" ", "-")}`;
  return (
    <div>
      <label
        htmlFor={controlId}
        className="dark:text-muted-foreground mb-2 block text-sm font-medium text-gray-700"
      >
        {label}
      </label>
      <SelectRoot
        value={value}
        onValueChange={(next) => next !== null && onChange(next)}
      >
        <SelectTrigger id={controlId}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="ALL">All</SelectItem>
          {GENDERS.map((gender) => (
            <SelectItem key={gender} value={gender}>
              {gender}
            </SelectItem>
          ))}
        </SelectContent>
      </SelectRoot>
    </div>
  );
}

function FilterInput({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "number";
}) {
  const controlId = `swipe-rank-${label.toLowerCase().replaceAll(" ", "-")}`;
  return (
    <div>
      <label
        htmlFor={controlId}
        className="dark:text-muted-foreground mb-2 block text-sm font-medium text-gray-700"
      >
        {label}
      </label>
      <Input
        id={controlId}
        type={type}
        min={type === "number" ? 18 : undefined}
        max={type === "number" ? 100 : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
