import { profileTool } from "../profile-tool";
import { z } from "zod";

import type { db as Database } from "@/server/db";
import { withAiBudget } from "@/server/services/ai-usage.service";
import { aiProcedure } from "../procedure";
import { loadOwnedColumnWithContent } from "@/server/services/comparison-column.service";
import {
  suggestPrompts,
  regeneratePrompt,
  SUGGEST_MODES,
  type ExistingPrompt,
  type ProfileContext,
} from "@/server/services/prompt-suggest.service";
import { getPromptsByApp, isPromptSource } from "@/lib/prompt-bank";

/** Number of suggestions generated per "Generate" click. */
const SUGGEST_COUNT = 4;

/**
 * Load a column (with content + parent comparison) and assemble everything the
 * suggestion service needs: ownership check, the app, the person's existing
 * prompts, this app's prompt bank, and profile context for personalisation.
 */
async function loadColumnContext(
  db: typeof Database,
  columnId: string,
  userId: string,
) {
  const column = await loadOwnedColumnWithContent(db, columnId, userId);

  const existingPrompts: ExistingPrompt[] = column.content
    .filter((c) => c.type === "prompt")
    .map((c) => ({ prompt: c.prompt ?? "", answer: c.answer ?? "" }));

  // Photo captions are real app content but not Q&A prompts - feeding them to
  // the suggester yields nonsense like an "answer" to "Just me being iconic".
  const bankPrompts = isPromptSource(column.dataProvider)
    ? getPromptsByApp(column.dataProvider)
        .filter((p) => p.category !== "Photo Captions")
        .map((p) => p.text)
    : [];

  const comparison = column.comparison;
  const context: ProfileContext = {
    name: comparison.profileName ?? undefined,
    age: comparison.age ?? undefined,
    bio: column.bio ?? undefined,
    city: column.city ?? undefined,
    educationLevel: column.educationLevel ?? undefined,
  };

  return {
    providerKey: column.dataProvider,
    existingPrompts,
    bankPrompts,
    context,
  };
}

export const promptSuggestRouter = {
  /**
   * Generate a batch of prompt suggestions for a profile, personalised to the
   * app + the user's existing prompts/bio. `mode` toggles whether answers are
   * written too ("full") or just the prompt shells ("promptsOnly").
   */
  suggest: aiProcedure
    .meta(
      profileTool({
        name: "suggestProfilePrompts",
        access: "write",
        description:
          "Generate AI suggestions for one column without saving them. Requires AI access.",
        openWorld: true,
      }),
    )
    .input(
      z.object({
        columnId: z.string(),
        mode: z.enum(SUGGEST_MODES),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      const loaded = await loadColumnContext(
        ctx.db,
        input.columnId,
        ctx.session.user.id,
      );

      const suggestions = await withAiBudget(
        ctx.user,
        "prompt_suggestions",
        (onUsage) =>
          suggestPrompts({
            ...loaded,
            mode: input.mode,
            count: SUGGEST_COUNT,
            onUsage,
          }),
      );

      return { suggestions };
    }),

  /**
   * Regenerate a single suggestion with free-text steering from the user
   * (e.g. "make it funnier", "mention I love climbing").
   */
  regenerate: aiProcedure
    .meta(
      profileTool({
        name: "regenerateProfilePrompt",
        access: "write",
        description:
          "Rewrite one proposed prompt with guidance. Does not save it. Requires AI access.",
        openWorld: true,
      }),
    )
    .input(
      z.object({
        columnId: z.string(),
        mode: z.enum(SUGGEST_MODES),
        current: z.object({
          prompt: z.string(),
          answer: z.string(),
        }),
        steer: z.string().trim().min(1).max(500),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      const loaded = await loadColumnContext(
        ctx.db,
        input.columnId,
        ctx.session.user.id,
      );

      const suggestion = await withAiBudget(
        ctx.user,
        "prompt_suggestions",
        (onUsage) =>
          regeneratePrompt({
            ...loaded,
            mode: input.mode,
            current: input.current,
            steer: input.steer,
            onUsage,
          }),
      );

      return { suggestion };
    }),
};
