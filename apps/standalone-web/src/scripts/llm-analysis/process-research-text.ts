import { isErrnoException } from "@/lib/utils/guards";
import { REVIEW_VERSION } from "@/lib/research/text-review-hints";
import { parseArgs } from "node:util";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { hostname } from "node:os";
import { z } from "zod";
import {
  modelInput,
  RESEARCH_CONVERSATION_CHAR_LIMIT,
  type Conversation,
} from "@/lib/research/text-redaction";
import {
  createMessageRedactor,
  messageWindows,
} from "@/lib/research/text-redaction-messages";
import {
  loadCursor,
  saveCursor,
  commitAndCheckpoint,
} from "@/lib/research/text-redaction-cursor";
import {
  JevBudget,
  JevContextLimitError,
  screenWithBudget,
} from "@/lib/research/text-redaction-budget";
import {
  cohortSchema,
  digest,
  prepareProfile,
  requiresReview,
  makeReceipt,
  researchConversation,
  TEXT_PIPELINE,
  TEXT_PIPELINE_DIGEST,
} from "@/lib/research/text-redaction-state";
import { createTextStore } from "./text-redaction-store";
import {
  attachResearchMessages,
  writeDatasetLines,
} from "@/lib/research/message-dataset";

const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  allowPositionals: true,
  options: {
    cohort: { type: "string" },
    output: { type: "string" },
    dataset: { type: "string" },
    supplement: { type: "boolean", default: false },
    pending: { type: "boolean", default: false },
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
  Boolean(values.cohort) === values.pending
)
  throw new Error(
    "Usage: process-research-text.ts plan|run|export --cohort mapping.json|--pending --output private-directory [--write] [--max-conversations 1000] [--max-total-conversations 62110] [--jev-cap 30]",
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
    : await store.pendingMembers();
  const binding = {
    database: digest([
      new URL(connectionString).hostname,
      new URL(connectionString).pathname,
    ]),
    selection: values.pending ? "pending-tinder-hinge" : digest(members),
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
    const before = await store.preflight(members);
    let conversations = 0,
      messages = 0;
    async function* supplement() {
      yield {
        type: "manifest",
        schema: "swipestats-message-supplement-v2",
        identifiers: "Existing profile, match and message IDs",
        profiles: members.length,
        pipeline: TEXT_PIPELINE,
        createdAt: new Date().toISOString(),
        scope: "Stored outgoing messages only; not both sides of a chat",
      };
      for (const member of members) {
        yield {
          type: "profile",
          profileId: member.sourceId,
          provider: member.provider,
        };
        const profile = prepareProfile(await store.profile(member));
        for (const row of profile.rows) {
          const result = researchConversation(
            member,
            row.source,
            row.sanitized,
            row.receipt,
            profile.hints,
          );
          yield result;
          conversations++;
          messages += result.messages.length;
        }
      }
      if (
        conversations !== before.conversations ||
        messages !== before.messages
      )
        throw new Error(
          "Cohort changed during export; rerun against a stable processed cohort",
        );
      yield {
        type: "summary",
        profiles: members.length,
        conversations,
        messages,
      };
    }
    const filename = path.join(
      output,
      values.dataset ? "dataset-with-messages.jsonl.gz" : "messages.jsonl.gz",
    );
    if (values.dataset)
      await attachResearchMessages(values.dataset, supplement(), filename);
    else await writeDatasetLines(filename, supplement());
    console.log(
      JSON.stringify({
        profiles: members.length,
        conversations,
        messages,
        file: filename,
      }),
    );
  } else {
    const apiKey = process.env.TYPESAFE_API_KEY;
    if (!apiKey) throw new Error("TYPESAFE_API_KEY is required");
    const cursorFile = path.join(output, "cursor.json");
    const cursorBinding = digest(binding);
    const saved = await loadCursor(cursorFile, cursorBinding);
    const resume =
      values.cohort && saved.reviewVersion === REVIEW_VERSION
        ? saved
        : { ...saved, memberIndex: 0, after: "", visited: 0 };
    let checkpoint = {
      ...resume,
      reviewVersion: REVIEW_VERSION,
      totalLimit: Number.isFinite(maxTotalConversations)
        ? maxTotalConversations
        : null,
      cap: Number(values["jev-cap"]),
      updatedAt: new Date().toISOString(),
    };
    await saveCursor(cursorFile, checkpoint);
    const budget = new JevBudget(
      checkpoint.jevChargedOrReservedUsd,
      checkpoint.cap,
      async (total) => {
        checkpoint = {
          ...checkpoint,
          jevChargedOrReservedUsd: total,
          updatedAt: new Date().toISOString(),
        };
        await saveCursor(cursorFile, checkpoint);
      },
    );
    if (resume.memberIndex > members.length)
      throw new Error("Resume cursor is outside the cohort");
    console.log(
      JSON.stringify({
        event: "resuming",
        savedConversations: resume.visited,
        profileIndex: resume.memberIndex,
        target: maxTotalConversations,
      }),
    );
    const summary = {
      resumed: resume.visited,
      completed: 0,
      alreadyCurrent: 0,
      screened: 0,
      inlineOversized: 0,
      processedProfiles: resume.memberIndex,
    };
    let attempted = 0;
    const reachedLimit = () =>
      attempted >= maxConversations ||
      resume.visited + attempted + summary.alreadyCurrent >=
        maxTotalConversations;
    for (
      let memberIndex = resume.memberIndex;
      memberIndex < members.length;
      memberIndex++
    ) {
      if (reachedLimit()) break;
      const member = members[memberIndex]!;
      let after = memberIndex === resume.memberIndex ? resume.after : "";
      const { hints, rows } = prepareProfile(await store.profile(member));
      const redactor = createMessageRedactor(
        path.join(output, "codex-attempts"),
        undefined,
        hints,
      );
      let batch: {
        source: Conversation;
        original: Conversation;
        score: number;
      }[] = [];
      let writes: Parameters<typeof store.saveBatch>[1] = [];
      const stage = (
        source: Conversation,
        sanitized: Conversation,
        score: number,
        kept?: ReadonlyMap<string, string>,
      ) => {
        writes.push({
          sanitized,
          receipt: makeReceipt(source, sanitized, score, undefined, kept),
        });
      };
      const flush = async () => {
        if (!batch.length) return;
        const result = await redactor.redactBatch(
          batch.map((item) => item.source),
        );
        for (let i = 0; i < batch.length; i++)
          stage(
            batch[i]!.original,
            result.redacted[i]!,
            batch[i]!.score,
            result.kept,
          );
        batch = [];
      };
      const processOversized = async (
        source: Conversation,
        original: Conversation,
        reason: string,
      ) => {
        await flush();
        const subject = digest([member.provider, source.id]);
        const windows = messageWindows(source, undefined, hints);
        const kept = new Map<string, string>();
        const messages: Conversation["messages"] = [];
        for (const [index, window] of windows.entries()) {
          const result = await redactor.redactBatch(
            [window.editable],
            window.context,
          );
          for (const [id, key] of result.kept) kept.set(id, key);
          messages.push(...result.redacted[0]!.messages);
          console.log(
            JSON.stringify({
              event: "inline-oversized-window",
              subject,
              reason,
              completed: index + 1,
              total: windows.length,
            }),
          );
        }
        const sanitized = { ...source, messages };
        writes.push({
          sanitized,
          receipt: makeReceipt(original, sanitized, null, windows.length, kept),
        });
        summary.inlineOversized++;
      };
      // Preserve database ordering and gather profile clues before resuming.
      const last = after
        ? rows.findIndex((row) => row.source.id === after)
        : -1;
      if (after && last < 0)
        throw new Error("Resume position disappeared from the profile");
      for (let offset = last + 1; offset < rows.length; offset += 512) {
        const page = rows.slice(offset, offset + 512);
        const scores = new Map<string, number>();
        const tooLargeForJev = new Set<string>();
        // Four independent screens at a time. Keep model batching separate from
        // fetching, and never screen beyond this run's requested checkpoint.
        const remaining =
          maxTotalConversations -
          resume.visited -
          attempted -
          summary.alreadyCurrent;
        const pending = page
          .slice(0, remaining)
          .filter((row) => !row.ready)
          .slice(0, maxConversations - attempted)
          .map((row) => row.input)
          .filter(
            (source) =>
              source.messages.length &&
              JSON.stringify(modelInput([source], hints)).length + 32 <=
                RESEARCH_CONVERSATION_CHAR_LIMIT,
          );
        for (let i = 0; i < pending.length; i += 4) {
          const group = pending.slice(i, i + 4);
          const results = await Promise.allSettled(
            group.map((source) =>
              screenWithBudget(source, budget, apiKey, { hints }),
            ),
          );
          for (const [index, result] of results.entries()) {
            if (result.status === "fulfilled") {
              scores.set(group[index]!.id, result.value);
              summary.screened++;
            } else if (result.reason instanceof JevContextLimitError) {
              tooLargeForJev.add(group[index]!.id);
            }
          }
          const failure = results.find(
            (result) =>
              result.status === "rejected" &&
              !(result.reason instanceof JevContextLimitError),
          );
          if (failure?.status === "rejected") throw failure.reason;
        }
        for (const row of page) {
          if (reachedLimit()) break;
          after = row.source.id;
          if (row.ready) {
            summary.alreadyCurrent++;
            continue;
          }
          attempted++;
          const source = row.input;
          if (
            JSON.stringify(modelInput([source], hints)).length + 32 >
            RESEARCH_CONVERSATION_CHAR_LIMIT
          ) {
            await processOversized(
              source,
              row.source,
              "over-120000-characters",
            );
            continue;
          }
          if (tooLargeForJev.has(source.id)) {
            await processOversized(source, row.source, "jev-context-limit");
            continue;
          }
          const score = source.messages.length ? scores.get(source.id) : 0;
          if (score === undefined)
            throw new Error("Missing conversation screening result");
          if (!requiresReview(source, score, hints))
            stage(row.source, source, score);
          else {
            if (
              JSON.stringify(
                modelInput(
                  [...batch.map((item) => item.source), source],
                  hints,
                ),
              ).length > 100000
            )
              await flush();
            batch.push({ source, original: row.source, score });
          }
        }
        await flush();
        const next = {
          ...checkpoint,
          memberIndex,
          after,
          visited: resume.visited + attempted + summary.alreadyCurrent,
          updatedAt: new Date().toISOString(),
          run: { ...summary, completed: summary.completed + writes.length },
        };
        await commitAndCheckpoint(
          () => store.saveBatch(member, writes),
          cursorFile,
          next,
        );
        checkpoint = next;
        summary.completed += writes.length;
        writes = [];
        console.log(JSON.stringify(checkpoint));
        if (reachedLimit()) break;
      }
      if (!reachedLimit()) {
        summary.processedProfiles++;
        checkpoint = {
          ...checkpoint,
          memberIndex: memberIndex + 1,
          after: "",
          updatedAt: new Date().toISOString(),
          run: { ...summary },
        };
        await saveCursor(cursorFile, checkpoint);
      }
    }
    console.log(JSON.stringify({ event: "finished", ...checkpoint }));
  }
} finally {
  await store.close();
  await rm(lockFile, { force: true });
}
