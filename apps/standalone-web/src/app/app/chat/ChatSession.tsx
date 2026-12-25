"use client";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { ArrowDown, Loader2, RotateCcw } from "lucide-react";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { domain } from "@/domain/react";
import {
  shouldShowMidTurnShimmer,
  shouldShowPendingTurn,
} from "@/lib/chat-turn-state";
import { Composer, FooterNote, UpgradeNotice } from "./ChatComposer";
import { Message } from "./ChatTranscript";
import { cn } from "@/components/ui/lib/utils";
import type { AssistantPageContext } from "@/lib/assistant";
import type { Thread } from "./types";

const FOLLOW_UPS = [
  {
    label: "What should I try next?",
    prompt: "What is the single most useful thing I should try next?",
  },
  {
    label: "What might the data be missing?",
    prompt:
      "What are the limitations of this data? What should I avoid concluding?",
  },
];

export function ChatSession({
  thread,
  firstPrompt,
  onFinish,
  allowed,
  compact = false,
  page,
  scope,
}: {
  thread: Thread;
  firstPrompt: string | null;
  onFinish: () => void;
  allowed: boolean;
  compact?: boolean;
  page?: AssistantPageContext;
  /** Data scope chips for the composer (full page only). */
  scope?: ReactNode;
}) {
  const queryClient = useQueryClient();
  const access = useQuery(domain.assistant.access.queryOptions({ input: {} }));
  const [stopped, setStopped] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const [showJump, setShowJump] = useState(false);
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/assistant",
        prepareSendMessagesRequest: ({ messages }) => {
          const question = messages.at(-1)!;
          return {
            body: {
              threadId: thread.id,
              ...(page ? { page } : {}),
              message: {
                id: question.id,
                text: question.parts
                  .filter((p) => p.type === "text")
                  .map((p) => p.text)
                  .join("\n"),
              },
            },
          };
        },
      }),
    [thread.id, page],
  );
  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: domain.event.list.key() });
    onFinish();
  }, [onFinish, queryClient]);
  const chat = useChat({
    id: thread.id,
    messages: thread.messages,
    transport,
    onFinish: refresh,
    onError: refresh,
  });
  const { messages, status, error, sendMessage, regenerate, stop, clearError } =
    chat;
  const busy = status === "submitted" || status === "streaming";
  const refreshedEvents = useRef(new Set<string>());
  useEffect(() => {
    for (const message of messages)
      for (const part of message.parts) {
        if (
          (part.type === "tool-addTimelineEvent" ||
            part.type === "tool-updateTimelineEvent") &&
          "state" in part &&
          part.state === "output-available" &&
          "toolCallId" in part &&
          !refreshedEvents.current.has(String(part.toolCallId))
        ) {
          refreshedEvents.current.add(String(part.toolCallId));
          void queryClient.invalidateQueries({
            queryKey: domain.event.list.key(),
          });
        }
      }
  }, [messages, queryClient]);
  const started = useRef(false);
  useEffect(() => {
    if (firstPrompt && !started.current) {
      started.current = true;
      void sendMessage({ text: firstPrompt });
    }
  }, [firstPrompt, sendMessage]);
  useEffect(() => {
    if (following.current && viewport.current) {
      viewport.current.scrollTo({ top: viewport.current.scrollHeight });
    }
  }, [messages, status]);
  function send(text: string) {
    following.current = true;
    setStopped(false);
    clearError();
    void sendMessage({ text });
  }
  function retry() {
    setStopped(false);
    clearError();
    void regenerate();
  }
  const upgradeShown =
    !access.data?.paid &&
    messages.at(-1)?.parts.some((part) => part.type === "data-upgrade");
  const outOfAi = access.data?.usage?.percentLeft === 0;
  const canRetry =
    !busy && !upgradeShown && !outOfAi && messages.length > 0 && !error;
  // Saved replies can share an empty id, so the latest one is found by index.
  const lastReply = messages.reduce(
    (last, m, index) => (m.role === "assistant" ? index : last),
    -1,
  );
  const pending = shouldShowPendingTurn({ status, messages });
  const working = shouldShowMidTurnShimmer({ status, messages });
  return (
    <>
      <div
        ref={viewport}
        onScroll={() => {
          const el = viewport.current;
          if (!el) return;
          following.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 100;
          setShowJump(!following.current);
        }}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain scroll-smooth"
      >
        <div
          className={cn(
            "mx-auto px-5",
            compact
              ? "max-w-[800px] space-y-6 pt-5 pb-6"
              : "max-w-[776px] space-y-[26px] pt-8 pb-6 sm:px-7",
          )}
        >
          {messages.map((message, index) => (
            <Message
              key={message.id || `message-${index}`}
              message={message}
              compact={compact}
              streaming={busy && message.id === messages.at(-1)?.id}
              onRetry={canRetry && index === lastReply ? retry : undefined}
            />
          ))}
          {(pending || working) && (
            <div
              role="status"
              className="text-muted-foreground flex items-center gap-2 text-sm"
            >
              <Loader2 className="text-primary size-4 animate-spin" />
              {pending
                ? "Looking into your question..."
                : "Connecting the dots..."}
            </div>
          )}
          {stopped && !busy && (
            <p className="text-muted-foreground text-xs">
              Reply stopped. You can retry or ask a new question.
            </p>
          )}
          {error && (
            <div
              role="alert"
              className="border-destructive/30 bg-destructive/5 text-destructive rounded-xl border p-4 text-sm"
            >
              <p>{error.message}</p>
              <button
                onClick={retry}
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold"
              >
                <RotateCcw className="size-3.5" /> Try again
              </button>
            </div>
          )}
          {!busy &&
            !upgradeShown &&
            !outOfAi &&
            messages.some((m) => m.role === "assistant") &&
            !error && (
              <div className="flex flex-wrap gap-2">
                {FOLLOW_UPS.map(({ label, prompt }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => send(prompt)}
                    className="bg-card hover:bg-muted rounded-full border px-3.5 py-2 text-[13px] leading-4 transition-colors"
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          <div ref={bottom} />
        </div>
      </div>
      <div
        className={cn(
          "relative mx-auto w-full shrink-0 px-4 pb-[max(16px,env(safe-area-inset-bottom))]",
          compact ? "max-w-[800px] pt-3" : "max-w-[776px] pt-3 sm:px-7",
        )}
      >
        {showJump && (
          <button
            aria-label="Jump to latest message"
            onClick={() => {
              following.current = true;
              viewport.current?.scrollTo({
                top: viewport.current.scrollHeight,
                behavior: "smooth",
              });
            }}
            className="bg-card absolute -top-11 right-5 z-10 grid size-9 place-items-center rounded-full border shadow-md"
          >
            <ArrowDown className="size-4" />
          </button>
        )}
        {upgradeShown ? (
          <p className="text-muted-foreground text-center text-xs">
            Your conversation is saved. Choose a plan above to continue.
          </p>
        ) : !allowed ? (
          <UpgradeNotice />
        ) : (
          <Composer
            scope={scope}
            placeholder="Ask a follow-up..."
            onSend={send}
            busy={busy}
            disabled={outOfAi}
            onStop={() => {
              void stop();
              setStopped(true);
            }}
          />
        )}
        <FooterNote usage={access.data?.usage} />
      </div>
    </>
  );
}
