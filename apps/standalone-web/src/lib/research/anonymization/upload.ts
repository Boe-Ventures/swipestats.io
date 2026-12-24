/** Runs the upload pipeline on prepared chats. Shared with the comparison. */
import {
  modelInput,
  RESEARCH_CONVERSATION_CHAR_LIMIT,
  type Conversation,
} from "./conversation";
import { standalone, type ReviewHints } from "./hints";
import { createRedactor, messageWindows } from "./messages";
import { claudeRunner } from "./models/claude";
import { UPLOAD_PIPELINE } from "./policy";
import type { prepareProfile } from "./receipts";

/** Small batches keep the model careful. A longer chat still goes in whole. */
const BATCH_CHARS = 40_000;

export type Row = ReturnType<typeof prepareProfile>["rows"][number];

/**
 * Flags every message that is only a username-like word, so Claude must redact
 * it or explicitly keep it. The shared scanner flags one only when it repeats
 * across chats. Changing that rule would block receipts already accepted.
 */
export function withUsernameHints(
  chats: readonly Conversation[],
  hints: ReviewHints,
): ReviewHints {
  const all = new Map(hints);
  for (const chat of chats)
    for (const message of chat.messages)
      if (!all.has(message.id) && standalone(message.content))
        all.set(message.id, "Possible username sent on its own");
  return all;
}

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
export async function redactRows(
  rows: Row[],
  hints: ReviewHints,
  model: string = UPLOAD_PIPELINE.redactor,
) {
  const { redactBatch } = createRedactor(claudeRunner(model), hints);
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
