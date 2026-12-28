"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { marketingButton } from "@/app/(marketing)/_components/marketing-ui";
import { cn } from "@/components/ui/lib/utils";

type Heading = { id: string; label: string };

/** "Credits (and why)" -> "Credits"; "Photos for guys: the data" -> "Photos for guys". */
function shortLabel(text: string) {
  let label = text.replace(/\s*\([^)]*\)\s*/g, " ").trim();
  const colon = label.indexOf(": ");
  if (colon >= 12) label = label.slice(0, colon);
  return label;
}

/** The sticky rail beside long posts: "On this page" and the upload card. */
export function ArticleRail() {
  const [headings, setHeadings] = useState<Heading[]>([]);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const nodes = Array.from(
      document.querySelectorAll<HTMLHeadingElement>(
        "[data-article-body] > h2[id]",
      ),
    );
    setHeadings(
      nodes.map((h) => ({ id: h.id, label: shortLabel(h.textContent ?? "") })),
    );

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "0px 0px -70% 0px" },
    );
    nodes.forEach((n) => observer.observe(n));
    return () => observer.disconnect();
  }, []);

  return (
    <aside className="sticky top-24 hidden flex-col gap-[22px] xl:flex">
      {headings.length > 2 && (
        <div>
          <p className="ss-label pb-3">On this page</p>
          <nav
            aria-label="On this page"
            className="flex max-h-[calc(100vh-420px)] min-h-40 flex-col overflow-y-auto [scrollbar-width:thin]"
          >
            {headings.map((h) => (
              <a
                key={h.id}
                href={`#${h.id}`}
                aria-current={active === h.id ? "true" : undefined}
                className={cn(
                  "border-border text-muted-foreground hover:text-foreground block border-l-2 py-2 pl-3.5 text-sm leading-5",
                  active === h.id &&
                    "border-primary text-foreground font-semibold",
                )}
              >
                {h.label}
              </a>
            ))}
          </nav>
        </div>
      )}
      <div className="border-border flex flex-col gap-3 rounded-[22px] border p-[22px]">
        <p className="ss-label ss-label-rose">Compare yourself</p>
        <p className="text-[19px] leading-[1.2] font-[750] tracking-[-0.02em]">
          Your match rate, next to these averages.
        </p>
        <p className="ss-body text-sm leading-[22px]">
          Upload your Tinder or Hinge export. Identifiers are stripped in your
          browser before anything is sent.
        </p>
        <Link
          href="/upload"
          className={cn(marketingButton({ size: "lg" }), "w-full")}
        >
          Upload your data
        </Link>
        <Link href="/how-to-request-your-data" className="ss-link text-sm">
          How to get your export →
        </Link>
      </div>
    </aside>
  );
}
