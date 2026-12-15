"use client";

import type { ComponentProps } from "react";
import Link from "next/link";

import { cn } from "@/components/ui/lib/utils";
import { useAnalytics } from "@/contexts/AnalyticsProvider";
import { NewsletterSignup } from "../_components/NewsletterSignup";
import { marketingButton } from "../_components/marketing-ui";

type TrackedLinkProps = ComponentProps<typeof Link> &
  (
    | {
        event: "upload";
        source: "hero_existing_export" | "final_cta";
      }
    | {
        event: "reminder";
        source: "hero";
      }
  );

export function TrackedDataRequestLink({
  event,
  source,
  onClick,
  ...props
}: TrackedLinkProps) {
  const { trackEvent } = useAnalytics();

  return (
    <Link
      {...props}
      onClick={(clickEvent) => {
        if (event === "upload") {
          trackEvent("data_request_upload_clicked", { source });
        } else {
          trackEvent("data_request_reminder_clicked", { source });
        }
        onClick?.(clickEvent);
      }}
    />
  );
}

export function DataRequestReminderSignup({
  className,
}: {
  className?: string;
}) {
  const { trackEvent } = useAnalytics();

  return (
    <div
      className={className}
      onSubmitCapture={() =>
        trackEvent("data_request_reminder_clicked", {
          source: "reminder_form",
        })
      }
    >
      <NewsletterSignup
        topic="newsletter-general"
        source="data_request_reminder"
        autoFetch={false}
        buttonLabel="Remind me"
        placeholder="you@example.com"
        groupClassName="flex gap-2"
        inputClassName="h-12 min-w-0 flex-1 rounded-[10px] border border-(--ink-border) bg-white/[0.06] px-4 text-[15px] text-(--ink-foreground) placeholder:text-(--ink-muted-foreground) focus:border-rose-500 focus:outline-none"
        buttonClassName={cn(
          marketingButton({ variant: "primary" }),
          "h-12 flex-none py-0",
        )}
        errorClassName="mt-2 text-[13px] text-rose-300"
        successClassName="rounded-[10px] border border-(--ink-border) bg-white/[0.06] px-4 py-3 text-[15px] font-semibold text-(--ink-foreground)"
        successLabel="You're on the list. We'll nudge you when it's time to upload."
      />
    </div>
  );
}
