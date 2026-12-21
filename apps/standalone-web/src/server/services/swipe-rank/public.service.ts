import { createHmac } from "node:crypto";

import { sql } from "drizzle-orm";

import {
  PUBLIC_AGE_BANDS,
  type PublicLeaderboardFilters,
} from "@/lib/swipe-rank/public-filters";

import { env } from "@/env";
import { db } from "@/server/db";
import type { Gender } from "@/server/db/schema";

import { SWIPE_RANK_METRIC_VERSION } from "./constants";
import { swipeRankProfileStruckSql } from "./eligibility";
import {
  assertClosedSwipeRankPeriod,
  type SwipeRankPeriodBounds,
} from "./periods";

export const SWIPE_RANK_PUBLIC_MINIMUM_FIELD_SIZE = 25;
export const SWIPE_RANK_PUBLIC_PAGE_SIZE = 100;

export interface PublicSwipeRankEntry {
  entryKey: string;
  rank: number;
  topShare: number;
  matchYieldPercent: number;
  matches: number;
  rightSwipes: number;
  totalSwipes: number;
  activeDays: number;
  age: number | null;
  gender: Gender | null;
  interestedIn: Gender | null;
  city: string | null;
  region: string | null;
  country: string | null;
  seasonsRanked: number;
  observedHistoryDays: number;
  photoCount: number;
  /**
   * Face-blurred copies that passed the privacy review, in source order.
   * Source photos are never exposed; an empty list means none are ready.
   */
  blurredPhotoUrls: string[];
}

/** A board row for its owner's view: also the rank within the rows shown. */
export interface OwnerSwipeRankEntry extends PublicSwipeRankEntry {
  /** Rank within the rows this board shows (ties share a rank). */
  fieldRank: number;
}

type OwnerSwipeRankBoardSlice = Omit<PublicSwipeRankLeaderboard, "entries"> & {
  entries: OwnerSwipeRankEntry[];
};

export interface PublicSwipeRankLeaderboard {
  ready: boolean;
  metricVersion: string;
  period: SwipeRankPeriodBounds;
  asOf: string | null;
  minimumRateDenominator: number;
  minimumActiveDays: number;
  minimumPublicFieldSize: number;
  fieldSize: number | null;
  matchingCount: number | null;
  countsSuppressed: boolean;
  page: number;
  pageSize: number;
  totalPages: number;
  entries: PublicSwipeRankEntry[];
}

interface LeaderboardRow extends Record<string, unknown> {
  snapshot_id: string;
  profile_id: string | null;
  rank: number | string | null;
  field_rank: number | string | null;
  top_share: number | string | null;
  field_size: number | string;
  matching_count?: number | string;
  metric_value: number | string | null;
  metric_numerator: number | string | null;
  metric_denominator: number | string | null;
  like_rate_denominator: number | string | null;
  active_days: number | string | null;
  age_in_period: number | string | null;
  gender: Gender | null;
  interested_in: Gender | null;
  city: string | null;
  region: string | null;
  country: string | null;
  seasons_ranked: number | string | null;
  observed_history_days: number | string | null;
  photo_count: number | string | null;
  blurred_photo_urls: string[] | null;
  as_of: string | Date;
  minimum_rate_denominator: number | string;
  minimum_active_days: number | string;
}

interface PeriodRow extends Record<string, unknown> {
  period_kind: "MONTH" | "QUARTER" | "YEAR";
  period_start: string;
  period_end: string;
  as_of: string | Date;
  minimum_rate_denominator: number | string;
  minimum_active_days: number | string;
  field_size: number | string;
}

function isoString(value: Date | string): string {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function iso(value: Date | string | null): string | null {
  return value === null ? null : isoString(value);
}

function publicIdentitySecret(): string {
  const secret = env.SWIPE_RANK_PUBLIC_ID_SECRET ?? env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new Error(
      "SwipeRank public identities require SWIPE_RANK_PUBLIC_ID_SECRET or BETTER_AUTH_SECRET.",
    );
  }
  return secret;
}

