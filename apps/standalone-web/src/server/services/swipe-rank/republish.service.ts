import { and, eq, ne, sql } from "drizzle-orm";

import { db, withAdvisoryLockTransaction } from "@/server/db";
import { swipeRankSnapshotTable } from "@/server/db/schema";

import { SWIPE_RANK_METRIC_VERSION } from "./constants";
import {
  SWIPE_RANK_ELIGIBILITY_VERSION,
  getSwipeRankEligibility,
  swipeRankProfileStruckSql,
} from "./eligibility";
import {
  currentUtcMonthStart,
  type ClosedSwipeRankPeriodBounds,
} from "./periods";
import { SWIPE_RANK_PUBLICATION_LOCK } from "./publication.service";
import { invalidatePublicSwipeRankCache } from "./public-cache";
import { recomputeTinderSwipeRankFacts } from "./recompute.service";
import { createGlobalSwipeRankSnapshot } from "./snapshot.service";
import { validateTinderSwipeRankFacts } from "./validate.service";

interface StalePeriodRow extends Record<string, unknown> {
  period_kind: "MONTH" | "QUARTER" | "YEAR";
  period_start: string;
  period_end: string;
  eligibility_version: string;
  field_size: number | string;
}

interface PreviewRow extends Record<string, unknown> {
  eligible: number | string;
  matches_exceed_likes: number | string;
  struck_elsewhere: number | string;
}

export interface SwipeRankRepublishPeriod {
  period: ClosedSwipeRankPeriodBounds;
  previousEligibilityVersion: string;
  previousFieldSize: number;
  /** Rows the current rule leaves out for more matches than right swipes. */
  matchesExceedLikes: number;
  /** Rows that pass this season but lose it to a strike in another season. */
  struckElsewhere: number;
  fieldSize: number;
  snapshotId?: string;
  archivedSnapshots?: number;
}

/**
 * Published seasons whose live edition predates the current eligibility
 * version. With `all`, every published season.
 */
async function listSeasonsToRepublish(all: boolean) {
  const result = await db.execute<StalePeriodRow>(sql`
    WITH latest AS (
      SELECT DISTINCT ON (snapshot.period_kind, snapshot.period_start)
        snapshot.*
      FROM swipe_rank_snapshot snapshot
      WHERE snapshot.data_provider = 'TINDER'
        AND snapshot.metric_key = 'MATCH_YIELD'
        AND snapshot.metric_version = ${SWIPE_RANK_METRIC_VERSION}
        AND snapshot.status = 'PUBLISHED'
      ORDER BY snapshot.period_kind, snapshot.period_start,
        snapshot.published_at DESC, snapshot.id DESC
    )
    SELECT
      period_kind,
      period_start::text,
      period_end::text,
      eligibility_version,
      field_size
    FROM latest
    WHERE ${all} OR eligibility_version <> ${SWIPE_RANK_ELIGIBILITY_VERSION}
    ORDER BY period_start, period_kind
  `);
  return result.rows;
}

/** Field size and match-rate exclusions the current rule gives working facts. */
async function previewSeason(period: ClosedSwipeRankPeriodBounds) {
  const eligibility = getSwipeRankEligibility(period.kind);
  const result = await db.execute<PreviewRow>(sql`
    WITH sampled AS (
      SELECT fact.*
      FROM swipe_rank_period_fact fact
      JOIN swipe_rank_profile profile ON profile.id = fact.profile_id
      WHERE profile.data_provider = 'TINDER'
        AND profile.is_synthetic = false
        AND profile.is_swipe_rank_excluded = false
        AND fact.metric_version = ${SWIPE_RANK_METRIC_VERSION}
        AND fact.period_kind = ${period.kind}
        AND fact.period_start = ${period.start}::date
        AND fact.match_rate_denominator >= ${eligibility.minimumRateDenominator}
        AND fact.active_days >= ${eligibility.minimumActiveDays}
        AND fact.match_rate IS NOT NULL
    ), judged AS (
      SELECT
        match_rate_numerator
          > match_rate_denominator * ${eligibility.maximumMatchRate}
          AS over_rule,
        ${swipeRankProfileStruckSql(sql`sampled.profile_id`, SWIPE_RANK_METRIC_VERSION)}
          AS struck
      FROM sampled
    )
    SELECT
      count(*) FILTER (WHERE NOT struck)::int AS eligible,
      count(*) FILTER (WHERE over_rule)::int AS matches_exceed_likes,
      count(*) FILTER (WHERE struck AND NOT over_rule)::int AS struck_elsewhere
    FROM judged
  `);
  const row = result.rows[0];
  return {
    fieldSize: Number(row?.eligible ?? 0),
    matchesExceedLikes: Number(row?.matches_exceed_likes ?? 0),
    struckElsewhere: Number(row?.struck_elsewhere ?? 0),
  };
}

