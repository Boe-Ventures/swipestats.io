// Checks the site's redactor against chats the operator worker has already
// redacted. Reads the database, never writes to it, and sends the sampled chats
// to Claude. Disagreements hold private text and stay in the output directory.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";

import { compareRedaction } from "@/lib/research/anonymization/compare";
import { UPLOAD_PIPELINE } from "@/lib/research/anonymization/policy";
import {
  cohortSchema,
  isCurrent,
  prepareProfile,
} from "@/lib/research/anonymization/receipts";
import {
  batchesOf,
  redactRows,
  withUsernameHints,
  type Row,
} from "@/lib/research/anonymization/upload";
import { createTextStore } from "@/server/services/research/store";

const { values } = parseArgs({
  options: {
    cohort: { type: "string" },
    output: { type: "string" },
    limit: { type: "string", default: "300" },
    model: { type: "string", default: UPLOAD_PIPELINE.redactor },
  },
});
const connectionString = process.env.TEXT_REDACTION_DATABASE_URL;
if (!values.cohort || !values.output || !connectionString)
  throw new Error(
    "Usage: TEXT_REDACTION_DATABASE_URL=... bun run privacy:compare-research-text --cohort mapping.json --output private-directory [--limit 300] [--model claude-sonnet-5-6]",
  );
const limit = z.coerce.number().int().positive().parse(values.limit);
const members = cohortSchema.parse(
  JSON.parse(await readFile(values.cohort, "utf8")),
);
const totals = {
  chats: 0,
  failedChats: 0,
  messages: 0,
  acceptedRemoved: 0,
  missed: 0,
  extra: 0,
  rewritten: 0,
};
const disagreements: unknown[] = [];
const store = createTextStore(connectionString);
try {
  // Half the sample holds contact details. A random one would hold very few.
  const wanted = { edited: Math.ceil(limit / 2), clean: Math.floor(limit / 2) };
  for (const member of members) {
    if (wanted.edited + wanted.clean === 0) break;
    const stored = await store.profile(member);
    const accepted = new Map(
      stored
        .filter((row) => isCurrent(row.source, row.sanitized, row.receipt))
        .map((row) => [row.source.id, row.sanitized!]),
    );
    // Start from the original text with the whole profile's clues, as uploads do.
    const { hints: shared, rows } = prepareProfile(
      stored.map((row) => ({ ...row, sanitized: null, receipt: null })),
    );
    const hints = withUsernameHints(
      rows.map((row) => row.input),
      shared,
    );
    const sample: Row[] = [];
    const share = { edited: 10, clean: 10 };
    for (const row of rows) {
      const reference = accepted.get(row.source.id);
      if (!reference || row.source.messages.length === 0) continue;
      const kind = reference.messages.some(
        (message, i) => message.content !== row.source.messages[i]!.content,
      )
        ? "edited"
        : "clean";
      if (wanted[kind] === 0 || share[kind] === 0) continue;
      wanted[kind] -= 1;
      share[kind] -= 1;
      sample.push(row);
    }
    // Batched as uploads are, because batch size affects the answers.
    for (const batch of batchesOf(sample, hints)) {
      totals.chats += batch.length;
      let redacted;
      try {
        ({ redacted } = await redactRows(batch, hints, values.model));
      } catch (error) {
        totals.failedChats += batch.length;
        console.warn(error instanceof Error ? error.message : "Batch failed");
        continue;
      }
      for (const [chat, row] of batch.entries())
        for (const [i, message] of row.source.messages.entries()) {
          const before = accepted.get(row.source.id)!.messages[i]!.content;
          const after = redacted[chat]!.messages[i]!.content;
          const result = compareRedaction(message.content, before, after);
          totals.messages += 1;
          if (result.acceptedRemoved) totals.acceptedRemoved += 1;
          for (const key of ["missed", "extra", "rewritten"] as const)
            if (result[key]) totals[key] += 1;
          if (result.missed || result.extra || result.rewritten)
            disagreements.push({
              ...result,
              source: message.content,
              accepted: before,
              candidate: after,
            });
        }
    }
  }
} finally {
  await store.close();
}
await mkdir(values.output, { recursive: true, mode: 0o700 });
await writeFile(
  path.join(values.output, "disagreements.json"),
  JSON.stringify(disagreements, null, 2),
  { mode: 0o600 },
);
console.log(JSON.stringify({ model: values.model, ...totals }));