export function getPublicSwipeRankPseudonym(
  profileId: string,
  secret: string,
): Pick<PublicSwipeRankEntry, "entryKey"> {
  if (!secret) {
    throw new Error("SwipeRank public identity secret must not be empty.");
  }
  const digest = createHmac("sha256", secret)
    .update(`swipe-rank:profile:${profileId}`)
    .digest("hex");
  return {
    entryKey: `entry_${digest.slice(0, 32)}`,
  };
}

/**
 * Which ranked rows the public may see, shared by the board and its
 * distribution so the two can never disagree. Expects `profile` (the
 * swipe_rank_profile) and `entry` (the swipe_rank_entry) in scope.
 */
/**
 * The public filters, plus the owner's exact peer field. `interestedIn` is
 * never accepted from a public caller: only the owner board sets it, to the
 * owner's own gender + interested-in field.
 */
type BoardFilters = Omit<PublicLeaderboardFilters, "gender"> & {
  gender?: Gender;
  interestedIn?: Gender | null;
};

function publicFieldConditions(filters: BoardFilters) {
  const ageBand = filters.ageBand
    ? PUBLIC_AGE_BANDS[filters.ageBand]
    : undefined;
  return sql`profile.is_synthetic = false
    AND profile.is_swipe_rank_excluded = false
    AND NOT ${swipeRankProfileStruckSql(sql`profile.id`, SWIPE_RANK_METRIC_VERSION)}
    ${filters.gender ? sql`AND profile.gender = ${filters.gender}` : sql``}
    ${ageBand ? sql`AND entry.age_in_period BETWEEN ${ageBand.min} AND ${ageBand.max}` : sql``}
    ${filters.interestedIn !== undefined ? sql`AND profile.interested_in IS NOT DISTINCT FROM ${filters.interestedIn}` : sql``}`;
}

export async function getPublicSwipeRankLeaderboard(input: {
  period: SwipeRankPeriodBounds;
  page: number;
  filters?: PublicLeaderboardFilters;
  metricVersion?: string;
}): Promise<PublicSwipeRankLeaderboard> {
  if (!Number.isSafeInteger(input.page) || input.page < 1) {
    throw new Error("SwipeRank page must be a positive integer.");
  }
  const board = await readSwipeRankBoard({
    period: input.period,
    filters: input.filters ?? {},
    metricVersion: input.metricVersion,
    offset: (input.page - 1) * SWIPE_RANK_PUBLIC_PAGE_SIZE,
    limit: SWIPE_RANK_PUBLIC_PAGE_SIZE,
    page: input.page,
  });
  // The public contract stays exactly the public fields.
  return {
    ...board,
    entries: board.entries.map(({ fieldRank, ...entry }) => {
      void fieldRank;
      return entry;
    }),
  };
}

