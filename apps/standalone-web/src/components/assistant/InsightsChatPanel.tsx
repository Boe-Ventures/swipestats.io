"use client";

import { Dialog } from "@base-ui/react/dialog";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Loader2,
  MessageCircle,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { TimelineStarter } from "@/app/app/chat/TimelineStarter";
import { ChatSession } from "@/app/app/chat/ChatSession";
import {
  Composer,
  FooterNote,
  UpgradeNotice,
} from "@/app/app/chat/ChatComposer";
import type { Thread } from "@/app/app/chat/types";
import { SwipeStatsMark } from "@/components/ui/SwipeStatsMark";
import { domain, domainClient } from "@/domain/react";
import type { AssistantProfileContext } from "@/lib/assistant";

const iconButton =
  "text-muted-foreground hover:bg-muted hover:text-foreground inline-flex size-9 shrink-0 items-center justify-center rounded-lg focus-visible:outline-2 focus-visible:outline-rose-500 disabled:opacity-40";

export function InsightsChatPanel({
  profile,
}: {
  profile: AssistantProfileContext;
}) {
  const queryClient = useQueryClient();
  const access = useQuery(domain.assistant.access.queryOptions({ input: {} }));
  const allowed = access.data?.allowed ?? false;
  const [draft, setDraft] = useState<{ id: string; text: string }>();
  const [thread, setThread] = useState<Thread | null>(null);
  const [firstPrompt, setFirstPrompt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const creating = useRef(false);
  const storageKey = `swipestats:insights-chat:${profile.provider}:${profile.profileId}`;
  const providerName = profile.provider === "TINDER" ? "Tinder" : "Hinge";
  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: domain.assistant.access.key(),
    });
    void queryClient.invalidateQueries({
      queryKey: domain.assistant.threads.key(),
    });
  }, [queryClient]);
  function remember(id?: string) {
    try {
      if (id) sessionStorage.setItem(storageKey, id);
      else sessionStorage.removeItem(storageKey);
    } catch {
      /* Chat still works when browser storage is disabled. */
    }
  }
  useEffect(() => {
    let cancelled = false;
    async function restore() {
      try {
        const id = sessionStorage.getItem(storageKey);
        if (id) {
          const saved = await domainClient.assistant.thread({ id });
          if (!cancelled) setThread(saved);
        }
      } catch {
        // Deleted or inaccessible threads are never restored from browser storage.
        try {
          sessionStorage.removeItem(storageKey);
        } catch {
          /* Storage is optional. */
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void restore();
    return () => {
      cancelled = true;
    };
  }, [storageKey]);
  async function start(text: string) {
    if (!allowed || creating.current) return;
    creating.current = true;
    setLoading(true);
    setError(null);
    try {
      const created = await domainClient.assistant.create({
        id: crypto.randomUUID(),
      });
      setFirstPrompt(text);
      setThread({ ...created, isRunning: false });
      remember(created.id);
      refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Couldn't start your conversation. Please try again.",
      );
    } finally {
      creating.current = false;
      setLoading(false);
    }
  }
  function newChat() {
    setDraft(undefined);
    setThread(null);
    setFirstPrompt(null);
    setError(null);
    remember();
  }
  const fullChat = new URLSearchParams({
    provider: profile.provider,
    profileId: profile.profileId,
  });
  if (thread) fullChat.set("chat", thread.id);
  return (
    <>
      <header className="flex shrink-0 items-center justify-between gap-2 border-b p-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <SwipeStatsMark tile className="size-8 rounded-lg" />
          <div>
            <Dialog.Title className="text-sm font-semibold">
              Ask SwipeStats
            </Dialog.Title>
            <Dialog.Description className="text-muted-foreground text-[11px]">
              A little clarity, right here.
            </Dialog.Description>
          </div>
        </div>
        <div className="flex items-center">
          <button
            className={iconButton}
            aria-label="New sidebar conversation"
            title="New conversation"
            onClick={newChat}
            disabled={loading}
          >
            <Plus className="size-4" />
          </button>
          <Link
            className={iconButton}
            href={`/app/chat?${fullChat}`}
            aria-label="Expand to full chat"
            title="Expand to full chat"
          >
            <ArrowUpRight className="size-4" />
          </Link>
          <Dialog.Close className={iconButton} aria-label="Close chat">
            <X className="size-4" />
          </Dialog.Close>
        </div>
      </header>
      <div className="bg-muted/25 flex shrink-0 items-center justify-between gap-2 border-b px-5 py-3 text-[11px]">
        <span className="flex items-center gap-2">
          <BarChart3 className="size-3.5 text-rose-500" />
          Your {providerName} insights
        </span>
        <span className="text-muted-foreground flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-emerald-500" />
          Profile context
        </span>
      </div>
      {error && (
        <p
          role="alert"
          className="m-4 rounded-lg bg-rose-50 p-3 text-xs text-rose-800"
        >
          {error}
        </p>
      )}
      <div className="relative flex min-h-0 flex-1 flex-col">
        {loading ? (
          <div
            role="status"
            className="text-muted-foreground flex flex-1 items-center justify-center gap-2 text-sm"
          >
            <Loader2 className="size-4 animate-spin" />
            Opening your conversation...
          </div>
        ) : thread ? (
          <ChatSession
            key={thread.id}
            thread={thread}
            firstPrompt={firstPrompt}
            onFinish={refresh}
            allowed={allowed}
            compact
            profileContext={profile}
          />
        ) : (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-8 pb-5">
              <span className="mb-4 inline-flex size-10 items-center justify-center rounded-2xl bg-rose-50 text-rose-500 dark:bg-rose-950/40">
                <Sparkles className="size-5" />
              </span>
              <h2 className="text-2xl leading-tight font-medium tracking-tight">
                Let’s make sense
                <br />
                of your swipes.
              </h2>
              <p className="text-muted-foreground mt-3 text-sm leading-6">
                Explore your {providerName} data, find what’s working, and
                choose your next step.
              </p>
              <div className="mt-6 space-y-2">
                <TimelineStarter
                  enabled={allowed}
                  onChoose={() =>
                    setDraft({
                      id: crypto.randomUUID(),
                      text: "Add an event: ",
                    })
                  }
                />
                {[
                  {
                    label: "What stands out in my stats?",
                    prompt: `What stands out in my ${providerName} stats? Give me the big picture and one useful next step.`,
                  },
                  {
                    label: "Which opening lines should I use again?",
                    prompt: `Which of my ${providerName} opening lines should I use again? Evaluate continued conversation, depth and consistency together.`,
                  },
                  {
                    label: "Where’s my biggest opportunity?",
                    prompt: `Looking at my ${providerName} data, where is my biggest opportunity to improve? Suggest one practical experiment.`,
                  },
                ].map(({ label, prompt }) => (
                  <button
                    key={label}
                    disabled={!allowed || access.isPending}
                    onClick={() => void start(prompt)}
                    className="hover:bg-muted/40 flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-xs leading-5 transition-colors hover:border-rose-200 disabled:opacity-50"
                  >
                    {label}
                    <ArrowRight className="size-3.5 shrink-0 text-rose-500" />
                  </button>
                ))}
              </div>
              <Link
                href="/app/chat"
                className="text-muted-foreground mt-6 inline-flex items-center gap-2 text-[11px] hover:text-rose-600"
              >
                <MessageCircle className="size-3.5" />
                View all conversations
                <ArrowUpRight className="size-3" />
              </Link>
            </div>
            <div className="shrink-0 px-4 pt-2 pb-[max(16px,env(safe-area-inset-bottom))]">
              {access.isError ? (
                <button
                  className="text-sm text-rose-600"
                  onClick={() => void access.refetch()}
                >
                  Couldn’t check your plan. Try again.
                </button>
              ) : !access.isPending && !allowed ? (
                <UpgradeNotice />
              ) : (
                <Composer
                  onSend={(text) => void start(text)}
                  busy={false}
                  disabled={access.isPending}
                  compact
                  draft={draft}
                />
              )}
              {!access.data?.paid && access.data?.freeReplyAvailable && (
                <p className="mt-3 text-center text-[11px] font-medium text-rose-600">
                  Your first AI reply is free. No card needed.
                </p>
              )}
              <FooterNote />
            </div>
          </>
        )}
      </div>
    </>
  );
}
