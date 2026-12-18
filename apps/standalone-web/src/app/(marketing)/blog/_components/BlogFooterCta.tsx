"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";

import { marketingButton } from "@/app/(marketing)/_components/marketing-ui";
import { NewsletterSignup } from "@/app/(marketing)/_components/NewsletterSignup";

// The demo app shell pulls in the charts, so its code only loads when the
// band comes near the viewport.
const HeroDashboard = dynamic(
  () =>
    import("@/app/(marketing)/_components/HeroDashboard").then(
      (m) => m.HeroDashboard,
    ),
  { ssr: false },
);

/** End of every blog page: the reminder signup, with the demo dashboard rising from the bottom edge. */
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
            <p className="ss-label text-primary!">Not ready to upload?</p>
            <h2 className="text-ink-foreground text-[clamp(32px,4vw,48px)] leading-[1.04] font-[750] tracking-[-0.035em] text-balance">
              Get a reminder in 3 days.
            </h2>
            <p className="text-ink-muted-foreground max-w-[480px] text-[17px] leading-[1.55]">
              Leave your email and we&apos;ll send a reminder, plus a
              data-backed dating tip each week.
            </p>
            <NewsletterSignup
              topic="newsletter-general"
              source="general_newsletter_cta"
              buttonLabel="Remind me"
              realButtonLabel="Remind me"
              loadingLabel="…"
              placeholder="you@example.com"
              formClassName="mt-2.5 w-full max-w-[480px]"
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
                <div className="text-ink-foreground mt-2.5 flex min-h-12 items-center gap-2.5 text-[15px] font-semibold">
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