/** A slice of the published board, in board order. */
async function readSwipeRankBoard(input: {
  period: SwipeRankPeriodBounds;
  filters: BoardFilters;
  metricVersion?: string;
  offset: number;
  limit: number;
  page: number;
}): Promise<OwnerSwipeRankBoardSlice> {
  assertClosedSwipeRankPeriod(input.period);
  const { filters, offset } = input;
  const metricVersion = input.metricVersion ?? SWIPE_RANK_METRIC_VERSION;
  const result = await db.execute<LeaderboardRow>(sql`
    WITH selected_snapshot AS (
      SELECT snapshot.*
      FROM swipe_rank_snapshot snapshot
      WHERE snapshot.data_provider = 'TINDER'
        AND snapshot.metric_key = 'MATCH_YIELD'
        AND snapshot.metric_version = ${metricVersion}
        AND snapshot.period_kind = ${input.period.kind}
        AND snapshot.period_start = ${input.period.start}::date
        AND snapshot.period_end = ${input.period.end}::date
        AND snapshot.status = 'PUBLISHED'
      ORDER BY snapshot.published_at DESC, snapshot.id DESC
      LIMIT 1
    ), season_counts AS (
      SELECT entry.profile_id, count(DISTINCT snapshot.period_start)::bigint
        AS seasons_ranked
      FROM swipe_rank_entry entry
      JOIN swipe_rank_snapshot snapshot ON snapshot.id = entry.snapshot_id
      WHERE snapshot.data_provider = 'TINDER'
        AND snapshot.metric_version = ${metricVersion}
        AND snapshot.period_kind = ${input.period.kind}
        AND snapshot.status = 'PUBLISHED'
      GROUP BY entry.profile_id
    ), field AS (
      SELECT
        entry.*,
        profile.gender,
        profile.interested_in,
        profile.city,
        profile.region,
        profile.country,
        season_counts.seasons_ranked,
        profile_media.photo_count,
        profile_media.blurred_photo_urls,
        row_number() OVER (ORDER BY entry.rank, entry.profile_id) AS row_number,
        rank() OVER (ORDER BY entry.metric_value DESC) AS field_rank
      FROM selected_snapshot snapshot
      JOIN swipe_rank_entry entry ON entry.snapshot_id = snapshot.id
      JOIN swipe_rank_profile profile ON profile.id = entry.profile_id
      JOIN season_counts ON season_counts.profile_id = entry.profile_id
      LEFT JOIN LATERAL (
        SELECT
          count(*)::bigint AS photo_count,
          array_agg(media.swipe_rank_anonymized_url ORDER BY media.id)
            FILTER (
              WHERE media.swipe_rank_image_review_status = 'APPROVED'
                AND media.swipe_rank_anonymized_url IS NOT NULL
            ) AS blurred_photo_urls
        FROM media
        WHERE media.tinder_profile_id = profile.provider_profile_id
          AND media.type IN ('image', 'photo')
      ) profile_media ON true
      WHERE ${publicFieldConditions(filters)}
    ), stats AS (
      SELECT
        snapshot.id AS snapshot_id,
        snapshot.published_at AS as_of,
        snapshot.minimum_rate_denominator,
        snapshot.minimum_active_days,
        snapshot.field_size::bigint AS field_size,
        (SELECT count(*)::bigint FROM field) AS matching_count
      FROM selected_snapshot snapshot
      GROUP BY snapshot.id, snapshot.published_at,
        snapshot.minimum_rate_denominator, snapshot.minimum_active_days,
        snapshot.field_size
    ), paged AS (
      SELECT field.*
      FROM field CROSS JOIN stats
      WHERE stats.field_size >= ${SWIPE_RANK_PUBLIC_MINIMUM_FIELD_SIZE}
      ORDER BY field.row_number
      LIMIT ${input.limit}
      OFFSET ${offset}
    )
    SELECT
      stats.*,
      paged.profile_id,
      paged.rank,
      paged.field_rank,
      paged.top_share,
      paged.metric_value,
      paged.metric_numerator,
      paged.metric_denominator,
      paged.like_rate_denominator,
      paged.active_days,
      paged.age_in_period,
      paged.gender,
      paged.interested_in,
      paged.city,
      paged.region,
      paged.country,
      paged.seasons_ranked,
      paged.observed_history_days,
      paged.photo_count,
      paged.blurred_photo_urls
    FROM stats
    LEFT JOIN paged ON true
    ORDER BY paged.row_number NULLS LAST
  `);

  const first = result.rows[0];
  const ready = Boolean(first?.snapshot_id);
  const fieldSize = first ? Number(first.field_size) : 0;
  const countsSuppressed = fieldSize < SWIPE_RANK_PUBLIC_MINIMUM_FIELD_SIZE;
  const matchingCount = Number(first?.matching_count ?? fieldSize);
  const secret = publicIdentitySecret();
  const entries = countsSuppressed
    ? []
    : result.rows.flatMap((row) => {
        if (
          row.profile_id === null ||
          row.rank === null ||
          row.top_share === null ||
          row.metric_value === null ||
          row.metric_numerator === null ||
          row.metric_denominator === null
        ) {
          return [];
        }
        return [
          {
            ...getPublicSwipeRankPseudonym(row.profile_id, secret),
            rank: Number(row.rank),
            topShare: Number(row.top_share),
            matchYieldPercent:
              Math.round(Number(row.metric_value) * 1_000) / 10,
            matches: Number(row.metric_numerator),
            rightSwipes: Number(row.metric_denominator),
            totalSwipes: Number(
              row.like_rate_denominator ?? row.metric_denominator,
            ),
            activeDays: Number(row.active_days ?? 0),
            age: row.age_in_period === null ? null : Number(row.age_in_period),
            gender: row.gender,
            interestedIn: row.interested_in,
            city: row.city,
            region: row.region,
            country: row.country,
            seasonsRanked: Number(row.seasons_ranked ?? 1),
            observedHistoryDays: Number(row.observed_history_days ?? 0),
            photoCount: Number(row.photo_count ?? 0),
            blurredPhotoUrls: row.blurred_photo_urls ?? [],
            fieldRank: Number(row.field_rank ?? row.rank),
          } satisfies OwnerSwipeRankEntry,
        ];
      });

  return {
    ready,
    metricVersion,
    period: input.period,
    asOf: iso(first?.as_of ?? null),
    minimumRateDenominator: Number(first?.minimum_rate_denominator ?? 100),
    minimumActiveDays: Number(first?.minimum_active_days ?? 5),
    minimumPublicFieldSize: SWIPE_RANK_PUBLIC_MINIMUM_FIELD_SIZE,
    fieldSize: countsSuppressed ? null : fieldSize,
    matchingCount: countsSuppressed ? null : matchingCount,
    countsSuppressed,
    page: input.page,
    pageSize: SWIPE_RANK_PUBLIC_PAGE_SIZE,
    totalPages: countsSuppressed
      ? 0
      : Math.ceil(matchingCount / SWIPE_RANK_PUBLIC_PAGE_SIZE),
    entries,
  };
}

