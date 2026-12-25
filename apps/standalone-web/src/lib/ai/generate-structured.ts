import { anthropic } from "@ai-sdk/anthropic";
import {
  generateText,
  NoObjectGeneratedError,
  NoOutputGeneratedError,
  Output,
  type LanguageModelUsage,
} from "ai";
import type { z } from "zod";
import type { AiModelId } from "./models";
import { GENERATED_COPY_STYLE, normalizeGeneratedCopy } from "./copy-style";

/** `messages` shape, taken straight from the SDK so vision parts type-check. */
type GenerateTextMessages = NonNullable<
  Parameters<typeof generateText>[0]["messages"]
>;
type GenerateTextProviderOptions = Parameters<
  typeof generateText
>[0]["providerOptions"];

/** Told about every model call, including retries and unusable output. */
export type OnAiUsage = (
  model: AiModelId,
  usage: LanguageModelUsage,
) => Promise<void>;

interface GenerateStructuredArgs<T> {
  /** Apply the product's punctuation policy to generated prose. */
  normalizeCopy?: boolean;
  /** Zod schema describing the structured output. */
  schema: z.ZodType<T>;
  /** Output object name (shown to the model). */
  name: string;
  /** Optional output description. */
  description?: string;
  /** Model id - pass an `AI_MODELS` value. */
  model: AiModelId;
  /** Sampling temperature (the services vary this - no default on purpose). */
  temperature?: number;
  /** Optional output ceiling for bounded classification jobs. */
  maxOutputTokens?: number;
  /** Provider-specific behavior, such as Anthropic JSON-tool output. */
  providerOptions?: GenerateTextProviderOptions;
  /** Extra attempts for empty, malformed, or schema-invalid output. */
  validationRetries?: number;
  /** Records the usage. Leave out only for internal jobs with no user. */
  onUsage?: OnAiUsage;
  /** Log prefix used when the model fails to produce a valid object. */
  logTag: string;
  /** Text-only prompt. Provide this OR `messages`, not both. */
  prompt?: string;
  /** Multi-part messages (e.g. vision). Provide this OR `prompt`, not both. */
  messages?: GenerateTextMessages;
}

/**
 * Thin wrapper around the AI SDK's `generateText` + `Output.object` structured-
 * output pattern, plus the `NoObjectGeneratedError` logging every AI service
 * was hand-rolling identically (only the log tag differed). The per-call args
 * (prompt vs messages, vision images, temperature, model) genuinely vary, so
 * they stay parameters - only the envelope and the error log are shared here.
 */
export async function generateStructured<T>({
  normalizeCopy = false,
  schema,
  name,
  description,
  model,
  temperature,
  maxOutputTokens,
  providerOptions,
  validationRetries = 0,
  onUsage,
  logTag,
  prompt,
  messages,
}: GenerateStructuredArgs<T>): Promise<T> {
  // `generateText`'s prompt/messages is a discriminated union, so call it with
  // one shape or the other rather than spreading (which widens to `prompt?`).
  const maxAttempts = validationRetries + 1;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const shared = {
      system: normalizeCopy ? GENERATED_COPY_STYLE : undefined,
      model: anthropic(model),
      temperature,
      maxOutputTokens,
      providerOptions,
      output: Output.object({ name, description, schema }),
      // Runs before the output is parsed, so invalid output is recorded too.
      onStepEnd: async (step: { usage: LanguageModelUsage }) =>
        onUsage?.(model, step.usage),
    };
    try {
      const { output } = messages
        ? await generateText({ ...shared, messages })
        : await generateText({ ...shared, prompt: prompt ?? "" });
      return normalizeCopy
        ? schema.parse(normalizeGeneratedCopy(output))
        : output;
    } catch (error) {
      const structuralFailure =
        NoObjectGeneratedError.isInstance(error) ||
        NoOutputGeneratedError.isInstance(error);
      if (!structuralFailure || attempt >= maxAttempts) {
        if (NoObjectGeneratedError.isInstance(error)) {
          console.error(`${logTag}: no object generated`, {
            cause: error.cause,
            text: error.text,
          });
        }
        throw error;
      }
      console.warn(
        `${logTag}: invalid structured output; retrying (${attempt}/${maxAttempts})`,
      );
    }
  }
  throw new Error(`${logTag}: exhausted structured output attempts`);
}
