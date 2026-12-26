"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { differenceInCalendarDays, format } from "date-fns";
import { ArrowRight, Pause, Play } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { cn } from "@/components/ui/lib/utils";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { useDomain, type RouterOutputs } from "@/domain/react";
import { maybeMet, type Chat } from "@/lib/message-stats";

import type { MessagesApp } from "./MessagesPage";

type Message = RouterOutputs["match"]["getMessages"][number];

const n = (value: number) => value.toLocaleString("en-US");
const count = (value: number, one: string) =>
  `${n(value)} ${one}${value === 1 ? "" : "s"}`;

const OUTCOMES = [
  { value: "NEVER_MET", label: "Never met" },
  { value: "MET", label: "We met" },
  { value: "DATED", label: "We dated" },
] as const;

/** Media has no text of its own in the exports. */
const MEDIA: Partial<Record<Message["messageType"], string>> = {
  GIF: "GIF",
  GESTURE: "Reaction",
  VOICE_NOTE: "Voice note",
  ACTIVITY: "Activity",
};

/** In Raya a "chat" is one day, because its file leaves out who you wrote to. */
export function chatTitle(app: MessagesApp, chat: Chat) {
  return app === "raya" && chat.sentAt[0]
    ? format(chat.sentAt[0] * 1000, "MMM d, yyyy")
    : `Chat #${chat.number}`;
}

/** One chat: its days, its messages, a replay, and how it went. */
export function ChatView({
  app,
  chat,
  autoPlay,
  onAsk,
}: {
  app: MessagesApp;
  chat: Chat;
  autoPlay: boolean;
  onAsk: () => void;
}) {
  const domain = useDomain();
  const query = useQuery(
    domain.match.getMessages.queryOptions({
      input: { matchId: chat.id },
      refetchOnWindowFocus: false,
    }),
  );
  const messages = useMemo(() => query.data ?? [], [query.data]);
  const scroller = useRef<HTMLDivElement>(null);
  /** Messages shown so far in the replay; null outside it. */
  const [shown, setShown] = useState<number | null>(autoPlay ? 1 : null);
  const [paused, setPaused] = useState(false);
  const [fast, setFast] = useState(false);

  const days = useMemo(() => byDay(messages), [messages]);
  const replaying = shown !== null && shown < messages.length;
  const playing = replaying && !paused;

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(
      () => setShown((value) => (value ?? 0) + 1),
      fast ? 450 : 900,
    );
    return () => clearTimeout(timer);
  }, [playing, shown, fast]);
  useEffect(() => {
    if (shown !== null)
      scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [shown]);

  if (query.isPending)
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  if (query.isError)
    return (
      <div className="flex flex-col items-start gap-3 py-8 text-sm">
        We couldn&apos;t load this chat.
        <Button
          variant="outline"
          size="sm"
          onClick={() => void query.refetch()}
        >
          Try again
        </Button>
      </div>
    );

  const lastDay = days.at(-1)?.day ?? 1;
  const visible = replaying ? shown : messages.length;
  const today = days.filter((day) => day.start < visible).at(-1);
  const nextDay = days.find((day) => day.start >= visible);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted-foreground text-sm">
        {replaying
          ? `Day ${today?.day ?? 1} of ${lastDay}`
          : [
              count(chat.sentAt.length, "message"),
              chat.receivedAt.length > 0 &&
                `from you, ${n(chat.receivedAt.length)} from them`,
              app !== "raya" && `on ${count(days.length, "day")}`,
            ]
              .filter(Boolean)
              .join(" ")}
      </p>

      {replaying ? (
        <Progress
          value={(visible / messages.length) * 100}
          aria-label="Replay"
        />
      ) : (
        days.length > 2 && (
          <DayBars
            days={days}
            onSelect={(day) => {
              const box = scroller.current;
              const target = box?.querySelector<HTMLElement>(
                `[data-day="${day}"]`,
              );
              if (box && target)
                box.scrollTo({
                  top: target.offsetTop,
                  behavior: "smooth",
                });
            }}
          />
        )
      )}

      <div
        ref={scroller}
        tabIndex={0}
        role="region"
        aria-label="Messages"
        className={cn(
          "bg-muted/30 relative -mx-4 flex flex-col gap-4 overflow-y-auto border-t px-4 py-4 sm:-mx-6 sm:px-6",
          app === "raya"
            ? "-mb-6 max-h-96 rounded-b-xl"
            : "h-80 border-b sm:h-96",
        )}
      >
        {days
          .filter((day) => day.start < visible)
          .map((day) => (
            <section
              key={day.day}
              data-day={day.day}
              className="flex flex-col gap-1.5"
            >
              {app !== "raya" && (
                <h3 className="ss-mono text-muted-foreground py-1 text-center text-xs">
                  Day {day.day}, {format(day.date, "MMM d, yyyy")}
                </h3>
              )}
              {day.messages.slice(0, visible - day.start).map((message) => (
                <Bubble key={message.id} message={message} />
              ))}
            </section>
          ))}
      </div>

      {app !== "raya" &&
        (replaying ? (
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="icon"
              aria-label={paused ? "Play" : "Pause"}
              onClick={() => setPaused(!paused)}
            >
              {paused ? <Play /> : <Pause />}
            </Button>
            <Button
              variant="outline"
              className="flex-1"
              onClick={() =>
                setShown(nextDay ? nextDay.start + 1 : messages.length)
              }
            >
              {nextDay ? "Next day" : "Show the rest"} <ArrowRight />
            </Button>
            <Button
              variant="soft"
              aria-pressed={fast}
              aria-label="Double speed"
              onClick={() => setFast(!fast)}
            >
              2×
            </Button>
          </div>
        ) : (
          <>
            <Outcome chat={chat} />
            <div className="flex flex-wrap gap-2">
              {messages.length > 1 && (
                <Button
                  onClick={() => {
                    setPaused(false);
                    setShown(1);
                  }}
                >
                  <Play /> Replay
                </Button>
              )}
              <Button variant="outline" onClick={onAsk}>
                Ask about this chat
              </Button>
            </div>
          </>
        ))}
    </div>
  );
}

