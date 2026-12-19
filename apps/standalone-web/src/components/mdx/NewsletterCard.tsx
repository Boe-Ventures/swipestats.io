"use client";

import { Check, Mail } from "lucide-react";
import { marketingButton } from "@/app/(marketing)/_components/marketing-ui";
import { NewsletterSignup } from "@/app/(marketing)/_components/NewsletterSignup";
import { cn } from "@/components/ui/lib/utils";

interface NewsletterCardProps {
  title?: string;
  description?: string;
  buttonText?: string;
  /** Kept for old posts; not shown. */
  features?: Array<{
    label: string;
    description?: string;
  }>;
}

/** A small weekly issue: subject line, a match-rate chart, body lines. */
function IssuePreview() {
  const bars = [38, 52, 44, 70, 58, 86, 64];
  return (
    <div className="border-border bg-background w-full rotate-[-1.5deg] rounded-2xl border p-4 shadow-[0_16px_36px_oklch(0.2_0.02_286/0.12)]">
      <div className="text-muted-foreground flex items-center justify-between font-mono text-[10px] tracking-[0.08em] uppercase">
        <span>SwipeStats weekly</span>
        <Mail className="size-3.5" />
      </div>
      <p className="mt-3 text-[15px] leading-snug font-bold tracking-[-0.02em]">
        Why 5.3% is a normal match rate
      </p>
      <div className="bg-muted mt-3 flex h-16 items-end gap-1.5 rounded-xl p-2.5">
        {bars.map((height, i) => (
          <span
            key={i}
            className={cn(
              "flex-1 rounded-t-[3px]",
              i === 5 ? "bg-primary" : "bg-primary/25",
            )}
            style={{ height: `${height}%` }}
          />
        ))}
      </div>
      <div className="mt-3 flex flex-col gap-1.5" aria-hidden>
        <span className="bg-muted h-1.5 w-full rounded-full" />
        <span className="bg-muted h-1.5 w-11/12 rounded-full" />
        <span className="bg-muted h-1.5 w-3/5 rounded-full" />
      </div>
    </div>
  );
}

export function NewsletterCard({
  title = "Data-backed dating tips, once a week.",
  description = "One chart from real swipe data each week, and what to do about it.",
  buttonText = "Subscribe",
}: NewsletterCardProps) {
  return (
    <aside className="border-border bg-background grid overflow-hidden rounded-3xl border sm:grid-cols-[minmax(0,1fr)_264px]">
      <div className="flex flex-col gap-3.5 px-6 py-7 sm:p-8">
        <div className="flex items-center gap-2.5">
          <span className="bg-muted text-primary grid size-8 place-items-center rounded-[10px]">
            <Mail className="size-4" aria-hidden />
          </span>
          <p className="ss-label">The SwipeStats newsletter</p>
        </div>
        <p className="text-[26px] leading-[1.1] font-[750] tracking-[-0.03em] text-balance">
          {title}
        </p>
        <p className="text-muted-foreground text-[15px] leading-[1.6]">
          {description}
        </p>
        <NewsletterSignup
          topic="newsletter-general"
          source="blog_newsletter_card"
          buttonLabel={buttonText}
          realButtonLabel={buttonText}
          loadingLabel="…"
          placeholder="you@example.com"
          formClassName="pt-1.5"
          groupClassName="flex flex-wrap gap-2.5"
          inputClassName="border-border bg-background focus-visible:outline-primary h-12 min-w-0 flex-[1_1_200px] rounded-full border px-[18px] text-[15px] outline-offset-2 focus-visible:outline-2"
          buttonClassName={marketingButton({ variant: "primary", size: "lg" })}
          realButtonClassName={marketingButton({
            variant: "primary",
            size: "lg",
          })}
          errorClassName="text-primary mt-2 text-sm"
          renderSuccess={({ alreadySubscribed }) => (
            <div className="flex min-h-12 items-center gap-2.5 pt-1.5 text-[15px] font-semibold">
              <span className="bg-primary grid size-7 place-items-center rounded-full text-white">
                <Check className="size-4" strokeWidth={2.5} aria-hidden />
              </span>
              {alreadySubscribed
                ? "You're already on the list."
                : "You're on the list. Check your inbox to confirm."}
            </div>
          )}
        />
        <p className="ss-mono text-muted-foreground text-xs">
          No spam. Unsubscribe in one click.
        </p>
      </div>
      <div
        aria-hidden
        className="bg-muted hidden items-center justify-center p-7 sm:flex"
      >
        <IssuePreview />
      </div>
    </aside>
  );
}
