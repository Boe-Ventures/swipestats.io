import { cn } from "@/components/ui/lib/utils";

/**
 * The page's own call to action: an ink band with the copy on the left and
 * the page's product picture on the right. Product pages (Profile Compare,
 * SwipeRank, Research, the blog) end on this, then the site footer carries
 * the shared upload ask. `bleed` lets the picture rise out of the band's
 * bottom edge instead of sitting centred inside it. The band is coloured
 * with utilities rather than `ss-ink`, so a light picture inside it keeps
 * its own colours.
 */
export function CtaSplit({
  label,
  title,
  lead,
  actions,
  visual,
  bleed,
  hideVisualOnPhones,
  className,
}: {
  label: string;
  title: string;
  lead: React.ReactNode;
  actions: React.ReactNode;
  visual: React.ReactNode;
  /** The picture sits on the bottom edge and is cut off there. */
  bleed?: boolean;
  /** Drop the picture below 640px when it cannot shrink that far. */
  hideVisualOnPhones?: boolean;
  className?: string;
}) {
  return (
    <section className={cn("pb-28 max-[720px]:pb-16", className)}>
      <div className="ss-wrap">
        <div className="bg-ink text-ink-foreground relative isolate grid overflow-hidden rounded-[28px] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-x-12">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-[280px] -right-[160px] -z-10 size-[720px] rounded-full blur-[10px] [background:radial-gradient(circle,color-mix(in_oklch,var(--brand-500)_42%,transparent),transparent_65%)] max-[720px]:size-[420px] max-[720px]:opacity-60"
          />
          <div className="flex max-w-[520px] min-w-0 flex-col gap-5 self-center p-6 sm:p-[clamp(32px,5vw,64px)]">
            <p className="ss-label text-primary m-0">{label}</p>
            <h2 className="ss-title text-ink-foreground text-balance">
              {title}
            </h2>
            <p className="ss-body text-ink-muted-foreground m-0">{lead}</p>
            <div className="mt-2 flex flex-wrap gap-3">{actions}</div>
          </div>
          <div
            className={cn(
              "text-foreground flex min-w-0 justify-center lg:justify-end",
              bleed
                ? "self-end px-6 pt-2 sm:px-[clamp(32px,5vw,64px)] lg:pt-16 lg:pr-0 lg:pl-0"
                : "items-center px-6 pb-6 sm:px-[clamp(32px,5vw,64px)] sm:pb-[clamp(32px,5vw,64px)] lg:py-[clamp(32px,5vw,64px)] lg:pl-0",
              hideVisualOnPhones && "max-sm:hidden",
            )}
          >
            {visual}
          </div>
        </div>
      </div>
    </section>
  );
}
