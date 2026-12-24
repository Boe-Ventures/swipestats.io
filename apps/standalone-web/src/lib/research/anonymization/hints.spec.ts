import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Conversation } from "./conversation";
import { profileHints } from "./hints";
import { createMessageRedactor } from "./codex-redactor";
import { messageWindows } from "./messages";
import {
  makeReceipt,
  prepareProfile,
  requiresReview,
  researchConversation,
} from "./receipts";
import { JevBudget } from "./budget";
import { screenWithBudget } from "./models/jev";
import { TEXT_PIPELINE } from "./policy";

function chat(id: string, ...contents: string[]): Conversation {
  return {
    id,
    messages: contents.map((content, order) => ({
      id: id + "-" + order,
      content,
      messageType: "TEXT",
      sentDate: "",
      order,
    })),
  };
}
const member = { provider: "TINDER" as const, sourceId: "synthetic" };

// Conversation-only receipt tests cannot detect cross-chat leaks on resume,
// or a repeated word in one conversation being mistaken for multiple matches.
test("profile evidence survives earlier edits without bringing private text back", () => {
  const first = chat("a", "Example87!", "example87");
  const second = chat("b", "EXAMPLE87");
  const third = chat("c", "yes, Example87.");
  expect(profileHints([first]).size).toBe(0);
  const previous = chat("a", "[SOCIAL_HANDLE]!", "[SOCIAL_HANDLE]");
  const { hints, rows } = prepareProfile(
    [first, second, third].map((source, i) => {
      const sanitized = i === 0 ? previous : source;
      return {
        source,
        sanitized,
        receipt: makeReceipt(source, sanitized, 0.05),
      };
    }),
  );
  expect(rows.map((r) => r.ready)).toEqual([true, false, false]);
  expect(rows[0]!.input).toEqual(previous);
  expect(hints.get("b-0")).toContain("3 different chats");
  expect(hints.get("c-0")).toContain("3 different chats");
  expect(JSON.stringify([...hints])).not.toContain("Example87");
  expect(() =>
    researchConversation(member, second, second, rows[1]!.receipt, hints),
  ).toThrow("unresolved");
  expect(
    profileHints([
      chat("x", "Ich heiße Anna Testmann"),
      chat("y", "Anna Testmann"),
    ]).size,
  ).toBe(2);
  expect(
    profileHints([
      chat(
        "a",
        "My name is Max and I like https://open.spotify.com/track/sample",
      ),
    ]).size,
  ).toBe(0);
});

// A sparse model reply previously allowed an identifier to be silently retained.
// Exercise the real adapters with fake providers, including a legitimate keep.
test("low scores still require hinted decisions, and keeps bind to reviewed content", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "candidate-review-"));
  try {
    const source = chat(
      "x",
      "2,025,550,100 reasons to text me",
      "I earned 2,000,000,000 points",
      "t.snapchat.com/Sample",
      "https://open.spotify.com/user/example/playlist/test",
    );
    const hints = profileHints([source]);
    expect(hints.size).toBe(4);
    const score = await screenWithBudget(source, new JevBudget(0), "fake", {
      hints,
      fetch: async (_url, init) => {
        if (typeof init?.body !== "string") throw Error("Missing JSON body");
        expect(JSON.parse(init.body)).toMatchObject({
          model: "jev-1.16.0",
          state: [
            {
              messages: source.messages.map((m) => ({
                id: m.id,
                content: m.content,
                reviewHint: hints.get(m.id),
              })),
            },
          ],
        });
        return Response.json({
          model: TEXT_PIPELINE.jev,
          answers: { contains_identifiers: { noul: 0.01 } },
          usage: { input_tokens: 100 },
        });
      },
    });
    expect(requiresReview(source, score, hints)).toBe(true);
    expect(requiresReview(chat("ordinary", "Good morning"), score, hints)).toBe(
      false,
    );
    let calls = 0;
    const redactor = createMessageRedactor(
      dir,
      async ({ prompt }) => {
        calls++;
        expect(prompt).toContain("Spotify URL containing a user identifier");
        expect(prompt).toContain("2,025,550,100 reasons");
        return {
          response: JSON.stringify({
            messages: [
              { id: "x-0", content: "[PHONE_NUMBER] reasons to text me" },
              { id: "x-2", content: "[SNAPCHAT_HANDLE]" },
              { id: "x-3", content: "[URL_WITH_PII]" },
            ],
            keptIds: calls === 1 ? [] : ["x-1"],
          }),
          usage: { input_tokens: 0, output_tokens: 0, cached_input_tokens: 0 },
        };
      },
      hints,
    );
    const { redacted, kept } = await redactor.redactBatch([source]);
    expect(calls).toBe(2);
    const sanitized = redacted[0]!;
    const receipt = makeReceipt(source, sanitized, score, undefined, kept);
    expect(
      prepareProfile([{ source, sanitized, receipt }]).rows[0]!.ready,
    ).toBe(true);
    const out = researchConversation(member, source, sanitized, receipt);
    expect(out.messages[1]!.content).toEqual(source.messages[1]!.content);
    expect(out.messages[0]!.content).toContain("[PHONE_NUMBER]");
    expect(JSON.stringify(out)).not.toInclude("reviewHint");
    expect(() =>
      researchConversation(
        member,
        source,
        source,
        makeReceipt(source, source, score, undefined, kept),
      ),
    ).toThrow("unresolved");
    const windows = messageWindows(source, 330, hints);
    expect(windows.length).toBeGreaterThan(1);
    expect(windows.flatMap((w) => w.editable.messages)).toEqual(
      source.messages,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
