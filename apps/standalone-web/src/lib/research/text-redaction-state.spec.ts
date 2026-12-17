import { expect, test } from "bun:test";
import {
  cohortSchema,
  isCurrent,
  makeReceipt,
  researchConversation,
} from "./text-redaction-state";
import type { Conversation } from "./text-redaction";

const member = {
  sourceId: "private-profile",
  profileId: "ali-existing-alias",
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

// Existing quote tests do not protect the DB/export boundary: stale context or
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
  expect(text).not.toContain("ali-existing-alias");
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