export type OwnerSwipeRankBoardView = "top" | "around" | "peers";

const OWNER_BOARD_TOP_ROWS = 8;
const OWNER_BOARD_PEER_ROWS = 3;
const OWNER_BOARD_AROUND = 3;

/**
 * The public board as its owner sees it: the same rows anyone can read, plus
 * which one is theirs. "around" is the owner's row with three either side;
 * "peers" narrows the board to the owner's own gender + interested-in field.
 */
export async function getOwnerSwipeRankBoard(input: {
  providerProfileId: string;
  period: SwipeRankPeriodBounds;
  view: OwnerSwipeRankBoardView;
  gender?: "MALE" | "FEMALE";
  metricVersion?: string;
}) {
  assertClosedSwipeRankPeriod(input.period);
  const metricVersion = input.metricVersion ?? SWIPE_RANK_METRIC_VERSION;
  const owner = await db.execute<{
    id: string;
    gender: Gender | null;
    interested_in: Gender | null;
  }>(sql`
    SELECT profile.id, profile.gender, profile.interested_in
    FROM swipe_rank_profile profile
    WHERE profile.data_provider = 'TINDER'
      AND profile.provider_profile_id = ${input.providerProfileId}
      AND profile.is_synthetic = false
    LIMIT 1
  `);
  const me = owner.rows[0] ?? null;
  const filters: BoardFilters =
    input.view === "peers"
      ? me?.gender
        ? { gender: me.gender, interestedIn: me.interested_in }
        : {}
      : { gender: input.gender };

  // Where the owner's row sits in this board, if it is on it at all.
  const placed = me
    ? await db.execute<{ position: number | string }>(sql`
        WITH selected_snapshot AS (
          SELECT snapshot.id
          FROM swipe_rank_snapshot snapshot
          WHERE snapshot.data_provider = 'TINDER'
            AND snapshot.metric_key = 'MATCH_YIELD'
            AND snapshot.metric_version = ${metricVersion}
            AND snapshot.period_kind = ${input.period.kind}
            AND snapshot.period_start = ${input.period.start}::date
            AND snapshot.period_end = ${input.period.end}::date
            AND snapshot.status = 'PUBLISHED'
          ORDER BY snapshot.published_at DESC, snapshot.id DESC
          LIMIT 1
        ), field AS (
          SELECT
            entry.profile_id,
            row_number() OVER (ORDER BY entry.rank, entry.profile_id) AS position
          FROM selected_snapshot snapshot
          JOIN swipe_rank_entry entry ON entry.snapshot_id = snapshot.id
          JOIN swipe_rank_profile profile ON profile.id = entry.profile_id
          WHERE ${publicFieldConditions(filters)}
        )
        SELECT position FROM field WHERE profile_id = ${me.id}
      `)
    : null;
  const position = placed?.rows[0] ? Number(placed.rows[0].position) : null;

  const read = (offset: number, limit: number) =>
    readSwipeRankBoard({
      period: input.period,
      filters,
      metricVersion,
      offset,
      limit,
      page: 1,
    });

  const head =
    input.view === "around" && position !== null
      ? await read(
          Math.max(0, position - 1 - OWNER_BOARD_AROUND),
          OWNER_BOARD_AROUND * 2 + 1,
        )
      : await read(
          0,
          input.view === "peers" ? OWNER_BOARD_PEER_ROWS : OWNER_BOARD_TOP_ROWS,
        );
  const youKey = me
    ? getPublicSwipeRankPseudonym(me.id, publicIdentitySecret()).entryKey
    : null;
  const inHead = head.entries.some((entry) => entry.entryKey === youKey);
  const pinned =
    position !== null && !inHead
      ? ((await read(position - 1, 1)).entries[0] ?? null)
      : null;

  return {
    ready: head.ready,
    countsSuppressed: head.countsSuppressed,
    fieldSize: head.fieldSize,
    matchingCount: head.matchingCount,
    youKey: position === null ? null : youKey,
    youPosition: position,
    entries: head.entries,
    /** The owner's row when it is not already among `entries`. */
    pinned,
  };
}

