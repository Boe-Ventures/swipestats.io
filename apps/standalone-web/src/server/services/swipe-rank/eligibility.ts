import { type SQL, sql } from "drizzle-orm";

import type { SwipeRankPeriodKind } from "@/server/db/schema";

/**
 * v2 added one credibility rule to the v1 sample minimums: a season with more
 * matches than right swipes is not ranked. v3 makes it a profile rule ("one
 * strike"): when any season with a full sample shows more matches than right
 * swipes, the export counts matches we cannot tie to swipes, so the profile is
 * unranked in every season. The facts are kept; rows are only left out of the
 * published field.
 */
export const SWIPE_RANK_ELIGIBILITY_VERSION = "swipe-rank-eligibility-v3";

export interface SwipeRankEligibilityThreshold {
  minimumRateDenominator: number;
  minimumActiveDays: number;
  /** Highest rankable matches / right swipes. 1 means matches ≤ likes. */
  maximumMatchRate: number;
}

export const SWIPE_RANK_ELIGIBILITY_THRESHOLDS = {
  MONTH: {
    minimumRateDenominator: 100,
    minimumActiveDays: 5,
    maximumMatchRate: 1,
  },
  QUARTER: {
    minimumRateDenominator: 250,
    minimumActiveDays: 15,
    maximumMatchRate: 1,
  },
  YEAR: {
    minimumRateDenominator: 500,
    minimumActiveDays: 40,
    maximumMatchRate: 1,
  },
} as const;

export type SwipeRankIneligibleReason = "LOW_SAMPLE" | "MATCHES_EXCEED_LIKES";

export function getSwipeRankEligibility(
  periodKind: SwipeRankPeriodKind,
): SwipeRankEligibilityThreshold {
  if (periodKind === "ALL_TIME") {
    throw new Error("SwipeRank does not publish all-time seasons.");
  }
  return SWIPE_RANK_ELIGIBILITY_THRESHOLDS[periodKind];
}

/**
 * True when the profile has a strike: any season of this metric version that
 * meets its sample minimums but shows more matches than right swipes.
 * `profileId` is the SQL expression for swipe_rank_profile.id in the caller.
 */
export function swipeRankProfileStruckSql(
  profileId: SQL,
  metricVersion: string,
): SQL {
  const seasons = sql.join(
    Object.entries(SWIPE_RANK_ELIGIBILITY_THRESHOLDS).map(
      ([kind, threshold]) => {
        return sql`(
        strike.period_kind = ${kind}
        AND strike.match_rate_denominator >= ${threshold.minimumRateDenominator}
        AND strike.active_days >= ${threshold.minimumActiveDays}
        AND strike.match_rate_numerator
          > strike.match_rate_denominator * ${threshold.maximumMatchRate}
      )`;
      },
    ),
    sql` OR `,
  );
  return sql`EXISTS (
    SELECT 1
    FROM swipe_rank_period_fact strike
    WHERE strike.profile_id = ${profileId}
      AND strike.metric_version = ${metricVersion}
      AND (${seasons})
  )`;
}

export function evaluateSwipeRankEligibility(input: {
  periodKind: SwipeRankPeriodKind;
  rateDenominator: number;
  activeDays: number;
  /** Matches in the season; omitted when only the sample is known. */
  rateNumerator?: number;
  /** Another season of this profile already broke the match rule. */
  profileStruck?: boolean;
}) {
  const threshold = getSwipeRankEligibility(input.periodKind);
  const denominatorEligible =
    input.rateDenominator >= threshold.minimumRateDenominator;
  const activeDaysEligible = input.activeDays >= threshold.minimumActiveDays;
  const matchRateEligible =
    input.profileStruck !== true &&
    (input.rateNumerator === undefined ||
      input.rateNumerator <=
        input.rateDenominator * threshold.maximumMatchRate);
  const eligible =
    denominatorEligible && activeDaysEligible && matchRateEligible;
  const reason: SwipeRankIneligibleReason | null = eligible
    ? null
    : !denominatorEligible || !activeDaysEligible
      ? "LOW_SAMPLE"
      : "MATCHES_EXCEED_LIKES";

  return {
    ...threshold,
    denominatorEligible,
    activeDaysEligible,
    matchRateEligible,
    eligible,
    reason,
  };
}