/**
 * Re-run published seasons under the current eligibility rule.
 *
 * Season creation already applies the rule to every newly closed season. This
 * job brings older editions in line after a rule change, and is safe to run
 * again: seasons already on the current version are skipped. One FULL build
 * feeds every new edition; each superseded edition is archived, not deleted.
 */
export async function republishTinderSwipeRankSeasons(input: {
  write: boolean;
  all?: boolean;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  const stale = await listSeasonsToRepublish(input.all ?? false);
  const seasons = stale.map((row) => ({
    period: {
      kind: row.period_kind,
      start: row.period_start,
      end: row.period_end,
    } satisfies ClosedSwipeRankPeriodBounds,
    previousEligibilityVersion: row.eligibility_version,
    previousFieldSize: Number(row.field_size),
  }));

  if (!input.write || seasons.length === 0) {
    const periods: SwipeRankRepublishPeriod[] = [];
    for (const season of seasons) {
      periods.push({ ...season, ...(await previewSeason(season.period)) });
    }
    return {
      write: false,
      eligibilityVersion: SWIPE_RANK_ELIGIBILITY_VERSION,
      periods,
    };
  }

  return withAdvisoryLockTransaction(SWIPE_RANK_PUBLICATION_LOCK, async () => {
    const closedBefore = currentUtcMonthStart(now);
    const build = await recomputeTinderSwipeRankFacts({
      metricVersion: SWIPE_RANK_METRIC_VERSION,
      closedBefore,
    });
    const validation = await validateTinderSwipeRankFacts(
      build.metricVersion,
      closedBefore,
    );
    if (!validation.valid) {
      throw new Error(
        `SwipeRank validation failed for republish build ${build.buildId}.`,
      );
    }

    const periods: SwipeRankRepublishPeriod[] = [];
    for (const season of seasons) {
      const preview = await previewSeason(season.period);
      const snapshot = await createGlobalSwipeRankSnapshot({
        period: season.period,
        expectedBuildId: build.buildId,
        publish: true,
        metricVersion: build.metricVersion,
      });
      const archived = await db
        .update(swipeRankSnapshotTable)
        .set({ status: "ARCHIVED" })
        .where(
          and(
            eq(swipeRankSnapshotTable.dataProvider, "TINDER"),
            eq(swipeRankSnapshotTable.metricKey, "MATCH_YIELD"),
            eq(swipeRankSnapshotTable.metricVersion, build.metricVersion),
            eq(swipeRankSnapshotTable.periodKind, season.period.kind),
            eq(swipeRankSnapshotTable.periodStart, season.period.start),
            eq(swipeRankSnapshotTable.status, "PUBLISHED"),
            ne(swipeRankSnapshotTable.id, snapshot.snapshotId),
          ),
        )
        .returning({ id: swipeRankSnapshotTable.id });
      periods.push({
        ...season,
        matchesExceedLikes: preview.matchesExceedLikes,
        struckElsewhere: preview.struckElsewhere,
        fieldSize: snapshot.fieldSize,
        snapshotId: snapshot.snapshotId,
        archivedSnapshots: archived.length,
      });
    }
    invalidatePublicSwipeRankCache();
    return {
      write: true,
      eligibilityVersion: SWIPE_RANK_ELIGIBILITY_VERSION,
      buildId: build.buildId,
      periods,
    };
  });
}
