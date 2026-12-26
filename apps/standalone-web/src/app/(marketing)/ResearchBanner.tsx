"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, X } from "lucide-react";

const DISMISS_KEY = "swipestats:research-banner-dismissed:v1";
const HREF =
  "/research?utm_source=swipestats&utm_medium=homepage_banner&utm_campaign=research_datasets";

/**
 * Homepage announcement for SwipeStats research datasets. One line at every
 * width: the copy shortens instead of wrapping. Dismissal persists across
 * visits, with a campaign-specific key so earlier announcements do not
 * suppress this one.
 */
export function ResearchBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setVisible(localStorage.getItem(DISMISS_KEY) !== "1");
  }, []);

  if (!visible) return null;

  return (
    <div className="border-border/60 relative z-40 border-b bg-[linear-gradient(90deg,oklch(0.74_0.17_5/0.10),oklch(0.7_0.14_285/0.10))] dark:bg-[linear-gradient(90deg,oklch(0.74_0.17_5/0.14),oklch(0.7_0.14_285/0.14))]">
      <div className="ss-wrap flex h-11 items-center gap-3">
        <Link
          href={HREF}
          className="group flex min-w-0 flex-1 items-center justify-center gap-3 text-[13px]"
        >
          <span className="ss-mono bg-primary/10 text-primary hidden flex-none rounded-full px-2.5 py-0.5 text-[11px] font-medium tracking-[0.06em] uppercase sm:inline">
            Research
          </span>
          <span className="text-muted-foreground min-w-0 truncate sm:hidden">
            <span className="text-foreground font-medium">Dating data</span>{" "}
            from 12,000+ users
          </span>
          <span className="text-muted-foreground hidden min-w-0 truncate sm:inline">
            <span className="text-foreground font-medium">
              Real dating data
            </span>
            <span className="hidden lg:inline">
              {" "}
              · Anonymized swipes, matches and messages from 12,000+ users
            </span>
            <span className="lg:hidden"> from 12,000+ users</span>
          </span>
          <span className="text-foreground inline-flex flex-none items-center gap-1 font-medium">
            <span className="hidden sm:inline">Explore research</span>
            <span className="sm:hidden">Explore</span>
            <ArrowRight
              className="size-3.5 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
              aria-hidden
            />
          </span>
        </Link>
        <button
          type="button"
          onClick={() => {
            localStorage.setItem(DISMISS_KEY, "1");
            setVisible(false);
          }}
          className="text-muted-foreground hover:text-foreground hover:bg-foreground/5 -mr-1.5 flex size-8 flex-none items-center justify-center rounded-full transition-colors"
        >
          <span className="sr-only">Dismiss</span>
          <X className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
