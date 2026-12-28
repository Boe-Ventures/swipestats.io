/**
 * Single source of truth for the model IDs the AI services run on.
 *
 * The actual model used is also recorded per-row in `ai_output.model`, so this
 * registry is purely config-DRY: it keeps the spelling (and any future model
 * bump) in one place instead of scattered string literals that quietly drift.
 */
export const AI_MODELS = {
  /** Conversational analytics and account-owned timeline tools. */
  assistant: "claude-sonnet-5-5",
  /** Sonnet: vision + sharper reasoning/comedy (roasts, photo analysis, compose). */
  sonnet: "claude-sonnet-4-6",
  /** Sonnet 5: higher-judgment internal review jobs. */
  sonnet5: "claude-sonnet-5",
  /** Haiku: cheap text-only work (prompt suggestions). */
  haiku: "claude-haiku-4-5-20251001",
  /** Haiku 5.5: cheapest current model, for bulk batched classification. */
  haiku5_5: "claude-haiku-5-5",
} as const;

/**
 * TypeSafe's yes/no and multiple-choice model. Not an Anthropic model, so it
 * stays out of `AI_MODELS`.
 */
export const JEV_MODEL = "jev-1.16.0";

export type AiModelId = (typeof AI_MODELS)[keyof typeof AI_MODELS];
