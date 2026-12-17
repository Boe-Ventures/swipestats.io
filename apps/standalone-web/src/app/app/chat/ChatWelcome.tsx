"use client";
import { useState } from "react";
import { TimelineStarter } from "./TimelineStarter";
import {
  ArrowRight,
  BarChart3,
  Heart,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { SwipeStatsMark } from "@/components/ui/SwipeStatsMark";
import { cn } from "@/components/ui/lib/utils";
import { ASSISTANT_STARTERS } from "@/lib/assistant";
import { Composer, FooterNote, UpgradeNotice } from "./ChatComposer";
import type { Profile } from "./types";
export function Welcome({
  profiles,
  allowed,
  billingLoading,
  profilesLoading,
  onSend,
  freeReplyAvailable,
}: {
  profiles: Profile[];
  allowed: boolean;
  billingLoading: boolean;
  profilesLoading: boolean;
  onSend: (text: string) => void;
  freeReplyAvailable?: boolean;
}) {
  const [draft, setDraft] = useState<{ id: string; text: string }>();
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="mx-auto flex min-h-0 w-full max-w-[800px] flex-1 flex-col overflow-y-auto px-5 pt-8 pb-5 sm:justify-center sm:px-10 sm:pt-12">
        <div className="mb-7 flex items-center gap-2.5">
          <SwipeStatsMark tile className="size-10 rounded-xl" />
          <span className="text-muted-foreground text-[10px] font-semibold tracking-[0.2em] uppercase">
            Meet your dating-data companion
          </span>
        </div>
        <h2 className="max-w-xl text-[clamp(30px,3.2vw,45px)] leading-[1.13] font-medium tracking-[-0.045em]">
          A little clarity
          <br />
          <span className="text-rose-500">for your dating life.</span>
        </h2>
        <p className="text-muted-foreground mt-5 max-w-md text-sm leading-7">
          There’s a story behind your swipes. Let’s find the patterns, make
          sense of your matches, and figure out what’s next.
        </p>
        <div className="mt-6">
          <TimelineStarter
            enabled={allowed}
            onChoose={() =>
              setDraft({ id: crypto.randomUUID(), text: "Add an event: " })
            }
          />
        </div>
        <div className="mt-8 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {ASSISTANT_STARTERS.map((starter) => {
            const Icon =
              starter.icon === "overview"
                ? BarChart3
                : starter.icon === "trend"
                  ? TrendingUp
                  : starter.icon === "matches"
                    ? Heart
                    : Sparkles;
            return (
              <button
                key={starter.title}
                disabled={!allowed}
                onClick={() => onSend(starter.prompt)}
                className="group bg-card flex items-start gap-3 rounded-2xl border p-4 text-left transition-all hover:border-rose-200 hover:bg-rose-50/40 focus-visible:outline-2 focus-visible:outline-rose-500 disabled:opacity-60 dark:hover:border-rose-900 dark:hover:bg-rose-950/20"
              >
                <span className="mt-0.5 text-rose-500">
                  <Icon className="size-[18px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium">
                    {starter.title}
                  </span>
                  <span className="text-muted-foreground mt-1 block text-[11px] leading-5">
                    {starter.detail}
                  </span>
                </span>
                <ArrowRight className="text-muted-foreground mt-1 size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
              </button>
            );
          })}
        </div>
        <div className="text-muted-foreground mt-5 flex items-center gap-2 text-[11px]">
          <span
            className={cn(
              "size-1.5 rounded-full",
              profiles.length ? "bg-emerald-500" : "bg-muted-foreground/40",
            )}
          />
          {profilesLoading
            ? "Checking your connected data..."
            : profiles.length
              ? `${profiles.length} ${profiles.length === 1 ? "profile" : "profiles"} connected. Answers grounded in your exports.`
              : "Bring your questions. Connect your export for personal insights."}
        </div>
      </div>
      <div className="mx-auto w-full max-w-[800px] px-4 pt-2 pb-4 sm:px-8 sm:pb-6">
        {!billingLoading && !allowed ? (
          <UpgradeNotice />
        ) : (
          <Composer
            onSend={onSend}
            busy={false}
            disabled={billingLoading}
            draft={draft}
          />
        )}
        {freeReplyAvailable && (
          <p className="mt-3 text-center text-xs font-medium text-rose-600">
            Your first AI reply is free. No card needed.
          </p>
        )}
        <FooterNote />
      </div>
    </div>
  );
}
