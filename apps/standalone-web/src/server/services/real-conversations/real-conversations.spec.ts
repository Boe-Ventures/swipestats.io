import { describe, expect, test } from "bun:test";

import type { ModelThread, ThreadSource } from "./thread-input";
import { classifyThreads } from "./classifier";
import { planThreads, summarizeEstimates } from "./real-conversations.service";

const start = new Date("2026-03-01T18:00:00.000Z");
const minutes = (value: number) => new Date(start.getTime() + value * 60_000);

function source(
  matchId: string,
  texts: Array<[number, string]>,
  weMetAnswer: string | null = null,
  replied: boolean | null = null,
): ThreadSource & { stored: null } {
  return {
    matchId,
    weMetAnswer,
    replied,
    stored: null,
    messages: texts.map(([offset, content], order) => ({
      content,
      messageType: "TEXT",
      sentDate: minutes(offset),
      order,
    })),
  };
}

describe("real conversation estimates", () => {
  // Privacy seam: message text leaves the server for a third-party model.
  // A regression here would send contact details, names, provider ids or
  // calendar dates that the product promises to keep private.
  test("the model payload carries only redacted outgoing text, relative gaps and batch-local ids", async () => {
    const plan = planThreads(
      [
        source("match_private_7f3a", [
          [0, "Hey Sarah! How was the climbing trip?"],
          [95, "Haha no way. Text me at +47 912 34 567 or sara.k@example.com"],
          [
            2_900,
            "my insta is sara_climbs99, or https://instagram.com/sara_climbs99",
          ],
          [3_000, "ping @sarak when you land"],
        ]),
      ],
      start,
    );
    const seen: ModelThread[][] = [];
    await classifyThreads({
      threads: plan.needsModel,
      classifyBatch: async (threads) => {
        seen.push(threads);
        return [];
      },
    });

    const payload = JSON.stringify(seen);
    for (const secret of [
      "match_private_7f3a",
      "Sarah",
      "912",
      "example.com",
      "sara_climbs99",
      "instagram.com",
      "@sarak",
      "2026",
    ]) {
      expect(payload).not.toContain(secret);
    }
    for (const placeholder of [
      "[NAME]",
      "[PHONE_NUMBER]",
      "[EMAIL]",
      "[SOCIAL_HANDLE]",
      "[URL]",
    ]) {
      expect(payload).toContain(placeholder);
    }
    const [thread] = seen.flat();
    expect(Object.keys(thread ?? {}).sort()).toEqual([
      "id",
      "messages",
      "omitted",
    ]);
    expect(thread?.id).toBe("t1");
    expect(thread?.messages.map((message) => message.gap)).toEqual([
      "start",
      "+2h",
      "+47h",
      "+2h",
    ]);
  });

  // Count-integrity seam: the funnel shows the TWO_WAY total. A thread the
  // model skips or a hallucinated id must never inflate it, and cheap rules
  // must settle obvious threads without a model call.
  test("skipped threads become UNCLEAR, rules avoid the model, and stored verdicts are reused", async () => {
    const plan = planThreads(
      [
        source("answered", [
          [0, "hi! love your dog"],
          [40, "haha yes saturday works, 7pm at the park?"],
        ]),
        source("skipped", [
          [0, "hey"],
          [2_880, "??"],
        ]),
        source("single", [[0, "hey there"]]),
        source(
          "met",
          [
            [0, "see you thursday"],
            [10, "on my way"],
          ],
          "Yes",
        ),
      ],
      start,
    );
    expect(plan.needsModel.map((entry) => entry.key)).toEqual([
      "answered",
      "skipped",
    ]);
    expect(plan.settled.get("single")?.verdict).toBe("ONE_WAY");
    expect(plan.settled.get("met")?.verdict).toBe("TWO_WAY");

    const estimates = await classifyThreads({
      threads: plan.needsModel,
      classifyBatch: async () => [
        { id: "t1", verdict: "TWO_WAY", confidence: 0.9, reason: "Answers." },
        { id: "t99", verdict: "TWO_WAY", confidence: 1, reason: "Invented." },
      ],
    });
    expect(estimates.get("skipped")).toMatchObject({
      verdict: "UNCLEAR",
      confidence: 0,
    });
    for (const [key, estimate] of estimates) plan.settled.set(key, estimate);
    expect(summarizeEstimates(plan.settled.values())).toEqual({
      twoWay: 2,
      oneWay: 1,
      unclear: 1,
    });

    // A repeat upload with unchanged threads must not pay for them again.
    const answered = estimates.get("answered");
    const rerun = planThreads(
      [
        {
          ...source("answered", [
            [0, "hi! love your dog"],
            [40, "haha yes saturday works, 7pm at the park?"],
          ]),
          stored: answered ?? null,
        },
      ],
      start,
    );
    expect(rerun.needsModel).toEqual([]);
    expect(rerun.reused).toBe(1);
  });
});
