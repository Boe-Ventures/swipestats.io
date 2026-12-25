import { expect, test } from "bun:test";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  mergeMessageDataset,
  readDatasetLines,
  writeDatasetLines,
} from "./messages";

async function* rows(items: unknown[]) {
  yield* items;
}
async function collect(items: AsyncIterable<unknown>) {
  const result = [];
  for await (const item of items) result.push(item);
  return result;
}
// Receipt tests protect sanitized reads, but do not protect this file join from
// attaching messages to another profile, dropping coverage, or copying raw fields.
test("nested dataset preserves quantitative rows and refuses incomplete or misowned text without publishing", async () => {
  const profile = {
    type: "profile",
    profile: { tinderId: "p", birthDate: "1990-01-01" },
    meta: { messagesSentTotal: 1 },
    usage: [],
    matchCount: "1",
  };
  // Same stored ID on Raya, four matches and no day with messages.
  const empty = {
    ...profile,
    profile: { rayaId: "p" },
    matchCount: 4,
    conversationCount: 0,
  };
  const dataset = [
    { type: "metadata", profileCount: 2, includesMessageContent: false },
    profile,
    empty,
    { type: "citation", text: "SwipeStats" },
  ];
  const supplement = [
    {
      type: "manifest",
      schema: "swipestats-message-supplement-v2",
      profiles: 2,
    },
    { type: "profile", profileId: "p", provider: "TINDER" },
    {
      type: "conversation",
      profileId: "p",
      provider: "TINDER",
      conversationId: "match",
      messages: [
        {
          messageId: "message",
          content: "Call [PHONE_NUMBER]",
          contentRaw: "private raw phone",
          order: 0,
          sentDate: "2026-01-01",
          messageType: "TEXT",
        },
      ],
    },
    { type: "profile", profileId: "p", provider: "RAYA" },
    { type: "summary", profiles: 2, conversations: 1, messages: 1 },
  ];
  const output = await collect(
    mergeMessageDataset(rows(dataset), rows(supplement)),
  );
  expect(output[1]).toEqual({
    ...profile,
    matches: [
      {
        match: { id: "match" },
        messages: [
          {
            id: "message",
            content: "Call [PHONE_NUMBER]",
            order: 0,
            sentDate: "2026-01-01",
            messageType: "TEXT",
          },
        ],
      },
    ],
  });
  expect(output[2]).toEqual({ ...empty, matches: [] });
  expect(output[0]).toMatchObject({
    includesMessageContent: true,
    messageContent: "anonymized",
  });
  expect(output[3]).toEqual(dataset[3]);
  expect(JSON.stringify(output)).not.toContain("private raw phone");
  const directory = await mkdtemp(path.join(tmpdir(), "nested-research-"));
  try {
    const file = path.join(directory, "dataset.jsonl.gz");
    await writeDatasetLines(
      file,
      mergeMessageDataset(rows(dataset), rows(supplement)),
    );
    expect(await collect(readDatasetLines(file))).toEqual(output);
    await rm(file);
    const invalid = [
      supplement.map((row) =>
        Array.isArray(row.messages)
          ? {
              ...row,
              messages: row.messages.map((m) => ({
                ...m,
                content: "t.snapchat.com/Example1",
              })),
            }
          : row,
      ),
      supplement.slice(0, -1),
      supplement.map((row) =>
        row.type === "conversation" ? { ...row, provider: "RAYA" } : row,
      ),
      supplement.map((row) =>
        row.type === "conversation" ? { ...row, profileId: "other" } : row,
      ),
      supplement.filter((row) => row.type !== "conversation"),
      [...supplement.slice(0, 3), supplement[2], ...supplement.slice(3)],
    ];
    for (const input of invalid) {
      let failed = false;
      try {
        await writeDatasetLines(
          file,
          mergeMessageDataset(rows(dataset), rows(input)),
        );
      } catch {
        failed = true;
      }
      expect(failed).toBe(true);
      expect(await readdir(directory)).toEqual([]);
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
