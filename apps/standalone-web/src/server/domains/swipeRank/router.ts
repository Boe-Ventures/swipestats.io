import { z } from "zod";
import { DomainError } from "@/server/domains/error";

import { genderEnum } from "@/server/db/schema";
import { assertClosedSwipeRankPeriod } from "@/server/services/swipe-rank/periods";
import { getTinderSwipeRankBenchmark } from "@/server/services/swipe-rank/benchmark.service";
import {
  cachedPublicSwipeRankDistribution,
  cachedPublicSwipeRankLeaderboard,
  cachedPublicSwipeRankPeriods,
} from "@/server/services/swipe-rank/public-cached";
import { getOwnerSwipeRankBoard } from "@/server/services/swipe-rank/public.service";
import {
  getAdminSwipeRankLeaderboard,
  getTinderSwipeRankPlacement,
  getTinderSwipeRankSummary,
  listTinderSwipeRankProfilePeriods,
  listAdminSwipeRankPeriods,
} from "@/server/services/swipe-rank/product.service";
import {
  listTinderSwipeRankExclusions,
  setTinderSwipeRankExclusion,
} from "@/server/services/swipe-rank/exclusion.service";
import { reviewSwipeRankProfile } from "@/server/services/swipe-rank/ai-review.service";

import {
  adminProcedure,
  publicProcedure,
  tinderBenchmarkProcedure,
  tinderProfileOwnerProcedure,
} from "../procedure";

const filtersSchema = z
  .object({
    gender: z.enum(genderEnum.enumValues).optional(),
    interestedIn: z.enum(genderEnum.enumValues).optional(),
    orientation: z.enum(["STRAIGHT", "GAY"]).optional(),
    ageMin: z.number().int().min(18).max(100).optional(),
    ageMax: z.number().int().min(18).max(100).optional(),
    country: z.string().trim().min(1).max(100).optional(),
    region: z.string().trim().min(1).max(100).optional(),
    city: z.string().trim().min(1).max(100).optional(),
  })
  .refine(
    ({ ageMin, ageMax }) =>
      ageMin === undefined || ageMax === undefined || ageMin <= ageMax,
    { message: "ageMin must be less than or equal to ageMax" },
  );

/**
 * Owner-facing comparisons intentionally expose only two stable fields:
 * everyone, or the exact gender + interested-in peer field shown in-product.
 * Arbitrary geographic and age intersections remain admin/script-only because
 * repeated owner queries could otherwise be differenced to recover small
 * cohorts even when every individual response satisfies the k-floor.
 */
const ownerBenchmarkFiltersSchema = z
  .object({
    gender: z.enum(genderEnum.enumValues),
    interestedIn: z.enum(genderEnum.enumValues),
  })
  .strict();

const periodSchema = z
  .object({
    kind: z.enum(["MONTH", "QUARTER", "YEAR"]),
    start: z.string().date(),
    end: z.string().date(),
  })
  .superRefine((period, ctx) => {
    try {
      assertClosedSwipeRankPeriod(period);
    } catch (error) {
      ctx.addIssue({
        code: "custom",
        message:
          error instanceof Error ? error.message : "Invalid SwipeRank period",
      });
    }
  });

/** The only filters the public board offers; the distribution reuses them. */
const publicFiltersSchema = z
  .object({
    gender: z.enum(["MALE", "FEMALE"]).optional(),
    ageBand: z.enum(["18-24", "25-34", "35-44", "45-54", "55+"]).optional(),
  })
  .strict();

