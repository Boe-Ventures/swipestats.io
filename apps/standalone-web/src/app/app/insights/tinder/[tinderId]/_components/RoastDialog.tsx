"use client";

import { useState } from "react";
import { Check, Link2, Lock } from "lucide-react";

import {
  DialogRoot,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/components/ui/lib/utils";
import { HeatPicker, ROAST_PRIMARY, ROAST_SECONDARY } from "./roast-parts";
import type { StatsRoast } from "./useStatsRoast";

/** Lines a lapsed SwipeStats+ member still reads. */
const FREE_LINES = 3;

/** A roast line with its numbers picked out. */
function RoastLine({ text }: { text: string }) {
  return text.split(/(\d[\d,.]*\d%?|\d%?)/).map((part, i) =>
    i % 2 === 1 ? (
      <b key={i} className="font-bold text-rose-400 tabular-nums">
        {part}
      </b>
    ) : (
      part
    ),
  );
}

export function RoastDialog({
  open,
  onOpenChange,
  stats,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stats: StatsRoast;
}) {
  const [copied, setCopied] = useState(false);
  const { roast, locked, writing } = stats;
  if (!roast) return null;

  const lines = locked
    ? roast.roastLines.slice(0, FREE_LINES)
    : roast.roastLines;
  const hidden = roast.roastLines.length - lines.length;
  const busy = writing || stats.sharing;

  return (
    <DialogRoot
      open={open}
      onOpenChange={(next) => {
        setCopied(false);
        onOpenChange(next);
      }}
    >
      <DialogContent className="ss-ink bg-ink text-ink-foreground border-ink-border [&_[data-slot=dialog-close]]:text-ink-muted-foreground gap-5 [--dialog-gutter:--spacing(8)] sm:max-w-160 [&_[data-slot=dialog-close]]:top-6 [&_[data-slot=dialog-close]]:right-6 [&_[data-slot=dialog-close]]:bg-transparent [&_[data-slot=dialog-close]]:hover:bg-white/10">
        <DialogHeader>
          <DialogTitle className="text-ink-foreground text-xl font-bold tracking-[-0.02em]">
            AI roast
          </DialogTitle>
        </DialogHeader>

        {/* Keyed, so a new roast opens at its top. */}
        <DialogBody key={String(roast.createdAt)}>
          <div
            className={cn(
              "flex flex-col gap-7 pb-6 transition-opacity",
              writing && "opacity-40",
            )}
          >
            <div className="flex flex-col gap-4.5">
              {roast.tagline && (
                <p className="ss-mono text-[13px] leading-5 text-rose-400">
                  {roast.tagline}
                </p>
              )}
              <p className="text-[clamp(36px,5vw,56px)] leading-[1.04] font-[750] tracking-[-0.04em] text-balance">
                {roast.headline}
              </p>
              {roast.verdict && (
                <p className="text-ink-muted-foreground text-[17px] leading-6.75 text-pretty">
                  {roast.verdict}
                </p>
              )}
            </div>

            <ul>
              {lines.map((line) => (
                <li
                  key={line}
                  className="border-ink-border border-t py-4.5 text-[19px] leading-6.75 font-medium tracking-[-0.012em] text-pretty"
                >
                  <RoastLine text={line} />
                </li>
              ))}
            </ul>

            {locked ? (
              <div className="flex flex-col items-start gap-4 rounded-xl bg-white/6 px-6 py-5.5">
                <h3 className="flex items-center gap-2 text-[17px] font-[650] tracking-[-0.015em]">
                  <Lock aria-hidden className="size-4 text-rose-400" />
                  {hidden > 0
                    ? `${hidden} more ${hidden === 1 ? "line" : "lines"} and real talk`
                    : "Real talk"}
                </h3>
                <button
                  type="button"
                  onClick={stats.upgrade}
                  className={ROAST_PRIMARY}
                >
                  Unlock with SwipeStats+
                </button>
              </div>
            ) : (
              roast.realTalkInsights.length > 0 && (
                <div className="flex flex-col gap-3.5 rounded-xl bg-white/6 px-6 py-5.5">
                  <h3 className="text-[17px] font-[650] tracking-[-0.015em]">
                    Real talk
                  </h3>
                  <ul className="flex flex-col gap-3">
                    {roast.realTalkInsights.map((insight) => (
                      <li
                        key={insight}
                        className="text-ink-foreground/85 flex gap-3 text-[15px] leading-5.75"
                      >
                        <Check
                          aria-hidden
                          className="mt-1 size-4 shrink-0 text-green-500"
                        />
                        {insight}
                      </li>
                    ))}
                  </ul>
                </div>
              )
            )}
          </div>
        </DialogBody>

        <div className="border-ink-border -mx-(--dialog-gutter) flex flex-col gap-3 border-t px-(--dialog-gutter) pt-5">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => void stats.shareOnX()}
              disabled={busy}
              className={ROAST_PRIMARY}
            >
              Share on X
            </button>
            <button
              type="button"
              onClick={() => void stats.copyLink().then(setCopied)}
              disabled={busy}
              aria-live="polite"
              className={ROAST_SECONDARY}
            >
              {copied ? (
                <Check aria-hidden className="size-4.5" />
              ) : (
                <Link2 aria-hidden className="size-4.5" />
              )}
              {copied ? "Copied" : "Copy link"}
            </button>
          </div>
          <HeatPicker
            label="Roast me again"
            value={stats.writingTone ?? roast.tone ?? "mild"}
            writing={writing}
            disabled={busy}
            onPick={stats.write}
          />
        </div>
      </DialogContent>
    </DialogRoot>
  );
}
