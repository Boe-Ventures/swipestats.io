"use client";

import { useMemo } from "react";
import { format } from "date-fns";

import { InsightsSection } from "@/app/app/insights/_shared/InsightsSection";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/lib/utils";
import {
  chatLengths,
  messagesOverTime,
  openerComparisons,
  type Chat,
} from "@/lib/message-stats";

const n = (value: number) => value.toLocaleString("en-US");
const percent = (value: number) => `${Math.round(value * 100)}%`;

/** Light to dark: one message to fifty or more. */
const SHADES = [
  "bg-rose-200",
  "bg-rose-300",
  "bg-rose-400",
  "bg-rose-500",
  "bg-rose-600",
  "bg-rose-800",
];

export function ChatLengths({ chats }: { chats: Chat[] }) {
  const lengths = useMemo(() => chatLengths(chats), [chats]);
  const total = lengths.reduce((sum, { count }) => sum + count, 0);
  if (total === 0) return null;

  return (
    <InsightsSection title="How many messages you send per chat">
      <div className="flex h-12 gap-0.5" aria-hidden>
        {lengths.map(({ label, count }, index) =>
          count > 0 ? (
            <div
              key={label}
              className={cn("min-w-1 rounded", SHADES[index])}
              style={{ flexGrow: count, flexBasis: 0 }}
            />
          ) : null,
        )}
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 xl:grid-cols-6">
        {lengths.map(({ label, count }, index) => (
          <div key={label}>
            <dt className="text-muted-foreground flex items-center gap-2 text-sm">
              <span className={cn("size-2.5 rounded-[3px]", SHADES[index])} />
              {label}
            </dt>
            <dd className="mt-0.5 font-semibold">
              {n(count)} {count === 1 ? "chat" : "chats"}
            </dd>
            <dd className="ss-mono text-muted-foreground text-xs">
              {percent(count / total)}
            </dd>
          </div>
        ))}
      </dl>
    </InsightsSection>
  );
}

export function MessagesOverTime({ sentAt }: { sentAt: number[] }) {
  const { unit, bars } = useMemo(() => messagesOverTime(sentAt), [sentAt]);
  const most = Math.max(...bars.map(({ count }) => count));
  const busiest = bars.find(({ count }) => count === most);
  if (bars.length < 2 || !busiest) return null;
  // Every label fits up to a year of months; past that, every third.
  const every = bars.length > 14 ? 3 : 1;

  return (
    <InsightsSection
      title={`Messages you sent each ${unit}`}
      description={`${format(busiest.date, unit === "year" ? "yyyy" : "MMMM yyyy")} was your busiest ${unit}, with ${n(most)}.`}
    >
      <div className="flex min-h-48 flex-1 gap-1 sm:gap-1.5">
        {bars.map(({ date, count }, index) => (
          <div
            key={date.getTime()}
            className="flex min-w-0 flex-1 flex-col items-center gap-1.5"
            title={`${format(date, unit === "year" ? "yyyy" : "MMMM yyyy")}, ${n(count)} messages`}
          >
            <div className="flex w-full flex-1 flex-col items-center justify-end gap-1">
              {bars.length <= 14 && count > 0 && (
                <span className="ss-mono text-muted-foreground text-[10px] max-sm:hidden">
                  {n(count)}
                </span>
              )}
              <div
                className={cn(
                  "w-full rounded-t",
                  count === most ? "bg-rose-600" : "bg-rose-300",
                  count === 0 && "bg-border",
                )}
                style={{ height: `${(count / most) * 85}%`, minHeight: 1 }}
              />
            </div>
            <span className="ss-mono text-muted-foreground h-4 text-[11px] whitespace-nowrap">
              {index % every === 0
                ? format(date, unit === "year" ? "yy" : "MMM")
                : ""}
            </span>
          </div>
        ))}
      </div>
    </InsightsSection>
  );
}

export function Openers({
  chats,
  onReview,
}: {
  chats: Chat[];
  onReview: () => void;
}) {
  const comparisons = useMemo(() => openerComparisons(chats), [chats]);
  if (comparisons.length === 0) return null;

  return (
    <InsightsSection
      title="Which first messages work best"
      description="Share of chats that went on, with 5 or more messages from you or a second day of writing."
    >
      <div className="divide-y">
        {comparisons.map((kinds) => (
          <dl
            key={kinds[0]?.label}
            className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0"
          >
            {kinds.map(({ label, used, longer, rate, best }) => (
              <div
                key={label}
                className="grid grid-cols-[8.5rem_minmax(0,1fr)_2.75rem] items-center gap-3 text-sm sm:grid-cols-[9.5rem_minmax(0,1fr)_8rem_3rem]"
              >
                <dt className="font-medium">{label}</dt>
                <dd className="bg-muted h-3 overflow-hidden rounded">
                  <div
                    className={cn(
                      "h-full rounded",
                      best ? "bg-rose-600" : "bg-rose-300",
                    )}
                    style={{ width: percent(rate) }}
                  />
                </dd>
                <dd className="ss-mono text-muted-foreground text-right text-xs max-sm:hidden">
                  {n(longer)} of {n(used)} chats
                </dd>
                <dd className="ss-mono text-right font-semibold">
                  {percent(rate)}
                </dd>
              </div>
            ))}
          </dl>
        ))}
      </div>
      <Button variant="outline" size="sm" className="w-fit" onClick={onReview}>
        Get tips on my first messages
      </Button>
    </InsightsSection>
  );
}
