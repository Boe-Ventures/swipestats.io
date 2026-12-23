import { and, asc, eq, ne, sql } from "drizzle-orm";
import { buildOpeningLineAnalysis } from "@/lib/opening-line-analysis";
import {
  hingeProfileTable,
  messageTable,
  tinderProfileTable,
} from "@/server/db/schema";
import type { DomainContext } from "@/server/domains/context";
import { DomainError } from "@/server/domains/error";

export async function getOpeningLineAnalysis(
  db: DomainContext["db"],
  userId: string,
  input: { provider: "TINDER" | "HINGE"; profileId: string },
) {
  const tinder = input.provider === "TINDER";
  const profile = tinder
    ? await db.query.tinderProfileTable.findFirst({
        where: and(
          eq(tinderProfileTable.tinderId, input.profileId),
          eq(tinderProfileTable.userId, userId),
        ),
        columns: { tinderId: true },
      })
    : await db.query.hingeProfileTable.findFirst({
        where: and(
          eq(hingeProfileTable.hingeId, input.profileId),
          eq(hingeProfileTable.userId, userId),
        ),
        columns: { hingeId: true },
      });
  if (!profile)
    throw new DomainError({
      code: "NOT_FOUND",
      message: "Owned profile not found.",
    });
  // Openers are the user's own words; replies in newer exports are not.
  const ownedMessages = and(
    eq(
      tinder ? messageTable.tinderProfileId : messageTable.hingeProfileId,
      input.profileId,
    ),
    ne(messageTable.sender, "match"),
  );
  const metrics = db
    .select({
      matchId: messageTable.matchId,
      messageCount: sql<number>`count(*)::int`.as("message_count"),
      activeDays:
        sql<number>`count(distinct ${messageTable.sentDate}::date)::int`.as(
          "active_days",
        ),
      durationDays:
        sql<number>`floor(extract(epoch from (max(${messageTable.sentDate}) - min(${messageTable.sentDate}))) / 86400)::int`.as(
          "duration_days",
        ),
    })
    .from(messageTable)
    .where(ownedMessages)
    .groupBy(messageTable.matchId)
    .as("conversation_metrics");
  const first = db
    .selectDistinctOn([messageTable.matchId], {
      matchId: messageTable.matchId,
      opener: messageTable.content,
      firstMessageType: messageTable.messageType,
    })
    .from(messageTable)
    .where(ownedMessages)
    .orderBy(
      asc(messageTable.matchId),
      asc(messageTable.sentDate),
      asc(messageTable.order),
      asc(messageTable.id),
    )
    .as("first_outgoing");
  // Aggregate on the database; later message bodies never enter the tool result.
  const rows = await db
    .select({
      opener: first.opener,
      firstMessageType: first.firstMessageType,
      messageCount: metrics.messageCount,
      activeDays: metrics.activeDays,
      durationDays: metrics.durationDays,
    })
    .from(metrics)
    .innerJoin(first, eq(first.matchId, metrics.matchId))
    .orderBy(asc(metrics.matchId))
    .limit(10_001);
  return {
    provider: input.provider,
    href: `/app/insights/${input.provider.toLowerCase()}/${input.profileId}${tinder ? "/messages" : ""}`,
    ...buildOpeningLineAnalysis(rows.slice(0, 10_000)),
    truncated: rows.length > 10_000,
    scope:
      rows.length > 10_000
        ? "Only the first 10,000 conversations by stored ID were analyzed. This is not the complete export or a representative sample."
        : "All retained conversations with outgoing messages in this profile were analyzed.",
  };
}