export async function listPublicSwipeRankPeriods(
  metricVersion = SWIPE_RANK_METRIC_VERSION,
) {
  const result = await db.execute<PeriodRow>(sql`
    WITH latest AS (
      SELECT DISTINCT ON (snapshot.period_kind, snapshot.period_start) snapshot.*
      FROM swipe_rank_snapshot snapshot
      WHERE snapshot.data_provider = 'TINDER'
        AND snapshot.metric_key = 'MATCH_YIELD'
        AND snapshot.metric_version = ${metricVersion}
        AND snapshot.status = 'PUBLISHED'
      ORDER BY snapshot.period_kind, snapshot.period_start, snapshot.published_at DESC, snapshot.id DESC
    )
    SELECT
      latest.period_start::text,
      latest.period_end::text,
      latest.period_kind,
      latest.published_at AS as_of,
      latest.minimum_rate_denominator,
      latest.minimum_active_days,
      latest.field_size::bigint AS field_size
    FROM latest
    WHERE latest.field_size >= ${SWIPE_RANK_PUBLIC_MINIMUM_FIELD_SIZE}
    ORDER BY latest.period_start DESC, latest.period_kind
  `);

  return {
    metricVersion,
    minimumPublicFieldSize: SWIPE_RANK_PUBLIC_MINIMUM_FIELD_SIZE,
    periods: result.rows.map((row) => ({
      period: {
        kind: row.period_kind,
        start: row.period_start,
        end: row.period_end,
      },
      asOf: isoString(row.as_of),
      minimumRateDenominator: Number(row.minimum_rate_denominator),
      minimumActiveDays: Number(row.minimum_active_days),
      fieldSize: Number(row.field_size),
    })),
  };
}

export const SWIPE_RANK_DISTRIBUTION_BIN_WIDTH_PERCENT = 2;

export interface PublicSwipeRankDistributionBin {
  fromPercent: number;
  /** Null on the last bin, which holds every rate at or above fromPercent. */
  toPercent: number | null;
  count: number;
}

export interface PublicSwipeRankDistributionShape {
  binWidthPercent: number;
  bins: PublicSwipeRankDistributionBin[];
  medianPercent: number;
  /** The lowest match rate inside the top 10% of the field. */
  top10FromPercent: number;
  /** The lowest match rate inside the top 1% of the field. */
  top1FromPercent: number;
}

