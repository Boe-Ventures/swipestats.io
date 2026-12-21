"use client";
import { type ReactNode, useState } from "react";
import { TimelineStarter } from "./TimelineStarter";
import {
  ArrowRight,
  BarChart3,
  Heart,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { SwipeStatsMark } from "@/components/ui/SwipeStatsMark";
import { ASSISTANT_STARTERS } from "@/lib/assistant";
import { Composer, FooterNote, UpgradeNotice } from "./ChatComposer";
export function Welcome({
  allowed,
  billingLoading,
  onSend,
  freeReplyAvailable,
  scope,
  quota,
}: {
  allowed: boolean;
  billingLoading: boolean;
  onSend: (text: string) => void;
  freeReplyAvailable?: boolean;
  scope: ReactNode;
  quota?: string;
}) {
  const [draft, setDraft] = useState<{ id: string; text: string }>();
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-[776px] flex-col px-5 pt-8 pb-5 sm:justify-center sm:px-7 sm:pt-12">
          <div className="mb-6 flex items-center gap-3">
            <SwipeStatsMark tile className="size-9 rounded-xl" />
            <h2 className="text-[clamp(24px,2.4vw,30px)] leading-tight font-semibold tracking-[-0.03em]">
              A little clarity for your dating life.
            </h2>
          </div>
          <TimelineStarter
            enabled={allowed}
            onChoose={() =>
              setDraft({ id: crypto.randomUUID(), text: "Add an event: " })
            }
          />
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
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
                  className="group bg-card hover:border-primary/40 focus-visible:outline-ring flex items-start gap-3 rounded-2xl border p-4 text-left transition-colors focus-visible:outline-2 disabled:opacity-60"
                >
                  <span className="text-primary mt-0.5">
                    <Icon className="size-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">
                      {starter.title}
                    </span>
                    <span className="text-muted-foreground mt-1 block text-xs leading-5">
                      {starter.detail}
                    </span>
                  </span>
                  <ArrowRight className="text-muted-foreground mt-1 size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div className="mx-auto w-full max-w-[776px] px-4 pt-2 pb-[max(16px,env(safe-area-inset-bottom))] sm:px-7 sm:pb-[18px]">
        {!billingLoading && !allowed ? (
          <UpgradeNotice />
        ) : (
          <Composer
            onSend={onSend}
            busy={false}
            disabled={billingLoading}
            draft={draft}
            scope={scope}
          />
        )}
        {freeReplyAvailable && (
          <p className="text-primary mt-3 text-center text-xs font-medium">
            Your first AI reply is free. No card needed.
          </p>
        )}
        <FooterNote quota={quota} />
      </div>
    </div>
  );
}
