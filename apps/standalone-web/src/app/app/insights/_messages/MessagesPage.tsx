"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Martini, RotateCcw, Sparkles, type LucideIcon } from "lucide-react";

import { InsightsPageHeader } from "@/app/app/insights/_shared/InsightsPageHeader";
import { TimeHeatmap } from "@/app/app/insights/_shared/TimeHeatmap";
import {
  InsightsChatTrigger,
  useAskSwipeStats,
} from "@/components/assistant/InsightsChatShell";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { useMediaQuery } from "@/components/ui/hooks/use-media-query";
import { cn } from "@/components/ui/lib/utils";
import { Spinner } from "@/components/ui/spinner";
import { useDomain } from "@/domain/react";
import { lastMessageAt, maybeMet, type Chat } from "@/lib/message-stats";

import { ChatLengths, MessagesOverTime, Openers } from "./MessageCharts";
import { ChatList } from "./ChatList";
import { ChatView, chatTitle } from "./ChatView";

const APPS = { tinder: "Tinder", hinge: "Hinge", raya: "Raya" };
export type MessagesApp = keyof typeof APPS;

const n = (value: number) => value.toLocaleString("en-US");
const year = (at: number) => new Date(at * 1000).getFullYear();

/** The owner's messages, the same page for every app. */
export function MessagesPage({
  app,
  profileId,
}: {
  app: MessagesApp;
  profileId: string;
}) {
  const domain = useDomain();
  const query = useQuery(
    domain.match.listChats.queryOptions({
      input: { app, profileId },
      refetchOnWindowFocus: false,
      retry: false,
    }),
  );
  const chats = useMemo(
    () =>
      query.data?.filter(
        ({ sentAt, receivedAt }) => sentAt.length + receivedAt.length > 0,
      ) ?? [],
    [query.data],
  );
  const sentAt = useMemo(() => chats.flatMap((chat) => chat.sentAt), [chats]);

  let period: string | null = null;
  if (sentAt.length > 0) {
    const from = year(sentAt.reduce((a, b) => Math.min(a, b)));
    const to = year(sentAt.reduce((a, b) => Math.max(a, b)));
    period = `${n(sentAt.length)} messages sent ${app === "raya" ? `on ${n(chats.length)} days` : `in ${n(chats.length)} chats`}, ${from === to ? from : `${from} to ${to}`}`;
  }

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <InsightsPageHeader
        app={APPS[app]}
        logo={app}
        period={period}
        actions={<InsightsChatTrigger />}
        tabs={`/app/insights/${app}/${profileId}`}
      />
      {query.isPending ? (
        <div className="flex justify-center py-24">
          <Spinner className="size-6" />
        </div>
      ) : query.isError ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>We couldn&apos;t load these messages</EmptyTitle>
            <EmptyDescription>
              Only the owner of a profile can read its messages.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </EmptyContent>
        </Empty>
      ) : chats.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No messages here yet</EmptyTitle>
            <EmptyDescription>
              Upload your latest {APPS[app]} data to see them.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button nativeButton={false} render={<Link href="/upload" />}>
              Upload {APPS[app]} data
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <Messages app={app} chats={chats} sentAt={sentAt} />
      )}
    </div>
  );
}

