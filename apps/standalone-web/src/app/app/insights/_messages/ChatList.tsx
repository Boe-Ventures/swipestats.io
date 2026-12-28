"use client";

import { useMemo, useState } from "react";
import { format } from "date-fns";

import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { cn } from "@/components/ui/lib/utils";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  activeDays,
  hasMet,
  lastMessageAt,
  maybeMet,
  type Chat,
} from "@/lib/message-stats";

import { chatTitle } from "./ChatView";
import type { MessagesApp } from "./MessagesPage";

const PAGE = 12;
const n = (value: number) => value.toLocaleString("en-US");

const FILTERS = {
  all: { label: "All", test: () => true },
  longer: {
    label: "5+ messages",
    test: (chat: Chat) => chat.sentAt.length >= 5,
  },
  one: {
    label: "1 message",
    test: (chat: Chat) => chat.sentAt.length === 1,
  },
  maybe: { label: "Maybe met", test: maybeMet },
  met: { label: "You met", test: hasMet },
};
type Filter = keyof typeof FILTERS;
const FILTER_KEYS: Filter[] = ["all", "longer", "one", "maybe", "met"];

const SORTS = [
  { value: "most", label: "Most messages" },
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
] as const;
type Sort = (typeof SORTS)[number]["value"];

export function ChatList({
  app,
  chats,
  selectedId,
  onSelect,
}: {
  app: MessagesApp;
  chats: Chat[];
  selectedId: string | undefined;
  onSelect: (chat: Chat) => void;
}) {
  const days = app === "raya";
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>(days ? "newest" : "most");
  const [page, setPage] = useState(0);

  const found = useMemo(() => {
    const newest = (a: Chat, b: Chat) => lastMessageAt(b) - lastMessageAt(a);
    return chats
      .filter(FILTERS[filter].test)
      .sort((a, b) =>
        sort === "newest"
          ? newest(a, b)
          : sort === "oldest"
            ? newest(b, a)
            : b.sentAt.length - a.sentAt.length || newest(a, b),
      );
  }, [chats, filter, sort]);
  const start = page * PAGE;
  const shown = found.slice(start, start + PAGE);

  return (
    <section className="bg-card min-w-0 overflow-hidden rounded-xl border">
      <div className="px-5 pt-5">
        <h2 className="ss-heading">
          {days ? "Your messages by day" : "Your chats"}
        </h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Pick a {days ? "day" : "chat"} to read it.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
        {!days && (
          <div className="flex flex-wrap gap-1.5">
            {FILTER_KEYS.filter(
              (key) =>
                key !== "maybe" || filter === key || chats.some(maybeMet),
            ).map((key) => (
              <Chip
                key={key}
                variant="choice"
                selected={filter === key}
                onClick={() => {
                  setFilter(key);
                  setPage(0);
                }}
              >
                {FILTERS[key].label}
              </Chip>
            ))}
          </div>
        )}
        <Select
          aria-label="Sort"
          size="sm"
          options={SORTS}
          value={sort}
          onValueChange={(value) => {
            setSort(value);
            setPage(0);
          }}
        />
      </div>
      {shown.length === 0 ? (
        <p className="text-muted-foreground px-6 py-12 text-center text-sm">
          {filter === "met"
            ? "Open a chat and say how it went to see it here."
            : "No chats like this."}
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">{days ? "Day" : "Chat"}</TableHead>
              {!days && <TableHead>Last message</TableHead>}
              {!days && (
                <TableHead className="text-right max-sm:hidden">Days</TableHead>
              )}
              <TableHead className="pr-5 text-right">You sent</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((chat) => (
              <TableRow
                key={chat.id}
                onClick={() => onSelect(chat)}
                className={cn(
                  "cursor-pointer",
                  chat.id === selectedId && "bg-brand-50 hover:bg-brand-50",
                )}
              >
                <TableCell className="py-3 pl-5">
                  <button
                    type="button"
                    className="focus-visible:ring-ring/50 rounded font-semibold outline-none focus-visible:ring-[3px]"
                    aria-current={chat.id === selectedId || undefined}
                  >
                    {days ? chatTitle(app, chat) : `#${chat.number}`}
                  </button>
                  {hasMet(chat) && (
                    <span className="rounded-chip ml-2 bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                      {chat.outcome === "MET" ? "Met" : "Dated"}
                    </span>
                  )}
                </TableCell>
                {!days && (
                  <TableCell className="text-muted-foreground">
                    {format(lastMessageAt(chat) * 1000, "MMM yyyy")}
                  </TableCell>
                )}
                {!days && (
                  <TableCell className="ss-mono text-right max-sm:hidden">
                    {n(activeDays(chat))}
                  </TableCell>
                )}
                <TableCell className="ss-mono pr-5 text-right">
                  {n(chat.sentAt.length)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {found.length > PAGE && (
        <div className="flex items-center justify-between gap-3 border-t p-4">
          <p className="text-muted-foreground text-sm">
            {n(start + 1)} to {n(start + shown.length)} of {n(found.length)}
          </p>
          <div className="flex gap-2">
            {page > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage(page - 1)}
              >
                Back
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              disabled={start + PAGE >= found.length}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
