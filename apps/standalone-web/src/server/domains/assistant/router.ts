import { call } from "@orpc/server";
import { and, desc, eq, gte, lt, max, min } from "drizzle-orm";
import { z } from "zod";
import {
  assistantThreadTable,
  hingeProfileTable,
  tinderProfileTable,
  tinderUsageTable,
} from "@/server/db/schema";
import {
  summarizeHingeCsvActivity,
  type HingeCsvActivity,
  type HingeCsvTable,
} from "@/lib/hinge/csv-activity";
import { DomainError } from "../error";
import { userRouter } from "../user/router";
import { canAccessFeature } from "@/server/services/gating.service";
import { getAiUsage } from "@/server/services/ai-usage.service";
import { getOpeningLineAnalysis } from "@/server/services/opening-line-analysis.service";

import { assistantAccountProcedure, assistantToolProcedure } from "./procedure";

import { assistantDataProcedures, profileShape } from "./data";

/** A table missing from the upload is unknown, not zero. */
function hingeCsvMetrics(activity: HingeCsvActivity) {
  const { counts, tables, activeDays, conversations } =
    summarizeHingeCsvActivity(activity);
  const has = (table: HingeCsvTable) => tables.includes(table);
  const received = counts.MESSAGE_RECEIVED + counts.VOICE_NOTE_RECEIVED;
  return {
    activeDays,
    likesSent: has("match_likes") ? counts.LIKE : null,
    rosesSent: has("match_roses") ? counts.ROSE : null,
    skips: has("match_skips") ? counts.SKIP : null,
    conversations: has("chat_message") ? conversations : null,
    messagesSent: has("chat_message")
      ? counts.MESSAGE_SENT + counts.VOICE_NOTE_SENT
      : null,
    // Exports from before November 2026 hold only sent messages.
    messagesReceived: received || null,
  };
}

