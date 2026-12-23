"use client";

import { LoaderCircle, Lock, Sparkles } from "lucide-react";

import { cn } from "@/components/ui/lib/utils";
import { AiPillButton } from "./AiPillButton";
import type { RealConversationsEstimate } from "./useRealConversationsEstimate";

const n = (value: number) => value.toLocaleString("en-US");

/**
 * The foot of a funnel card until the owner has their real chats: starts the
 * estimate, then shows how far it has read. Gone once the funnel draws them.
 */
export function FunnelAiStrip({
  estimate: { running, locked, failed, read, total, start },
  count,
  className,
}: {
  estimate: RealConversationsEstimate;
  /** What there is to read, e.g. "1,412 messaged matches". */
  count: string;
  className?: string;
}) {
  const counted = read !== null && total > 0;
  const Icon = running ? LoaderCircle : Sparkles;

  return (
    <div
      className={cn(
        "relative flex flex-wrap items-center gap-x-3 gap-y-4 border-t border-rose-200 bg-rose-50 px-6 py-4 dark:border-rose-900 dark:bg-rose-950/40",
        className,
      )}
    >
      {running && counted && (
        <span
          aria-hidden
          className="bg-primary absolute -top-px left-0 h-0.5 motion-safe:transition-[width] motion-safe:duration-1000"
          style={{ width: `${(read / total) * 100}%` }}
        />
      )}
      <div className="bg-card text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
        <Icon
          aria-hidden
          className={cn("size-4", running && "motion-safe:animate-spin")}
        />
      </div>
      <div className="min-w-0 flex-1">
        <p className="ss-label text-[11px]">SwipeStats AI</p>
        <p className="text-sm font-semibold tabular-nums">
          {!running
            ? "Find your real chats"
            : counted
              ? `${n(read)} of ${n(total)} chats read`
              : "Reading your chats…"}
        </p>
        <p className="ss-mono text-muted-foreground text-xs">
          {running
            ? "Takes a few minutes. You can leave this page."
            : failed
              ? "The last run did not finish. Try again."
              : count}
        </p>
      </div>
      {!running && (
        <AiPillButton
          onClick={start}
          className="min-h-11 w-full min-w-0 px-4 text-sm sm:min-h-10 sm:w-auto"
        >
          {locked ? (
            <Lock aria-hidden className="size-4" />
          ) : (
            <Sparkles aria-hidden className="size-4" />
          )}
          {locked ? "Unlock with SwipeStats+" : "Go further with AI"}
        </AiPillButton>
      )}
      <span role="status" className="sr-only">
        {running && "Reading your chats"}
      </span>
    </div>
  );
}
