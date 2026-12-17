import { after } from "next/server";
import { call, ORPCError } from "@orpc/server";
import {
  createAgentUIStream,
  consumeStream,
  createUIMessageStream,
  createUIMessageStreamResponse,
} from "ai";
import { assistantRequestSchema } from "@/lib/assistant";
import { env } from "@/env";
import { createDomainContext } from "@/server/domains/context";
import { assistantRouter } from "@/server/domains/assistant/router";
import { DomainError } from "@/server/domains/error";
import { createSwipeStatsAssistant } from "@/server/services/assistant-agent";
import {
  beginAssistantTurn,
  checkpointAssistantTurn,
  finishAssistantTurn,
} from "@/server/services/assistant-history.service";

export const maxDuration = 120;

export async function POST(request: Request) {
  let turn: Awaited<ReturnType<typeof beginAssistantTurn>> | undefined;
  let userId: string | undefined;
  try {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin)
      return new Response("Request origin does not match.", { status: 403 });
    const context = await createDomainContext({ headers: request.headers });
    const access = await call(assistantRouter.access, {}, { context });
    userId = context.session!.user.id;
    if ((access.paid || access.freeReplyAvailable) && !env.ANTHROPIC_API_KEY)
      return new Response(
        "The assistant is not configured yet. Please try again later.",
        { status: 503 },
      );
    const body = await request.text();
    if (body.length > 12_000)
      return new Response("Your message is too long.", { status: 413 });
    let json: unknown;
    try {
      json = JSON.parse(body);
    } catch {
      return new Response("Invalid message.", { status: 400 });
    }
    const parsed = assistantRequestSchema.safeParse(json);
    if (!parsed.success)
      return new Response("Please send a message of up to 8,000 characters.", {
        status: 400,
      });
    // A page URL is a hint, never authorization to read another user's profile.
    if (parsed.data.profileContext) {
      const profiles = await call(assistantRouter.profiles, {}, { context });
      if (
        !profiles.some(
          (profile) =>
            profile.id === parsed.data.profileContext!.profileId &&
            profile.provider === parsed.data.profileContext!.provider,
        )
      ) {
        throw new DomainError({
          code: "NOT_FOUND",
          message: "Owned profile not found.",
        });
      }
    }
    turn = await beginAssistantTurn(userId, parsed.data);
    const { threadId, turnId, messages } = turn;
    const ownerId = userId;
    if (turn.kind === "upgrade") {
      return createUIMessageStreamResponse({
        headers: { "Cache-Control": "no-store" },
        stream: createUIMessageStream({
          execute: ({ writer }) => {
            writer.write({ type: "start", messageId: turnId });
            writer.write({
              type: "data-upgrade",
              data: { reason: "free-reply-used" },
            });
            writer.write({ type: "finish" });
          },
        }),
      });
    }
    let modelFailed = false;
    let run = turn.run;
    const agentContext = {
      ...context,
      ...(turn.isFreeTrial ? { assistantTrialTurnId: turnId } : {}),
    };
    const modelMessages = messages
      .map((message) => ({
        ...message,
        parts: message.parts.filter((part) => part.type !== "data-upgrade"),
      }))
      .filter((message) => message.parts.length > 0);
    const interrupted = () => {
      modelFailed = true;
      return "The reply was interrupted. Your question is saved. Try again in a moment.";
    };
    return createUIMessageStreamResponse({
      headers: { "Cache-Control": "no-store" },
      // Give persistence time to finish after the browser stops reading.
      consumeSseStream: ({ stream }) => {
        after(() => consumeStream({ stream }));
      },
      stream: createUIMessageStream({
        originalMessages: messages,
        generateId: () => turnId,
        onError: interrupted,
        execute: async ({ writer }) => {
          writer.merge(
            await createAgentUIStream({
              agent: createSwipeStatsAssistant(
                agentContext,
                parsed.data.profileContext,
              ),
              uiMessages: modelMessages,
              abortSignal: request.signal,
              timeout: 110_000,
              sendReasoning: false,
              generateMessageId: () => turnId,
              onError: interrupted,
              onStepEnd: (step) => {
                const add = (
                  previous: number | undefined,
                  next: number | undefined,
                ) => (next === undefined ? previous : (previous ?? 0) + next);
                run = {
                  ...run,
                  steps: run.steps + 1,
                  toolCalls: run.toolCalls + step.toolCalls.length,
                  inputTokens: add(run.inputTokens, step.usage.inputTokens),
                  outputTokens: add(run.outputTokens, step.usage.outputTokens),
                  cacheReadTokens: add(
                    run.cacheReadTokens,
                    step.usage.inputTokenDetails.cacheReadTokens,
                  ),
                  cacheWriteTokens: add(
                    run.cacheWriteTokens,
                    step.usage.inputTokenDetails.cacheWriteTokens,
                  ),
                  finishReason: step.finishReason,
                };
              },
            }),
          );
        },
        onStepEnd: async ({ messages: checkpoint }) => {
          await checkpointAssistantTurn(
            ownerId,
            threadId,
            turnId,
            checkpoint,
            run,
          );
        },
        onEnd: async ({ messages: completed, isAborted }) => {
          const ended = {
            ...run,
            status: isAborted
              ? ("stopped" as const)
              : modelFailed
                ? ("failed" as const)
                : ("completed" as const),
            finishedAt: new Date().toISOString(),
          };
          await finishAssistantTurn(
            ownerId,
            threadId,
            turnId,
            completed,
            modelFailed && !isAborted,
            ended,
          );
        },
      }),
    });
  } catch (error) {
    if (turn?.kind === "model" && userId)
      await finishAssistantTurn(
        userId,
        turn.threadId,
        turn.turnId,
        undefined,
        true,
      );
    if (error instanceof DomainError || error instanceof ORPCError) {
      const statuses: Record<string, number> = {
        UNAUTHORIZED: 401,
        FORBIDDEN: 403,
        NOT_FOUND: 404,
        CONFLICT: 409,
        BAD_REQUEST: 400,
        TOO_MANY_REQUESTS: 429,
      };
      return new Response(error.message, {
        status: statuses[String(error.code)] ?? 500,
      });
    }
    return new Response(
      "SwipeStats could not start this reply. Please try again.",
      { status: 500 },
    );
  }
}
