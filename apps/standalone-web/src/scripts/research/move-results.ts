// Moves message senders and redacted text from the test copy to another
// database. Nothing is written without --write and the exact database host.
// Runbook: docs/ops/move-research-results.md.
import { open, readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { cohortSchema } from "@/lib/research/anonymization/receipts";

const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  allowPositionals: true,
  options: {
    cohort: { type: "string" },
    file: { type: "string" },
    undo: { type: "string" },
    write: { type: "boolean", default: false },
    "confirm-host": { type: "string" },
  },
});
const command = positionals[0];
const connectionString = process.env.MOVE_RESULTS_DATABASE_URL;
if (
  !connectionString ||
  !values.file ||
  !(
    (command === "export" && values.cohort) ||
    (command === "apply" && (!values.write || values.undo))
  )
)
  throw new Error(
    "Usage: MOVE_RESULTS_DATABASE_URL=... bun run privacy:move-results export --cohort cohort.json --file results.jsonl | apply --file results.jsonl [--write --undo undo.jsonl --confirm-host host]",
  );
const host = new URL(connectionString).hostname;
if (values.write && values["confirm-host"] !== host)
  throw new Error(`This writes to ${host}. Pass --confirm-host=${host}.`);
process.env.DATABASE_URL = connectionString;
process.env.SKIP_ENV_VALIDATION = "1";
const { withTransaction } = await import("@/server/db");
const { matchTable } = await import("@/server/db/schema");
const { applyResults, movedChatSchema, readResults } =
  await import("@/server/services/research/move-results");

const lineSchema = z.object({
  provider: z.enum(["TINDER", "HINGE"]),
  sourceId: z.string(),
  chats: z.array(movedChatSchema),
});

/** A private file, flushed line by line. "wx" refuses to replace one. */
async function createPrivateFile(path: string) {
  const file = await open(path, "wx", 0o600);
  return {
    async writeLine(value: z.infer<typeof lineSchema>) {
      await file.appendFile(`${JSON.stringify(value)}\n`);
      await file.sync();
    },
    close: () => file.close(),
  };
}

const totals: Record<string, number> = {};
const add = (counts: Record<string, number>) => {
  for (const [key, count] of Object.entries(counts))
    totals[key] = (totals[key] ?? 0) + count;
};

if (command === "export" && values.cohort) {
  const members = cohortSchema.parse(
    JSON.parse(await readFile(values.cohort, "utf8")),
  );
  const output = await createPrivateFile(values.file);
  for (const { provider, sourceId } of members) {
    const chats = await withTransaction((tx) =>
      readResults(
        tx,
        provider === "TINDER"
          ? eq(matchTable.tinderProfileId, sourceId)
          : eq(matchTable.hingeProfileId, sourceId),
      ),
    );
    await output.writeLine({ provider, sourceId, chats });
    add({
      profiles: 1,
      chats: chats.length,
      messages: chats.reduce((n, chat) => n + chat.to.messages.length, 0),
    });
  }
  await output.close();
} else {
  const undoFile =
    values.write && values.undo ? await createPrivateFile(values.undo) : null;
  const input = await open(values.file);
  for await (const line of input.readLines()) {
    const { provider, sourceId, chats } = lineSchema.parse(JSON.parse(line));
    if (chats.length === 0) continue;
    add(
      await withTransaction((tx) =>
        applyResults(
          tx,
          provider === "TINDER"
            ? { tinderId: sourceId }
            : { hingeId: sourceId },
          chats,
          {
            write: values.write,
            saveUndo: async (undo) =>
              undoFile?.writeLine({ provider, sourceId, chats: undo }),
          },
        ),
      ),
    );
    add({ profiles: 1 });
  }
  await undoFile?.close();
}
console.log(JSON.stringify({ command, host, write: values.write, ...totals }));
process.exit(0);
