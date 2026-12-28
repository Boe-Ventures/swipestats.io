"use client";

import { useEffect, useState } from "react";

import { cn } from "@/components/ui/lib/utils";
import { ACCOUNT_SECTIONS } from "./settings-ui";

/** How far below the top of the scroll area a section counts as in view. */
const ACTIVE_LINE = 140;

export function AccountNav() {
  const [active, setActive] = useState(ACCOUNT_SECTIONS[0]?.id);

  useEffect(() => {
    let frame = 0;
    const update = (target: EventTarget | null) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const scroller = target instanceof HTMLElement ? target : null;
        const atBottom =
          scroller &&
          scroller.scrollTop + scroller.clientHeight >=
            scroller.scrollHeight - 2;
        let current = ACCOUNT_SECTIONS[0]?.id;
        for (const { id } of ACCOUNT_SECTIONS) {
          const top = document.getElementById(id)?.getBoundingClientRect().top;
          if (top !== undefined && top <= ACTIVE_LINE) current = id;
        }
        if (atBottom) current = ACCOUNT_SECTIONS.at(-1)?.id;
        setActive(current);
      });
    };
    // The app scrolls an inner container, not the window, so listen in the
    // capture phase to hear whichever element scrolls.
    const onScroll = (event: Event) => update(event.target);
    document.addEventListener("scroll", onScroll, {
      capture: true,
      passive: true,
    });
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("scroll", onScroll, { capture: true });
    };
  }, []);

  return (
    <nav
      aria-label="Settings sections"
      className="-mx-6 flex gap-1 overflow-x-auto px-6 pb-1 xl:sticky xl:top-8 xl:mx-0 xl:flex-col xl:gap-0.5 xl:overflow-visible xl:px-0 xl:pb-0"
    >
      {ACCOUNT_SECTIONS.map(({ id, title, icon: Icon }) => {
        const on = id === active;
        return (
          <a
            key={id}
            href={`#${id}`}
            aria-current={on ? "location" : undefined}
            onClick={() => setActive(id)}
            className={cn(
              "flex h-[34px] shrink-0 items-center gap-2.5 rounded-lg border border-transparent px-2.5 text-sm whitespace-nowrap transition-colors",
              on
                ? "bg-card border-border text-foreground font-semibold shadow-xs"
                : "text-foreground/75 hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon
              aria-hidden="true"
              className={cn(
                "size-[15px]",
                on ? "text-primary" : "text-muted-foreground",
              )}
            />
            {title}
          </a>
        );
      })}
    </nav>
  );
}
