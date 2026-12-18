"use client";

import { Check, Mail } from "lucide-react";
import { marketingButton } from "@/app/(marketing)/_components/marketing-ui";
import { NewsletterSignup } from "@/app/(marketing)/_components/NewsletterSignup";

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

export function NewsletterCard({
  title = "Data-backed dating tips, once a week.",
  description = "No spam. Stats, tips and the occasional hot take.",
  buttonText = "Subscribe",
}: NewsletterCardProps) {
  return (
    <aside className="bg-muted flex flex-col gap-3.5 rounded-3xl px-6 py-7 sm:px-8">
      <div className="flex items-center gap-2.5">
        <span className="bg-background text-primary grid size-8 place-items-center rounded-[10px]">
          <Mail className="size-4" aria-hidden />
        </span>
        <p className="ss-label">The SwipeStats newsletter</p>
      </div>
      <p className="text-2xl leading-[1.1] font-[750] tracking-[-0.03em] text-balance">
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
        groupClassName="flex flex-wrap gap-2.5"
        inputClassName="border-border bg-background focus-visible:outline-primary h-12 min-w-0 flex-[1_1_200px] rounded-full border px-[18px] text-[15px] outline-offset-2 focus-visible:outline-2"
        buttonClassName={marketingButton({ variant: "primary", size: "lg" })}
        realButtonClassName={marketingButton({
          variant: "primary",
          size: "lg",
        })}
        errorClassName="text-primary mt-2 text-sm"
        renderSuccess={({ alreadySubscribed }) => (
          <div className="flex min-h-12 items-center gap-2.5 text-[15px] font-semibold">
            <span className="bg-primary grid size-7 place-items-center rounded-full text-white">
              <Check className="size-4" strokeWidth={2.5} aria-hidden />
            </span>
            {alreadySubscribed
              ? "You're already on the list."
              : "You're on the list. Check your inbox to confirm."}
          </div>
        )}
      />
    </aside>
  );
}