/** Medians of one group of ranked profiles in a season. */
export interface SwipeRankGroupMedians {
  rightSwipes: number;
  activeDays: number;
  photos: number;
}

export interface PublicSwipeRankDistribution extends Partial<PublicSwipeRankDistributionShape> {
  /** The whole filtered field next to its top 10% by match rate. */
  medians?: {
    field: SwipeRankGroupMedians;
    top10: SwipeRankGroupMedians & { count: number };
  };
  ready: boolean;
  metricVersion: string;
  period: SwipeRankPeriodBounds;
  asOf: string | null;
  minimumPublicFieldSize: number;
  fieldSize: number | null;
  matchingCount: number | null;
  suppressed: boolean;
}

interface DistributionRow extends Record<string, unknown> {
  snapshot_id: string;
  as_of: string | Date;
  field_size: number | string;
  metric_values: (number | string)[] | null;
  field_right_swipes: number | string | null;
  field_active_days: number | string | null;
  field_photos: number | string | null;
  top10_right_swipes: number | string | null;
  top10_active_days: number | string | null;
  top10_photos: number | string | null;
  top10_count: number | string | null;
}

function roundPercent(value: number) {
  return Math.round(value * 10) / 10;
}

/**
 * Bins observed match rates (fractions) into fixed-width percentage bands,
 * with the long tail of rare, high rates sharing the last band.
 */
export function buildSwipeRankDistribution(
  matchYields: readonly number[],
  binWidthPercent = SWIPE_RANK_DISTRIBUTION_BIN_WIDTH_PERCENT,
): PublicSwipeRankDistributionShape {
  if (matchYields.length === 0) {
    throw new Error("A SwipeRank distribution needs at least one rate.");
  }
  const ascending = matchYields
    .map((value) => value * 100)
    .sort((a, b) => a - b);
  const n = ascending.length;
  const fromTop = (share: number) =>
    ascending[n - Math.max(1, Math.ceil(n * share))]!;
  const median = ascending[Math.ceil(n * 0.5) - 1]!;
  const top10 = fromTop(0.1);
  const top1 = fromTop(0.01);

  // Match rates are heavily skewed, so the range stops at twice the top-10%
  // line (or at the top-1% line, if lower) and the long tail shares the last band.
  const reach = Math.min(top1, top10 * 2);
  const upper = Math.min(
    100,
    Math.max(
      20,
      Math.ceil(reach / binWidthPercent) * binWidthPercent + binWidthPercent,
    ),
  );
  const bandCount = Math.round(upper / binWidthPercent);
  const counts = Array.from({ length: bandCount + 1 }, () => 0);
  for (const percent of ascending) {
    const band = Math.min(bandCount, Math.floor(percent / binWidthPercent));
    counts[Math.max(0, band)]! += 1;
  }

  return {
    binWidthPercent,
    bins: counts.map((count, index) => ({
      fromPercent: index * binWidthPercent,
      toPercent: index === bandCount ? null : (index + 1) * binWidthPercent,
      count,
    })),
    medianPercent: roundPercent(median),
    top10FromPercent: roundPercent(top10),
    top1FromPercent: roundPercent(top1),
  };
}

/**
 * The shape of a published season's public field. Every rate in it is
 * already on the public board under the same filters, so the counts add
 * nothing a visitor could not total by paging the board. Fields below the
 * public minimum stay hidden, filtered or not.
 */
