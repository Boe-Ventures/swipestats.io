import { after } from "next/server";
import { call, ORPCError } from "@orpc/server";
import {
  createAgentUIStream,
  consumeStream,
  createUIMessageStream,
  createUIMessageStreamResponse,
} from "ai";
import { assistantRequestSchema } from "@/lib/assistant";
import { AI_MODELS } from "@/lib/ai/models";
import { recordAiUsage } from "@/server/services/ai-usage.service";
import { env } from "@/env";
import { createDomainContext } from "@/server/domains/context";
import { assistantRouter } from "@/server/domains/assistant/router";
import { DomainError } from "@/server/domains/error";
import {
  createSwipeStatsAssistant,
  preloadAssistantData,
} from "@/server/services/assistant-agent";
import { profileCompareRouter } from "@/server/domains/profileCompare/router";
import {
  saveAssistantReply,
  startAssistantReply,
} from "@/server/services/assistant-history.service";

export const maxDuration = 120;

export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin)
      return new Response("Request origin does not match.", { status: 403 });
    const context = await createDomainContext({ headers: request.headers });
    const access = await call(assistantRouter.access, {}, { context });
    const userId = context.session!.user.id;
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
    // A page URL is a hint, never authorization to read another user's data.
    const page = parsed.data.page;
    if (page?.kind === "profile") {
      const profiles = await call(assistantRouter.profiles, {}, { context });
      if (
        !profiles.some(
          (profile) =>
            profile.id === page.profileId && profile.provider === page.provider,
        )
      ) {
        throw new DomainError({
          code: "NOT_FOUND",
          message: "Owned profile not found.",
        });
      }
    }
    let comparison;
    if (page?.kind === "comparison") {
      comparison = await call(
        profileCompareRouter.get,
        { id: page.comparisonId },
        { context },
      );
      if (
        page.columnId &&
        !comparison.columns.some((column) => column.id === page.columnId)
      )
        throw new DomainError({
          code: "NOT_FOUND",
          message: "Profile not found in this comparison.",
        });
    }
    const { threadId } = parsed.data;
    const { kind, messages } = await startAssistantReply(userId, parsed.data);
    const replyId = crypto.randomUUID();
    if (kind === "upgrade") {
      const data = { reason: "free-reply-used" };
      await saveAssistantReply(userId, threadId, [
        ...messages,
        {
          id: replyId,
          role: "assistant",
          parts: [{ type: "data-upgrade", data }],
        },
      ]);
      return createUIMessageStreamResponse({
        headers: { "Cache-Control": "no-store" },
        stream: createUIMessageStream({
          execute: ({ writer }) => {
            writer.write({ type: "start", messageId: replyId });
            writer.write({ type: "data-upgrade", data });
            writer.write({ type: "finish" });
          },
        }),
      });
    }
    const agentContext = { ...context, assistantFreeReply: kind === "free" };
    const preloaded = await preloadAssistantData(
      agentContext,
      page,
      comparison,
    );
    const modelMessages = messages
      .map((message) => ({
        ...message,
        parts: message.parts.filter((part) => part.type !== "data-upgrade"),
      }))
      .filter((message) => message.parts.length > 0);
    const interrupted = (error: unknown) => {
      // A tool that refuses says why, so the reply can explain it.
      if (error instanceof DomainError || error instanceof ORPCError)
        return error.message;
      console.error("[assistant] reply failed", error);
      const detail =
        process.env.NODE_ENV === "development" && error instanceof Error
          ? ` (${error.message})`
          : "";
      return `The reply was interrupted. Try again in a moment.${detail}`;
    };
    return createUIMessageStreamResponse({
      headers: { "Cache-Control": "no-store" },
      // Give persistence time to finish after the browser stops reading.
      consumeSseStream: ({ stream }) => {
        after(() => consumeStream({ stream }));
      },
      stream: createUIMessageStream({
        originalMessages: messages,
        generateId: () => replyId,
        onError: interrupted,
        execute: async ({ writer }) => {
          writer.merge(
            await createAgentUIStream({
              agent: createSwipeStatsAssistant(agentContext, preloaded, page),
              uiMessages: modelMessages,
              abortSignal: request.signal,
              timeout: 110_000,
              sendReasoning: false,
              generateMessageId: () => replyId,
              onError: interrupted,
              onStepEnd: async (step) => {
                // Per step, so stopped and failed replies are counted too.
                await recordAiUsage(
                  userId,
                  "chat",
                  AI_MODELS.assistant,
                  step.usage,
                );
              },
            }),
          );
        },
        onEnd: ({ messages: completed, isAborted, finishReason }) => {
          // A reply that broke off may hold some text, but it was no answer.
          const failed =
            !isAborted && (!finishReason || finishReason === "error");
          return saveAssistantReply(
            userId,
            threadId,
            completed,
            kind === "free" && !failed,
          );
        },
      }),
    });
  } catch (error) {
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
