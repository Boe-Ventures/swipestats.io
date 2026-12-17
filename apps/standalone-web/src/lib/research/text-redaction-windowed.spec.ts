import { expect, test } from "bun:test";
import { rejects } from "node:assert/strict";
import {
  modelInput,
  resolveQuotedReplacements,
  type Conversation,
} from "./text-redaction";
import { makeReceipt, researchConversation } from "./text-redaction-state";
import {
  planRedactionWindows,
  redactWindowedConversation,
} from "./text-redaction-windowed";

// Existing single-conversation tests cannot catch dropped window boundaries,
// duplicate overlap edits, or publication after only some windows succeed.
const source: Conversation = {
  id: "conversation",
  messages: Array.from({ length: 12 }, (_, i) => ({
    id: `message-${i}`,
    content: i % 2 === 0 ? "My insta is" : `sample_user_${i} 😀`,
    order: i,
    sentDate: "2026-11-23",
    messageType: "TEXT",
  })),
};
const member = {
  provider: "TINDER" as const,
  sourceId: "private",
  profileId: "alias",
};
const options = { limit: 320, overlapCharacters: 180 };
function edits(window: Conversation) {
  return resolveQuotedReplacements(
    window,
    window.messages.flatMap((m, i) =>
      i > 0 &&
      window.messages[i - 1]!.content === "My insta is" &&
      m.content.startsWith("sample_user_")
        ? [
            {
              messageId: m.id,
              original: m.content.split(" ")[0]!,
              occurrence: 0,
              category: "SOCIAL_CONTACT" as const,
              network: "INSTAGRAM" as const,
              locationScope: null,
            },
          ]
        : [],
    ),
  );
}

test("overlapping windows preserve all messages and redact contact exchanges across boundaries", async () => {
  const windows = planRedactionWindows(
    source,
    options.limit,
    options.overlapCharacters,
  );
  expect(windows.length).toBeGreaterThan(1);
  expect(
    windows.every(
      (w) => JSON.stringify(modelInput([w])).length <= options.limit,
    ),
  ).toBe(true);
  expect(
    new Set(windows.flatMap((w) => w.messages.map((m) => m.id))).size,
  ).toBe(source.messages.length);
  const result = await redactWindowedConversation(
    source,
    async (w) => edits(w),
    options,
  );
  expect(result.sanitized.messages).toEqual(
    source.messages.map((m, i) => ({
      ...m,
      content: i % 2 ? "[INSTAGRAM_HANDLE] 😀" : m.content,
    })),
  );
  const receipt = makeReceipt(
    source,
    result.sanitized,
    null,
    result.windowCount,
  );
  const exported = researchConversation(
    member,
    source,
    result.sanitized,
    receipt,
  );
  expect(exported.messages.length).toBe(source.messages.length);
  expect(JSON.stringify(exported)).not.toContain("sample_user_");
  expect(receipt.score).toBeNull();
  expect(receipt.screening).toBe("direct-windowed");
});

test("window failure leaves the source intact and can resume completed model windows", async () => {
  const original = structuredClone(source);
  const cache = new Map<string, ReturnType<typeof edits>>();
  let calls = 0;
  const cachedRedactor = async (window: Conversation) => {
    const key = JSON.stringify(window);
    const cached = cache.get(key);
    if (cached) return cached;
    if (++calls === 3) throw new Error("Subscription unavailable");
    const result = edits(window);
    cache.set(key, result);
    return result;
  };
  await rejects(
    redactWindowedConversation(source, cachedRedactor, options),
    /Subscription unavailable/,
  );
  expect(source).toEqual(original);
  const completedBeforeResume = cache.size;
  const result = await redactWindowedConversation(
    source,
    cachedRedactor,
    options,
  );
  expect(completedBeforeResume).toBe(2);
  expect(calls).toBe(result.windowCount + 1);
  expect(
    result.sanitized.messages.filter((m) => m.content.includes("sample_user_"))
      .length,
  ).toBe(0);
  expect(() => makeReceipt(source, source, null)).toThrow("window provenance");
});

test("foreign edits and single messages larger than a window fail instead of publishing partial text", async () => {
  await rejects(
    redactWindowedConversation(
      source,
      async () => [
        {
          messageId: "foreign",
          original: "My insta is",
          start: 0,
          end: 11,
          category: "REDACTED",
        },
      ],
      options,
    ),
    /message identity/,
  );
  const large = {
    ...source,
    messages: [{ ...source.messages[0]!, content: '😀\\"\n'.repeat(100) }],
  };
  expect(() => planRedactionWindows(large, options.limit)).toThrow(
    "no text was truncated",
  );
  expect(() =>
    planRedactionWindows({
      ...source,
      messages: [source.messages[0]!, source.messages[0]!],
    }),
  ).toThrow("duplicate");
});
