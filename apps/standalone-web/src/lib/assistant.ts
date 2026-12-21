import { z } from "zod";

export const assistantProfileContextSchema = z
  .object({
    provider: z.enum(["TINDER", "HINGE"]),
    profileId: z.string().min(1).max(100),
  })
  .strict();
export type AssistantProfileContext = z.infer<
  typeof assistantProfileContextSchema
>;

/** What the user is looking at when they ask. A hint, verified server-side. */
export const assistantPageContextSchema = z.discriminatedUnion("kind", [
  assistantProfileContextSchema.extend({ kind: z.literal("profile") }).strict(),
  z
    .object({
      kind: z.literal("comparison"),
      comparisonId: z.string().min(1).max(100),
      columnId: z.string().min(1).max(100).optional(),
    })
    .strict(),
]);
export type AssistantPageContext = z.infer<typeof assistantPageContextSchema>;

/** One panel conversation per page: a column switch keeps the same chat. */
export function assistantPageKey(page: AssistantPageContext | null) {
  if (!page) return "general";
  return page.kind === "profile"
    ? `profile:${page.provider}:${page.profileId}`
    : `comparison:${page.comparisonId}`;
}

export const assistantRequestSchema = z
  .object({
    threadId: z.uuid(),
    page: assistantPageContextSchema.optional(),
    version: z.number().int().nonnegative(),
    message: z
      .object({
        id: z.string().min(1).max(100),
        text: z.string().trim().min(1).max(8000),
      })
      .optional(),
    retry: z.boolean().default(false),
  })
  .strict()
  .refine(
    (value) => (value.retry ? !value.message : Boolean(value.message)),
    "Supply a message or retry, not both.",
  );

export const ASSISTANT_DAILY_LIMIT = 60;
export const ASSISTANT_LEASE_MS = 180_000;
export const ASSISTANT_MAX_MESSAGES = 100;

export const ASSISTANT_STARTERS = [
  {
    title: "Give me the big picture",
    detail: "What stands out in my dating data?",
    prompt:
      "Give me the big picture of my dating data. What is going well, and what should I focus on next?",
    icon: "overview",
  },
  {
    title: "Find my momentum",
    detail: "See how my results change over time",
    prompt:
      "Look at my monthly Tinder activity. When were my results strongest, and what changed? Explain any gaps in the data.",
    icon: "trend",
  },
  {
    title: "Make sense of my matches",
    detail: "From likes to actual conversations",
    prompt:
      "Help me understand my likes, matches, and conversations. Where is the biggest opportunity, based on what my export actually contains?",
    icon: "matches",
  },
  {
    title: "Give me a next step",
    detail: "One practical experiment to try",
    prompt:
      "Based on my dating stats, suggest one practical experiment for the next two weeks. Separate what the data tells us from your advice.",
    icon: "spark",
  },
] as const;

export type AssistantRun = {
  turnId: string;
  model: string;
  status: "running" | "completed" | "failed" | "stopped";
  startedAt: string;
  finishedAt?: string;
  steps: number;
  toolCalls: number;
  inputTokens?: number;
  outputTokens?: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  finishReason?: string;
};
