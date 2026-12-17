/* eslint-disable @typescript-eslint/await-thenable -- Bun promise matchers are awaited at runtime. */
import { expect, test } from "bun:test";
import { JevContextLimitError, screenWithBudget } from "./jev";
import { JevBudget, JEV_REQUEST_RESERVE_USD } from "../budget";
import { TEXT_PIPELINE } from "../policy";

const conversation = { id: "synthetic", messages: [] };
const reset = () =>
  Object.assign(new TypeError("Connection closed"), { code: "ECONNRESET" });

// HTTP retries can spend beyond the cap or undercount a request whose response
// was lost. Static typing does not protect the cumulative spending limit.
test("Jev retries transient failures while preserving every ambiguous charge", async () => {
  const budget = new JevBudget(0);
  let calls = 0;
  const delays: number[] = [];
  const result = await screenWithBudget(conversation, budget, "synthetic-key", {
    fetch: async () => {
      calls++;
      if (calls === 1) throw reset();
      if (calls === 2) return new Response("temporary", { status: 503 });
      return Response.json({
        model: TEXT_PIPELINE.jev,
        answers: { contains_identifiers: { noul: 0.1 } },
        usage: { input_tokens: 1000 },
      });
    },
    sleep: async (ms) => {
      delays.push(ms);
    },
  });
  expect(result).toBe(0.1);
  expect(calls).toBe(3);
  expect(delays).toEqual([2000, 4000]);
  expect(budget.spent).toBeCloseTo(2 * JEV_REQUEST_RESERVE_USD + 0.000042, 10);
});

test("Jev retries are bounded and never bypass budget, authorization or response validation", async () => {
  for (const kind of [
    "exhausted",
    "budget",
    "forbidden",
    "invalid",
    "context",
  ] as const) {
    const budget = new JevBudget(
      0,
      kind === "budget" ? JEV_REQUEST_RESERVE_USD * 1.5 : 30,
    );
    let calls = 0;
    const screening = screenWithBudget(conversation, budget, "synthetic-key", {
      fetch: async () => {
        calls++;
        if (kind === "forbidden")
          return new Response(
            new ReadableStream({
              cancel() {
                throw reset();
              },
            }),
            { status: 403 },
          );
        if (kind === "invalid") return Response.json({ model: "wrong" });
        if (kind === "context")
          return Response.json(
            { code: "max_tokens_exceeded" },
            { status: 400 },
          );
        throw reset();
      },
      sleep: () => Promise.resolve(),
    });
    if (kind === "context")
      await expect(screening).rejects.toThrow(JevContextLimitError);
    else await expect(screening).rejects.toThrow();
    expect(calls).toBe(kind === "exhausted" ? 5 : 1);
    expect(budget.spent).toBeCloseTo(calls * JEV_REQUEST_RESERVE_USD, 10);
  }
});

test("oversized Jev screening preserves every message in order without database IDs", async () => {
  const contents = ['\n"hello" 😀'.repeat(6000), "shared media", "@next"];
  const messages = contents.map((content, order) => ({
    id: `private-${order}`,
    content,
    messageType: order === 1 ? "MEDIA" : "TEXT",
    sentDate: "2026-11-20",
    order,
  }));
  await screenWithBudget(
    { id: "private-conversation", messages },
    new JevBudget(0),
    "synthetic-key",
    {
      fetch: async (_input, init) => {
        if (typeof init?.body !== "string")
          throw new Error("Expected JSON body");
        const request = JSON.parse(init.body) as { state: unknown };
        expect(request.state).toEqual({
          messages: [contents[0], ["MEDIA", contents[1]], contents[2]],
        });
        return Response.json({
          model: TEXT_PIPELINE.jev,
          answers: { contains_identifiers: { noul: 0.8 } },
          usage: { input_tokens: 17000 },
        });
      },
    },
  );
});
