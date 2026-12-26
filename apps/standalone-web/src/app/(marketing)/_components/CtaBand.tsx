import { cn } from "@/components/ui/lib/utils";
import { Eyebrow } from "./marketing-ui";

// Decorative activity bars that taper toward the copy in the middle.
const ACTIVITY_BARS = [
  68, 54, 81, 58, 41, 48, 65, 36, 28, 43, 23, 31, 18, 14, 24, 11, 16, 8,
];

/**
 * The dark rose-glow call-to-action band. Shared across marketing pages
 * (home final CTA, AI training data). Pass the action buttons as `actions`
 * so the caller controls them. `bars` adds the activity bars rising from
 * both bottom corners.
 */
export function CtaBand({
  eyebrow,
  title,
  lead,
  actions,
  center,
  bars,
  glow = "top-right",
  className,
}: {
  eyebrow?: string;
  title: string;
  lead?: string;
  actions?: React.ReactNode;
  center?: boolean;
  bars?: boolean;
  glow?: "top-right" | "bottom-left";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "bg-ink text-ink-foreground relative isolate overflow-hidden rounded-[28px] p-16 [clip-path:inset(0_round_28px)] max-[720px]:p-8",
        center && "text-center",
        className,
      )}
    >
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute h-[720px] w-[720px] rounded-full blur-[10px] [background:radial-gradient(circle,color-mix(in_oklch,var(--primary)_50%,transparent),transparent_65%)]",
          glow === "top-right"
            ? "-top-[220px] -right-[140px]"
            : "-bottom-[240px] -left-[120px]",
        )}
      />
      {bars &&
        ["left", "right"].map((side) => (
          <div
            key={side}
            aria-hidden
            className={cn(
              "pointer-events-none absolute bottom-0 flex h-12 w-[26%] items-end gap-[2%] opacity-60 sm:h-40 sm:w-[20%] lg:h-64 lg:w-[24%]",
              side === "left" ? "left-0" : "right-0 -scale-x-100",
            )}
          >
            {ACTIVITY_BARS.map((height, i) => (
              <span
                key={i}
                className="from-primary/5 to-primary flex-1 rounded-t-sm bg-linear-to-t"
                style={{
                  height: `${height}%`,
                  opacity: 1 - i / ACTIVITY_BARS.length,
                }}
              />
            ))}
          </div>
        ))}
      <div
        className={cn(
          "relative",
          center ? "mx-auto max-w-[600px]" : "max-w-[620px]",
        )}
      >
        {eyebrow && (
          <Eyebrow className={cn("text-primary", center && "justify-center")}>
            {eyebrow}
          </Eyebrow>
        )}
        <h2
          className={cn(
            "text-ink-foreground text-[clamp(30px,4vw,46px)] leading-[1.06] font-bold tracking-[-0.03em] text-balance",
            eyebrow && "mt-3.5",
          )}
        >
          {title}
        </h2>
        {lead && (
          <p
            className={cn(
              "text-ink-muted-foreground mt-4 text-[clamp(17px,2vw,20px)] leading-[1.6]",
              center && "mx-auto max-w-[520px]",
            )}
          >
            {lead}
          </p>
        )}
        {actions && (
          <div
            className={cn(
              "mt-7 flex flex-wrap gap-3.5",
              center && "justify-center",
            )}
          >
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}
