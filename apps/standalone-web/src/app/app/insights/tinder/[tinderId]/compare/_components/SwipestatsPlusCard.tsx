"use client";

import { cn } from "@/components/ui";
import { useSubscription } from "@/hooks/useSubscription";
import {
  PlusFeatureList,
  PlusPlanPicker,
  PlusWelcome,
} from "@/app/app/components/PlusUpgrade";

// SwipeStats+ on the Tinder insights pages: the plan picker beside what Plus
// adds for free users, and what's unlocked for members.
export function SwipestatsPlusCard({
  className,
  tinderId,
}: {
  className?: string;
  tinderId?: string;
}) {
  const { effectiveTier } = useSubscription();
  const hasPlus = effectiveTier === "PLUS" || effectiveTier === "ELITE";

  return (
    <section
      className={cn(
        "border-border bg-card overflow-hidden rounded-3xl border shadow-[0_1px_2px_oklch(0_0_0/.04),0_24px_64px_-24px_oklch(0_0_0/.16)]",
        className,
      )}
    >
      {hasPlus ? (
        <div className="p-6 sm:p-8">
          <PlusWelcome tinderId={tinderId} />
        </div>
      ) : (
        <div className="bg-border grid gap-px md:grid-cols-[1fr_1.1fr]">
          <div className="bg-card flex flex-col gap-5 p-6 sm:p-8">
            <p className="text-primary m-0 font-mono text-[11px] tracking-[0.08em] uppercase">
              SwipeStats+
            </p>
            <h3 className="m-0 text-2xl font-bold tracking-tight sm:text-3xl">
              See how you compare.
            </h3>
            <p className="text-muted-foreground m-0 text-[15px] leading-relaxed">
              Your charts stay free. SwipeStats+ adds where you rank against
              people like you, exact percentiles and an AI review of your
              profile.
            </p>
            <PlusFeatureList className="mt-auto pt-2" />
          </div>
          <div className="bg-card p-6 sm:p-8">
            <PlusPlanPicker surface="insights_compare" showFeatures={false} />
          </div>
        </div>
      )}
    </section>
  );
}
