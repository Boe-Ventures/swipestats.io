import { expect, test } from "bun:test";
import { rejects } from "node:assert/strict";
import { reviewPage } from "./pipeline";
import { prepareProfile, isCurrent } from "./receipts";

// Window construction alone cannot prove that the worker withholds incomplete
// reviews or that a later window's edits reach the single final receipt.
test("oversized reviews require every window before returning any writes", async () => {
  const source = {
    id: "large",
    messages: ["a", "b"].map((id, order) => ({
      id,
      content: id.repeat(65_000),
      messageType: "TEXT",
      sentDate: "2026-01-01",
      order,
    })),
  };
  const { rows, hints } = prepareProfile([
    { source, receipt: null, sanitized: null },
  ]);
  const screen = async () => {
    throw new Error("Oversized input reached the screener");
  };
  let fail = true;
  const review = () =>
    reviewPage(rows, hints, {
      screen,
      redactBatch: async ([input]) => {
        const message = input!.messages[0]!;
        if (fail && message.id === "b") throw new Error("second window failed");
        return {
          kept: new Map(),
          redacted: [
            { ...source, messages: [{ ...message, content: "[REDACTED]" }] },
          ],
        };
      },
    });
  await rejects(review(), /second window failed/);
  fail = false;
  const { writes } = await review();
  expect(writes).toHaveLength(1);
  const { receipt, sanitized } = writes[0]!;
  expect(receipt).toMatchObject({
    score: null,
    screening: "direct-windowed",
    windowCount: 2,
  });
  expect(sanitized.messages.map((m) => m.content)).toEqual([
    "[REDACTED]",
    "[REDACTED]",
  ]);
  expect(isCurrent(source, sanitized, receipt)).toBe(true);
});
