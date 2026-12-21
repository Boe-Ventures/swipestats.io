"use client";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { ArrowDown, ArrowRight, Loader2, RotateCcw } from "lucide-react";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { domain, domainClient } from "@/domain/react";
import {
  shouldShowMidTurnShimmer,
  shouldShowPendingTurn,
} from "@/lib/chat-turn-state";
import { Composer, FooterNote, UpgradeNotice } from "./ChatComposer";
import { Message } from "./ChatTranscript";
import { cn } from "@/components/ui/lib/utils";
import type { AssistantPageContext } from "@/lib/assistant";
import type { Thread } from "./types";
export function ChatSession({
  thread,
  firstPrompt,
  onFinish,
  allowed,
  compact = false,
  page,
  scope,
  quota,
}: {
  thread: Thread;
  firstPrompt: string | null;
  onFinish: () => void;
  allowed: boolean;
  compact?: boolean;
  page?: AssistantPageContext;
  /** Data scope chips for the composer (full page only). */
  scope?: ReactNode;
  /** The plan's allowance, shown under the composer (full page only). */
  quota?: string;
}) {
  const queryClient = useQueryClient();
  const access = useQuery(domain.assistant.access.queryOptions({ input: {} }));
  const version = useRef(thread.version);
  const [syncing, setSyncing] = useState(thread.isRunning);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [stopped, setStopped] = useState(false);
  const [savedRun, setSavedRun] = useState(thread.lastRun);
  const viewport = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const [showJump, setShowJump] = useState(false);
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/assistant",
        prepareSendMessagesRequest: ({ messages, trigger }) => ({
          body: {
            threadId: thread.id,
            version: version.current,
            ...(page ? { page } : {}),
            ...(trigger === "regenerate-message"
              ? { retry: true }
              : {
                  message: {
                    id: messages.at(-1)!.id,
                    text: messages
                      .at(-1)!
                      .parts.filter((p) => p.type === "text")
                      .map((p) => p.text)
                      .join("\n"),
                  },
                }),
          },
        }),
      }),
    [thread.id, page],
  );
  const sync = useCallback(async () => {
    setSyncing(true);
    try {
      const saved = await domainClient.assistant.thread({ id: thread.id });
      version.current = saved.version;
      setSavedRun(saved.lastRun);
      setSyncError(null);
      setSyncing(saved.isRunning);
      void queryClient.invalidateQueries({ queryKey: domain.event.list.key() });
      onFinish();
      return saved;
    } catch {
      setSyncing(false);
      setSyncError(
        "Couldn't refresh this conversation. Reload before sending another message.",
      );
      return null;
    }
  }, [onFinish, thread.id, queryClient]);
  const chat = useChat({
    id: thread.id,
    messages: thread.messages,
    transport,
    onFinish: () => {
      void sync().then((saved) => {
        if (saved && !saved.isRunning) setMessages(saved.messages);
      });
    },
    onError: () => {
      void sync();
    },
  });
  const {
    messages,
    status,
    error,
    sendMessage,
    regenerate,
    stop,
    setMessages,
    clearError,
  } = chat;
  const busy = status === "submitted" || status === "streaming";
  useEffect(() => {
    if (!syncing || busy) return;
    let inFlight = false;
    const timer = window.setInterval(() => {
      if (inFlight) return;
      inFlight = true;
      void sync()
        .then((saved) => {
          if (saved && !saved.isRunning) setMessages(saved.messages);
        })
        .finally(() => {
          inFlight = false;
        });
    }, 1500);
    return () => window.clearInterval(timer);
  }, [syncing, busy, sync, setMessages]);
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
    setSavedRun(null);
    clearError();
    void sendMessage({ text });
  }
  async function retry() {
    const lastQuestion = [...messages]
      .reverse()
      .find((message) => message.role === "user");
    const saved = await sync();
    if (!saved || saved.isRunning) return;
    clearError();
    setStopped(false);
    setSavedRun(null);
    setMessages(saved.messages);
    if (
      lastQuestion &&
      !saved.messages.some((message) => message.id === lastQuestion.id)
    ) {
      void sendMessage({
        text: lastQuestion.parts
          .filter((part) => part.type === "text")
          .map((part) => part.text)
          .join("\n"),
      });
    } else {
      void regenerate();
    }
  }
  const upgradeShown =
    !access.data?.paid &&
    messages.at(-1)?.parts.some((part) => part.type === "data-upgrade");
  const interrupted =
    !busy &&
    !syncing &&
    !upgradeShown &&
    savedRun &&
    ["failed", "stopped", "running"].includes(savedRun.status);
  const canRetry =
    !busy && !syncing && !upgradeShown && messages.length > 0 && !error;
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
          {compact && (
            <div className="text-muted-foreground text-center text-[10px]">
              A private conversation with SwipeStats
            </div>
          )}
          {messages.map((message, index) => (
            <Message
              key={message.id || `message-${index}`}
              message={message}
              compact={compact}
              streaming={busy && message.id === messages.at(-1)?.id}
              onRetry={
                canRetry && index === lastReply ? () => void retry() : undefined
              }
            />
          ))}
          {(pending || working) && (
            <div
              role="status"
              className="text-muted-foreground flex items-center gap-3 text-xs"
            >
              <span className="bg-primary/10 flex size-7 items-center justify-center rounded-full">
                <Loader2 className="text-primary size-3.5 animate-spin" />
              </span>
              {pending
                ? "Looking into your question..."
                : "Connecting the dots..."}
            </div>
          )}
          {syncing && !busy && (
            <p role="status" className="text-muted-foreground text-xs">
              Saving your conversation...
            </p>
          )}
          {stopped && !busy && !interrupted && (
            <p className="text-muted-foreground text-xs">
              Reply stopped. You can retry or ask a new question.
            </p>
          )}
          {(error || syncError || interrupted) && (
            <div
              role="alert"
              className="border-destructive/30 bg-destructive/5 text-destructive rounded-xl border p-4 text-sm"
            >
              <p>
                {syncError ??
                  error?.message ??
                  "This reply was interrupted. Your question and completed actions are saved. You can retry or ask a new question."}
              </p>
              <button
                disabled={syncing}
                onClick={() => void retry()}
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold disabled:opacity-50"
              >
                <RotateCcw className="size-3.5" /> Try again
              </button>
            </div>
          )}
          {!busy &&
            !syncing &&
            !upgradeShown &&
            messages.some((m) => m.role === "assistant") &&
            !error &&
            !interrupted && (
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() =>
                    send(
                      "What is the single most useful thing I should try next?",
                    )
                  }
                  className={cn(
                    "text-muted-foreground bg-card hover:border-primary/40 hover:text-primary rounded-full border transition-colors",
                    compact ? "px-3 py-2 text-[11px]" : "px-3.5 py-2 text-xs",
                  )}
                >
                  What should I try next?{" "}
                  <ArrowRight className="ml-1 inline size-3" />
                </button>
                <button
                  onClick={() =>
                    send(
                      "What are the limitations of this data? What should I avoid concluding?",
                    )
                  }
                  className={cn(
                    "text-muted-foreground bg-card hover:border-primary/40 hover:text-primary rounded-full border transition-colors",
                    compact ? "px-3 py-2 text-[11px]" : "px-3.5 py-2 text-xs",
                  )}
                >
                  What might the data be missing?
                </button>
              </div>
            )}
          <div ref={bottom} />
        </div>
      </div>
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
          className="bg-card absolute right-6 bottom-52 z-10 grid size-9 place-items-center rounded-full border shadow-md"
        >
          <ArrowDown className="size-4" />
        </button>
      )}
      <div
        className={cn(
          "mx-auto w-full shrink-0 px-4 pb-[max(16px,env(safe-area-inset-bottom))]",
          compact
            ? "max-w-[800px] pt-3"
            : "max-w-[776px] pt-4 sm:px-7 sm:pb-[18px]",
        )}
      >
        {upgradeShown ? (
          <p className="text-muted-foreground text-center text-xs">
            Your conversation is saved. Choose a plan above to continue.
          </p>
        ) : !allowed ? (
          <UpgradeNotice />
        ) : (
          <Composer
            compact={compact}
            scope={scope}
            placeholder={scope ? "Ask a follow-up..." : undefined}
            onSend={send}
            busy={busy}
            disabled={syncing || Boolean(syncError)}
            onStop={() => {
              void stop();
              setStopped(true);
            }}
          />
        )}
        <FooterNote quota={quota} />
      </div>
    </>
  );
}
