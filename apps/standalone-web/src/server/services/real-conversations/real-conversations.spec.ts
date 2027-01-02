import { expect, test } from "bun:test";

import { buildChatInput, type Chat } from "./chat-input";
import { analyzeChat } from "./classifier";
import { summarizeChats } from "./summary";

const start = Date.parse("2026-03-01T18:00:00.000Z");

// Privacy seam: message text leaves the server for a third-party model. A
// regression here would send contact details, names, provider ids or calendar
// dates that the product promises to keep private, for either person.
test("the AI gets both sides of a chat without contact details, ids or dates", () => {
  const input = buildChatInput({
    matchId: "match_private_7f3a",
    fileHasBothSides: true,
    met: false,
    messages: (
      [
        ["user", 0, "Hey Sarah! How was the climbing trip?"],
        ["match", 95, "Hi Erik! Text me at +47 912 34 567"],
        ["user", 2_900, "or sara.k@example.com?"],
        [
          "match",
          3_000,
          "my insta is sara_climbs99, or https://instagram.com/sara_climbs99",
        ],
        ["match", 3_010, "ping @sarak when you land"],
      ] as const
    ).map(([sender, minutes, content], order) => ({
      sender,
      content,
      messageType: "TEXT",
      sentDate: new Date(start + minutes * 60_000),
      order,
    })),
  });

  const payload = JSON.stringify(input);
  for (const secret of [
    "match_private_7f3a",
    "Sarah",
    "Erik",
    "912",
    "example.com",
    "sara_climbs99",
    "instagram.com",
    "@sarak",
    "2026",
  ]) {
    expect(payload).not.toContain(secret);
  }
  for (const placeholder of [
    "[NAME]",
    "[PHONE_NUMBER]",
    "[EMAIL]",
    "[SOCIAL_HANDLE]",
    "[URL]",
  ]) {
    expect(payload).toContain(placeholder);
  }
  expect(input.messages.map(({ from, gap }) => [from, gap])).toEqual([
    ["uploader", "start"],
    ["match", "+2h"],
    ["uploader", "+47h"],
    ["match", "+2h"],
    ["match", "+10m"],
  ]);
});

// Don't send a private thread again on refresh, or silently miss a change
// beyond the old 100-message and 280-character cutoffs.
test("full redacted chat, deterministic participation and reuse until the chat changes", async () => {
  const chat: Chat = {
    matchId: "private-match",
    fileHasBothSides: true,
    met: false,
    messages: Array.from({ length: 101 }, (_, order) => ({
      order,
      sender: "user",
      content: "Hi",
      messageType: "TEXT",
      sentDate: new Date(start + order * 1000),
    })),
  };
  let calls = 0;
  const request = async (_url: string, init: RequestInit) => {
    calls++;
    if (typeof init.body !== "string") throw new Error("Expected JSON");
    expect(init.body).toContain("[EMAIL] Friday");
    expect(init.body).not.toContain("private@example.com");
    expect(init.body).not.toContain('"verdict"');
    const answers = Object.fromEntries(
      Object.entries({
        agreedToMeet: "YES",
        exchangedContact: "NO",
        engagement: "MUTUAL",
        effort: "BALANCED",
        flirting: "UNCLEAR",
        ending: "OPEN",
        proposedBy: "MATCH",
      }).map(([key, choice]) => [key, { choice }]),
    );
    return Response.json({ answers, usage: { input_tokens: 1000 } });
  };
  const first = await analyzeChat(chat, null, "test", request);
  expect(first.stamp.verdict).toBe("ONE_WAY");
  expect(calls).toBe(0);
  // A backfill with estimated authors cannot establish that no reply existed.
  const estimated = await analyzeChat(
    { ...chat, inferred: true },
    first.stamp,
    "test",
    async (_url, init) => {
      expect(init.body).toContain('"verdict"');
      return Response.json({
        answers: {
          verdict: { choice: "UNCLEAR" },
          agreedToMeet: { choice: "NO" },
          exchangedContact: { choice: "NO" },
        },
        usage: { input_tokens: 120 },
      });
    },
  );
  expect(estimated.stamp).toMatchObject({
    verdict: "UNCLEAR",
    bothSides: false,
    inferredSenders: true,
  });
  const last = chat.messages.at(-1)!;
  last.sender = "match";
  last.content = "hello ".repeat(60) + "private@example.com Friday";
  const second = await analyzeChat(chat, first.stamp, "test", request);
  expect(second.stamp).toMatchObject({
    verdict: "TWO_WAY",
    plans: true,
    signals: { agreedToMeet: true },
  });
  const cached = await analyzeChat(chat, second.stamp, "test", request);
  expect(cached.inputTokens).toBe(0);
  expect(calls).toBe(1);
  last.content += " at noon";
  await analyzeChat(chat, second.stamp, "test", request);
  expect(calls).toBe(2);
});

test("an opener from the match is participation, only a later response is a reply", () => {
  const chat = (
    sequence: string,
    source: "inferred" | "export" = "export",
  ) => ({
    matchMessageCount: sequence.split("M").length - 1,
    aiConversationVerdict: null,
    messages: [...sequence].map((s, i) => ({
      sender: s === "M" ? ("match" as const) : ("user" as const),
      senderSource: source,
      sentDate: new Date(start + i * 60000),
    })),
  });
  const stats = summarizeChats(
    [
      chat("MU"),
      chat("UUM"),
      chat("M"),
      chat(""),
      chat("U"),
      chat("UM", "inferred"),
      { ...chat("UU"), matchMessageCount: null },
    ],
    false,
  );
  expect(stats).toMatchObject({
    empty: 1,
    partial: 1,
    inferred: 1,
    measured: {
      incomingOnly: 1,
      outgoingOnly: 1,
      both: 2,
      answered: 1,
      messaged: 3,
      uploaderReplySeconds: { median: 60, mean: 60 },
      matchReplySeconds: { median: 60, mean: 60 },
    },
  });
});
