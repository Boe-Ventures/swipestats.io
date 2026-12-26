import { expect, test } from "bun:test";
import {
  buildOpeningLineAnalysis,
  type OpeningConversation,
} from "./opening-line-analysis";

// Prevent misleading performance claims from sparse examples or a non-text first message.
test("separates repeated opener evidence from one-offs and preserves missing first-text evidence", () => {
  const row = (
    opener: string,
    messageCount: number,
    activeDays = 1,
  ): OpeningConversation => ({
    opener,
    messageCount,
    activeDays,
    durationDays: activeDays - 1,
    firstMessageType: "TEXT",
  });
  const result = buildOpeningLineAnalysis([
    row("Coffee or a walk?", 8),
    row(" coffee  or a WALK? ", 1),
    row("Coffee or a walk?", 2, 2),
    row("Hello", 1),
    row("Hello", 1),
    row("Hello", 1),
    row("One extraordinary anecdote", 1000, 50),
    { ...row("This was a GIF", 20), firstMessageType: "GIF" },
    { ...row("[Voice Note]", 20), firstMessageType: "VOICE_NOTE" },
    row("", 50),
    row("x".repeat(601), 100),
  ]);
  expect(result.recurringCandidates[0]).toMatchObject({
    text: "Coffee or a walk?",
    uses: 3,
    sustainedConversations: 2,
    medianOutgoingMessages: 2,
  });
  expect(result.recurringCandidates[0]!.sustainedRate).toBeCloseTo(2 / 3);
  expect(result.oneOffExamples[0]!.text).toBe("One extraordinary anecdote");
  expect(result.recurringCandidates).toHaveLength(2);
  expect(result.eligibleTextOpeners).toBe(7);
  expect(result.excludedOpeners).toBe(4);

  // The old rate-only ordering ties these at 100% and rewards a one-day burst.
  // A useful recommendation should favor depth sustained across several days.
  const holistic = buildOpeningLineAnalysis([
    ...Array.from({ length: 12 }, () => row("Consistent conversation", 12, 4)),
    ...Array.from({ length: 3 }, () => row("Message burst", 1000)),
    ...Array.from({ length: 3 }, () => row("Tiny perfect sample", 12, 4)),
    ...Array.from({ length: 20 }, () => row("Stalled", 1)),
    row("Promising twice", 20, 6),
    row("Promising twice", 18, 4),
  ]);
  expect(holistic.recurringCandidates[0]!.text).toBe("Consistent conversation");
  expect(holistic.emergingCandidates[0]!.uses).toBe(2);
  expect(holistic.recurringCandidates.map((c) => c.text)).not.toContain(
    "Promising twice",
  );
  expect(holistic.baseline.medianOutgoingMessages).toBe(6.5);
});
