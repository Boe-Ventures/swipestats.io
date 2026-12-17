import { isErrnoException } from "@/lib/utils/guards";
import { HINT_INSTRUCTIONS, type ReviewHints } from "./text-review-hints";
import { z } from "zod";
import {
  COMPACT_JEV_SCREEN_CHAR_THRESHOLD,
  JEV_INPUT_USD_PER_MILLION,
  JEV_SCREENING_POLICY,
  modelInput,
  type Conversation,
} from "./text-redaction";
import { TEXT_PIPELINE } from "./text-redaction-state";

// A single Noul request has a documented 32k per-question context limit.
// Reserve the whole limit before sending, including ambiguous failures. Never
// enable long context here without updating this bound and the budget tests.
export const JEV_REQUEST_RESERVE_USD =
  (32768 * JEV_INPUT_USD_PER_MILLION) / 1e6;
// One cumulative number, persisted by the caller in cursor.json. No ledger.
export class JevBudget {
  private changes = Promise.resolve();
  constructor(
    private total: number,
    readonly cap = 30,
    private save: (total: number) => Promise<void> = async () => undefined,
  ) {
    if (
      !Number.isFinite(total) ||
      total < 0 ||
      !Number.isFinite(cap) ||
      cap <= 0 ||
      cap > 30
    )
      throw new Error("Invalid Jev total or cap");
  }
  get spent() {
    return this.total;
  }
  private change(delta: number) {
    const next = this.changes.then(async () => {
      const total = Math.max(0, this.total + delta);
      if (total > this.cap) throw new Error("Jev budget cap reached");
      await this.save(total);
      this.total = total;
    });
    this.changes = next.catch(() => undefined);
    return next;
  }
  async reserve() {
    // Persist the maximum charge before sending, then refund the difference on
    // success. A crash keeps the small conservative charge in the same cursor.
    await this.change(JEV_REQUEST_RESERVE_USD);
    return JEV_REQUEST_RESERVE_USD;
  }
  async settle(reserved: number, inputTokens: number) {
    if (
      reserved !== JEV_REQUEST_RESERVE_USD ||
      !Number.isInteger(inputTokens) ||
      inputTokens < 0 ||
      inputTokens > 32768
    )
      throw new Error("Unexpected Jev usage; reserved charge retained");
    await this.change(
      (inputTokens * JEV_INPUT_USD_PER_MILLION) / 1e6 - reserved,
    );
  }
}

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
              instructions: dependencies.hints
                ? JEV_SCREENING_POLICY + "\n" + HINT_INSTRUCTIONS
                : JEV_SCREENING_POLICY,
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
