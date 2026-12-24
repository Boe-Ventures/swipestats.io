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
  GuestNotice,
  UpgradeNotice,
} from "@/app/app/chat/ChatComposer";
import type { Thread } from "@/app/app/chat/types";
import { ConversionModal } from "@/app/app/dashboard/ConversionModal";
import { SwipeStatsMark } from "@/components/ui/SwipeStatsMark";
import { domain, domainClient } from "@/domain/react";
import { assistantPageKey, type AssistantPageContext } from "@/lib/assistant";
import { authClient } from "@/server/better-auth/client";
import type { ChatSeed } from "./InsightsChatShell";

const iconButton =
  "text-muted-foreground hover:bg-muted hover:text-foreground inline-flex size-9 shrink-0 items-center justify-center rounded-lg focus-visible:outline-2 focus-visible:outline-rose-500 disabled:opacity-40";

function starters(page: AssistantPageContext | null) {
  if (page?.kind === "comparison")
    return [
      {
        label: "What should I change first?",
        prompt:
          "Look at this profile and its feedback. What is the one change that would help most, and why?",
      },
      {
        label: "Rewrite my prompts with me",
        prompt:
          "Help me rewrite my prompt answers. Suggest two options for each, in my voice, then ask which to save.",
      },
      {
        label: "Pick my photo order",
        prompt:
          "Which photo should lead, and what order would you use for the rest? Use the roast if there is one.",
      },
    ];
  const app =
    page?.kind === "profile"
      ? page.provider === "TINDER"
        ? "Tinder"
        : "Hinge"
      : null;
  return [
    {
      label: "What stands out in my stats?",
      prompt: `What stands out in my ${app ?? "dating"} stats? Give me the big picture and one useful next step.`,
    },
    {
      label: "Which opening lines should I use again?",
      prompt: `Which of my ${app ?? "Tinder and Hinge"} opening lines should I use again? Evaluate continued conversation, depth and consistency together.`,
    },
    page
      ? {
          label: "Where's my biggest opportunity?",
          prompt: `Looking at my ${app} data, where is my biggest opportunity to improve? Suggest one practical experiment.`,
        }
      : {
          label: "Help me improve my profile",
          prompt:
            "Look at my Profile Compare profiles and tell me the one change that would help most.",
        },
  ];
}

function pageLabel(page: AssistantPageContext | null) {
  if (!page) return { title: "Everything in SwipeStats", note: "Your data" };
  if (page.kind === "comparison")
    return { title: "This comparison", note: "Page context" };
  return {
    title: `Your ${page.provider === "TINDER" ? "Tinder" : "Hinge"} insights`,
    note: "Profile context",
  };
}

