/* eslint-disable @typescript-eslint/await-thenable -- Bun promise matchers are awaited at runtime. */
import { expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  JevBudget,
  JevContextLimitError,
  JEV_REQUEST_RESERVE_USD,
  screenWithBudget,
} from "./text-redaction-budget";
import { loadCursor, saveCursor } from "./text-redaction-cursor";
import { TEXT_PIPELINE } from "./text-redaction-state";

const conversation = { id: "synthetic", messages: [] };
const reset = () =>
  Object.assign(new TypeError("Connection closed"), { code: "ECONNRESET" });

// HTTP retries can spend beyond the cap or undercount a request whose response
// was lost. Static typing does not protect the cumulative spending limit.
test("Jev retries transient failures while preserving every ambiguous charge", async () => {
  const budget = new JevBudget(0);
  let calls = 0;
  const delays: number[] = [];
  const result = await screenWithBudget(conversation, budget, "synthetic-key", {
    fetch: async () => {
      calls++;
      if (calls === 1) throw reset();
      if (calls === 2) return new Response("temporary", { status: 503 });
      return Response.json({
        model: TEXT_PIPELINE.jev,
        answers: { contains_identifiers: { noul: 0.1 } },
        usage: { input_tokens: 1000 },
      });
    },
    sleep: async (ms) => {
      delays.push(ms);
    },
  });
  expect(result).toBe(0.1);
  expect(calls).toBe(3);
  expect(delays).toEqual([2000, 4000]);
  expect(budget.spent).toBeCloseTo(2 * JEV_REQUEST_RESERVE_USD + 0.000042, 10);
});

test("Jev retries are bounded and never bypass budget, authorization or response validation", async () => {
  for (const kind of [
    "exhausted",
    "budget",
    "forbidden",
    "invalid",
    "context",
  ] as const) {
    const budget = new JevBudget(
      0,
      kind === "budget" ? JEV_REQUEST_RESERVE_USD * 1.5 : 30,
    );
    let calls = 0;
    const screening = screenWithBudget(conversation, budget, "synthetic-key", {
      fetch: async () => {
        calls++;
        if (kind === "forbidden")
          return new Response(
            new ReadableStream({
              cancel() {
                throw reset();
              },
            }),
            { status: 403 },
          );
        if (kind === "invalid") return Response.json({ model: "wrong" });
        if (kind === "context")
          return Response.json(
            { code: "max_tokens_exceeded" },
            { status: 400 },
          );
        throw reset();
      },
      sleep: () => Promise.resolve(),
    });
    if (kind === "context")
      await expect(screening).rejects.toThrow(JevContextLimitError);
    else await expect(screening).rejects.toThrow();
    expect(calls).toBe(kind === "exhausted" ? 5 : 1);
    expect(budget.spent).toBeCloseTo(calls * JEV_REQUEST_RESERVE_USD, 10);
  }
});

test("oversized Jev screening preserves every message in order without database IDs", async () => {
  const contents = ['\n"hello" 😀'.repeat(6000), "shared media", "@next"];
  const messages = contents.map((content, order) => ({
    id: `private-${order}`,
    content,
    messageType: order === 1 ? "MEDIA" : "TEXT",
    sentDate: "2026-11-20",
    order,
  }));
  await screenWithBudget(
    { id: "private-conversation", messages },
    new JevBudget(0),
    "synthetic-key",
    {
      fetch: async (_input, init) => {
        if (typeof init?.body !== "string")
          throw new Error("Expected JSON body");
        const request = JSON.parse(init.body) as { state: unknown };
        expect(request.state).toEqual({
          messages: [contents[0], ["MEDIA", contents[1]], contents[2]],
        });
        return Response.json({
          model: TEXT_PIPELINE.jev,
          answers: { contains_identifiers: { noul: 0.8 } },
          usage: { input_tokens: 17000 },
        });
      },
    },
  );
});

// This replaces the old ledger crash test. Concurrent requests must persist the
// single spending total before sending, without changing the committed position.
test("one cursor spending total survives restart and concurrent reservations respect the cap", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "jev-cursor-"));
  const filename = path.join(dir, "cursor.json");
  try {
    let cursor = {
      ...(await loadCursor(filename, "cohort")),
      memberIndex: 3,
      after: "last",
      visited: 200,
    };
    const budget = new JevBudget(
      0,
      JEV_REQUEST_RESERVE_USD * 1.5,
      async (total) => {
        cursor = { ...cursor, jevChargedOrReservedUsd: total };
        await saveCursor(filename, cursor);
      },
    );
    const results = await Promise.allSettled([
      budget.reserve(),
      budget.reserve(),
      budget.reserve(),
    ]);
    expect(results.filter((r) => r.status === "fulfilled").length).toBe(1);
    const stored = await loadCursor(filename, "cohort");
    expect(stored.visited).toBe(200);
    expect(stored.after).toBe("last");
    const resumed = new JevBudget(stored.jevChargedOrReservedUsd, budget.cap);
    await expect(resumed.reserve()).rejects.toThrow("cap reached");
    await budget.settle(JEV_REQUEST_RESERVE_USD, 1000);
    expect(
      (await loadCursor(filename, "cohort")).jevChargedOrReservedUsd,
    ).toBeCloseTo(0.000042, 10);
    await expect(
      budget.settle(JEV_REQUEST_RESERVE_USD, 999999),
    ).rejects.toThrow("reserved charge retained");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("first cursor inherits settled and outstanding legacy charges only once", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "legacy-jev-"));
  const filename = path.join(dir, "cursor.json");
  const ledger = path.join(dir, "jev-usage.jsonl");
  try {
    const reserved = JEV_REQUEST_RESERVE_USD;
    const entries = [
      { id: "a", charge: reserved },
      { id: "b", charge: reserved },
      { id: "a", charge: reserved / 2 },
    ];
    await writeFile(ledger, entries.map((e) => JSON.stringify(e)).join("\n"));
    const cursor = await loadCursor(filename, "cohort");
    expect(cursor.jevChargedOrReservedUsd).toBeCloseTo(1.5 * reserved, 10);
    const budget = new JevBudget(cursor.jevChargedOrReservedUsd, 2 * reserved);
    await expect(budget.reserve()).rejects.toThrow("cap reached");
    await writeFile(ledger, "truncated");
    await expect(loadCursor(filename, "cohort")).rejects.toThrow();
    await saveCursor(filename, {
      ...cursor,
      jevChargedOrReservedUsd: 2 * reserved,
    });
    expect((await loadCursor(filename, "cohort")).jevChargedOrReservedUsd).toBe(
      2 * reserved,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
