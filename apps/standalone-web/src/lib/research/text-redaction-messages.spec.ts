import { expect, test } from "bun:test";
import { mkdtemp, readdir, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  applyMessageChanges,
  createMessageRedactor,
  messageWindows,
} from "./text-redaction-messages";
import { commitAndCheckpoint, loadCursor } from "./text-redaction-cursor";
import type { Conversation } from "./text-redaction";

// Existing merge tests do not cover retries and splitting: a fallback must not
// cross message ownership, lose context, or accept an invalid single conversation.
test("invalid batches retry with feedback, retain private evidence and split without losing context", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "text-retry-"));
  const conversations: Conversation[] = ["a", "b"].map((id) => ({
    id,
    messages: [
      {
        id: `message-${id}`,
        content: "sample_handle",
        order: 0,
        sentDate: "2026-12-02",
        messageType: "TEXT",
      },
    ],
  }));
  const context: Conversation[] = [
    {
      ...conversations[0]!,
      messages: [
        {
          ...conversations[0]!.messages[0]!,
          id: "context-only",
          content: "My instagram is",
        },
      ],
    },
  ];
  let calls = 0;
  try {
    const redactor = createMessageRedactor(dir, async ({ prompt }) => {
      calls++;
      const input = JSON.parse(prompt.split("\n").at(-1)!) as {
        editable: Conversation[];
        context: Conversation[];
      };
      expect(input.context[0]!.messages[0]!.id).toBe("context-only");
      if (calls === 2 || calls === 3)
        expect(prompt).toContain("1 IDs outside the editable messages");
      return {
        response: JSON.stringify({
          messages: [
            {
              id:
                input.editable.length > 1
                  ? "context-only"
                  : input.editable[0]!.messages[0]!.id,
              content: "[INSTAGRAM_HANDLE]",
            },
          ],
        }),
        usage: { input_tokens: 0, cached_input_tokens: 0, output_tokens: 0 },
      };
    });
    const result = await redactor.redactBatch(conversations, context);
    expect(calls).toBe(5);
    expect(result.redacted).toEqual(
      conversations.map((c) => ({
        ...c,
        messages: c.messages.map((m) => ({
          ...m,
          content: "[INSTAGRAM_HANDLE]",
        })),
      })),
    );
    const failed = await readdir(dir);
    expect(failed.length).toBe(3);
    const evidence = path.join(dir, failed[0]!, "response.json");
    expect((await stat(evidence)).mode & 0o777).toBe(0o600);
    expect(await readFile(evidence, "utf8")).toContain("context-only");
    const invalid = createMessageRedactor(dir, async () => ({
      response: JSON.stringify({
        messages: [{ id: "foreign", content: "bad" }],
      }),
      usage: { input_tokens: 0, cached_input_tokens: 0, output_tokens: 0 },
    }));
    let failure: unknown;
    try {
      await invalid.redactBatch(conversations);
    } catch (error) {
      failure = error;
    }
    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toContain("after 3 attempts");
    expect(conversations[0]!.messages[0]!.content).toBe("sample_handle");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

// The old quote tests cannot catch the new contract assigning a changed message
// to another window, or dropping omitted messages from a sparse model response.
test("sparse message edits preserve source structure and cannot edit context or foreign IDs", () => {
  const source: Conversation = {
    id: "c",
    messages: Array.from({ length: 12 }, (_, i) => ({
      id: `m-${i}`,
      content: i % 2 ? "sample_user" : "My insta is",
      order: i,
      sentDate: "2026-11-30",
      messageType: "TEXT",
    })),
  };
  const windows = messageWindows(source, 550);
  expect(windows.length).toBeGreaterThan(1);
  expect(windows.flatMap((w) => w.editable.messages)).toEqual(source.messages);
  const second = windows[1]!;
  expect(second.context.length).toBe(1);
  expect(() =>
    applyMessageChanges([second.editable], {
      messages: [{ id: second.context[0]!.messages[0]!.id, content: "wrong" }],
    }),
  ).toThrow("editable IDs");
  expect(() =>
    applyMessageChanges([source], {
      messages: [{ id: "foreign", content: "wrong" }],
    }),
  ).toThrow("editable IDs");
  expect(() =>
    applyMessageChanges([source], {
      messages: [
        { id: "m-1", content: "a" },
        { id: "m-1", content: "b" },
      ],
    }),
  ).toThrow("unique");
  const actual = applyMessageChanges([source], {
    messages: [{ id: "m-1", content: "[INSTAGRAM_HANDLE]" }],
  });
  expect(actual[0]!.messages).toEqual(
    source.messages.map((m) =>
      m.id === "m-1" ? { ...m, content: "[INSTAGRAM_HANDLE]" } : m,
    ),
  );
  expect(source.messages[1]!.content).toBe("sample_user");
});

// Advancing a cursor before a failed commit would silently skip unprocessed
// private messages on restart. Types and the existing cache tests cannot catch it.
test("resume cursor advances only after a successful commit and rejects a different cohort", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "text-cursor-"));
  const file = path.join(dir, "cursor.json");
  try {
    const first = await loadCursor(file, "cohort");
    const next = {
      ...first,
      memberIndex: 3,
      after: "last-committed",
      visited: 200,
    };
    await commitAndCheckpoint(async () => undefined, file, first);
    let failed = false;
    try {
      await commitAndCheckpoint(
        async () => {
          throw new Error("DB failed");
        },
        file,
        next,
      );
    } catch {
      failed = true;
    }
    expect(failed).toBe(true);
    expect(await loadCursor(file, "cohort")).toMatchObject(first);
    await commitAndCheckpoint(async () => undefined, file, next);
    expect(await loadCursor(file, "cohort")).toMatchObject(next);
    let rejected = false;
    try {
      await loadCursor(file, "another-cohort");
    } catch {
      rejected = true;
    }
    expect(rejected).toBe(true);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