export const swipeRankRouter = {
  /** Private: the owner may read their latest Tinder placements. */
  summary: tinderProfileOwnerProcedure.handler(async ({ input }) => {
    return getTinderSwipeRankSummary(input.tinderId);
  }),

  /** Private: all historical seasons with facts for this owner. */
  availablePeriods: tinderProfileOwnerProcedure.handler(async ({ input }) => {
    return listTinderSwipeRankProfilePeriods(input.tinderId);
  }),

  /** Private: frozen placement for one published closed season. */
  placement: tinderProfileOwnerProcedure
    .input(z.object({ period: periodSchema }))
    .handler(async ({ input }) => {
      return getTinderSwipeRankPlacement(input.tinderId, input.period);
    }),

  /** Private: the public board with the owner's own row marked. */
  ownerBoard: tinderProfileOwnerProcedure
    .input(
      z.object({
        period: periodSchema,
        view: z.enum(["top", "around", "peers"]),
        gender: z.enum(["MALE", "FEMALE"]).optional(),
      }),
    )
    .handler(async ({ input }) => {
      return getOwnerSwipeRankBoard({
        providerProfileId: input.tinderId,
        period: input.period,
        view: input.view,
        gender: input.gender,
      });
    }),

  /** Private: period-correct distributions for the owner and a chosen field. */
  benchmark: tinderBenchmarkProcedure
    .input(
      z.object({
        period: periodSchema,
        filters: ownerBenchmarkFiltersSchema.optional(),
      }),
    )
    .handler(async ({ input }) => {
      return getTinderSwipeRankBenchmark({
        providerProfileId: input.tinderId,
        period: input.period,
        filters: input.filters,
      });
    }),

  /** Public: every eligible row, linked across seasons by a stable pseudonym. */
  publicLeaderboard: publicProcedure
    .input(
      z.object({
        period: periodSchema,
        page: z.number().int().min(1).max(10_000).default(1),
        filters: publicFiltersSchema.optional(),
      }),
    )
    .handler(async ({ input }) => {
      return cachedPublicSwipeRankLeaderboard({
        ...input,
      });
    }),

  /** Public: binned match rates of the same rows the board shows. */
  publicDistribution: publicProcedure
    .input(
      z.object({
        period: periodSchema,
        filters: publicFiltersSchema.optional(),
      }),
    )
    .handler(async ({ input }) => {
      return cachedPublicSwipeRankDistribution(input);
    }),

  /** Public: aggregate-only observed periods whose comparison field is safe. */
  publicAvailablePeriods: publicProcedure.handler(async () => {
    return cachedPublicSwipeRankPeriods();
  }),

  /** Private admin period inventory; no publication state is implied. */
  adminAvailablePeriods: adminProcedure
    .input(
      z.object({
        filters: filtersSchema.optional(),
      }),
    )
    .handler(async ({ input }) => {
      return listAdminSwipeRankPeriods(input.filters);
    }),

  /** Private filter-aware leaderboard over versioned facts. */
  adminLeaderboard: adminProcedure
    .input(
      z.object({
        period: periodSchema,
        filters: filtersSchema.optional(),
        aiReview: z
          .enum([
            "ALL",
            "UNREVIEWED",
            "CLEAR",
            "NEEDS_REVIEW",
            "EXCLUDE_RECOMMENDED",
          ])
          .default("ALL"),
        hasMedia: z.boolean().default(false),
        page: z.number().int().min(1).default(1),
        limit: z.number().int().min(1).max(100).default(50),
      }),
    )
    .handler(async ({ input }) => {
      return getAdminSwipeRankLeaderboard(input);
    }),

  /** Private admin: current manual removals from every published field. */
  adminExclusions: adminProcedure.handler(async () => {
    return listTinderSwipeRankExclusions();
  }),

  /** Private admin: the browser form and CLI share the same service contract. */
  setAdminExclusion: adminProcedure
    .input(
      z
        .object({
          providerProfileId: z.string().trim().min(1),
          excluded: z.boolean(),
          reason: z.string().trim().min(3).max(500).optional(),
        })
        .refine((value) => !value.excluded || value.reason !== undefined, {
          path: ["reason"],
          message: "A review reason is required to exclude a profile.",
        }),
    )
    .handler(async ({ context: ctx, input }) => {
      const actorId = ctx.session?.user.id;
      if (!actorId) {
        throw new DomainError({ code: "UNAUTHORIZED" });
      }
      return setTinderSwipeRankExclusion({
        ...input,
        actor: `admin:${actorId}`,
      });
    }),

  /** Private admin: Sonnet review with a reversible hold for non-clear cases. */
  reviewAdminProfile: adminProcedure
    .input(
      z.object({
        profileId: z.string().trim().min(1),
        force: z.boolean().default(true),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      const actorId = ctx.session?.user.id;
      if (!actorId) throw new DomainError({ code: "UNAUTHORIZED" });
      return reviewSwipeRankProfile({
        profileId: input.profileId,
        actor: `admin:${actorId}`,
        force: input.force,
      });
    }),
};
