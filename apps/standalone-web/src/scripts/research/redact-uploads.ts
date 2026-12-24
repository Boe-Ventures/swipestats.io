// Works off the messages that uploads queued, with Jev and this machine's Codex
// subscription. Exits when the queue is empty, so it can run on a schedule.
import path from "node:path";
import { parseArgs } from "node:util";

import { JevBudget } from "@/lib/research/anonymization/budget";

const { values } = parseArgs({
  options: {
    output: { type: "string" },
    "jev-cap": { type: "string", default: "30" },
  },
});
const connectionString = process.env.TEXT_REDACTION_DATABASE_URL;
const jevApiKey = process.env.TYPESAFE_API_KEY;
if (!values.output || !connectionString || !jevApiKey)
  throw new Error(
    "Usage: TEXT_REDACTION_DATABASE_URL=... TYPESAFE_API_KEY=... bun run privacy:redact-uploads --output private-directory [--jev-cap 30]",
  );
// The queue uses the app's database client. Point it at the same database, and
// skip checks for site settings that this script does not need.
process.env.DATABASE_URL = connectionString;
process.env.SKIP_ENV_VALIDATION = "1";
const { processMessageRedactions } =
  await import("@/server/services/message-redaction/message-redaction.service");
const { countUploadJobs } = await import("@/server/services/upload-jobs/run");

const budget = new JevBudget(0, Number(values["jev-cap"]));
const directory = path.join(path.resolve(values.output), "codex-attempts");
let run;
do {
  run = await processMessageRedactions({
    connectionString,
    jevApiKey,
    budget,
    directory,
  });
  console.log(JSON.stringify({ ...run, jevUsd: budget.spent }));
} while (run.deferred > 0);
console.log(JSON.stringify({ queue: await countUploadJobs("MESSAGES") }));
if (run.paused > 0 || run.failed > 0) process.exitCode = 1;
