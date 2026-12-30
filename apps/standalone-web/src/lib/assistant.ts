import type { UIMessage } from "ai";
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

/** The page a full-screen chat link carries along, and how to read it back. */
export function assistantPageParams(
  page?: AssistantPageContext | null,
): Record<string, string> {
  if (!page) return {};
  if (page.kind === "profile")
    return { provider: page.provider, profileId: page.profileId };
  return {
    comparisonId: page.comparisonId,
    ...(page.columnId ? { columnId: page.columnId } : {}),
  };
}

export function assistantPageFromParams(params: URLSearchParams) {
  const get = (key: string) => params.get(key) ?? undefined;
  const parsed = assistantPageContextSchema.safeParse(
    params.has("comparisonId")
      ? {
          kind: "comparison",
          comparisonId: get("comparisonId"),
          columnId: get("columnId"),
        }
      : {
          kind: "profile",
          provider: get("provider"),
          profileId: get("profileId"),
        },
  );
  return parsed.success ? parsed.data : undefined;
}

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
    message: z.object({
      id: z.string().min(1).max(100),
      text: z.string().trim().min(1).max(8000),
    }),
  })
  .strict();

export const ASSISTANT_MAX_MESSAGES = 100;

/** The questions a new chat offers, for the page it is opened on. */
export function assistantStarters(page?: AssistantPageContext | null) {
  if (page?.kind === "comparison")
    return [
      {
        label: "What should I change first?",
        prompt:
          "Look at this profile and its feedback. What is the one change that would help most, and why?",
      },
      {
        label: "Rewrite my prompts with me",
        prompt:
          "Help me rewrite my prompt answers. Suggest two options for each, in my voice, then ask which to save.",
      },
      {
        label: "Pick my photo order",
        prompt:
          "Which photo should lead, and what order would you use for the rest? Use the roast if there is one.",
      },
    ];
  const app = page ? (page.provider === "TINDER" ? "Tinder" : "Hinge") : null;
  return [
    {
      label: "What stands out in my stats?",
      prompt: `What stands out in my ${app ?? "dating"} stats? Give me the big picture and one useful next step.`,
    },
    {
      label: "Which opening lines should I use again?",
      prompt: `Which of my ${app ?? "Tinder and Hinge"} opening lines should I use again? Evaluate continued conversation, depth and consistency together.`,
    },
    page
      ? {
          label: "Where's my biggest opportunity?",
          prompt: `Looking at my ${app} data, where is my biggest opportunity to improve? Suggest one practical experiment.`,
        }
      : {
          label: "Help me improve my profile",
          prompt:
            "Look at my Profile Compare profiles and tell me the one change that would help most.",
        },
  ];
}

/** The tool the model ends a reply with, shown as buttons under it. */
export const NEXT_STEPS_TOOL = "suggest_next_steps";

export const nextStepsSchema = z.object({
  steps: z.array(
    z.object({
      label: z.string().describe("The button text, at most 6 words."),
      prompt: z
        .string()
        .describe("The full message sent when the user taps it."),
    }),
  ),
});

export function readNextSteps(message?: UIMessage) {
  const call = message?.parts
    .filter((part) => part.type === `tool-${NEXT_STEPS_TOOL}`)
    .at(-1);
  const parsed = nextStepsSchema.safeParse(
    call && "input" in call ? call.input : undefined,
  );
  return parsed.success
    ? parsed.data.steps.filter((s) => s.label && s.prompt).slice(0, 3)
    : [];
}