type ChatDay = {
  /** Counted from the first message's day, which is day 1. */
  day: number;
  date: Date;
  /** Position of its first message in the whole chat. */
  start: number;
  messages: Message[];
};

function byDay(messages: Message[]) {
  const days: ChatDay[] = [];
  messages.forEach((message, index) => {
    const first = messages[0]!.sentDate;
    const day = differenceInCalendarDays(message.sentDate, first) + 1;
    const last = days.at(-1);
    if (last?.day === day) last.messages.push(message);
    else
      days.push({
        day,
        date: message.sentDate,
        start: index,
        messages: [message],
      });
  });
  return days;
}

/** Messages a day, with the quiet days between while they fit. */
function DayBars({
  days,
  onSelect,
}: {
  days: ChatDay[];
  onSelect: (day: number) => void;
}) {
  const last = days.at(-1)!.day;
  const busiest = days.reduce((a, b) =>
    b.messages.length > a.messages.length ? b : a,
  );
  const bars =
    last <= 45
      ? Array.from({ length: last }, (_, index) => ({
          day: index + 1,
          size: days.find(({ day }) => day === index + 1)?.messages.length ?? 0,
        }))
      : days.map(({ day, messages }) => ({ day, size: messages.length }));

  return (
    <div className="flex flex-col gap-2">
      <div className="flex h-16 items-end gap-0.5">
        {bars.map(({ day, size }) =>
          size === 0 ? (
            <span key={day} className="bg-border h-0.5 min-w-0 flex-1" />
          ) : (
            <button
              key={day}
              type="button"
              title={`Day ${day}, ${count(size, "message")}`}
              aria-label={`Day ${day}, ${count(size, "message")}`}
              onClick={() => onSelect(day)}
              className="group flex h-full min-w-0 flex-1 items-end outline-none"
            >
              <span
                className="group-focus-visible:ring-ring/50 w-full rounded-t-[3px] bg-rose-600 group-hover:bg-rose-500 group-focus-visible:ring-[3px]"
                style={{
                  height: `${Math.max(6, (size / busiest.messages.length) * 100)}%`,
                }}
              />
            </button>
          ),
        )}
      </div>
      <div className="ss-mono text-muted-foreground flex justify-between text-xs">
        <span>Day 1</span>
        {busiest.messages.length > 1 && (
          <span>
            Most on day {busiest.day}:{" "}
            {count(busiest.messages.length, "message")}
          </span>
        )}
        <span>Day {last}</span>
      </div>
    </div>
  );
}

function Bubble({ message }: { message: Message }) {
  const mine = message.sender !== "match";
  const media = MEDIA[message.messageType];
  return (
    <div className={cn("flex items-end gap-2", mine && "flex-row-reverse")}>
      <div
        className={cn(
          "max-w-[80%] min-w-0 rounded-2xl px-3.5 py-2 text-sm break-words whitespace-pre-wrap",
          mine
            ? "bg-primary text-primary-foreground rounded-br-md"
            : "bg-muted rounded-bl-md",
        )}
      >
        {message.messageType === "GIF" && message.gifUrl ? (
          // Next.js Image would stop a GIF from moving.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={message.gifUrl} alt="GIF" className="max-h-48 rounded-lg" />
        ) : (
          message.content || media
        )}
      </div>
      <time className="ss-mono text-muted-foreground shrink-0 pb-1.5 text-[11px]">
        {format(message.sentDate, "HH:mm")}
      </time>
    </div>
  );
}

function Outcome({ chat }: { chat: Chat }) {
  const domain = useDomain();
  const queryClient = useQueryClient();
  const save = useMutation(
    domain.match.setOutcome.mutationOptions({
      // The funnels count the chats marked as met.
      onSuccess: () =>
        Promise.all(
          [
            domain.match.listChats.key(),
            domain.customData.get.key(),
            domain.hingeProfile.get.key(),
          ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
        ),
      onError: () => toast.error("That didn't save. Try again."),
    }),
  );
  const current = save.isPending ? save.variables.outcome : chat.outcome;

  return (
    <div className="flex flex-col gap-2.5">
      <div>
        <h3 className="text-sm font-semibold">How did it go?</h3>
        {maybeMet(chat) && (
          <p className="text-muted-foreground text-sm">
            AI found plans to meet or a contact swap in this chat.
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {OUTCOMES.map(({ value, label }) => (
          <Chip
            key={value}
            variant="choice"
            selected={current === value}
            disabled={save.isPending}
            onClick={() =>
              save.mutate({
                matchId: chat.id,
                outcome: current === value ? null : value,
              })
            }
          >
            {label}
          </Chip>
        ))}
      </div>
    </div>
  );
}
