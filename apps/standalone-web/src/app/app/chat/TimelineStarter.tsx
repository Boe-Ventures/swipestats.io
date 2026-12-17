"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, CalendarDays } from "lucide-react";
import { domain } from "@/domain/react";

export function TimelineStarter({
  enabled,
  onChoose,
}: {
  enabled: boolean;
  onChoose: () => void;
}) {
  const events = useQuery({ ...domain.event.list.queryOptions(), enabled });
  if (!enabled || !events.data || events.data.length || events.isError)
    return null;
  return (
    <button
      onClick={onChoose}
      className="flex w-full items-start gap-3 rounded-xl border border-rose-200 bg-rose-50/50 p-4 text-left transition-colors hover:bg-rose-50 dark:border-rose-900 dark:bg-rose-950/20 dark:hover:bg-rose-950/40"
    >
      <CalendarDays className="mt-0.5 size-4 shrink-0 text-rose-500" />
      <span className="flex-1">
        <span className="block text-xs font-medium">
          Add a milestone to your timeline
        </span>
        <span className="text-muted-foreground mt-1 block text-[11px] leading-5">
          A trip, new photos, a move? Tell me what happened and when.
        </span>
      </span>
      <ArrowUpRight className="size-3.5 shrink-0 text-rose-500" />
    </button>
  );
}
