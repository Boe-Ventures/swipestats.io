import { eq } from "drizzle-orm";
import type { db } from "@/server/db";
import {
  matchTable,
  profileMetaTable,
  type Message,
  type Match,
} from "@/server/db/schema";
import { medianOrNull } from "../meta-utils.service";
import { replyGapsSeconds } from "../profile/messages.service";

type Thread = Pick<Match, "matchMessageCount" | "aiConversationVerdict"> & {
  messages: Pick<Message, "sender" | "senderSource" | "sentDate">[];
};

function times(gaps: number[]) {
  const median = medianOrNull(gaps);
  return median === null
    ? null
    : {
        median: Math.round(median),
        mean: Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length),
        replies: gaps.length,
      };
}

/** Messages are ordered by time, then export order. Never pool estimates with measured replies. */
export function summarizeChats(chats: Thread[], ready: boolean) {
  const mine: number[] = [];
  const theirs: number[] = [];
  let empty = 0,
    incomingOnly = 0,
    outgoingOnly = 0,
    both = 0,
    answered = 0,
    inferred = 0,
    partial = 0;
  const analysis = {
    evaluated: 0,
    mutual: 0,
    uploaderLed: 0,
    matchLed: 0,
    flirting: 0,
    agreedToMeet: 0,
    exchangedContact: 0,
    declined: 0,
    openQuestion: 0,
    suggestedByUploader: 0,
    suggestedByMatch: 0,
  };
  for (const { messages, matchMessageCount, aiConversationVerdict } of chats) {
    const signals = ready && aiConversationVerdict?.signals;
    if (signals) {
      analysis.evaluated++;
      if (signals.engagement === "MUTUAL") analysis.mutual++;
      if (signals.effort === "UPLOADER") analysis.uploaderLed++;
      if (signals.effort === "MATCH") analysis.matchLed++;
      if (signals.flirting === "YES") analysis.flirting++;
      if (signals.agreedToMeet) analysis.agreedToMeet++;
      if (signals.exchangedContact) analysis.exchangedContact++;
      if (signals.ending === "DECLINED") analysis.declined++;
      if (signals.ending === "OPEN") analysis.openQuestion++;
      if (signals.proposedBy === "UPLOADER") analysis.suggestedByUploader++;
      if (signals.proposedBy === "MATCH") analysis.suggestedByMatch++;
    }
    if (!messages.length) {
      empty++;
      continue;
    }
    if (messages.some((m) => m.senderSource === "inferred")) {
      inferred++;
      continue;
    }
    if (
      matchMessageCount === null ||
      messages.some((m) => m.sender === "unknown")
    ) {
      partial++;
      continue;
    }
    if (!messages.some((m) => m.sender === "user")) {
      incomingOnly++;
      continue;
    }
    if (!messages.some((m) => m.sender === "match")) {
      outgoingOnly++;
      continue;
    }
    both++;
    const replies = replyGapsSeconds(messages, "match");
    if (replies.length) answered++;
    for (const gap of replies) theirs.push(gap);
    for (const gap of replyGapsSeconds(messages, "user")) mine.push(gap);
  }
  return {
    empty,
    partial,
    inferred,
    measured:
      both + incomingOnly + outgoingOnly
        ? {
            incomingOnly,
            outgoingOnly,
            both,
            answered,
            messaged: both + outgoingOnly,
            uploaderReplySeconds: times(mine),
            matchReplySeconds: times(theirs),
          }
        : null,
    aiEstimates: analysis.evaluated ? analysis : null,
  };
}

/** Only for an authorized owner. No message content or identifiers leave this query. */
export async function getChatSummary(
  database: typeof db,
  provider: "TINDER" | "HINGE",
  profileId: string,
) {
  const tinder = provider === "TINDER";
  const meta = await database.query.profileMetaTable.findFirst({
    where: eq(
      tinder
        ? profileMetaTable.tinderProfileId
        : profileMetaTable.hingeProfileId,
      profileId,
    ),
    columns: { realConversationsStatus: true },
  });
  const chats = await database.query.matchTable.findMany({
    where: eq(
      tinder ? matchTable.tinderProfileId : matchTable.hingeProfileId,
      profileId,
    ),
    columns: { matchMessageCount: true, aiConversationVerdict: true },
    with: {
      messages: {
        columns: { sentDate: true, sender: true, senderSource: true },
        orderBy: (m, { asc }) => [asc(m.sentDate), asc(m.order), asc(m.id)],
      },
    },
  });
  return summarizeChats(chats, meta?.realConversationsStatus === "READY");
}
