/* eslint-disable @typescript-eslint/await-thenable -- Bun promise matchers are awaited at runtime. */
import { expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  JevBudget,
  JEV_REQUEST_RESERVE_USD,
} from "@/lib/research/anonymization/budget";
import { commitAndCheckpoint, loadCursor, saveCursor } from "./cursor";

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
