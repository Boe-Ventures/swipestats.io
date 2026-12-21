import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { cn } from "@/components/ui/lib/utils";

const PATHS = {
  research: {
    label: "Research datasets",
    title: "Analyse it, publish it, cite it.",
    body: "Ready-made tiers from $99, with commercial and publication rights. For papers, articles, videos and analysis.",
    href: "/research#pricing",
    cta: "Browse research tiers",
  },
  ai: {
    label: "AI training data",
    title: "Train on it, evaluate with it.",
    body: "The same records under an AI license, for fine-tuning, evals and agents that need real dating behavior.",
    href: "/ai-training-data",
    cta: "See AI licensing",
  },
} as const;

const ORDER = ["research", "ai"] as const;

/**
 * The two ways to buy SwipeStats data, side by side on both pages: the card
 * for the page you are on is marked, the other one links across.
 */
export function DataPaths({ current }: { current: keyof typeof PATHS }) {
  return (
    <section className="py-24 max-[720px]:py-16">
      <div className="ss-wrap flex flex-col gap-10">
        <div className="flex max-w-[640px] flex-col gap-5">
          <p className="ss-label ss-label-rose">Same data, two licenses</p>
          <h2 className="ss-title">Pick the way you will use it.</h2>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {ORDER.map((key) => {
            const path = PATHS[key];
            const here = key === current;
            const body = (
              <>
                <div className="flex items-center justify-between gap-4">
                  <p className="ss-label m-0">{path.label}</p>
                  {here && (
                    <span className="ss-mono text-muted-foreground text-xs">
                      You are here
                    </span>
                  )}
                </div>
                <h3 className="ss-heading m-0 text-[24px] leading-[1.15] tracking-[-0.02em]">
                  {path.title}
                </h3>
                <p className="ss-body m-0 flex-1">{path.body}</p>
                {!here && (
                  <span className="text-primary inline-flex items-center gap-2 text-[15px] font-semibold">
                    {path.cta}
                    <ArrowRight
                      className="size-4 transition-transform group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </span>
                )}
              </>
            );
            const card =
              "flex flex-col gap-4 rounded-[20px] border p-8 max-sm:p-6";
            return here ? (
              <div key={key} className={cn(card, "bg-muted/50")}>
                {body}
              </div>
            ) : (
              <Link
                key={key}
                href={path.href}
                className={cn(
                  card,
                  "group bg-card hover:border-primary/40 shadow-xs transition hover:-translate-y-px",
                )}
              >
                {body}
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
