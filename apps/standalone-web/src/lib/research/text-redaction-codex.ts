import { isErrnoException } from "@/lib/utils/guards";
import { runCodexJson, codexUsageSchema } from "./codex-json";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import {
  applyTextReplacements,
  resolveQuotedReplacements,
  modelInput,
  REDACTION_SYSTEM_PROMPT,
  RESEARCH_CONVERSATION_CHAR_LIMIT,
  RedactionOverlapError,
  replacementsSchema,
  TEXT_REDACTION_VERSION,
  type Conversation,
  textProfileSchema,
} from "./text-redaction";

const batchSchema = z.object({
  conversations: z.array(
    z.object({
      id: z.string(),
      replacements: replacementsSchema.shape.replacements,
    }),
  ),
});

export function applyCodexBatch(conversations: Conversation[], value: unknown) {
  return resolveCodexBatch(conversations, value).redacted;
}

function resolveCodexBatch(conversations: Conversation[], value: unknown) {
  const parsed = batchSchema.parse(value);
  const ids = new Set(parsed.conversations.map((item) => item.id));
  if (
    new Set(conversations.map((item) => item.id)).size !==
      conversations.length ||
    ids.size !== parsed.conversations.length ||
    ids.size !== conversations.length ||
    conversations.some((item) => !ids.has(item.id))
  )
    throw new Error(
      "Codex result must account for every conversation exactly once",
    );
  const spans = conversations.map((conversation) => {
    const result = parsed.conversations.find(
      (item) => item.id === conversation.id,
    )!;
    return resolveQuotedReplacements(conversation, result.replacements);
  });
  return {
    spans,
    redacted: conversations.map((conversation, i) =>
      applyTextReplacements(conversation, spans[i]!),
    ),
  };
}

const codexBatchResultSchema = z.object({
  fingerprint: z.string(),
  redacted: textProfileSchema.shape.conversations,
  spans: z
    .array(
      z.array(
        replacementsSchema.shape.replacements.element
          .omit({ occurrence: true })
          .extend({
            network:
              replacementsSchema.shape.replacements.element.shape.network.optional(),
            locationScope:
              replacementsSchema.shape.replacements.element.shape.locationScope.optional(),
            category: z.string(),
            start: z.number().int(),
            end: z.number().int(),
          }),
      ),
    )
    .optional(),
  elapsedMs: z.number(),
  usage: codexUsageSchema,
});
export type CodexBatchResult = z.infer<typeof codexBatchResultSchema>;

// Retry only completed model responses that fail validation. Provider, quota,
// filesystem failures remain terminal, with no API fallback.
export async function validatedCodexBatch(
  conversations: Conversation[],
  generate: (
    attempt: number,
    feedback?: string,
  ) => Promise<{
    response: string;
    usage: CodexBatchResult["usage"];
  }>,
) {
  if (
    !conversations.length ||
    new Set(conversations.map((c) => c.id)).size !== conversations.length
  )
    throw new Error("Codex input must contain distinct conversations");
  const usage = { input_tokens: 0, cached_input_tokens: 0, output_tokens: 0 };
  let feedback: string | undefined;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const generated = await generate(attempt, feedback);
    for (const key of [
      "input_tokens",
      "cached_input_tokens",
      "output_tokens",
    ] as const)
      usage[key] += generated.usage[key];
    try {
      return {
        ...resolveCodexBatch(conversations, JSON.parse(generated.response)),
        usage,
      };
    } catch (cause) {
      // Only fixed diagnostics enter retry prompts; parser errors may contain
      // private text. Keep the redaction policy and strict acceptance unchanged.
      feedback =
        cause instanceof RedactionOverlapError
          ? 'Previous response selected overlapping spans. occurrence counts ALL literal substring matches, including matches inside longer usernames. Example: in "sample_user2 ig, sample_user snap", "sample_user2" has occurrence 0, but the separate "sample_user" has occurrence 1 because occurrence 0 is inside "sample_user2". Recheck each quote and occurrence so spans do not overlap. Do not omit a distinct identifying value to avoid the error. Return the complete corrected batch.'
          : "Previous response failed validation. Recheck every conversation ID, message ID and exact quote occurrence. Return the complete corrected batch.";
      if (attempt === 3)
        throw new Error(
          "Codex result failed validation after 3 attempts; no result accepted. Inspect private logs.",
          { cause },
        );
      console.warn(
        JSON.stringify({
          event: "codex-validation-retry",
          attempt,
          maxAttempts: 3,
          conversations: conversations.length,
        }),
      );
    }
  }
  throw new Error("Unreachable Codex retry state");
}

