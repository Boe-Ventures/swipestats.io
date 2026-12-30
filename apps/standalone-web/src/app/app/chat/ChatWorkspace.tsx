"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  History,
  Loader2,
  MoreHorizontal,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  DialogRoot,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { domain, domainClient, type RouterOutputs } from "@/domain/react";
import { cn } from "@/components/ui/lib/utils";
import { useSubscription } from "@/hooks/useSubscription";
import { Welcome } from "./ChatWelcome";
import { ChatSession } from "./ChatSession";
import { DataScope } from "./ChatContext";
import {
  assistantProfileContextSchema,
  type AssistantProfileContext,
} from "@/lib/assistant";
import type { Thread } from "./types";

type ThreadSummary = RouterOutputs["assistant"]["threads"][number];

const iconButton =
  "text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-ring inline-flex size-9 shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-40";

const startOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
const DAY = 86_400_000;

/** Today, this week (the six days before), and everything older. */
function groupByRecency(threads: ThreadSummary[]) {
  const today = startOfDay(new Date());
  const groups = [
    { label: "Today", threads: [] as ThreadSummary[] },
    { label: "This week", threads: [] as ThreadSummary[] },
    { label: "Earlier", threads: [] as ThreadSummary[] },
  ];
  for (const thread of threads) {
    const day = startOfDay(new Date(thread.updatedAt));
    groups[day >= today ? 0 : day > today - 7 * DAY ? 1 : 2]!.threads.push(
      thread,
    );
  }
  return groups.filter((group) => group.threads.length);
}

