/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { extractTinderData } from "@/lib/upload/extract-tinder-data";
import type { Message } from "@/server/db/schema";

process.env.SKIP_ENV_VALIDATION = "1";
process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/test";
const { createMessagesAndMatches } = await import("./messages.service");
const { reconcileTinderMatches } = await import("./additive.service");

// Fictional two-sided export in the late-2026 shape: the match's messages are
// present with a "Match N" author label.
const twoSidedExport = {
  Usage: {
    app_opens: { "2026-11-01": 1 },
    swipes_likes: { "2026-11-01": 4 },
    swipes_passes: {},
    matches: { "2026-11-01": 1 },
    messages_sent: { "2026-11-01": 2 },
    messages_received: { "2026-11-01": 2 },
  },
  User: {
    birth_date: "1995-05-05T00:00:00.000Z",
    create_date: "2024-01-01T00:00:00.000Z",
    gender: "F",
    gender_filter: "M",
    interested_in: "M",
    age_filter_min: 25,
    age_filter_max: 40,
  },
  Messages: [
    {
      match_id: "Match 3",
      messages: [
        {
          to: 3,
          from: "You",
          message: "Hi there",
          sent_date: "Sun, 01 Nov 2026 10:00:00 GMT",
          reactions: [{ emoji: "😂", count: 1, by: ["Match 3"] }],
        },
        {
          to: 0,
          from: "Match 3",
          message: "Hey! How&rsquo;s it going",
          sent_date: "Sun, 01 Nov 2026 10:10:00 GMT",
        },
        {
          to: 3,
          from: "You",
          message: "Good, you?",
          sent_date: "Sun, 01 Nov 2026 10:40:00 GMT",
        },
        {
          to: 0,
          from: "Match 3",
          message: "Great&colon;&rpar;",
          sent_date: "Sun, 01 Nov 2026 12:40:00 GMT",
        },
      ],
    },
  ],
  Photos: [],
};