export const assistantRouter = {
  ...assistantDataProcedures,
  openingLines: assistantToolProcedure
    .input(
      z.object({
        provider: z.enum(["TINDER", "HINGE"]),
        profileId: z.string().min(1).max(100),
      }),
    )
    .handler(({ context, input }) =>
      getOpeningLineAnalysis(context.db, context.session.user.id, input),
    ),
  access: assistantAccountProcedure
    .input(z.object({}))
    .handler(async ({ context }) => {
      const paid = canAccessFeature(context.user, "aiRoast");
      return {
        allowed: true,
        paid,
        usage: paid ? await getAiUsage(context.db, context.user) : null,
        freeReplyAvailable: !context.user.assistantFreeReplyUsedAt,
      };
    }),
  profiles: assistantAccountProcedure
    .input(z.object({}))
    .handler(async ({ context }) => {
      const profiles = await call(userRouter.getUploadedProfiles, undefined, {
        context,
      });
      return [
        ...profiles.tinder.map((p) => ({
          id: p.tinderId,
          provider: "TINDER" as const,
          href: `/app/insights/tinder/${p.tinderId}`,
          updatedAt: p.updatedAt.toISOString(),
        })),
        ...profiles.hinge.map((p) => ({
          id: p.hingeId,
          provider: "HINGE" as const,
          href: `/app/insights/hinge/${p.hingeId}`,
          updatedAt: p.updatedAt.toISOString(),
        })),
      ];
    }),
  insights: assistantToolProcedure
    .input(
      z.object({
        provider: z.enum(["TINDER", "HINGE"]),
        profileId: z.string().min(1).max(100),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      const userId = ctx.session.user.id;
      const profile =
        input.provider === "TINDER"
          ? await ctx.db.query.tinderProfileTable.findFirst({
              where: and(
                eq(tinderProfileTable.tinderId, input.profileId),
                eq(tinderProfileTable.userId, userId),
              ),
              columns: { tinderId: true },
              with: { profileMeta: true },
            })
          : await ctx.db.query.hingeProfileTable.findFirst({
              where: and(
                eq(hingeProfileTable.hingeId, input.profileId),
                eq(hingeProfileTable.userId, userId),
              ),
              columns: { hingeId: true, csvActivity: true },
              with: { profileMeta: true },
            });
      if (!profile)
        throw new DomainError({
          code: "NOT_FOUND",
          message: "Owned profile not found.",
        });
      const meta = profile.profileMeta[0];
      const hinge = input.provider === "HINGE";
      const csv =
        "csvActivity" in profile && profile.csvActivity
          ? hingeCsvMetrics(profile.csvActivity)
          : null;
      // Profile meta leaves CSV exports out, so for them it is all zeros.
      const metaIsEmpty = csv && !meta?.swipeLikesTotal && !meta?.matchesTotal;
      return {
        provider: input.provider,
        available: await profileShape(ctx.db, input.provider, input.profileId),
        href: `/app/insights/${input.provider.toLowerCase()}/${input.profileId}`,
        period: meta
          ? {
              from: meta.from.toISOString(),
              to: meta.to.toISOString(),
              days: meta.daysInPeriod,
              activeDays: metaIsEmpty ? csv.activeDays : meta.daysActive,
            }
          : null,
        ...(csv ? { csvMetrics: csv } : {}),
        metrics:
          meta && !metaIsEmpty
            ? {
                likes: meta.swipeLikesTotal,
                passes: hinge ? null : meta.swipePassesTotal,
                matches: meta.matchesTotal,
                messagesSent: meta.messagesSentTotal,
                messagesReceived: hinge ? null : meta.messagesReceivedTotal,
                matchRate: meta.swipeLikesTotal > 0 ? meta.matchRate : null,
                conversations: meta.conversationCount,
                conversationsWithOutgoingMessages:
                  meta.conversationsWithMessages,
              }
            : null,
        coverage: csv
          ? "csvMetrics come from Hinge's current CSV export. It has likes, skips and conversations with both sides' messages where received messages are present, but no list of matches, so total matches and match rate are unknown: say conversations, not matches. matchRecords counts those conversations. If metrics is also present, it is an older export kept as separate history; never add the two together."
          : hinge
            ? "This older Hinge export contains outgoing messages and sent likes, not incoming messages, passes or app opens. Match rate is outbound-like-linked matches / sent likes, not total matches / likes. A conversation with no outgoing messages does not establish ghosting."
            : "Tinder match rate is observed matches / right swipes, not proof that a particular like converted. Historical exports may omit categories. Missing history is not zero activity. A conversation without retained outgoing messages does not establish ghosting.",
      };
    }),
  activity: assistantToolProcedure
    .input(
      z.object({
        profileId: z.string().min(1).max(100),
        months: z.number().int().min(1).max(24).default(12),
        until: z
          .string()
          .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
          .optional()
          .describe(
            "Last month to include, YYYY-MM. Defaults to the latest exported month.",
          ),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      const profile = await ctx.db.query.tinderProfileTable.findFirst({
        where: and(
          eq(tinderProfileTable.tinderId, input.profileId),
          eq(tinderProfileTable.userId, ctx.session.user.id),
        ),
        columns: { tinderId: true },
      });
      if (!profile)
        throw new DomainError({
          code: "NOT_FOUND",
          message: "Owned Tinder profile not found.",
        });
      const owner = eq(tinderUsageTable.tinderProfileId, input.profileId);
      const [range] = await ctx.db
        .select({
          first: min(tinderUsageTable.dateStamp),
          last: max(tinderUsageTable.dateStamp),
        })
        .from(tinderUsageTable)
        .where(owner);
      const latest = input.until
        ? new Date(`${input.until}-01T00:00:00.000Z`)
        : range?.last;
      if (!range?.last || !latest)
        return {
          months: [],
          href: `/app/insights/tinder/${input.profileId}`,
          coverage: "No daily activity is available in this export.",
        };
      const start = new Date(
        Date.UTC(
          latest.getUTCFullYear(),
          latest.getUTCMonth() - input.months + 1,
          1,
        ),
      );
      const end = new Date(
        Date.UTC(latest.getUTCFullYear(), latest.getUTCMonth() + 1, 1),
      );
      const usage = await ctx.db
        .select({
          dateStamp: tinderUsageTable.dateStamp,
          swipeLikes: tinderUsageTable.swipeLikes,
          matches: tinderUsageTable.matches,
          messagesSent: tinderUsageTable.messagesSent,
        })
        .from(tinderUsageTable)
        .where(
          and(
            owner,
            gte(tinderUsageTable.dateStamp, start),
            lt(tinderUsageTable.dateStamp, end),
          ),
        );
      const buckets = new Map<
        string,
        {
          month: string;
          observedDays: number;
          likes: number;
          matches: number;
          messagesSent: number;
          matchRate: number | null;
        }
      >();
      for (let i = 0; i < input.months; i++) {
        const month = new Date(
          Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1),
        )
          .toISOString()
          .slice(0, 7);
        buckets.set(month, {
          month,
          observedDays: 0,
          likes: 0,
          matches: 0,
          messagesSent: 0,
          matchRate: null,
        });
      }
      for (const day of usage) {
        const bucket = buckets.get(day.dateStamp.toISOString().slice(0, 7));
        if (!bucket) continue;
        bucket.observedDays++;
        bucket.likes += day.swipeLikes;
        bucket.matches += day.matches;
        bucket.messagesSent += day.messagesSent;
      }
      return {
        firstMonth: range.first?.toISOString().slice(0, 7) ?? null,
        lastMonth: range.last.toISOString().slice(0, 7),
        months: [...buckets.values()].map((month) => ({
          ...month,
          likes: month.observedDays ? month.likes : null,
          matches: month.observedDays ? month.matches : null,
          messagesSent: month.observedDays ? month.messagesSent : null,
          matchRate: month.likes ? month.matches / month.likes : null,
        })),
        href: `/app/insights/tinder/${input.profileId}`,
        coverage:
          "Missing months are gaps, not zeros; partially observed months are not complete calendar months. Match rate is observed matches / likes and does not track individual-like conversion.",
      };
    }),
  threads: assistantAccountProcedure.handler(({ context: ctx }) =>
    ctx.db.query.assistantThreadTable.findMany({
      where: eq(assistantThreadTable.userId, ctx.session.user.id),
      columns: { id: true, title: true, updatedAt: true },
      orderBy: [desc(assistantThreadTable.updatedAt)],
      limit: 100,
    }),
  ),
  create: assistantAccountProcedure
    .input(z.object({ id: z.uuid() }))
    .handler(async ({ context: ctx, input }) => {
      const [thread] = await ctx.db
        .insert(assistantThreadTable)
        .values({ id: input.id, userId: ctx.session.user.id })
        .returning();
      return thread!;
    }),
  thread: assistantAccountProcedure
    .input(z.object({ id: z.uuid() }))
    .handler(async ({ context: ctx, input }) => {
      const thread = await ctx.db.query.assistantThreadTable.findFirst({
        where: and(
          eq(assistantThreadTable.id, input.id),
          eq(assistantThreadTable.userId, ctx.session.user.id),
        ),
      });
      if (!thread)
        throw new DomainError({
          code: "NOT_FOUND",
          message: "Conversation not found.",
        });
      return thread;
    }),
  delete: assistantAccountProcedure
    .input(z.object({ id: z.uuid() }))
    .handler(async ({ context: ctx, input }) => {
      const rows = await ctx.db
        .delete(assistantThreadTable)
        .where(
          and(
            eq(assistantThreadTable.id, input.id),
            eq(assistantThreadTable.userId, ctx.session.user.id),
          ),
        )
        .returning({ id: assistantThreadTable.id });
      if (!rows.length)
        throw new DomainError({
          code: "NOT_FOUND",
          message: "Conversation not found.",
        });
      return { deleted: true };
    }),
};
