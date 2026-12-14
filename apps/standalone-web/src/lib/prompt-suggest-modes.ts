/** Prompt suggestion modes. Client-safe: no server imports. */
export const SUGGEST_MODES = ["full", "promptsOnly"] as const;
export type SuggestMode = (typeof SUGGEST_MODES)[number];
