import { isErrnoException } from "@/lib/utils/guards";
import type { ReviewHints } from "../hints";
import { z } from "zod";
import {
  COMPACT_JEV_SCREEN_CHAR_THRESHOLD,
  modelInput,
  type Conversation,
} from "../conversation";
import { TEXT_PIPELINE, SCREENING_PROMPT } from "../policy";
import type { JevBudget } from "../budget";
export class JevContextLimitError extends Error {
  constructor() {
    super("Jev context limit exceeded; reserved charge retained");
  }
}

class JevHttpError extends Error {
  constructor(readonly status: number) {
    super(`Jev HTTP ${status}; reserved charge retained`);
  }
}

function isTransient(error: unknown): boolean {
  if (error instanceof JevHttpError)
    return [408, 429, 500, 502, 503, 504].includes(error.status);
  if (!(error instanceof Error)) return false;
  const code = isErrnoException(error) ? error.code : undefined;
  return (
    error.name === "TimeoutError" ||
    [
      "ECONNRESET",
      "ECONNREFUSED",
      "EPIPE",
      "ETIMEDOUT",
      "EAI_AGAIN",
      "UND_ERR_SOCKET",
      "UND_ERR_CONNECT_TIMEOUT",
    ].includes(code ?? "") ||
    (error.cause !== undefined && isTransient(error.cause))
  );
}

const screenResponse = z.object({
  model: z.literal(TEXT_PIPELINE.jev),
  answers: z.object({
    contains_identifiers: z.object({ noul: z.number().min(0).max(1) }),
  }),
  usage: z.object({ input_tokens: z.number().int().nonnegative() }),
});

export async function screenWithBudget(
  conversation: Conversation,
  budget: JevBudget,
  apiKey: string,
  dependencies: {
    fetch?: (...args: Parameters<typeof fetch>) => ReturnType<typeof fetch>;
    hints?: ReviewHints;
    sleep?: (milliseconds: number) => Promise<void>;
  } = {},
) {
  const request = dependencies.fetch ?? fetch;
  const sleep =
    dependencies.sleep ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const input = modelInput([conversation], dependencies.hints);
  const state =
    JSON.stringify(input).length > COMPACT_JEV_SCREEN_CHAR_THRESHOLD
      ? {
          messages: input[0]!.messages.map(
            ({ content, messageType, reviewHint }) =>
              reviewHint
                ? { content, messageType, reviewHint }
                : messageType === "TEXT"
                  ? content
                  : [messageType, content],
          ),
        }
      : input;
  for (let attempt = 0; attempt < 5; attempt++) {
    // Each retry may have reached the provider. Retain failed reservations and
    // reserve separately before another request, including after a restart.
    const id = await budget.reserve();
    let value: z.infer<typeof screenResponse>;
    try {
      const response = await request("https://api.typesafe.ai/v1/systemone", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: TEXT_PIPELINE.jev,
          state,
          questions: {
            contains_identifiers: {
              type: "noul",
              instructions: SCREENING_PROMPT,
            },
          },
        }),
        signal: AbortSignal.timeout(60000),
      });
      if (!response.ok) {
        if (response.status === 400) {
          const body = await response.text().catch(() => "");
          if (body.includes("max_tokens_exceeded"))
            throw new JevContextLimitError();
        } else {
          await response.body?.cancel().catch(() => undefined);
        }
        throw new JevHttpError(response.status);
      }
      value = screenResponse.parse(await response.json());
    } catch (error) {
      if (!isTransient(error) || attempt === 4) throw error;
      const delayMs = 2000 * 2 ** attempt;
      console.warn(
        JSON.stringify({
          event: "jev_retry",
          attempt: attempt + 1,
          nextAttempt: attempt + 2,
          delayMs,
          reason:
            error instanceof JevHttpError
              ? `HTTP ${error.status}`
              : "connection-or-timeout",
          reservedChargeRetained: true,
        }),
      );
      await sleep(delayMs);
      continue;
    }
    // Accounting/validation failures stop the worker, rather than repeat a call.
    await budget.settle(id, value.usage.input_tokens);
    return value.answers.contains_identifiers.noul;
  }
  throw new Error("Jev retry limit reached");
}
