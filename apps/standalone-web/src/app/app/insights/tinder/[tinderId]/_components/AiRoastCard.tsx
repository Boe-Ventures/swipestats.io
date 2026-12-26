"use client";

import { useState } from "react";
import { Flame, LoaderCircle, Lock, Share } from "lucide-react";

import { TONES, type Tone } from "@/components/roast/tones.client";
import { Skeleton } from "@/components/ui/skeleton";
import type { ProfileMeta } from "@/server/db/schema";
import { useTinderProfile } from "../TinderProfileProvider";
import { RoastDialog } from "./RoastDialog";
import {
  Flames,
  HeatPicker,
  ROAST_PRIMARY,
  ROAST_SECONDARY,
} from "./roast-parts";
import { useStatsRoast } from "./useStatsRoast";

/** The first three numbers this profile has, out of what the roast reads. */
function evidence(meta: ProfileMeta | null) {
  if (!meta) return [];
  return [
    { value: meta.appOpensTotal, one: "app open", many: "app opens" },
    { value: meta.daysActive, one: "active day", many: "active days" },
    { value: meta.matchesTotal, one: "match", many: "matches" },
    { value: meta.swipeLikesTotal, one: "right swipe", many: "right swipes" },
  ]
    .filter((fact) => fact.value > 0)
    .slice(0, 3);
}

/** The AI roast: your own numbers first, then the roast in the same place. */
export function AiRoastCard() {
  const { meta } = useTinderProfile();
  const stats = useStatsRoast();
  const { roast, writing } = stats;
  const [heat, setHeat] = useState<Tone>("mild");
  const [open, setOpen] = useState(false);

  if (stats.loading) return <Skeleton className="h-full min-h-96 rounded-xl" />;

  return (
    <section className="ss-ink bg-ink text-ink-foreground flex h-full flex-col gap-6 rounded-xl p-5.5 sm:gap-7 sm:p-7">
      <div className="flex min-h-7 items-center justify-between gap-3">
        <h2 className="text-xl font-bold tracking-[-0.02em]">AI roast</h2>
        {roast?.tone && (
          <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-rose-400">
            <Flames tone={roast.tone} />
            {TONES.find((tone) => tone.key === roast.tone)?.label}
          </span>
        )}
        {!roast && stats.locked && (
          <span className="border-ink-border inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold text-rose-400">
            <Lock aria-hidden className="size-3" />
            SwipeStats+
          </span>
        )}
      </div>

      {roast ? (
        <>
          <div className="my-auto flex flex-col gap-4.5">
            {roast.tagline && (
              <p className="ss-mono text-[13px] leading-5 text-rose-400">
                {roast.tagline}
              </p>
            )}
            <p className="text-[clamp(30px,3.6vw,48px)] leading-[1.04] font-[750] tracking-[-0.04em] text-balance">
              {roast.headline}
            </p>
            {roast.verdict && (
              <p className="text-ink-muted-foreground leading-6.25 text-pretty">
                {roast.verdict}
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => void stats.share()}
              disabled={stats.sharing}
              className={ROAST_PRIMARY}
            >
              <Share aria-hidden className="size-4.5" />
              Share
            </button>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className={ROAST_SECONDARY}
            >
              Read all of it
            </button>
          </div>
          <RoastDialog open={open} onOpenChange={setOpen} stats={stats} />
        </>
      ) : (
        <>
          <p className="my-auto py-2 text-[clamp(32px,3.5vw,46px)] leading-[1.1] font-[750] tracking-[-0.04em]">
            {evidence(meta).map((fact) => (
              <span key={fact.many} className="block">
                {fact.value.toLocaleString("en-US")}{" "}
                <span className="text-ink-muted-foreground">
                  {fact.value === 1 ? fact.one : fact.many}.
                </span>
              </span>
            ))}
            <span className="block text-rose-400">Explain yourself.</span>
          </p>
          <div className="flex flex-col gap-3">
            <HeatPicker
              label="Heat"
              value={heat}
              disabled={writing}
              onPick={setHeat}
            />
            <button
              type="button"
              onClick={() => stats.write(heat)}
              disabled={writing}
              className={ROAST_PRIMARY}
            >
              {writing ? (
                <LoaderCircle
                  aria-hidden
                  className="size-4.5 motion-safe:animate-spin"
                />
              ) : (
                <Flame aria-hidden className="size-4.5" />
              )}
              <span aria-live="polite">
                {writing ? "Writing your roast…" : "Roast me"}
              </span>
            </button>
          </div>
        </>
      )}
    </section>
  );
}
