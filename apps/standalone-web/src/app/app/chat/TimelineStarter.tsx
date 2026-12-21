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
      className="border-primary/25 bg-primary/5 hover:bg-primary/10 flex w-full items-start gap-3 rounded-xl border p-4 text-left transition-colors"
    >
      <CalendarDays className="text-primary mt-0.5 size-4 shrink-0" />
      <span className="flex-1">
        <span className="block text-xs font-medium">
          Add a milestone to your timeline
        </span>
        <span className="text-muted-foreground mt-1 block text-[11px] leading-5">
          A trip, new photos, a move? Tell me what happened and when.
        </span>
      </span>
      <ArrowUpRight className="text-primary size-3.5 shrink-0" />
    </button>
  );
}
