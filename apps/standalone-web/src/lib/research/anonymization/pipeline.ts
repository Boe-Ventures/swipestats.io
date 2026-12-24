import {
  modelInput,
  RESEARCH_CONVERSATION_CHAR_LIMIT,
  type Conversation,
} from "./conversation";
import type { ReviewHints } from "./hints";
import { messageWindows, type createMessageRedactor } from "./messages";
import {
  makeReceipt,
  requiresReview,
  type prepareProfile,
  type TextRedactionReceipt,
} from "./receipts";

type Row = ReturnType<typeof prepareProfile>["rows"][number];
type Output = { sanitized: Conversation; receipt: TextRedactionReceipt };
type Reviewer = {
  screen: (
    conversation: Conversation,
    hints: ReviewHints,
  ) => Promise<number | null>;
  redactBatch: ReturnType<typeof createMessageRedactor>["redactBatch"];
};

// The caller prepares the entire profile once, then limits each page before
// spending any budget. Only a fully validated page can reach the store.
export async function reviewPage(
  page: Row[],
  hints: ReviewHints,
  { screen, redactBatch }: Reviewer,
) {
  const pending = page.filter((row) => !row.ready);
  const writes: Output[] = [];
  let screened = 0;
  let inlineOversized = 0;
  let batch: { row: Row; score: number }[] = [];
  const flush = async () => {
    if (!batch.length) return;
    const { redacted, kept } = await redactBatch(
      batch.map(({ row }) => row.input),
    );
    for (const [i, { row, score }] of batch.entries()) {
      const sanitized = redacted[i]!;
      writes.push({
        sanitized,
        receipt: makeReceipt(row.source, sanitized, score, undefined, kept),
      });
    }
    batch = [];
  };

  // A null score indicates a context limit. Never pretend a failed screen
  // returned a negative decision. Wait for all reservations before exiting.
  for (let i = 0; i < pending.length; i += 4) {
    const group = pending.slice(i, i + 4);
    const results = await Promise.allSettled(
      group.map(async ({ input }) => {
        if (!input.messages.length) return 0;
        if (
          JSON.stringify(modelInput([input], hints)).length + 32 >
          RESEARCH_CONVERSATION_CHAR_LIMIT
        )
          return null;
        const score = await screen(input, hints);
        if (score !== null) screened++;
        return score;
      }),
    );
    for (const [index, result] of results.entries()) {
      if (result.status === "rejected") throw result.reason;
      const row = group[index]!;
      const { source, input } = row;
      const score = result.value;
      if (score === null) {
        await flush();
        const windows = messageWindows(input, undefined, hints);
        const kept = new Map<string, string>();
        const messages: Conversation["messages"] = [];
        for (const window of windows) {
          const review = await redactBatch([window.editable], window.context);
          for (const [id, key] of review.kept) kept.set(id, key);
          messages.push(...review.redacted[0]!.messages);
        }
        const sanitized = { ...input, messages };
        writes.push({
          sanitized,
          receipt: makeReceipt(source, sanitized, null, windows.length, kept),
        });
        inlineOversized++;
      } else if (!requiresReview(input, score, hints)) {
        writes.push({
          sanitized: input,
          receipt: makeReceipt(source, input, score),
        });
      } else {
        if (
          JSON.stringify(
            modelInput([...batch.map((item) => item.row.input), input], hints),
          ).length > 100_000
        )
          await flush();
        batch.push({ row, score });
      }
    }
  }
  await flush();
  return {
    writes,
    screened,
    inlineOversized,
    alreadyCurrent: page.length - pending.length,
  };
}
