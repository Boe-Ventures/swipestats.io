import { AI_MODELS, JEV_MODEL, type AiModelId } from "./models";

type Price = {
  input: number;
  output: number;
  cacheRead: number;
  /** The five-minute cache, the only one we use. */
  cacheWrite: number;
};

export type PricedModelId = AiModelId | typeof JEV_MODEL;

/** The part of the AI SDK's usage that costs money. */
export type BilledUsage = {
  inputTokens?: number;
  outputTokens?: number;
  inputTokenDetails?: { cacheReadTokens?: number; cacheWriteTokens?: number };
};

/**
 * Dollars per million tokens, from
 * https://platform.claude.com/docs/en/about-claude/pricing (checked 2026-12-25).
 * A model without a price does not compile. Each call saves its cost, so a
 * price change here never rewrites past usage.
 */
const AI_PRICES: Record<PricedModelId, Price> = {
  [AI_MODELS.assistant]: {
    input: 2,
    output: 10,
    cacheRead: 0.1,
    cacheWrite: 2.5,
  },
  [AI_MODELS.sonnet]: {
    input: 3,
    output: 15,
    cacheRead: 0.3,
    cacheWrite: 3.75,
  },
  [AI_MODELS.sonnet5]: {
    input: 2,
    output: 10,
    cacheRead: 0.2,
    cacheWrite: 2.5,
  },
  [AI_MODELS.haiku]: { input: 1, output: 5, cacheRead: 0.1, cacheWrite: 1.25 },
  // Prompts over 100,000 tokens cost five times more. We never send those.
  [AI_MODELS.haiku5_5]: {
    input: 0.1,
    output: 0.5,
    cacheRead: 0.01,
    cacheWrite: 0.125,
  },
  // https://docs.typesafe.ai: answers are free and there is no cache.
  [JEV_MODEL]: { input: 0.042, output: 0, cacheRead: 0, cacheWrite: 0 },
};

/** Cost in millionths of a dollar: tokens times dollars per million tokens. */
export function aiCostMicros(model: PricedModelId, usage: BilledUsage) {
  const price = AI_PRICES[model];
  const cacheRead = usage.inputTokenDetails?.cacheReadTokens ?? 0;
  const cacheWrite = usage.inputTokenDetails?.cacheWriteTokens ?? 0;
  // `inputTokens` includes the cached ones.
  const uncached = (usage.inputTokens ?? 0) - cacheRead - cacheWrite;
  return Math.ceil(
    uncached * price.input +
      cacheRead * price.cacheRead +
      cacheWrite * price.cacheWrite +
      (usage.outputTokens ?? 0) * price.output,
  );
}
