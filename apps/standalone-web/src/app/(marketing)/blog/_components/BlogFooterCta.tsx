"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";

import { marketingButton } from "@/app/(marketing)/_components/marketing-ui";
import { NewsletterSignup } from "@/app/(marketing)/_components/NewsletterSignup";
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

/** End of every blog page: upload or learn how to get your data, a reminder signup for people still waiting on their export, and the demo dashboard rising from the bottom edge. */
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
          className="ss-ink relative overflow-hidden rounded-[28px] px-5 pt-16 text-center sm:px-12 sm:pt-[72px]"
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
            <div className="border-ink-border mt-8 flex w-full flex-col items-center gap-3 border-t pt-8">
              <p className="text-ink-foreground text-[15px] font-semibold">
                Waiting on your export?
              </p>
              <p className="text-ink-muted-foreground max-w-[440px] text-[15px] leading-[1.55]">
                It can take a few days to arrive. Leave your email and
                we&apos;ll remind you in 3 days, plus a data-backed dating tip
                each week.
              </p>
              <NewsletterSignup
                topic="newsletter-general"
                source="general_newsletter_cta"
                buttonLabel="Remind me"
                realButtonLabel="Remind me"
                loadingLabel="…"
                placeholder="you@example.com"
                formClassName="mt-1 w-full max-w-[480px]"
                groupClassName="flex flex-wrap justify-center gap-2.5"
                inputClassName="border-ink-border text-ink-foreground placeholder:text-ink-muted-foreground focus-visible:outline-primary h-12 min-w-0 flex-[1_1_260px] rounded-full border bg-white/[0.06] px-5 text-[15px] outline-offset-2 focus-visible:outline-2"
                buttonClassName={marketingButton({
                  variant: "primary",
                  size: "lg",
                })}
                realButtonClassName={marketingButton({
                  variant: "primary",
                  size: "lg",
                })}
                errorClassName="mt-2 text-sm text-rose-300"
                renderSuccess={({ alreadySubscribed }) => (
                  <div className="text-ink-foreground mt-1 flex min-h-12 items-center gap-2.5 text-[15px] font-semibold">
                    <span className="bg-primary grid size-7 place-items-center rounded-full text-white">
                      <Check className="size-4" strokeWidth={2.5} aria-hidden />
                    </span>
                    {alreadySubscribed
                      ? "You're already on the list."
                      : "You're on the list. Check your inbox to confirm."}
                  </div>
                )}
              />
              <p className="ss-mono text-ink-muted-foreground text-xs">
                No spam. Unsubscribe in one click.
              </p>
            </div>
          </div>
          <div
            className="dark relative mx-auto mt-14 h-[300px] max-w-[1080px] overflow-hidden [mask-image:linear-gradient(to_bottom,black_55%,transparent)] pt-8 sm:h-[380px]"
            aria-label="The SwipeStats dashboard with the demo profile"
          >
            {near && <HeroDashboard />}
          </div>
        </div>
      </div>
    </section>
  );
}
