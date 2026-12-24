/**
 * Redacts contact details from chats after an upload, for research use.
 *
 * Uploads queue the profile, and `privacy:redact-uploads` works the queue off
 * on an operator's Mac: Jev screens every chat and Codex redacts the flagged
 * ones. The redacted text is stored next to the original, which only the owner
 * sees. The research export refuses every chat without a receipt.
 */
import type { JevBudget } from "@/lib/research/anonymization/budget";
import {
  createMessageRedactor,
  UnusableAnswerError,
} from "@/lib/research/anonymization/messages";
import {
  JevContextLimitError,
  screenWithBudget,
} from "@/lib/research/anonymization/models/jev";
import { reviewPage } from "@/lib/research/anonymization/pipeline";
import { prepareProfile } from "@/lib/research/anonymization/receipts";
import { createTextStore } from "@/server/services/research/store";
import {
  errorText,
  runUploadJobs,
  stillClaimed,
  type UploadJob,
} from "@/server/services/upload-jobs/run";

/** Small enough to save often, large enough to fill a Codex call. */
const PAGE_CHATS = 128;

type Store = Pick<ReturnType<typeof createTextStore>, "profile" | "saveBatch">;
type Row = ReturnType<typeof prepareProfile>["rows"][number];
type Options = {
  connectionString: string;
  jevApiKey: string;
  budget: JevBudget;
  /** Private directory for Codex attempts. */
  directory: string;
  runCodex?: Parameters<typeof createMessageRedactor>[1];
};

async function redactProfile(
  store: Store,
  options: Options,
  job: UploadJob,
  lastStart: number,
) {
  const member = job.tinderProfileId
    ? { provider: "TINDER" as const, sourceId: job.tinderProfileId }
    : { provider: "HINGE" as const, sourceId: job.hingeProfileId! };
  const { hints, rows } = prepareProfile(await store.profile(member));
  const { redactBatch } = createMessageRedactor(
    options.directory,
    options.runCodex,
    hints,
  );
  const errors: string[] = [];
  let finished = true;
  let progressed = false;
  let paused = false;
  const process = async (page: Row[]): Promise<void> => {
    if (paused || !finished) return;
    if (Date.now() > lastStart) {
      finished = false;
      return;
    }
    try {
      const { writes } = await reviewPage(page, hints, {
        screen: async (chat, reviewHints) => {
          try {
            return await screenWithBudget(
              chat,
              options.budget,
              options.jevApiKey,
              { hints: reviewHints },
            );
          } catch (error) {
            if (error instanceof JevContextLimitError) return null;
            throw error;
          }
        },
        redactBatch,
      });
      // A newer upload has its own run, which this older text must not undo.
      // That run waits out the quiet period, so it cannot start before this
      // save.
      if (!(await stillClaimed(job))) {
        finished = false;
        return;
      }
      await store.saveBatch(member, writes);
      progressed = true;
    } catch (error) {
      if (!(error instanceof UnusableAnswerError)) {
        paused = true;
        errors.push(errorText(error));
      } else if (page.length === 1) {
        errors.push(error.message);
      } else {
        // Halving finds the chat at fault, so it cannot hold back the others.
        const middle = Math.ceil(page.length / 2);
        await process(page.slice(0, middle));
        await process(page.slice(middle));
      }
    }
  };
  const pending = rows.filter((row) => !row.ready);
  for (let i = 0; i < pending.length; i += PAGE_CHATS)
    await process(pending.slice(i, i + PAGE_CHATS));
  return { finished, progressed, paused, errors };
}

/** Works through the queue once. A long profile is deferred to the next call. */
export async function processMessageRedactions(options: Options) {
  const store = createTextStore(options.connectionString);
  try {
    return await runUploadJobs({
      kind: "MESSAGES",
      // Ends well before the claim goes stale and another run could take over.
      budgetMs: 10 * 60_000,
      stepMs: 4 * 60_000,
      // One pass covers uploads that follow each other closely.
      quietMs: 5 * 60_000,
      work: (job, lastStart) => redactProfile(store, options, job, lastStart),
    });
  } finally {
    await store.close();
  }
}
