import { z } from "zod";
import { and, asc, eq, sql } from "drizzle-orm";

import type { Chat } from "@/lib/message-stats";
import {
  hingeProfileTable,
  MATCH_OUTCOMES,
  matchTable,
  messageTable,
  rayaProfileTable,
  tinderProfileTable,
  type MatchOutcome,
} from "@/server/db/schema";
import { DomainError } from "@/server/domains/error";
import type { DomainContext } from "../context";
import { protectedProcedure } from "../procedure";

const APPS = {
  tinder: {
    table: tinderProfileTable,
    id: tinderProfileTable.tinderId,
    owner: matchTable.tinderProfileId,
  },
  hinge: {
    table: hingeProfileTable,
    id: hingeProfileTable.hingeId,
    owner: matchTable.hingeProfileId,
  },
  raya: {
    table: rayaProfileTable,
    id: rayaProfileTable.rayaId,
    owner: matchTable.rayaProfileId,
  },
};

const sentByUser = sql`${messageTable.sender} <> 'match'`;
const inOrder = sql`order by ${messageTable.sentDate}, ${messageTable.order}`;

/** NOT_FOUND for someone else's match too, so its existence stays private. */
async function assertOwnMatch(
  ctx: Pick<DomainContext, "db"> & { session: { user: { id: string } } },
  matchId: string,
) {
  const owner = { columns: { userId: true } } as const;
  const match = await ctx.db.query.matchTable.findFirst({
    where: eq(matchTable.id, matchId),
    columns: { id: true },
    with: { tinderProfile: owner, hingeProfile: owner, rayaProfile: owner },
  });
  const ownerId = (
    match?.tinderProfile ??
    match?.hingeProfile ??
    match?.rayaProfile
  )?.userId;
  if (ownerId !== ctx.session.user.id) {
    throw new DomainError({ code: "NOT_FOUND", message: "Match not found" });
  }
}

export const matchRouter = {
  /** Every chat of the owner's profile, with message times but no text. */
  listChats: protectedProcedure
    .input(
      z.object({
        app: z.enum(["tinder", "hinge", "raya"]),
        profileId: z.string().min(1),
      }),
    )
    .handler(async ({ context: ctx, input }): Promise<Chat[]> => {
      const { table, id, owner } = APPS[input.app];
      const [profile] = await ctx.db
        .select({ id })
        .from(table)
        .where(
          and(eq(id, input.profileId), eq(table.userId, ctx.session.user.id)),
        )
        .limit(1);
      if (!profile) {
        throw new DomainError({
          code: "NOT_FOUND",
          message: "Profile not found",
        });
      }

      const rows = await ctx.db
        .select({
          id: matchTable.id,
          order: matchTable.order,
          outcome: matchTable.outcome,
          weMet: matchTable.weMet,
          sentAt: sql<
            number[]
          >`coalesce(json_agg(extract(epoch from ${messageTable.sentDate})::int ${inOrder}) filter (where ${sentByUser}), '[]')`,
          receivedAt: sql<
            number[]
          >`coalesce(json_agg(extract(epoch from ${messageTable.sentDate})::int ${inOrder}) filter (where ${messageTable.sender} = 'match'), '[]')`,
          firstSender: sql<
            string | null
          >`(array_agg(${messageTable.sender}::text ${inOrder}))[1]`,
          firstText: sql<
            string | null
          >`(array_agg(${messageTable.content} ${inOrder}) filter (where ${sentByUser} and ${messageTable.messageType} = 'TEXT'))[1]`,
        })
        .from(matchTable)
        .leftJoin(messageTable, eq(messageTable.matchId, matchTable.id))
        .where(eq(owner, input.profileId))
        .groupBy(matchTable.id)
        .orderBy(asc(matchTable.order));

      return rows.map(
        ({ order, outcome, weMet, firstSender, firstText, ...row }) => {
          const opener =
            firstSender === "match" ? "" : (firstText ?? "").trim();
          const met = weMet?.did_meet_subject.toLowerCase();
          const exported: MatchOutcome | null =
            met === "yes" ? "MET" : met === "no" ? "NEVER_MET" : null;
          return {
            ...row,
            number: order + 1,
            outcome: outcome ?? exported,
            opener: opener
              ? { length: opener.length, question: opener.includes("?") }
              : null,
          };
        },
      );
    }),

  getMessages: protectedProcedure
    .input(z.object({ matchId: z.string().min(1) }))
    .handler(async ({ context: ctx, input }) => {
      await assertOwnMatch(ctx, input.matchId);
      return ctx.db.query.messageTable.findMany({
        where: eq(messageTable.matchId, input.matchId),
        columns: {
          id: true,
          sentDate: true,
          sender: true,
          messageType: true,
          content: true,
          gifUrl: true,
        },
        orderBy: [asc(messageTable.sentDate), asc(messageTable.order)],
      });
    }),

  setOutcome: protectedProcedure
    .input(
      z.object({
        matchId: z.string().min(1),
        outcome: z.enum(MATCH_OUTCOMES).nullable(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      await assertOwnMatch(ctx, input.matchId);
      await ctx.db
        .update(matchTable)
        .set({ outcome: input.outcome })
        .where(eq(matchTable.id, input.matchId));
    }),
};
