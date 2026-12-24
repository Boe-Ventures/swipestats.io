/** Runs the upload pipeline on prepared chats. Shared with the comparison. */
import {
  modelInput,
  RESEARCH_CONVERSATION_CHAR_LIMIT,
  type Conversation,
} from "./conversation";
import type { ReviewHints } from "./hints";
import { createRedactor, messageWindows } from "./messages";
import { runClaudeJson } from "./models/claude";
import type { prepareProfile } from "./receipts";

/** Small batches keep the model careful. A longer chat still goes in whole. */
const BATCH_CHARS = 40_000;

export type Row = ReturnType<typeof prepareProfile>["rows"][number];

export function batchesOf(rows: Row[], hints: ReviewHints) {
  const batches: Row[][] = [];
  let size = Infinity;
  for (const row of rows) {
    const chars = JSON.stringify(modelInput([row.input], hints)).length;
    if (size + chars > BATCH_CHARS) {
      batches.push([]);
      size = 0;
    }
    batches.at(-1)!.push(row);
    size += chars;
  }
  return batches;
}

/** Redacts chats that fit in one call, or one long chat window by window. */
export async function redactRows(rows: Row[], hints: ReviewHints) {
  const { redactBatch } = createRedactor(runClaudeJson, hints);
  const inputs = rows.map((row) => row.input);
  const fits =
    // Leaves room for the wrapper that the redactor adds.
    JSON.stringify(modelInput(inputs, hints)).length + 100 <=
    RESEARCH_CONVERSATION_CHAR_LIMIT;
  if (fits) return { ...(await redactBatch(inputs)), windowCount: 1 };
  const [input] = inputs;
  if (!input || inputs.length > 1) throw new Error("Batch is too large.");
  const windows = messageWindows(input, undefined, hints);
  const kept = new Map<string, string>();
  const messages: Conversation["messages"] = [];
  for (const window of windows) {
    const result = await redactBatch([window.editable], window.context);
    for (const [id, key] of result.kept) kept.set(id, key);
    messages.push(...result.redacted[0]!.messages);
  }
  return {
    redacted: [{ ...input, messages }],
    kept,
    windowCount: windows.length,
  };
}
