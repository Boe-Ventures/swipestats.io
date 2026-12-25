import { isErrnoException } from "@/lib/utils/guards";
import { cohortSchema } from "@/lib/research/anonymization/receipts";
import {
  digest,
  TEXT_PIPELINE,
  TEXT_PIPELINE_DIGEST,
} from "@/lib/research/anonymization/policy";
import { createTextStore } from "@/server/services/research/store";
import { exportDataset } from "./export";
import { runWorker } from "./worker";
import { parseArgs } from "node:util";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { hostname } from "node:os";
import { z } from "zod";
const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  allowPositionals: true,
  options: {
    cohort: { type: "string" },
    output: { type: "string" },
    dataset: { type: "string" },
    supplement: { type: "boolean", default: false },
    pending: { type: "boolean", default: false },
    since: { type: "string" },
    write: { type: "boolean", default: false },
    "max-conversations": { type: "string", default: "1000" },
    "max-total-conversations": { type: "string" },
    "jev-cap": { type: "string", default: "30" },
  },
});
const command = positionals[0];
if (
  !["plan", "run", "export"].includes(command ?? "") ||
  !values.output ||
  Boolean(values.cohort) === values.pending ||
  values.pending !== /^\d{4}-\d{2}-\d{2}$/.test(values.since ?? "")
)
  throw new Error(
    "Usage: bun run privacy:research-text plan|run|export --cohort mapping.json|--pending --since YYYY-MM-DD --output private-directory [--write] [--max-conversations 1000] [--max-total-conversations 10000] [--jev-cap 30]",
  );
if (command === "run" && !values.write)
  throw new Error("Database persistence requires --write");
if (command === "export" && !values.cohort)
  throw new Error("Export requires the fixed research cohort mapping");
if (command === "export" && Boolean(values.dataset) === values.supplement)
  throw new Error(
    "Export requires --dataset quantitative.jsonl.gz for the standard nested dataset, or --supplement for the legacy separate file",
  );
const connectionString = process.env.TEXT_REDACTION_DATABASE_URL;
if (!connectionString)
  throw new Error(
    "Set TEXT_REDACTION_DATABASE_URL explicitly; DATABASE_URL is never used as a fallback",
  );
const maxConversations = z.coerce
  .number()
  .int()
  .positive()
  .parse(values["max-conversations"]);
const maxTotalConversations = values["max-total-conversations"]
  ? z.coerce.number().int().positive().parse(values["max-total-conversations"])
  : Infinity;
if (Number.isFinite(maxTotalConversations) && !values.cohort)
  throw new Error("A total conversation checkpoint requires a fixed cohort");
const output = path.resolve(values.output);
await mkdir(output, { recursive: true, mode: 0o700 });
const lockFile = path.join(output, "worker.lock");
try {
  const lock = JSON.parse(await readFile(lockFile, "utf8")) as {
    pid: number;
    host: string;
  };
  if (lock.host !== hostname())
    throw new Error(
      "Worker lock belongs to another host; verify it has stopped",
    );
  try {
    process.kill(lock.pid, 0);
    throw new Error("A worker is already using this directory");
  } catch (error) {
    if (!isErrnoException(error) || error.code !== "ESRCH") throw error;
    await rm(lockFile);
  }
} catch (error) {
  if (!isErrnoException(error) || error.code !== "ENOENT") throw error;
}
await writeFile(
  lockFile,
  JSON.stringify({ pid: process.pid, host: hostname() }),
  { flag: "wx", mode: 0o600 },
);
const store = createTextStore(connectionString);
try {
  const members = values.cohort
    ? cohortSchema.parse(JSON.parse(await readFile(values.cohort, "utf8")))
    : await store.pendingMembers(values.since!);
  const binding = {
    database: digest([
      new URL(connectionString).hostname,
      new URL(connectionString).pathname,
    ]),
    selection: values.pending
      ? `pending-tinder-hinge-since-${values.since}`
      : digest(members),
    pipeline: TEXT_PIPELINE_DIGEST,
  };
  const manifestPath = path.join(output, "binding.json");
  try {
    if (
      digest(JSON.parse(await readFile(manifestPath, "utf8"))) !==
      digest(binding)
    )
      throw new Error(
        "Output directory belongs to another database, cohort or pipeline",
      );
  } catch (error) {
    if (!isErrnoException(error) || error.code !== "ENOENT") throw error;
    await writeFile(manifestPath, JSON.stringify(binding, null, 2), {
      mode: 0o600,
      flag: "wx",
    });
  }
  if (!members.length) {
    console.log(JSON.stringify({ pendingProfiles: 0 }));
  } else if (command === "plan") {
    const counts = await store.preflight(members);
    const report = {
      ...counts,
      pipeline: TEXT_PIPELINE,
      estimatedJevUsd: (counts.nonemptyConversations * 0.046341666) / 1000,
      estimateNote:
        "Approximate sample-based estimate for nonempty conversations. Actual tokens are metered.",
      jevCap: Number(values["jev-cap"]),
      writes: false,
      modelCalls: 0,
    };
    await writeFile(
      path.join(output, "preflight.json"),
      JSON.stringify(report, null, 2),
      { mode: 0o600 },
    );
    console.log(JSON.stringify(report));
  } else if (command === "export") {
    const idSecret = process.env.RESEARCH_ID_SECRET;
    if (!idSecret)
      throw new Error(
        "Set RESEARCH_ID_SECRET to the key the site uses for research files",
      );
    await exportDataset(store, members, output, idSecret, values.dataset);
  } else {
    const apiKey = process.env.TYPESAFE_API_KEY;
    if (!apiKey) throw new Error("TYPESAFE_API_KEY is required");
    await runWorker(store, members, {
      apiKey,
      output,
      binding: digest(binding),
      fixedCohort: Boolean(values.cohort),
      maxConversations,
      maxTotalConversations,
      cap: Number(values["jev-cap"]),
    });
  }
} finally {
  await store.close();
  await rm(lockFile, { force: true });
}
