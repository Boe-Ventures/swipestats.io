"use client";

import { useQuery } from "@tanstack/react-query";
import { useDomain } from "@/domain/react";
import { LoaderCircle, Lock, RotateCw, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/lib/utils";
import { AiPillButton } from "./AiPillButton";
import type { RealConversationsEstimate } from "./useRealConversationsEstimate";

/**
 * The foot of a funnel card for its owner: starts the real chats estimate and
 * says when it is running. Once the funnel draws them, only a quiet way to run
 * it again is left.
 */
export function FunnelAiStrip({
  estimate: { provider, profileId, running, locked, failed, start },
  done,
  count,
  className,
}: {
  estimate: RealConversationsEstimate;
  /** The funnel shows a finished estimate. */
  done: boolean;
  /** What there is to read, e.g. "1,412 messaged matches". */
  count: string;
  className?: string;
}) {
  const domain = useDomain();
  const { data } = useQuery(
    domain.realConversations.summary.queryOptions({
      input: { provider, profileId },
      enabled: done && !running && !failed && !locked,
    }),
  );
  const ai = data?.aiEstimates;
  if (done && !running && !failed) {
    return (
      <div
        className={cn(
          "flex flex-wrap items-center justify-end gap-3 border-t px-4 py-3",
          className,
        )}
      >
        {ai && !locked && (
          <div className="min-w-48 flex-1 text-sm">
            <p className="font-semibold">
              AI estimates across {ai.evaluated} two-way chats
            </p>
            <p className="text-muted-foreground">
              {ai.mutual} showed mutual interest in the conversation,{" "}
              {ai.flirting} had mutual flirting, {ai.agreedToMeet} included
              plans to meet and {ai.exchangedContact} included a contact
              exchange.
            </p>
          </div>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={start}
          className="text-muted-foreground"
        >
          <RotateCw aria-hidden />
          Refresh analysis
          <span className="sr-only"> for changed conversations</span>
        </Button>
      </div>
    );
  }

  const Icon = running ? LoaderCircle : Sparkles;

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-4 border-t border-rose-200 bg-rose-50 px-6 py-4 dark:border-rose-900 dark:bg-rose-950/40",
        className,
      )}
    >
      <div className="bg-card text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
        <Icon
          aria-hidden
          className={cn("size-4", running && "motion-safe:animate-spin")}
        />
      </div>
      <div className="min-w-0 flex-1">
        <p className="ss-label text-[11px]">SwipeStats AI</p>
        <p className="text-sm font-semibold">
          {running
            ? "Reading your chats…"
            : "Explore engagement, flirting and plans"}
        </p>
        <p className="ss-mono text-muted-foreground text-xs">
          {running
            ? "Usually takes under a minute. You can leave this page."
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
          {locked ? "Unlock with SwipeStats+" : "Analyze my conversations"}
        </AiPillButton>
      )}
      <span role="status" className="sr-only">
        {running && "Reading your chats"}
      </span>
    </div>
  );
}
