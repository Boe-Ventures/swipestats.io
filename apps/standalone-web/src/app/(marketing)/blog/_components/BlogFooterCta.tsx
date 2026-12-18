"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { marketingButton } from "@/app/(marketing)/_components/marketing-ui";
import { withInternalUtm } from "@/lib/cta-links";

// The demo app shell pulls in the charts, so its code only loads when the
// band comes near the viewport.
const HeroDashboard = dynamic(
  () =>
    import("@/app/(marketing)/_components/HeroDashboard").then(
      (m) => m.HeroDashboard,
    ),
  { ssr: false },
);

/** End of every blog page: upload or learn how to get your data, with the demo dashboard rising from the bottom edge. The reminder signup lives in the site footer. */
export function BlogFooterCta() {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: "800px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section className="pt-6">
      <div className="ss-wrap">
        <div
          ref={ref}
          className="ss-ink relative overflow-hidden rounded-[28px] px-5 pt-14 text-center sm:px-12 sm:pt-16"
        >
          <div
            aria-hidden
            className="pointer-events-none absolute -bottom-80 left-1/2 h-[640px] w-[1100px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklch,var(--primary)_45%,transparent),transparent)]"
          />
          <div className="relative mx-auto flex max-w-[620px] flex-col items-center gap-4">
            <p className="ss-label text-primary!">Your own numbers</p>
            <h2 className="text-ink-foreground text-[clamp(32px,4vw,48px)] leading-[1.04] font-[750] tracking-[-0.035em] text-balance">
              Read the stats. Now see yours.
            </h2>
            <p className="text-ink-muted-foreground max-w-[500px] text-[17px] leading-[1.55]">
              Request your data from Tinder or Hinge, then upload it here to see
              your swipes, matches and conversations next to everyone
              else&apos;s.
            </p>
            <div className="mt-2.5 flex flex-wrap justify-center gap-3">
              <Link
                href={withInternalUtm("/upload", {
                  medium: "blog_footer_cta",
                  campaign: "blog_conversion",
                  content: "Upload your data",
                })}
                className={marketingButton({ variant: "primary", size: "lg" })}
              >
                Upload your data
              </Link>
              <Link
                href={withInternalUtm("/how-to-request-your-data", {
                  medium: "blog_footer_cta",
                  campaign: "blog_conversion",
                  content: "How to get your data",
                })}
                className={marketingButton({ variant: "white", size: "lg" })}
              >
                How to get your data
              </Link>
            </div>
          </div>
          <div
            className="dark relative mx-auto mt-12 h-[300px] max-w-[1080px] overflow-hidden [mask-image:linear-gradient(to_bottom,black_55%,transparent)] pt-8 sm:h-[380px]"
            aria-label="The SwipeStats dashboard with the demo profile"
          >
            {near && <HeroDashboard />}
          </div>
        </div>
      </div>
    </section>
  );
}
