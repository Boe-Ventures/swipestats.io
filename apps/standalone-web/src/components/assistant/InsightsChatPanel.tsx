"use client";

import { Dialog } from "@base-ui/react/dialog";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Loader2, Plus, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChatStart } from "@/app/app/chat/ChatStart";
import { ChatSession } from "@/app/app/chat/ChatSession";
import {
  Composer,
  FooterNote,
  GuestNotice,
  UpgradeNotice,
} from "@/app/app/chat/ChatComposer";
import type { Thread } from "@/app/app/chat/types";
import { ConversionModal } from "@/app/app/dashboard/ConversionModal";
import { cn } from "@/components/ui/lib/utils";
import { domain, domainClient } from "@/domain/react";
import { assistantPageKey, type AssistantPageContext } from "@/lib/assistant";
import { authClient } from "@/server/better-auth/client";
import type { ChatSeed } from "./InsightsChatShell";

const iconButton =
  "text-muted-foreground hover:bg-muted hover:text-foreground inline-flex size-9 shrink-0 items-center justify-center rounded-lg focus-visible:outline-ring focus-visible:outline-2 disabled:opacity-40";

/** What the chat can already see, when it is opened on a specific page. */
function pageLabel(page: AssistantPageContext) {
  if (page.kind === "comparison") return "This comparison";
  return `Your ${page.provider === "TINDER" ? "Tinder" : "Hinge"} insights`;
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
      <header className="flex h-[60px] shrink-0 items-center justify-between gap-2 border-b pr-3 pl-5">
        <div className="min-w-0">
          <Dialog.Title className="text-[15px] leading-5 font-semibold">
            Ask SwipeStats
          </Dialog.Title>
          <Dialog.Description
            className={cn("ss-label truncate text-[11px]", !page && "sr-only")}
          >
            {page ? pageLabel(page) : "Questions about your dating data"}
          </Dialog.Description>
        </div>
        <div className="flex items-center">
          <button
            className={iconButton}
            aria-label="New chat"
            title="New chat"
            onClick={newChat}
            disabled={loading}
          >
            <Plus className="size-4" />
          </button>
          {!isGuest && (
            <Link
              className={iconButton}
              href={`/app/chat?${fullChat}`}
              aria-label="Open full chat"
              title="Open full chat"
            >
              <ArrowUpRight className="size-4" />
            </Link>
          )}
          <Dialog.Close className={iconButton} aria-label="Close chat">
            <X className="size-4" />
          </Dialog.Close>
        </div>
      </header>
      {error && (
        <p
          role="alert"
          className="border-destructive/30 bg-destructive/5 text-destructive m-4 rounded-xl border p-3 text-sm"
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
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6">
              <ChatStart
                as="h2"
                page={page}
                allowed={allowed}
                disabled={!canAsk || access.data?.usage?.percentLeft === 0}
                onAsk={(prompt) => {
                  if (isGuest) setPendingSend(prompt);
                  else void start(prompt);
                }}
                onDraft={(text) => setDraft({ id: crypto.randomUUID(), text })}
              />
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
                  className="ss-link text-sm"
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
                  disabled={
                    access.isPending || access.data?.usage?.percentLeft === 0
                  }
                  draft={draft}
                />
              )}
              <FooterNote
                usage={access.data?.usage}
                freeReply={
                  !access.data?.paid && access.data?.freeReplyAvailable
                }
              />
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