function relativeDay(value: Date | string) {
  const date = new Date(value);
  const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / DAY);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() === new Date().getFullYear()
      ? {}
      : { year: "numeric" }),
  });
}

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
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const threads = useQuery(domain.assistant.threads.queryOptions());
  const [backFromCheckout, setBackFromCheckout] = useState(false);
  const access = useQuery({
    ...domain.assistant.access.queryOptions({ input: {} }),
    // The payment reaches the account moments after the buyer does.
    refetchInterval: ({ state }) =>
      backFromCheckout && !state.data?.paid && state.dataUpdateCount < 60
        ? 2000
        : false,
  });
  const activating = backFromCheckout && !access.data?.paid;
  const { refetch: refetchPlan } = useSubscription();
  useEffect(() => {
    if (backFromCheckout && access.data?.paid) void refetchPlan();
  }, [backFromCheckout, access.data?.paid, refetchPlan]);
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
  const page = useMemo(
    () =>
      profileContext
        ? { kind: "profile" as const, ...profileContext }
        : undefined,
    [profileContext],
  );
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
    setBackFromCheckout(params.get("upgraded") === "true");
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
      setActive(thread);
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

  const query = search.trim().toLowerCase();
  const groups = groupByRecency(
    (threads.data ?? []).filter(
      (thread) => !query || thread.title.toLowerCase().includes(query),
    ),
  );
  const activeSummary = threads.data?.find((t) => t.id === active?.id);
  const scope = (
    <DataScope
      profiles={profiles.data ?? []}
      loading={access.isPending || (profiles.isPending && allowed)}
      activeProfileId={profileContext?.profileId}
    />
  );

  const history = (
    <div className="flex min-h-0 flex-1 flex-col px-3 py-5">
      <div className="flex items-center gap-2">
        <Button variant="outline" className="flex-1" onClick={newChat}>
          <Plus /> New chat
        </Button>
        <button
          aria-label="Close history"
          className={cn(iconButton, "lg:hidden")}
          onClick={() => setHistoryOpen(false)}
        >
          <X className="size-4" />
        </button>
      </div>
      <div className="relative mt-3">
        <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
        <Input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search chats"
          aria-label="Search chats"
          className="bg-card h-8 pl-8 md:text-[13px]"
        />
      </div>
      <div className="-mx-1 mt-1 min-h-0 flex-1 overflow-y-auto px-1 pb-4">
        {threads.isPending && (
          <div className="space-y-3 px-2.5 pt-5">
            <div className="bg-muted h-4 animate-pulse rounded" />
            <div className="bg-muted h-4 w-3/4 animate-pulse rounded" />
          </div>
        )}
        {threads.isError && (
          <button
            className="text-destructive px-2.5 pt-5 text-xs"
            onClick={() => void threads.refetch()}
          >
            Could not load history. Try again.
          </button>
        )}
        {threads.data?.length === 0 && (
          <p className="text-muted-foreground px-2.5 pt-5 text-xs leading-5">
            Your conversations will live here. Pick a question to get started.
          </p>
        )}
        {Boolean(threads.data?.length) && !groups.length && (
          <p className="text-muted-foreground px-2.5 pt-5 text-xs leading-5">
            No conversations match “{search.trim()}”.
          </p>
        )}
        {groups.map((group) => (
          <div key={group.label}>
            <p className="ss-label mx-2.5 mt-[18px] mb-1.5 text-[11px]">
              {group.label}
            </p>
            {group.threads.map((thread) => (
              <div
                key={thread.id}
                className={cn(
                  "group relative flex h-8 items-center rounded-lg border",
                  active?.id === thread.id
                    ? "bg-card font-medium"
                    : "text-foreground/80 hover:bg-muted/70 border-transparent",
                )}
              >
                <button
                  className="h-full min-w-0 flex-1 truncate pr-1 pl-2.5 text-left text-[13.5px]"
                  onClick={() => void openThread(thread.id)}
                  aria-current={active?.id === thread.id ? "page" : undefined}
                >
                  {thread.title}
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    aria-label={`Options for ${thread.title}`}
                    className={cn(
                      iconButton,
                      "mr-0.5 size-7 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100 lg:data-popup-open:opacity-100",
                    )}
                  >
                    <MoreHorizontal className="size-4" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => setDeleteId(thread.id)}
                    >
                      <Trash2 /> Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
  return (
    <div className="bg-muted/30 text-foreground flex h-full overflow-hidden">
      <aside className="hidden w-[268px] shrink-0 flex-col border-r lg:flex">
        {history}
      </aside>
      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent
          side="left"
          showCloseButton={false}
          className="w-[min(310px,85vw)] gap-0"
        >
          <SheetTitle className="sr-only">Conversation history</SheetTitle>
          {history}
        </SheetContent>
      </Sheet>
      <section className="relative flex min-w-0 flex-1 flex-col">
        <header
          className={cn(
            "bg-background flex h-[60px] shrink-0 items-center gap-2.5 border-b px-4 sm:px-7",
            // The history column already names the page and starts a new chat.
            !active && "lg:hidden",
          )}
        >
          <button
            onClick={() => setHistoryOpen(true)}
            aria-label="Open conversation history"
            className={cn(iconButton, "-ml-2 lg:hidden")}
          >
            <History className="size-4" />
          </button>
          {active ? (
            <>
              <h1 className="truncate text-[15px] font-semibold">
                {activeSummary?.title ?? active.title}
              </h1>
              <span className="ss-mono text-muted-foreground shrink-0 text-xs">
                {relativeDay(activeSummary?.updatedAt ?? active.updatedAt)}
              </span>
              <div className="-mr-2 ml-auto flex">
                <button
                  onClick={newChat}
                  aria-label="New chat"
                  className={cn(iconButton, "lg:hidden")}
                >
                  <Plus className="size-4" />
                </button>
                <button
                  onClick={() => setDeleteId(active.id)}
                  aria-label="Delete chat"
                  className={iconButton}
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </>
          ) : (
            <span className="text-[15px] font-semibold">Ask SwipeStats</span>
          )}
        </header>
        {error && (
          <div
            role="alert"
            className="border-destructive/30 bg-destructive/5 text-destructive mx-auto mt-3 w-[calc(100%-2.5rem)] max-w-[720px] rounded-xl border p-3 text-sm"
          >
            {error}
            <button className="ml-3 underline" onClick={() => setError(null)}>
              Dismiss
            </button>
          </div>
        )}
        <div className="relative flex min-h-0 flex-1 flex-col">
          {loading ? (
            <div
              role="status"
              className="text-muted-foreground grid flex-1 place-content-center gap-3 text-center text-sm"
            >
              <Loader2 className="text-primary mx-auto size-6 animate-spin" />{" "}
              Opening your conversation...
            </div>
          ) : active ? (
            <ChatSession
              key={active.id}
              thread={active}
              firstPrompt={firstPrompt}
              onFinish={refresh}
              allowed={allowed}
              page={page}
              scope={scope}
              activating={activating}
            />
          ) : (
            <Welcome
              allowed={allowed}
              billingLoading={access.isPending}
              freeReplyAvailable={
                !access.data?.paid && access.data?.freeReplyAvailable
              }
              usage={access.data?.usage}
              onSend={(text) => void start(text)}
              scope={scope}
              page={page}
            />
          )}
        </div>
      </section>
      <DialogRoot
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
            <Button variant="outline" onClick={() => setDeleteId(null)}>
              Keep it
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (deleteId) void remove(deleteId);
              }}
            >
              Delete chat
            </Button>
          </div>
        </DialogContent>
      </DialogRoot>
    </div>
  );
}
