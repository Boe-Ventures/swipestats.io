import { expect, test } from "bun:test";
import {
  cohortSchema,
  isCurrent,
  makeReceipt,
  prepareProfile,
  researchConversation,
} from "./receipts";
import type { Conversation } from "./conversation";

const member = {
  sourceId: "private-profile",
  profileId: "example-alias",
  provider: "TINDER" as const,
};
const source: Conversation = {
  id: "private-match",
  messages: [
    {
      id: "private-message",
      content: "Call 202-555-0100",
      order: 0,
      sentDate: "2026-11-16",
      messageType: "TEXT",
    },
  ],
};
const sanitized: Conversation = {
  ...source,
  messages: source.messages.map((m) => ({
    ...m,
    content: "Call [PHONE_NUMBER]",
  })),
};

// Model tests do not protect the DB/export boundary: stale context or
// a raw fallback could expose contact details despite correct redaction itself.
test("exports require current complete receipts and explicitly exclude raw fields", () => {
  const receipt = makeReceipt(source, sanitized, 0.9);
  const text = JSON.stringify(
    researchConversation(member, source, sanitized, receipt),
  );
  expect(text).toContain("private-profile");
  expect(text).toContain("private-match");
  expect(text).toContain("private-message");
  expect(text).toContain("[PHONE_NUMBER]");
  expect(text).not.toContain("202-555-0100");
  expect(text).not.toContain("example-alias");
  expect(() => researchConversation(member, source, null, receipt)).toThrow(
    "blocked",
  );
  expect(() => researchConversation(member, source, sanitized, null)).toThrow(
    "blocked",
  );
  expect(() =>
    researchConversation(member, source, sanitized, {
      ...receipt,
      pipeline: "old",
    }),
  ).toThrow("blocked");
  expect(() =>
    researchConversation(
      member,
      {
        ...source,
        messages: [
          ...source.messages,
          { ...source.messages[0]!, id: "new", content: "that was my insta" },
        ],
      },
      sanitized,
      receipt,
    ),
  ).toThrow("blocked");
  expect(() => researchConversation(member, source, source, receipt)).toThrow(
    "blocked",
  );
  expect(isCurrent(source, source, makeReceipt(source, source, 0.01))).toBe(
    true,
  );
  expect(() =>
    makeReceipt(source, { ...sanitized, messages: [] }, 0.9),
  ).toThrow("metadata");
  expect(() =>
    cohortSchema.parse([
      member,
      { ...member, profileId: "unused-other-alias" },
    ]),
  ).toThrow("Duplicate");
});

// A screening-only upgrade must neither requeue every processed conversation
// nor let the old receipt authorize a modified message.
test("a Jev 1.14 receipt remains reusable only for the original input and output", () => {
  const current = makeReceipt(source, sanitized, 0.9);
  const previous = {
    ...current,
    pipeline:
      "170272ac56426c780d7612e55397437d3494c1b3c2d613764cdff8e77ee92fc4",
  };
  expect(current.pipeline).not.toBe(previous.pipeline);
  expect(
    prepareProfile([{ source, sanitized, receipt: previous }]).rows[0]?.ready,
  ).toBe(true);
  expect(isCurrent(sanitized, sanitized, previous)).toBe(false);
  expect(isCurrent(source, source, previous)).toBe(false);
  expect(isCurrent(source, null, previous)).toBe(false);

  const hinted = {
    ...source,
    messages: [{ ...source.messages[0]!, content: "snapchat.com/t/example" }],
  };
  const unresolved = {
    ...makeReceipt(hinted, hinted, 0.01),
    pipeline: previous.pipeline,
  };
  expect(
    prepareProfile([{ source: hinted, sanitized: hinted, receipt: unresolved }])
      .rows[0]?.ready,
  ).toBe(false);
  expect(() =>
    researchConversation(member, hinted, hinted, unresolved),
  ).toThrow("unresolved");
});