describe("Tinder message direction", () => {
  test("preserve all-You senders without inferring that nobody replied", async () => {
    const outgoing = {
      match_id: "Match 4",
      messages: twoSidedExport.Messages.flatMap((m) =>
        m.messages
          .filter((message) => message.from === "You")
          .map((message) => ({
            ...message,
            to: 4,
            message: "Another chat",
            reactions: undefined,
          })),
      ),
    };
    const { anonymizedTinderJson } = await extractTinderData(
      JSON.stringify({ ...twoSidedExport, Messages: [outgoing] }),
    );
    const { matchesInput, messagesInput } = createMessagesAndMatches(
      anonymizedTinderJson.Messages,
      "profile",
    );
    expect(messagesInput.map((m) => [m.sender, m.senderSource])).toEqual([
      ["user", "export"],
      ["user", "export"],
    ]);
    expect(matchesInput[0]).toMatchObject({
      userMessageCount: 2,
      matchMessageCount: null,
      didMatchReply: null,
      responseTimeMedianSeconds: null,
      messageImbalanceRatio: null,
    });
    const prior = messagesInput.map(
      (m) =>
        ({
          ...m,
          id: `saved-${m.order}`,
          matchId: "saved",
          sender: "match",
          senderSource: "inferred",
        }) as Message,
    );
    for (const sender of ["match", "user"] as const) {
      const repair = reconcileTinderMatches(
        [
          {
            id: "saved",
            tinderMatchId: "Match 4",
            order: 0,
            matchMessageCount: sender === "match" ? prior.length : 0,
            messages: prior.map((row) => ({ ...row, sender })),
          },
        ],
        matchesInput,
        messagesInput,
      );
      expect(repair.messagesToInsert).toEqual([]);
      expect(repair.messageSenderUpdates).toEqual([
        { id: "saved-0", sender: "user" },
        { id: "saved-1", sender: "user" },
      ]);
      expect(repair.matchesToUpdate[0]?.metrics.didMatchReply).toBeNull();
    }

    // With replies elsewhere in the export this is an unanswered opener.
    const mixed = await extractTinderData(
      JSON.stringify({
        ...twoSidedExport,
        Messages: [...twoSidedExport.Messages, outgoing],
      }),
    );
    const { matchesInput: chats, messagesInput: rows } =
      createMessagesAndMatches(mixed.anonymizedTinderJson.Messages, "profile");
    expect(chats.find((m) => m.tinderMatchId === "Match 4")).toMatchObject({
      userMessageCount: 2,
      matchMessageCount: 0,
      didMatchReply: false,
    });
    const updated = reconcileTinderMatches(
      [
        {
          id: "saved",
          tinderMatchId: "Match 4",
          order: 0,
          matchMessageCount: null,
          messages: prior.map((row) => ({
            ...row,
            sender: "user",
            senderSource: "export",
          })),
        },
      ],
      chats,
      rows,
    );
    expect(updated.matchesToUpdate[0]?.metrics.didMatchReply).toBe(false);
  });

  test("store who sent each message and compute stats from both sides", async () => {
    const { anonymizedTinderJson } = await extractTinderData(
      JSON.stringify(twoSidedExport),
    );
    // The public blob keeps the direction but not the raw author field.
    expect(anonymizedTinderJson.Messages[0]?.messages[1]).not.toHaveProperty(
      "from",
    );
    expect(
      anonymizedTinderJson.Messages[0]?.messages.map((m) => m.sender),
    ).toEqual(["user", "match", "user", "match"]);
    expect(anonymizedTinderJson.Messages[0]?.messages[0]?.reactions).toEqual([
      { emoji: "😂", count: 1, by: ["match"] },
    ]);

    const { matchesInput, messagesInput } = createMessagesAndMatches(
      anonymizedTinderJson.Messages,
      "profile",
    );
    expect(
      messagesInput.map((m) => [m.sender, m.senderSource, m.content]),
    ).toEqual([
      ["user", "export", "Hi there"],
      ["match", "export", "Hey! How’s it going"],
      ["user", "export", "Good, you?"],
      ["match", "export", "Great:)"],
    ]);
    expect(messagesInput.map((m) => m.reactions)).toEqual([
      [{ emoji: "😂", count: 1, by: ["match"] }],
      null,
      null,
      null,
    ]);
    expect(matchesInput[0]).toMatchObject({
      totalMessageCount: 4,
      userMessageCount: 2,
      matchMessageCount: 2,
      didMatchReply: true,
      lastMessageFrom: "MATCH",
      messageImbalanceRatio: 0.5,
      // Uploader replied after 30 minutes; the match after 10 and 120.
      responseTimeMedianSeconds: 30 * 60,
      matchResponseTimeMedianSeconds: 65 * 60,
    });

    // A profile saved before sender tracking holds the same rows as UNKNOWN.
    // Re-uploading the export corrects them in place without duplicates.
    const savedMatchId = "saved-match";
    const savedMessages = messagesInput.map(
      (m) =>
        ({
          ...m,
          id: `saved-${m.order}`,
          matchId: savedMatchId,
          sender: "unknown",
          senderSource: null,
          reactions: null,
        }) as Message,
    );
    const reupload = reconcileTinderMatches(
      [
        {
          id: savedMatchId,
          tinderMatchId: "Match 7",
          order: 0,
          messages: savedMessages,
        },
      ],
      matchesInput,
      messagesInput,
    );
    const repair = reconcileTinderMatches(
      [
        {
          id: savedMatchId,
          tinderMatchId: "Match 7",
          order: 0,
          messages: savedMessages.map((row) => ({
            ...row,
            sender: "match" as const,
            senderSource: "inferred" as const,
          })),
        },
      ],
      matchesInput,
      messagesInput,
    );
    expect(repair.messagesToInsert).toEqual([]);
    expect(repair.messageSenderUpdates).toEqual(reupload.messageSenderUpdates);
    expect(reupload.messagesToInsert).toEqual([]);
    expect(reupload.matchesToInsert).toEqual([]);
    expect(reupload.messageSenderUpdates).toEqual([
      { id: "saved-0", sender: "user" },
      { id: "saved-1", sender: "match" },
      { id: "saved-2", sender: "user" },
      { id: "saved-3", sender: "match" },
    ]);
    expect(reupload.messageReactionUpdates).toEqual([
      { id: "saved-0", reactions: [{ emoji: "😂", count: 1, by: ["match"] }] },
    ]);
    expect(reupload.matchesToUpdate[0]?.metrics).toMatchObject({
      userMessageCount: 2,
      matchMessageCount: 2,
      lastMessageFrom: "MATCH",
    });
  });
});
