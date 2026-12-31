/* eslint-disable @typescript-eslint/await-thenable -- Bun promise matchers are awaited at runtime. */
import { expect, mock, spyOn } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { loadCursor } from "@/scripts/research/cursor";
import { JEV_REQUEST_RESERVE_USD } from "@/lib/research/anonymization/budget";
import { readDatasetLines } from "@/lib/research/dataset/messages";
import {
  makeReceipt,
  researchConversation,
  isCurrent,
} from "@/lib/research/anonymization/receipts";

// The real store SQL runs against ephemeral PostgreSQL, without production
// credentials. Only the network transport is replaced. Run in its own process
// so the Neon mock cannot affect unrelated application tests.
const pg = await PGlite.create();
let failReceiptWrite = false;
let pageTimeouts = 0;
let pageAttempts = 0;
const query = async (text: string, params: unknown[] = []) => {
  if (
    text.startsWith("WITH batch AS") ||
    text.startsWith("SELECT m.id, m.text_redaction AS receipt")
  ) {
    pageAttempts++;
    if (pageTimeouts > 0) {
      pageTimeouts--;
      throw Object.assign(new Error("Error connecting to database"), {
        sourceError: new DOMException(
          "The operation timed out.",
          "TimeoutError",
        ),
      });
    }
  }
  if (failReceiptWrite && text.startsWith("UPDATE match SET text_redaction"))
    throw new Error("Injected receipt failure");
  const result = await pg.query<Record<string, unknown>>(text, params);
  return {
    rows: result.rows,
    rowCount: result.affectedRows ?? result.rows.length,
  };
};
await mock.module("@neondatabase/serverless", () => ({
  neonConfig: {},
  neon:
    () =>
    async (text: string | TemplateStringsArray, ...values: unknown[]) => {
      if (typeof text === "string") {
        if (!Array.isArray(values[0]))
          throw new Error("Expected query parameters");
        return (await query(text, values[0])).rows;
      }
      const statement = text.reduce(
        (all, part, index) => all + (index ? `$${index}` : "") + part,
        "",
      );
      return (await query(statement, values)).rows;
    },
  Pool: class {
    async connect() {
      return {
        query,
        release() {
          return undefined;
        },
      };
    }
    async end() {
      return undefined;
    }
  },
}));
const { createTextStore } = await import("@/server/services/research/store");
const store = createTextStore("postgresql://test:test@localhost/test");
try {
  await pg.exec(`
    CREATE TABLE tinder_profile (tinder_id text primary key, user_id text);
    CREATE TABLE original_anonymized_file (user_id text NOT NULL, data_provider text NOT NULL, created_at timestamp NOT NULL);
    CREATE TABLE hinge_profile (hinge_id text primary key, user_id text);
    CREATE TABLE raya_profile (raya_id text primary key, user_id text);
    CREATE TABLE match (id text primary key, tinder_profile_id text REFERENCES tinder_profile, hinge_profile_id text REFERENCES hinge_profile);
    CREATE TABLE message (id text primary key, match_id text REFERENCES match, content text NOT NULL, content_raw text NOT NULL,
      content_sanitized text, "order" integer, sent_date_raw text, message_type text, sender text NOT NULL DEFAULT 'unknown');
    INSERT INTO tinder_profile VALUES ('tinder-source', 'uploader');
    INSERT INTO hinge_profile VALUES ('hinge-source', 'hinge-uploader');
    INSERT INTO original_anonymized_file VALUES
      ('uploader', 'TINDER', '2026-06-01'), ('hinge-uploader', 'HINGE', '2026-07-01');
    INSERT INTO match VALUES ('t-match', 'tinder-source', null), ('h-match', null, 'hinge-source');
    INSERT INTO message VALUES
      ('t-msg','t-match','my insta is test_handle','ORIGINAL TINDER',null,0,'2026-11-18','TEXT'),
      ('h-msg','h-match','hello','ORIGINAL HINGE',null,0,'2026-11-18','TEXT');
  `);
  await pg.exec(
    await readFile("drizzle/0019_message_text_redaction_receipts.sql", "utf8"),
  );
  // Added last, so the rows written above and below keep their column order.
  await pg.exec(`
    ALTER TABLE match ADD COLUMN raya_profile_id text REFERENCES raya_profile;
    INSERT INTO raya_profile VALUES ('raya-source', 'raya-uploader');
    INSERT INTO original_anonymized_file VALUES ('raya-uploader', 'RAYA', '2026-05-01');
    INSERT INTO match (id, raya_profile_id) VALUES ('r-day', 'raya-source');
    INSERT INTO message VALUES ('r-msg','r-day','call me on 98765432','ORIGINAL RAYA',null,0,'2026-11-18','TEXT');
  `);
  const raya = {
    sourceId: "raya-source",
    provider: "RAYA" as const,
    profileId: "test-r",
  };
  const tinder = {
    sourceId: "tinder-source",
    provider: "TINDER" as const,
    profileId: "test-t",
  };
  const hinge = {
    sourceId: "hinge-source",
    provider: "HINGE" as const,
    profileId: "test-h",
  };
  expect(await store.preflight([tinder, hinge])).toEqual({
    profiles: 2,
    conversations: 2,
    nonemptyConversations: 2,
    messages: 2,
    unsanitized_messages: 2,
  });
  await expect(
    store.preflight([{ ...tinder, sourceId: "missing" }]),
  ).rejects.toThrow("missing");
  expect((await store.pendingMembers("2026-06-01")).length).toBe(2);
  // Raya follows the same path, from pending to saved.
  expect(
    (await store.pendingMembers("2026-05-01")).map((m) => m.provider),
  ).toEqual(["HINGE", "RAYA", "TINDER"]);
  expect((await store.preflight([raya])).messages).toBe(1);
  const day = (await store.page(raya, ""))[0]!.source;
  const redactedDay = {
    ...day,
    messages: day.messages.map((m) => ({
      ...m,
      content: "call me on [PHONE_NUMBER]",
    })),
  };
  await store.saveBatch(raya, [
    { sanitized: redactedDay, receipt: makeReceipt(day, redactedDay, 0.9) },
  ]);
  expect((await store.pendingMembers("2026-05-01")).length).toBe(2);
  // Uploads from before the given day wait for their own go-ahead.
  expect(
    (await store.pendingMembers("2026-06-02")).map((m) => m.provider),
  ).toEqual(["HINGE"]);
  // An unknown sender uses the same one-way fallback for newer uploads.
  // Keep outgoing messages in a mixed conversation and skip only replies.
  await pg.exec(`
    INSERT INTO original_anonymized_file VALUES ('uploader', 'TINDER', '2026-07-08');
    INSERT INTO message VALUES
      ('t-answer','t-match','reply','reply',null,1,'2026-11-18','TEXT','match'),
      ('t-out','t-match','thanks','thanks',null,2,'2026-11-18','TEXT','user');
  `);
  expect(
    (await store.pendingMembers("2026-07-08")).map((m) => m.provider),
  ).toEqual(["TINDER"]);
  const mixed = await store.page(tinder, "");
  expect(mixed[0]?.source.messages.map((m) => m.id)).toEqual([
    "t-msg",
    "t-out",
  ]);
  expect(await store.profile(tinder)).toEqual(mixed);
  expect((await store.preflight([tinder])).messages).toBe(2);
  await pg.exec(`
    DELETE FROM message WHERE id IN ('t-answer','t-out');
    DELETE FROM original_anonymized_file WHERE created_at='2026-07-08';
  `);
  const initial = (await store.page(tinder, ""))[0]!;
  // A failed whole-profile read must fall back without skipping its first page.
  pageTimeouts = 1;
  const fallback = [];
  for await (const page of store.pages(tinder)) fallback.push(...page);
  expect(fallback).toEqual([initial]);
  // A transient timeout must not skip a page; persistent failure must stop
  // rather than masquerade as an empty page and produce an incomplete export.
  pageTimeouts = 1;
  pageAttempts = 0;
  expect(await store.page(tinder, "")).toEqual([initial]);
  expect(pageAttempts).toBe(2);
  pageTimeouts = 4;
  pageAttempts = 0;
  await expect(store.page(tinder, "")).rejects.toThrow("connecting");
  expect(pageAttempts).toBe(4);
  expect(() =>
    researchConversation(
      tinder,
      initial.source,
      initial.sanitized,
      initial.receipt,
    ),
  ).toThrow("blocked");
  const sanitized = {
    ...initial.source,
    messages: initial.source.messages.map((m) => ({
      ...m,
      content: "my insta is [INSTAGRAM_HANDLE]",
    })),
  };
  const receipt = makeReceipt(initial.source, sanitized, 0.9);

  // A mixed page includes multiple conversations and an empty conversation.
  await pg.exec(`
    INSERT INTO match VALUES ('t-second', 'tinder-source', null, null), ('t-empty', 'tinder-source', null, null);
    INSERT INTO message VALUES ('t-second-msg','t-second','hello again','ORIGINAL SECOND',null,0,'2026-11-18','TEXT');
  `);
  const extra = (await store.page(tinder, "")).filter(
    (row) => row.source.id !== initial.source.id,
  );
  const entries = [
    { sanitized, receipt },
    ...extra.map(({ source }) => ({
      sanitized: source,
      receipt: makeReceipt(source, source, 0.01),
    })),
  ];

  // A failure after bulk-writing text must roll back the entire page.
  failReceiptWrite = true;
  await expect(store.saveBatch(tinder, entries)).rejects.toThrow("Injected");
  failReceiptWrite = false;
  const rolledBack = await store.page(tinder, "");
  expect(rolledBack.every((row) => row.receipt === null)).toBe(true);
  expect(
    rolledBack
      .filter((row) => row.source.messages.length)
      .every((row) => row.sanitized === null),
  ).toBe(true);
  await store.saveBatch(tinder, entries);
  const savedPage = await store.page(tinder, "");
  expect(
    savedPage.every((row) => isCurrent(row.source, row.sanitized, row.receipt)),
  ).toBe(true);
  const saved = savedPage.find((row) => row.source.id === initial.source.id)!;
  expect(isCurrent(saved.source, saved.sanitized, saved.receipt)).toBe(true);
  const exported = JSON.stringify(
    researchConversation(tinder, saved.source, saved.sanitized, saved.receipt),
  );
  expect(exported).toContain("tinder-source");
  expect(exported).not.toContain("test_handle");
  expect(exported).not.toContain("test-t");
  expect(
    (
      await pg.query<{ content_raw: string }>(
        "SELECT content_raw FROM message WHERE id='t-msg'",
      )
    ).rows[0]!.content_raw,
  ).toBe("ORIGINAL TINDER");

  // Screen-negative conversations are explicitly completed unchanged.
  const h = (await store.page(hinge, ""))[0]!;
  await store.saveBatch(hinge, [
    { sanitized: h.source, receipt: makeReceipt(h.source, h.source, 0.01) },
  ]);
  expect((await store.pendingMembers("2026-06-01")).length).toBe(0);
  expect((await store.page(tinder, "t-second")).length).toBe(0);

  // Source changes during offline inference are rejected at export, not save.
  await pg.exec(
    `INSERT INTO message VALUES ('t-new','t-match','and that is my snap','new original',null,1,'2026-11-18','TEXT')`,
  );
  await store.saveBatch(tinder, entries);
  const stale = (await store.page(tinder, "")).find(
    (row) => row.source.id === initial.source.id,
  )!;
  expect(() =>
    researchConversation(tinder, stale.source, stale.sanitized, stale.receipt),
  ).toThrow("blocked");
  expect((await store.pendingMembers("2026-06-01")).length).toBe(1);
  await expect(
    store.saveBatch({ ...tinder, sourceId: "other-owner" }, entries),
  ).rejects.toThrow("ownership changed");

  // Also block same-message content edits, even when every message has output.
  await pg.exec(
    `DELETE FROM message WHERE id='t-new'; UPDATE message SET content='new private contact' WHERE id='t-msg'`,
  );
  await store.saveBatch(tinder, entries);
  const edited = (await store.page(tinder, "")).find(
    (row) => row.source.id === initial.source.id,
  )!;
  expect(edited.sanitized).not.toBeNull();
  expect(() =>
    researchConversation(
      tinder,
      edited.source,
      edited.sanitized,
      edited.receipt,
    ),
  ).toThrow("blocked");
  // A worker restart could lose cross-chat evidence or spend past the cap.
  // Isolated store and redactor tests cannot catch those orchestration errors.
  await pg.exec(`
    INSERT INTO tinder_profile VALUES ('sample');
    INSERT INTO match VALUES ('a','sample',null,null), ('b','sample',null,null);
    INSERT INTO message VALUES
      ('a-msg','a','example_42','raw',null,0,'2026-01-01','TEXT'),
      ('b-msg','b','example_42','raw',null,0,'2026-01-01','TEXT');
  `);
  const member = { provider: "TINDER" as const, sourceId: "sample" };
  const output = await mkdtemp(path.join(tmpdir(), "research-worker-"));
  const options = {
    binding: "test",
    fixedCohort: true,
    maxConversations: 1,
    maxTotalConversations: 2,
    output,
    cap: JEV_REQUEST_RESERVE_USD,
    apiKey: "synthetic",
  };
  const request = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(
      async () =>
        Response.json({
          model: "jev-1.16.0",
          answers: { contains_identifiers: { noul: 0.01 } },
          usage: { input_tokens: 1000 },
        }),
      { preconnect: () => undefined },
    ),
  );
  const reviewed: string[] = [];
  await mock.module("@/lib/research/anonymization/models/codex", () => ({
    runCodexJson: async ({ prompt }: { prompt: string }) => {
      expect(prompt).toContain("2 different chats");
      const id = prompt.includes("a-msg") ? "a-msg" : "b-msg";
      reviewed.push(id);
      return {
        response: JSON.stringify({
          messages: [{ id, content: "[SOCIAL_HANDLE]" }],
          keptIds: [],
        }),
      };
    },
  }));
  const { runWorker } = await import("@/scripts/research/worker");
  const { exportDataset } = await import("@/scripts/research/export");
  try {
    await runWorker(store, [member], options);
    expect(reviewed).toEqual(["a-msg"]);
    await expect(exportDataset(store, [member], output)).rejects.toThrow(
      "blocked",
    );
    await expect(runWorker(store, [member], options)).rejects.toThrow(
      "cap reached",
    );
    expect(request).toHaveBeenCalledTimes(1);
    const cursor = () =>
      loadCursor(path.join(output, "cursor.json"), options.binding);
    expect((await cursor()).visited).toBe(1);
    await runWorker(store, [member], { ...options, cap: 2 * options.cap });
    expect(reviewed).toEqual(["a-msg", "b-msg"]);
    expect((await cursor()).jevChargedOrReservedUsd).toBeCloseTo(0.000084, 10);
    await exportDataset(store, [member], output);
    const lines = [];
    for await (const line of readDatasetLines(
      path.join(output, "messages.jsonl.gz"),
    ))
      lines.push(line);
    expect(JSON.stringify(lines)).not.toContain("example_42");
    expect(lines[1]).toMatchObject({
      type: "profile",
      profileId: member.sourceId,
    });
    expect(JSON.stringify(lines).match(/SOCIAL_HANDLE/g)).toHaveLength(2);
  } finally {
    request.mockRestore();
    await rm(output, { recursive: true, force: true });
  }
  console.log(
    "Text-store integration passed: all three apps, migration, page rollback, ownership, pending selection and stale export exclusion",
  );
} finally {
  await store.close();
  await pg.close();
}
