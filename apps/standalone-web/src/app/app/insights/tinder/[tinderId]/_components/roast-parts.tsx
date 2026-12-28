"use client";

import { Flame, LoaderCircle } from "lucide-react";

import { TONES, type Tone } from "@/components/roast/tones.client";
import { cn } from "@/components/ui/lib/utils";

const FLAMES: Record<Tone, number> = { helpful: 1, mild: 2, spicy: 3 };

const BUTTON =
  "inline-flex h-13 items-center justify-center gap-2 rounded-xl px-4 text-base font-semibold tracking-[-0.01em] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-400";

export const ROAST_PRIMARY = cn(
  BUTTON,
  "bg-rose-600 text-white transition-colors hover:bg-rose-700 disabled:cursor-progress disabled:bg-rose-900",
);
export const ROAST_SECONDARY = cn(
  BUTTON,
  "border-ink-border text-ink-foreground border transition-colors hover:bg-white/8 disabled:opacity-60",
);

export function Flames({ tone }: { tone: Tone }) {
  return (
    <span aria-hidden className="inline-flex text-rose-400">
      {Array.from({ length: FLAMES[tone] }, (_, i) => (
        <Flame key={i} className={cn("size-3.5", i > 0 && "-ml-1.5")} />
      ))}
    </span>
  );
}

export function HeatPicker({
  label,
  value,
  writing = false,
  disabled = false,
  onPick,
}: {
  label: string;
  value: Tone;
  /** Shows the picked heat as being written. */
  writing?: boolean;
  disabled?: boolean;
  onPick: (tone: Tone) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="grid grid-cols-3 gap-1 rounded-xl bg-white/6 p-1"
    >
      {TONES.map((tone) => {
        const picked = tone.key === value;
        return (
          <button
            key={tone.key}
            type="button"
            aria-pressed={picked}
            disabled={disabled}
            onClick={() => onPick(tone.key)}
            className={cn(
              "inline-flex h-11 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-rose-400 disabled:cursor-progress sm:gap-2 sm:text-[15px]",
              picked
                ? "text-ink-foreground bg-white/14"
                : "text-ink-muted-foreground enabled:hover:text-ink-foreground",
            )}
          >
            {picked && writing ? (
              <LoaderCircle
                aria-hidden
                className="size-4 motion-safe:animate-spin"
              />
            ) : (
              <Flames tone={tone.key} />
            )}
            {tone.label}
          </button>
        );
      })}
    </div>
  );
}
