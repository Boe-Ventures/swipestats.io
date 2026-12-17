"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  BarChart3,
  ChevronDown,
  History,
  Loader2,
  MessageCircle,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { domain, domainClient } from "@/domain/react";
import { cn } from "@/components/ui/lib/utils";
import { Welcome } from "./ChatWelcome";
import { ChatSession } from "./ChatSession";
import { ContextPanel } from "./ChatContext";
import {
  assistantProfileContextSchema,
  type AssistantProfileContext,
} from "@/lib/assistant";
import type { Thread } from "./types";
const iconButton =
  "inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500 disabled:opacity-40";

export function ChatWorkspace() {
  const queryClient = useQueryClient();
  const [profileContext, setProfileContext] = useState<
    AssistantProfileContext | undefined
  >();
  const [active, setActive] = useState<Thread | null>(null);
  const [firstPrompt, setFirstPrompt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(true);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const threads = useQuery(domain.assistant.threads.queryOptions());
  const billing = useQuery(domain.billing.getStatus.queryOptions());
  const access = useQuery(domain.assistant.access.queryOptions({ input: {} }));
  const allowed = access.data?.allowed ?? false;
  const profiles = useQuery({
    ...domain.assistant.profiles.queryOptions({ input: {} }),
    enabled: allowed,
  });
  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: domain.assistant.access.key(),
    });
    void queryClient.invalidateQueries({
      queryKey: domain.assistant.threads.key(),
    });
  }, [queryClient]);
  const url = (id?: string, profile?: AssistantProfileContext) => {
    const params = new URLSearchParams();
    if (id) params.set("chat", id);
    if (profile) {
      params.set("provider", profile.provider);
      params.set("profileId", profile.profileId);
    }
    window.history.replaceState(
      null,
      "",
      `/app/chat${params.size ? `?${params}` : ""}`,
    );
  };
  const openThread = useCallback(
    async (id: string, profile?: AssistantProfileContext) => {
      setProfileContext(profile);
      setLoading(true);
      setError(null);
      setHistoryOpen(false);
      setFirstPrompt(null);
      try {
        const next = await domainClient.assistant.thread({ id });
        setActive(next);
        url(id, profile);
      } catch (e) {
        setError(
          e instanceof Error ? e.message : "Couldn't load this conversation.",
        );
      } finally {
        setLoading(false);
      }
    },
    [],
  );
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("chat");
    const parsed = assistantProfileContextSchema.safeParse({
      provider: params.get("provider"),
      profileId: params.get("profileId"),
    });
    const profile = parsed.success ? parsed.data : undefined;
    setProfileContext(profile);
    if (id && /^[0-9a-f-]{36}$/i.test(id)) void openThread(id, profile);
  }, [openThread]);
  async function start(prompt: string) {
    if (loading || !allowed) return;
    setLoading(true);
    setError(null);
    try {
      const thread = await domainClient.assistant.create({
        id: crypto.randomUUID(),
      });
      setFirstPrompt(prompt);
      setActive({ ...thread, isRunning: false });
      url(thread.id, profileContext);
      refresh();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Couldn't create a conversation.",
      );
    } finally {
      setLoading(false);
    }
  }
  function newChat() {
    setProfileContext(undefined);
    setActive(null);
    setFirstPrompt(null);
    setError(null);
    setHistoryOpen(false);
    url();
  }
  async function remove(id: string) {
    try {
      await domainClient.assistant.delete({ id });
      if (active?.id === id) newChat();
      setDeleteId(null);
      refresh();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Couldn't delete the conversation.",
      );
    }
  }
  const history = (
    <>
      <div className="flex items-center justify-between px-5 pt-6 pb-4">
        <span className="text-muted-foreground text-[11px] font-semibold tracking-[0.16em] uppercase">
          Your space
        </span>
        <button
          aria-label="Close history"
          className={cn(iconButton, "lg:hidden")}
          onClick={() => setHistoryOpen(false)}
        >
          <X className="size-4" />
        </button>
      </div>
      <button
        onClick={newChat}
        className="mx-3 mb-7 flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300"
      >
        <Plus className="size-4" /> New conversation
      </button>
      <div className="text-muted-foreground mb-3 flex items-center gap-2 px-5 text-[11px] font-medium tracking-wider uppercase">
        <History className="size-3.5" /> Recent conversations
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2">
        {threads.isPending && (
          <div className="space-y-3 px-3 py-2">
            <div className="bg-muted h-4 animate-pulse rounded" />
            <div className="bg-muted h-4 w-3/4 animate-pulse rounded" />
          </div>
        )}
        {threads.isError && (
          <button
            className="px-3 py-2 text-xs text-rose-600"
            onClick={() => void threads.refetch()}
          >
            Could not load history. Try again.
          </button>
        )}
        {threads.data?.length === 0 && (
          <p className="text-muted-foreground px-3 text-xs leading-5">
            Your conversations will live here. Pick a question to get started.
          </p>
        )}
        {threads.data?.map((thread) => (
          <div
            key={thread.id}
            className={cn(
              "group mb-1 flex items-center rounded-lg",
              active?.id === thread.id ? "bg-muted" : "hover:bg-muted/60",
            )}
          >
            <button
              className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-3 text-left text-xs"
              onClick={() => void openThread(thread.id)}
            >
              <MessageCircle className="text-muted-foreground size-3.5 shrink-0" />
              <span className="truncate">{thread.title}</span>
            </button>
            <button
              aria-label={`Delete ${thread.title}`}
              onClick={() => setDeleteId(thread.id)}
              className={cn(
                iconButton,
                "mr-1 size-7 opacity-60 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100",
              )}
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        ))}
      </div>
      <div className="bg-background m-3 rounded-xl border p-3.5">
        <div className="mb-1.5 flex items-center gap-2 text-xs font-medium">
          <ShieldCheck className="size-4 text-rose-500" /> A space for your data
        </div>
        <p className="text-muted-foreground text-[11px] leading-5">
          Chats are private to your account. You decide what to explore and what
          to delete.
        </p>
      </div>
      <Link
        href="/app/dashboard"
        className="text-muted-foreground hover:text-foreground flex items-center gap-2 border-t px-5 py-4 text-xs"
      >
        <BarChart3 className="size-4" /> Back to your dashboard{" "}
        <ArrowRight className="ml-auto size-3.5" />
      </Link>
    </>
  );
  return (
    <div className="bg-background text-foreground flex h-full overflow-hidden">
      <aside className="bg-muted/20 hidden w-[232px] shrink-0 flex-col border-r lg:flex">
        {history}
      </aside>
      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent side="left" className="w-[min(310px,85vw)] gap-0">
          <SheetTitle className="sr-only">Conversation history</SheetTitle>
          {history}
        </SheetContent>
      </Sheet>
      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b px-4 sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setHistoryOpen(true)}
              aria-label="Open conversation history"
              className={cn(iconButton, "lg:hidden")}
            >
              <History className="size-4" />
            </button>
            <span className="flex size-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-950/40">
              <Sparkles className="size-4" />
            </span>
            <div className="min-w-0">
              <h1 className="text-sm font-semibold">Ask SwipeStats</h1>
              <p className="text-muted-foreground truncate text-[11px]">
                {profileContext
                  ? `Your ${profileContext.provider === "TINDER" ? "Tinder" : "Hinge"} insights`
                  : "Your data. A fresh perspective."}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              className={cn(iconButton, "lg:hidden")}
              onClick={newChat}
              aria-label="New conversation"
            >
              <Plus className="size-4" />
            </button>
            <button
              onClick={() => setContextOpen(!contextOpen)}
              aria-label={
                contextOpen ? "Hide data context" : "Show data context"
              }
              aria-expanded={contextOpen}
              className="text-muted-foreground hover:bg-muted hidden items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] transition-colors xl:flex"
            >
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  profiles.data?.length ? "bg-emerald-500" : "bg-amber-500",
                )}
              />{" "}
              Your data <ChevronDown className="size-3" />
            </button>
          </div>
        </header>
        {error && (
          <div
            role="alert"
            className="mx-5 mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
          >
            {error}
            <button className="ml-3 underline" onClick={() => setError(null)}>
              Dismiss
            </button>
          </div>
        )}
        <div className="flex min-h-0 flex-1">
          <div className="relative flex min-w-0 flex-1 flex-col">
            {loading ? (
              <div
                role="status"
                className="text-muted-foreground grid flex-1 place-content-center gap-3 text-center text-sm"
              >
                <Loader2 className="mx-auto size-6 animate-spin text-rose-500" />{" "}
                Opening your conversation...
              </div>
            ) : active ? (
              <ChatSession
                key={active.id}
                thread={active}
                firstPrompt={firstPrompt}
                onFinish={refresh}
                allowed={allowed}
                profileContext={profileContext}
              />
            ) : (
              <Welcome
                profiles={profiles.data ?? []}
                allowed={allowed}
                billingLoading={access.isPending}
                freeReplyAvailable={
                  !access.data?.paid && access.data?.freeReplyAvailable
                }
                profilesLoading={
                  billing.isPending || (profiles.isPending && allowed)
                }
                onSend={(text) => void start(text)}
              />
            )}
          </div>
          {contextOpen && (
            <ContextPanel
              profiles={profiles.data ?? []}
              loading={billing.isPending || (profiles.isPending && allowed)}
              error={profiles.isError}
              tier={billing.data?.tier}
            />
          )}
        </div>
      </section>
      <Dialog
        open={Boolean(deleteId)}
        onOpenChange={(open) => {
          if (!open) setDeleteId(null);
        }}
      >
        <DialogContent>
          <DialogTitle>Delete this conversation?</DialogTitle>
          <DialogDescription>
            This removes the conversation from your account. Your uploaded
            dating data stays in place.
          </DialogDescription>
          <div className="mt-4 flex justify-end gap-2">
            <button
              className="rounded-lg border px-4 py-2 text-sm"
              onClick={() => setDeleteId(null)}
            >
              Keep it
            </button>
            <button
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm text-white"
              onClick={() => {
                if (deleteId) void remove(deleteId);
              }}
            >
              Delete chat
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