export function InsightsChatPanel({
  page,
  seed,
  onClose,
}: {
  page: AssistantPageContext | null;
  seed?: ChatSeed;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const session = authClient.useSession();
  const isGuest = session.data?.user.isAnonymous ?? false;
  // Guests are always refused, so they get the account offer instead.
  const access = useQuery({
    ...domain.assistant.access.queryOptions({ input: {} }),
    enabled: !session.isPending && !isGuest,
  });
  const [accountTab, setAccountTab] = useState<"create" | "signin" | null>(
    null,
  );
  const allowed = access.data?.allowed ?? false;
  const uploads = useQuery({
    ...domain.user.getUploadedProfiles.queryOptions({ input: undefined }),
    enabled: isGuest,
  });
  // Without data the one free reply would only say there is nothing to see.
  const guestHasData =
    Boolean(page) ||
    Boolean(uploads.data?.tinder.length || uploads.data?.hinge.length);
  const canAsk = isGuest ? guestHasData : allowed;
  const converted = useRef(false);
  const [draft, setDraft] = useState<{ id: string; text: string }>();
  const [thread, setThread] = useState<Thread | null>(null);
  const [firstPrompt, setFirstPrompt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const creating = useRef(false);
  const storageKey = `swipestats:chat:${assistantPageKey(page)}`;
  const label = pageLabel(page);
  // A seed arriving with the panel means "start fresh with this draft".
  const usedSeed = useRef(seed?.id);
  const startFresh = useRef(Boolean(seed));
  // A seed marked `send` is asked once access is known, not left as a draft.
  const [pendingSend, setPendingSend] = useState(
    seed?.send ? seed.text : undefined,
  );
  useEffect(() => {
    if (seed && !seed.send) setDraft(seed);
    // Only the first render's seed; later seeds are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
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
        const id = startFresh.current
          ? null
          : sessionStorage.getItem(storageKey);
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
  useEffect(() => {
    if (!seed || usedSeed.current === seed.id) return;
    usedSeed.current = seed.id;
    setThread(null);
    setFirstPrompt(null);
    setError(null);
    remember();
    if (seed.send) {
      setDraft(undefined);
      setPendingSend(seed.text);
    } else setDraft(seed);
    // remember only touches browser storage for this page's key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed]);
  useEffect(() => {
    if (!pendingSend || !allowed) return;
    setPendingSend(undefined);
    void start(pendingSend);
    // start reads the latest state; it only needs to run once per question.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingSend, allowed]);
  useEffect(() => {
    // A guest's question waits for the account, then is asked as usual.
    if (pendingSend && isGuest && guestHasData) setAccountTab("create");
  }, [pendingSend, isGuest, guestHasData]);
  const fullChat = new URLSearchParams(
    page?.kind === "profile"
      ? { provider: page.provider, profileId: page.profileId }
      : {},
  );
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
          {!isGuest && (
            <Link
              className={iconButton}
              href={`/app/chat?${fullChat}`}
              aria-label="Expand to full chat"
              title="Expand to full chat"
            >
              <ArrowUpRight className="size-4" />
            </Link>
          )}
          <Dialog.Close className={iconButton} aria-label="Close chat">
            <X className="size-4" />
          </Dialog.Close>
        </div>
      </header>
      <div className="bg-muted/25 flex shrink-0 items-center justify-between gap-2 border-b px-5 py-3 text-[11px]">
        <span className="flex items-center gap-2">
          <BarChart3 className="size-3.5 text-rose-500" />
          {label.title}
        </span>
        <span className="text-muted-foreground flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-emerald-500" />
          {label.note}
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
            page={page ?? undefined}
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
                {page?.kind === "comparison"
                  ? "Talk through your photos, bio and prompts, then save the changes you like."
                  : "Explore your data and profiles, find what’s working, and choose your next step."}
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
                {starters(page).map(({ label, prompt }) => (
                  <button
                    key={label}
                    disabled={!canAsk}
                    onClick={() => {
                      if (isGuest) setPendingSend(prompt);
                      else void start(prompt);
                    }}
                    className="hover:bg-muted/40 flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-xs leading-5 transition-colors hover:border-rose-200 disabled:opacity-50"
                  >
                    {label}
                    <ArrowRight className="size-3.5 shrink-0 text-rose-500" />
                  </button>
                ))}
              </div>
              {!isGuest && (
                <Link
                  href="/app/chat"
                  className="text-muted-foreground mt-6 inline-flex items-center gap-2 text-[11px] hover:text-rose-600"
                >
                  <MessageCircle className="size-3.5" />
                  View all conversations
                  <ArrowUpRight className="size-3" />
                </Link>
              )}
            </div>
            <div className="shrink-0 px-4 pt-2 pb-[max(16px,env(safe-area-inset-bottom))]">
              {isGuest ? (
                uploads.isPending && !page ? null : (
                  <GuestNotice
                    hasData={guestHasData}
                    onChoose={setAccountTab}
                    onUpload={onClose}
                  />
                )
              ) : access.isError ? (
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
      {accountTab && (
        <ConversionModal
          key={accountTab}
          open
          initialTab={accountTab}
          title={
            accountTab === "create"
              ? "Ask your first question"
              : "Sign in to ask"
          }
          // Stay on this page: the chat opens up once the session changes.
          onConverted={() => {
            converted.current = true;
            refresh();
          }}
          onOpenChange={(open) => {
            if (open) return;
            setAccountTab(null);
            if (!converted.current) setPendingSend(undefined);
          }}
        />
      )}
    </>
  );
}
