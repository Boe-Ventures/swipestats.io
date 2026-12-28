import { afterEach, expect, test } from "bun:test";
import { z } from "zod";
import { generateStructured } from "./generate-structured";
import { AI_MODELS } from "./models";
import { aiCostMicros } from "./prices";

const realFetch = globalThis.fetch;
const realKey = process.env.ANTHROPIC_API_KEY;
afterEach(() => {
  globalThis.fetch = realFetch;
  if (realKey === undefined) delete process.env.ANTHROPIC_API_KEY;
  else process.env.ANTHROPIC_API_KEY = realKey;
});

test("reports the cost of every attempt, unusable output included", async () => {
  process.env.ANTHROPIC_API_KEY = "test";
  const replies = ["not json", '{"ok":true}'];
  globalThis.fetch = (() =>
    Promise.resolve(
      Response.json({
        id: "msg_test",
        type: "message",
        role: "assistant",
        model: AI_MODELS.sonnet,
        content: [{ type: "text", text: replies.shift() }],
        stop_reason: "end_turn",
        stop_sequence: null,
        usage: {
          input_tokens: 1000,
          cache_creation_input_tokens: 200,
          cache_read_input_tokens: 10_000,
          output_tokens: 100,
        },
      }),
    )) as unknown as typeof fetch;

  const costs: number[] = [];
  const output = await generateStructured({
    schema: z.object({ ok: z.boolean() }),
    name: "Test",
    model: AI_MODELS.sonnet,
    validationRetries: 1,
    onUsage: (model, usage) => {
      costs.push(aiCostMicros(model, usage));
      return Promise.resolve();
    },
    logTag: "[test]",
    prompt: "Hi",
  });

  expect(output).toEqual({ ok: true });
  // 1000 at $3, 10,000 read at $0.30, 200 written at $3.75, 100 out at $15.
  expect(costs).toEqual([8250, 8250]);
});
