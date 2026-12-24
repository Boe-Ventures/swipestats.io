/**
 * Redacts contact details from chats after an upload, for research use.
 *
 * Uploads queue the profile and /api/cron/message-redaction runs this. The
 * redacted text is stored next to the original, which only the owner sees.
 * A chat that fails or that Claude declines gets no receipt, and the research
 * export refuses every chat without one.
 */
import { env } from "@/env";
import { UnusableAnswerError } from "@/lib/research/anonymization/messages";
import { UPLOAD_PIPELINE_DIGEST } from "@/lib/research/anonymization/policy";
import {
  makeReceipt,
  prepareProfile,
} from "@/lib/research/anonymization/receipts";
import {
  batchesOf,
  redactRows,
  withUsernameHints,
  type Row,
} from "@/lib/research/anonymization/upload";
import { createTextStore } from "@/server/services/research/store";
import {
  errorText,
  runUploadJobs,
  stillClaimed,
  type UploadJob,
} from "@/server/services/upload-jobs/run";

const PARALLEL_BATCHES = 4;

type Store = Pick<ReturnType<typeof createTextStore>, "profile" | "saveBatch">;

async function redactProfile(store: Store, job: UploadJob, lastStart: number) {
  const member = job.tinderProfileId
    ? { provider: "TINDER" as const, sourceId: job.tinderProfileId }
    : { provider: "HINGE" as const, sourceId: job.hingeProfileId! };
  const { hints: shared, rows } = prepareProfile(await store.profile(member));
  const hints = withUsernameHints(
    rows.map((row) => row.input),
    shared,
  );
  const errors: string[] = [];
  let finished = true;
  let progressed = false;
  const save = async (batch: Row[]) => {
    const { redacted, kept, windowCount } = batch[0]!.input.messages.length
      ? await redactRows(batch, hints)
      : {
          redacted: batch.map((r) => r.input),
          kept: undefined,
          windowCount: 1,
        };
    // A newer upload has its own run, which this older text must not undo.
    // That run waits out the quiet period, so it cannot start before this save.
    if (!(await stillClaimed(job))) {
      finished = false;
      return;
    }
    await store.saveBatch(
      member,
      batch.map((row, i) => ({
        sanitized: redacted[i]!,
        receipt: makeReceipt(
          row.source,
          redacted[i]!,
          null,
          windowCount,
          kept,
          UPLOAD_PIPELINE_DIGEST,
        ),
      })),
    );
    progressed = true;
  };
  // Halving a batch finds the chat at fault, so it cannot hold back others.
  // An outage or a database error would only repeat, so the job retries those.
  const process = async (batch: Row[]): Promise<void> => {
    if (Date.now() > lastStart || !finished) {
      finished = false;
      return;
    }
    try {
      await save(batch);
    } catch (error) {
      if (batch.length === 1 || !(error instanceof UnusableAnswerError)) {
        errors.push(errorText(error));
        return;
      }
      const middle = Math.ceil(batch.length / 2);
      await process(batch.slice(0, middle));
      await process(batch.slice(middle));
    }
  };
  const pending = rows.filter((row) => !row.ready);
  const empty = pending.filter((row) => row.input.messages.length === 0);
  if (empty.length > 0) await process(empty);
  const batches = batchesOf(
    pending.filter((row) => row.input.messages.length > 0),
    hints,
  );
  for (let i = 0; i < batches.length; i += PARALLEL_BATCHES) {
    await Promise.all(batches.slice(i, i + PARALLEL_BATCHES).map(process));
  }
  return { finished, progressed, errors };
}

/** Cron entry point. */
export async function processMessageRedactions(input: { budgetMs: number }) {
  if (!env.ANTHROPIC_API_KEY)
    return { done: 0, deferred: 0, retrying: 0, failed: 0 };
  const store = createTextStore(env.DATABASE_URL);
  try {
    return await runUploadJobs({
      kind: "MESSAGES",
      budgetMs: input.budgetMs,
      stepMs: 200_000,
      // One pass covers uploads that follow each other closely.
      quietMs: 5 * 60_000,
      work: (job, lastStart) => redactProfile(store, job, lastStart),
    });
  } finally {
    await store.close();
  }
}