export function createCodexTextRedactor(options: {
  outputDirectory: string;
  model?: string;
  reasoning?: "low" | "medium" | "high";
  includeSpans?: boolean;
}) {
  const model = options.model ?? "gpt-6.1-terra";
  const reasoning = options.reasoning ?? "medium";
  const configuration = {
    adapterVersion: 1,
    version: TEXT_REDACTION_VERSION,
    policy: REDACTION_SYSTEM_PROMPT,
    schema: z.toJSONSchema(batchSchema),
    model,
    reasoning,
    ...(options.includeSpans ? { spanResultsVersion: 1 } : {}),
  };
  async function redactBatch(conversations: Conversation[]) {
    const charLimit =
      model === "gpt-6.1-terra" && conversations.length === 1
        ? RESEARCH_CONVERSATION_CHAR_LIMIT
        : 60_000;
    if (JSON.stringify(modelInput(conversations)).length > charLimit)
      throw new Error(`Codex input exceeds ${charLimit} JSON characters`);
    const fingerprint = createHash("sha256")
      .update(JSON.stringify({ configuration, conversations }))
      .digest("hex");
    const directory = path.resolve(options.outputDirectory, fingerprint);
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const checkpoint = path.join(directory, "completed.json");
    try {
      const cached = codexBatchResultSchema.parse(
        JSON.parse(await readFile(checkpoint, "utf8")),
      );
      if (cached.fingerprint !== fingerprint)
        throw new Error("Codex checkpoint mismatch");
      if (options.includeSpans && !cached.spans)
        throw new Error("Codex checkpoint is missing validated spans");
      return { ...cached, cached: true };
    } catch (error) {
      if (!isErrnoException(error) || error.code !== "ENOENT") throw error;
    }
    const started = Date.now();
    const validated = await validatedCodexBatch(
      conversations,
      async (_attempt, feedback) => {
        const requestSchema = z.object({
          conversations: z
            .array(
              z.object({
                id: z.enum(conversations.map((c) => c.id)),
                replacements: replacementsSchema.shape.replacements,
              }),
            )
            .length(conversations.length),
        });
        const prompt = `${REDACTION_SYSTEM_PROMPT}\nReturn exactly ${conversations.length} results, one for EVERY supplied conversation, including an empty replacements list when appropriate. Never mix context between conversations. Classify the supplied data and return schema-conforming JSON.\nRequired conversation IDs: ${JSON.stringify(conversations.map((c) => c.id))}. ${feedback ?? ""}\nCONVERSATION DATA:\n${JSON.stringify(modelInput(conversations))}`;
        return runCodexJson({
          directory,
          prompt,
          schema: z.toJSONSchema(requestSchema),
          model,
          reasoning,
        });
      },
    );
    const result: CodexBatchResult = {
      fingerprint,
      redacted: validated.redacted,
      ...(options.includeSpans ? { spans: validated.spans } : {}),
      elapsedMs: Date.now() - started,
      usage: validated.usage,
    };
    await writeFile(`${checkpoint}.partial`, JSON.stringify(result), {
      mode: 0o600,
    });
    await rename(`${checkpoint}.partial`, checkpoint);
    return { ...result, cached: false };
  }
  return {
    configuration,
    redactBatch,
    async redact(conversation: Conversation) {
      return (await redactBatch([conversation])).redacted[0]!;
    },
  };
}