export async function getPublicSwipeRankDistribution(input: {
  period: SwipeRankPeriodBounds;
  filters?: PublicLeaderboardFilters;
  metricVersion?: string;
}): Promise<PublicSwipeRankDistribution> {
  assertClosedSwipeRankPeriod(input.period);
  const filters = input.filters ?? {};
  const metricVersion = input.metricVersion ?? SWIPE_RANK_METRIC_VERSION;
  const result = await db.execute<DistributionRow>(sql`
    WITH selected_snapshot AS (
      SELECT snapshot.*
      FROM swipe_rank_snapshot snapshot
      WHERE snapshot.data_provider = 'TINDER'
        AND snapshot.metric_key = 'MATCH_YIELD'
        AND snapshot.metric_version = ${metricVersion}
        AND snapshot.period_kind = ${input.period.kind}
        AND snapshot.period_start = ${input.period.start}::date
        AND snapshot.period_end = ${input.period.end}::date
        AND snapshot.status = 'PUBLISHED'
      ORDER BY snapshot.published_at DESC, snapshot.id DESC
      LIMIT 1
    ), field AS (
      SELECT
        entry.metric_value,
        entry.metric_denominator,
        entry.active_days,
        profile_media.photo_count,
        cume_dist() OVER (ORDER BY entry.metric_value DESC) AS from_top
      FROM selected_snapshot snapshot
      JOIN swipe_rank_entry entry ON entry.snapshot_id = snapshot.id
      JOIN swipe_rank_profile profile ON profile.id = entry.profile_id
      LEFT JOIN LATERAL (
        SELECT count(*)::bigint AS photo_count
        FROM media
        WHERE media.tinder_profile_id = profile.provider_profile_id
          AND media.type IN ('image', 'photo')
      ) profile_media ON true
      WHERE entry.rank IS NOT NULL
        AND entry.metric_value IS NOT NULL
        AND ${publicFieldConditions(filters)}
    )
    SELECT
      snapshot.id AS snapshot_id,
      snapshot.published_at AS as_of,
      snapshot.field_size::bigint AS field_size,
      groups.*
    FROM selected_snapshot snapshot
    CROSS JOIN LATERAL (
      SELECT
        array_agg(metric_value ORDER BY metric_value) AS metric_values,
        percentile_disc(0.5) WITHIN GROUP (ORDER BY metric_denominator)
          AS field_right_swipes,
        percentile_disc(0.5) WITHIN GROUP (ORDER BY active_days)
          AS field_active_days,
        percentile_disc(0.5) WITHIN GROUP (ORDER BY photo_count)
          AS field_photos,
        percentile_disc(0.5) WITHIN GROUP (ORDER BY metric_denominator)
          FILTER (WHERE from_top <= 0.1) AS top10_right_swipes,
        percentile_disc(0.5) WITHIN GROUP (ORDER BY active_days)
          FILTER (WHERE from_top <= 0.1) AS top10_active_days,
        percentile_disc(0.5) WITHIN GROUP (ORDER BY photo_count)
          FILTER (WHERE from_top <= 0.1) AS top10_photos,
        count(*) FILTER (WHERE from_top <= 0.1) AS top10_count
      FROM field
    ) groups
  `);

  const row = result.rows[0];
  const base = {
    ready: Boolean(row?.snapshot_id),
    metricVersion,
    period: input.period,
    asOf: iso(row?.as_of ?? null),
    minimumPublicFieldSize: SWIPE_RANK_PUBLIC_MINIMUM_FIELD_SIZE,
  };
  const fieldSize = row ? Number(row.field_size) : 0;
  const values = (row?.metric_values ?? []).map(Number);
  if (
    fieldSize < SWIPE_RANK_PUBLIC_MINIMUM_FIELD_SIZE ||
    values.length < SWIPE_RANK_PUBLIC_MINIMUM_FIELD_SIZE
  ) {
    return { ...base, fieldSize: null, matchingCount: null, suppressed: true };
  }
  return {
    ...base,
    fieldSize,
    matchingCount: values.length,
    suppressed: false,
    ...buildSwipeRankDistribution(values),
    medians: {
      field: {
        rightSwipes: Number(row!.field_right_swipes),
        activeDays: Number(row!.field_active_days),
        photos: Number(row!.field_photos),
      },
      top10: {
        rightSwipes: Number(row!.top10_right_swipes),
        activeDays: Number(row!.top10_active_days),
        photos: Number(row!.top10_photos),
        count: Number(row!.top10_count),
      },
    },
  };
}