function Messages({
  app,
  chats,
  sentAt,
}: {
  app: MessagesApp;
  chats: Chat[];
  sentAt: number[];
}) {
  const assistant = useAskSwipeStats();
  // The chat sits beside the list when there is room, else in a dialog.
  const beside = useMediaQuery("(min-width: 1280px)") && !assistant?.beside;
  const list = useRef<HTMLDivElement>(null);
  const [selectedId, setSelectedId] = useState<string>();
  const [replay, setReplay] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);

  const byLength = useMemo(
    () => [...chats].sort((a, b) => b.sentAt.length - a.sentAt.length),
    [chats],
  );
  const newest = useMemo(
    () => chats.reduce((a, b) => (lastMessageAt(b) > lastMessageAt(a) ? b : a)),
    [chats],
  );
  const longest = byLength[0]!;
  const suggested = byLength.filter(maybeMet);
  const unmarked = suggested[0] ?? byLength.find((chat) => !chat.outcome);
  const openers = chats.filter((chat) => chat.opener).length;
  const selected =
    chats.find((chat) => chat.id === selectedId) ??
    (app === "raya" ? newest : longest);

  function select(chat: Chat, { play = false, scroll = false } = {}) {
    setSelectedId(chat.id);
    setReplay((count) => (play ? count + 1 : 0));
    if (!beside) setDialogOpen(true);
    else if (scroll)
      list.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function ask(text: string) {
    setDialogOpen(false);
    assistant?.ask(text, { send: true });
  }
  const reviewOpeners = () =>
    ask(
      `Review my ${app === "hinge" ? "Hinge" : "Tinder"} openers. Which ones led to longer chats, and what should I try next?`,
    );

  const view = (
    <ChatView
      key={`${selected.id}-${replay}`}
      app={app}
      chat={selected}
      autoPlay={replay > 0}
      onAsk={() =>
        ask(
          `Look at my ${app === "hinge" ? "Hinge" : "Tinder"} chat #${selected.number}. What went well, and what could I have done differently?`,
        )
      }
    />
  );

  return (
    <>
      {app !== "raya" && (
        <>
          <ChatLengths chats={chats} />
          <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
            <Action
              icon={RotateCcw}
              tone="bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
              title="Replay your longest chat"
              note={`Watch all ${n(longest.sentAt.length + longest.receivedAt.length)} messages play out`}
              onClick={() => select(longest, { play: true, scroll: true })}
            />
            {openers > 0 && (
              <Action
                icon={Sparkles}
                tone="bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300"
                title="Get tips on your first messages"
                note={`AI reads all ${n(openers)} of them`}
                onClick={reviewOpeners}
              />
            )}
            {unmarked && (
              <Action
                icon={Martini}
                tone="bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                title="Mark who you met"
                note={
                  suggested.length > 0
                    ? `AI found plans or a contact swap in ${n(suggested.length)} ${suggested.length === 1 ? "chat" : "chats"}. Start with #${unmarked.number}.`
                    : unmarked === longest
                      ? "Start with your longest chat. It fills in your dates."
                      : `Next is chat #${unmarked.number}. It fills in your dates.`
                }
                onClick={() => select(unmarked, { scroll: true })}
              />
            )}
          </div>
        </>
      )}

      <div className="grid gap-5 sm:gap-6 lg:grid-cols-2">
        <MessagesOverTime sentAt={sentAt} />
        <TimeHeatmap title="When you write" verb="write" times={sentAt} />
      </div>

      {app !== "raya" && <Openers chats={chats} onReview={reviewOpeners} />}

      <div
        ref={list}
        className={cn(
          "grid scroll-mt-6 items-start gap-6",
          beside && "grid-cols-[minmax(0,7fr)_minmax(0,5fr)]",
        )}
      >
        <ChatList
          app={app}
          chats={chats}
          selectedId={beside ? selected.id : undefined}
          onSelect={select}
        />
        {beside && (
          <section className="bg-card sticky top-6 rounded-xl border p-6">
            <h2 className="ss-heading">{chatTitle(app, selected)}</h2>
            {view}
          </section>
        )}
      </div>

      {!beside && (
        <Dialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          title={chatTitle(app, selected)}
          size="lg"
        >
          {view}
        </Dialog>
      )}
    </>
  );
}

function Action({
  icon: Icon,
  tone,
  title,
  note,
  onClick,
}: {
  icon: LucideIcon;
  tone: string;
  title: string;
  note: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="bg-card hover:border-muted-foreground/50 focus-visible:ring-ring/50 flex items-center gap-4 rounded-xl border p-4 text-left transition-colors outline-none focus-visible:ring-[3px]"
    >
      <span
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-lg",
          tone,
        )}
      >
        <Icon className="size-4" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="text-muted-foreground block text-sm">{note}</span>
      </span>
    </button>
  );
}
