import { cn } from "@/components/ui/lib/utils";

/**
 * The secondary call-to-action: copy on the left, the page's own product
 * picture on the right, on a light card. Product pages (Profile Compare,
 * SwipeRank, Research) end on this; the home page and AI training data end
 * on the dark `CtaBand`.
 */
export function CtaSplit({
  label,
  title,
  lead,
  actions,
  visual,
  hideVisualOnPhones,
  className,
}: {
  label: string;
  title: string;
  lead: string;
  actions: React.ReactNode;
  visual: React.ReactNode;
  /** Drop the picture below 640px when it cannot shrink that far. */
  hideVisualOnPhones?: boolean;
  className?: string;
}) {
  return (
    <section className={cn("pb-28 max-[720px]:pb-16", className)}>
      <div className="ss-wrap">
        <div className="bg-muted grid items-center gap-x-16 gap-y-10 overflow-hidden rounded-[28px] p-6 sm:p-[clamp(32px,5vw,64px)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div className="flex max-w-[520px] min-w-0 flex-col gap-5">
            <p className="ss-label ss-label-rose m-0">{label}</p>
            <h2 className="ss-title text-balance">{title}</h2>
            <p className="ss-body m-0">{lead}</p>
            <div className="mt-2 flex flex-wrap gap-3">{actions}</div>
          </div>
          <div
            className={cn(
              "flex min-w-0 justify-center lg:justify-end",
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
