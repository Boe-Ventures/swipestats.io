// Run in its own process. The real queue and store SQL run against PostgreSQL;
// only the database transport, Jev and Codex are replaced.
import "../setup";
import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { mock } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { eq, isNotNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "@/server/db/schema";

process.env.DATABASE_URL = "postgresql://test:test@localhost/test";
const pg = await PGlite.create();
const db = drizzle(pg, { schema, casing: "snake_case" });
await mock.module("@/server/db", () => ({
  db,
  withTransaction: db.transaction.bind(db),
}));
const query = async (text: string, params: unknown[] = []) => {
  const result = await pg.query<Record<string, unknown>>(text, params);
  return {
    rows: result.rows,
    rowCount: result.affectedRows ?? result.rows.length,
  };
};
// PGlite has one connection, so concurrent page saves must take turns.
let turn = Promise.resolve();
await mock.module("@neondatabase/serverless", () => ({
  neonConfig: {},
  neon: () => async (text: string, params: unknown[]) =>
    (await query(text, params)).rows,
  Pool: class {
    async connect() {
      const previous = turn;
      let release: () => void = () => undefined;
      turn = new Promise((resolve) => (release = resolve));
      await previous;
      return { query, release };
    }
    end() {
      return Promise.resolve();
    }
  },
}));

type Editable = { id: string; messages: { id: string; content: string }[] }[];
let outage = false;
let calls = 0;
let duringCall: () => Promise<unknown> = () => Promise.resolve();
// Jev flags every chat that mentions one of these words.
globalThis.fetch = Object.assign(
  async (_url: unknown, init?: RequestInit) =>
    Response.json({
      model: "jev-1.16.0",
      answers: {
        contains_identifiers: {
          noul: /sample_user|unanswerable/.test(
            JSON.stringify(
              (JSON.parse(init?.body as string) as { state: unknown }).state,
            ),
          )
            ? 0.9
            : 0,
        },
      },
      usage: { input_tokens: 100 },
    }),
  { preconnect: () => undefined },
);
const runCodex = async ({ prompt }: { prompt: string }) => {
  calls += 1;
  if (outage) throw new Error("Codex exited 1");
  await duringCall();
  const { editable } = JSON.parse(prompt.split("\n").at(-1)!) as {
    editable: Editable;
  };
  const messages = editable.flatMap((chat) => chat.messages);
  const usage = { input_tokens: 0, cached_input_tokens: 0, output_tokens: 0 };
  if (messages.some((message) => message.content.includes("unanswerable")))
    return { response: "", usage };
  return {
    usage,
    response: JSON.stringify({
      messages: messages
        .filter((message) => message.content.includes("sample_user"))
        .map((message) => ({
          id: message.id,
          content: message.content.replace("sample_user", "[SOCIAL_HANDLE]"),
        })),
      keptIds: [],
    }),
  };
};

for (const file of (await readdir("drizzle"))
  .filter((name) => name.endsWith(".sql"))
  .sort((a, b) => a.localeCompare(b)))
  await pg.exec(await Bun.file(`drizzle/${file}`).text());
// Only this feature's columns matter, so skip the parents' required fields.
await pg.exec("SET session_replication_role = replica");

const { queueUploadJob } = await import("@/server/services/upload-jobs/queue");
const { processMessageRedactions } =
  await import("@/server/services/message-redaction/message-redaction.service");
const { runUploadJobs } = await import("@/server/services/upload-jobs/run");
const { JevBudget } = await import("@/lib/research/anonymization/budget");
const { isCurrent } = await import("@/lib/research/anonymization/receipts");
const { createTextStore } = await import("@/server/services/research/store");

const store = createTextStore(process.env.DATABASE_URL);
const jobs = schema.uploadJobTable;
const messages = schema.messageTable;
const directory = await mkdtemp(path.join(tmpdir(), "message-redaction-"));
const run = () =>
  processMessageRedactions({
    connectionString: process.env.DATABASE_URL!,
    jevApiKey: "test",
    budget: new JevBudget(0, 1),
    directory,
    runCodex,
  });
type Owner = { tinderProfileId: string } | { hingeProfileId: string };
const chat = async (id: string, owner: Owner, texts: string[]) => {
  await db.insert(schema.matchTable).values({
    id,
    order: 0,
    totalMessageCount: texts.length,
    textCount: texts.length,
    gifCount: 0,
    gestureCount: 0,
    otherMessageTypeCount: 0,
    ...owner,
  } as typeof schema.matchTable.$inferInsert);
  for (const [order, content] of texts.entries())
    await db.insert(messages).values({
      id: `${id}-${order}`,
      matchId: id,
      order,
      content,
      contentRaw: content,
      sender: "user",
      messageType: "TEXT",
      sentDate: new Date("2026-12-01"),
      sentDateRaw: "2026-12-01",
      to: 0,
      charCount: content.length,
      ...owner,
    } as unknown as typeof messages.$inferInsert);
};
const queue = async (provider: "tinder" | "hinge", id: string) => {
  await queueUploadJob(
    // PGlite runs the same queries as Neon; only the driver type differs.
    db as unknown as Parameters<typeof queueUploadJob>[0],
    "MESSAGES",
    provider,
    id,
  );
};
const settleDown = () =>
  db
    .update(jobs)
    .set({ queuedAt: sql`now() - interval '1 hour'` })
    .where(isNotNull(jobs.id));
const job = async (id: string) =>
  (await db.select().from(jobs)).find(
    (row) => row.tinderProfileId === id || row.hingeProfileId === id,
  )!;
/** Which chats research may use, by the rule the export applies. */
const ready = async (provider: "TINDER" | "HINGE", sourceId: string) =>
  (await store.profile({ provider, sourceId }))
    .filter((row) => isCurrent(row.source, row.sanitized, row.receipt))
    .map((row) => row.source.id);
const text = async (id: string) =>
  (await db.select().from(messages).where(eq(messages.id, id)))[0]!;

// Both providers. The original stays, and a chat with no messages is settled.
const tinder = { tinderProfileId: "T" };
await chat("t1", tinder, ["my insta is", "sample_user"]);
await chat("t2", tinder, ["hello"]);
await chat("t3", tinder, []);
await chat("h1", { hingeProfileId: "H" }, ["add sample_user"]);
await queue("tinder", "T");
await queue("hinge", "H");
await settleDown();
assert.equal((await run()).done, 2);
assert.equal((await text("t1-1")).contentSanitized, "[SOCIAL_HANDLE]");
assert.equal((await text("t1-1")).content, "sample_user");
assert.deepEqual(await ready("TINDER", "T"), ["t1", "t2", "t3"]);
assert.deepEqual(await ready("HINGE", "H"), ["h1"]);

// A repeat run has nothing left to pay for.
calls = 0;
await queue("tinder", "T");
await settleDown();
await run();
assert.equal(calls, 0);

// A chat without a valid answer stays out, and its neighbours are still redacted.
await chat("t4", tinder, ["unanswerable"]);
await chat("t5", tinder, ["sample_user again"]);
await queue("tinder", "T");
for (let attempt = 0; attempt < 3; attempt++) {
  await settleDown();
  await run();
}
assert.equal((await job("T")).status, "FAILED");
assert.deepEqual(await ready("TINDER", "T"), ["t1", "t2", "t3", "t5"]);
assert.doesNotMatch((await job("T")).lastError!, /sample_user/);

// An outage or a usage limit ends the run and costs no attempt.
outage = true;
calls = 0;
await chat("h2", { hingeProfileId: "H" }, ["hi sample_user"]);
await chat("h3", { hingeProfileId: "H" }, ["hey"]);
await queue("hinge", "H");
await settleDown();
await run();
assert.equal(calls, 1);
assert.equal((await job("H")).status, "PENDING");
assert.equal((await job("H")).attempts, 0);
outage = false;

// An upload that lands mid-run takes over: the older run saves nothing more.
await settleDown();
duringCall = async () => {
  await db
    .update(messages)
    .set({ content: "now sample_user" })
    .where(eq(messages.id, "h2-0"));
  await queue("hinge", "H");
};
await run();
duringCall = () => Promise.resolve();
assert.deepEqual(await ready("HINGE", "H"), ["h1"]);
assert.equal((await job("H")).status, "PENDING");
await settleDown();
await run();
assert.deepEqual(await ready("HINGE", "H"), ["h1", "h2", "h3"]);
assert.equal((await text("h2-0")).contentSanitized, "now [SOCIAL_HANDLE]");

// A pass that ran out of time only counts as an attempt if it saved nothing.
await queue("tinder", "L");
await settleDown();
const pass = (progressed: boolean) =>
  runUploadJobs({
    kind: "MESSAGES",
    budgetMs: 60_000,
    stepMs: 0,
    // Retries at once, even within the same millisecond.
    quietMs: -1_000,
    work: async () => ({ finished: false, progressed, errors: ["one chat"] }),
  });
for (let i = 0; i < 4; i++) assert.equal((await pass(true)).deferred, 1);
assert.equal((await job("L")).attempts, 0);
assert.equal((await pass(false)).failed, 1);
assert.equal((await job("L")).status, "FAILED");

await rm(directory, { recursive: true });
await pg.close();
console.log("message redaction ok");
