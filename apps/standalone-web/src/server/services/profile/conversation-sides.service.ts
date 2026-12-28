import { and, eq, isNotNull, sql } from "drizzle-orm";

import type { db as Database } from "@/server/db";
import { matchTable } from "@/server/db/schema";
import type { RoastConversationSides } from "../roast.service";

/**
 * Both-sides aggregates for one Tinder profile. Only conversations whose every
 * message has a known sender count (`user_message_count` is set for those).
 */
export async function getTinderConversationSides(
  database: typeof Database,
  tinderId: string,
): Promise<RoastConversationSides | null> {
  const [row] = await database
    .select({
      conversations: sql<number>`count(*)::int`,
      matchReplied: sql<number>`count(*) filter (where ${matchTable.didMatchReply})::int`,
      uploaderWrote: sql<number>`count(*) filter (where ${matchTable.userMessageCount} > 0)::int`,
      matchSentLast: sql<number>`count(*) filter (where ${matchTable.lastMessageFrom} = 'MATCH')::int`,
      uploaderMessages: sql<number>`coalesce(sum(${matchTable.userMessageCount}), 0)::int`,
      matchMessages: sql<number>`coalesce(sum(${matchTable.matchMessageCount}), 0)::int`,
      uploaderReplySecondsMedian: sql<
        number | null
      >`percentile_cont(0.5) within group (order by ${matchTable.responseTimeMedianSeconds})`,
      matchReplySecondsMedian: sql<
        number | null
      >`percentile_cont(0.5) within group (order by ${matchTable.matchResponseTimeMedianSeconds})`,
    })
    .from(matchTable)
    .where(
      and(
        eq(matchTable.tinderProfileId, tinderId),
        isNotNull(matchTable.userMessageCount),
      ),
    );
  if (!row || row.conversations === 0) return null;
  const toSeconds = (value: number | string | null) =>
    value === null ? null : Math.round(Number(value));
  return {
    ...row,
    uploaderReplySecondsMedian: toSeconds(row.uploaderReplySecondsMedian),
    matchReplySecondsMedian: toSeconds(row.matchReplySecondsMedian),
  };
}
