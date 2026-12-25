import { expect, test } from "bun:test";

import { buildChatInput } from "./chat-input";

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
