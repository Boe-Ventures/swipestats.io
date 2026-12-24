import { anthropic } from "@ai-sdk/anthropic";
import { generateText, jsonSchema, NoObjectGeneratedError, Output } from "ai";

import { ModelDeclinedError, type RunJson } from "../messages";
import { UPLOAD_PIPELINE } from "../policy";

/**
 * One Claude call that answers in JSON. It never logs, and its errors never
 * quote the answer, because both would carry private message text.
 */
export const claudeRunner =
  (model: string): RunJson =>
  async ({ prompt, schema }) => {
    try {
      const { text, finishReason } = await generateText({
        model: anthropic(model),
        maxOutputTokens: 32_000,
        abortSignal: AbortSignal.timeout(180_000),
        providerOptions: {
          anthropic: {
            structuredOutputMode: "outputFormat",
            thinking: { type: "adaptive" },
            effort: UPLOAD_PIPELINE.effort,
          },
        },
        output: Output.object({ schema: jsonSchema(schema) }),
        prompt,
      });
      if (finishReason === "content-filter")
        throw new ModelDeclinedError("Claude declined to process a chat.");
      return { response: text };
    } catch (error) {
      if (!NoObjectGeneratedError.isInstance(error)) throw error;
      if (error.finishReason === "content-filter")
        throw new ModelDeclinedError("Claude declined to process a chat.");
      // The caller rejects this and asks again with feedback.
      return { response: error.text ?? "" };
    }
  };
