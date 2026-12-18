"use client";

import { useState } from "react";
import { ArrowUpRight } from "lucide-react";

import { marketingButton } from "@/app/(marketing)/_components/marketing-ui";
import { InquiryDialog } from "@/components/inquiries/InquiryDialog";
import { cn } from "@/components/ui/lib/utils";
import { useSponsorTracking } from "@/hooks/use-sponsor-tracking";
import {
  ACTIVE_SPONSOR_CAMPAIGN,
  sponsorCampaignHref,
  type SponsorCampaign,
} from "@/lib/sponsorship";

export interface SponsorCardProps {
  campaign?: SponsorCampaign;
  className?: string;
}

export function SponsorCard({
  campaign = ACTIVE_SPONSOR_CAMPAIGN,
  className,
}: SponsorCardProps) {
  const { sponsorRef, trackClick } = useSponsorTracking(
    campaign,
    "blog-inline",
  );
  const isPaid = campaign.kind === "paid";
  const linksOut = isPaid || !campaign.href.startsWith("mailto:");
  const [inquiryOpen, setInquiryOpen] = useState(false);

  const ctaContent = (
    <>
      {campaign.ctaText}
      <ArrowUpRight className="size-4" />
    </>
  );

  return (
    <>
      <aside
        ref={sponsorRef}
        aria-label={
          isPaid ? `Sponsored by ${campaign.sponsorName}` : campaign.title
        }
        data-sponsor-card={campaign.id}
        className={cn(
          "ss-ink grid overflow-hidden rounded-3xl sm:grid-cols-[minmax(0,1fr)_200px]",
          className,
        )}
      >
        <div className="flex flex-col gap-3.5 p-6 sm:p-8">
          <div className="flex items-center justify-between gap-3">
            <p className="ss-label text-primary!">{campaign.eyebrow}</p>
            <span className="ss-mono border-ink-border text-ink-muted-foreground rounded-full border px-2.5 py-1 text-xs tracking-[0.04em]">
              {isPaid ? "SPONSORED" : "PARTNER"}
            </span>
          </div>
          <p className="text-ink-foreground text-[26px] leading-[1.1] font-[750] tracking-[-0.03em] text-balance sm:text-[28px]">
            {campaign.title}
          </p>
          <p className="text-ink-muted-foreground text-[15px] leading-[1.55]">
            {campaign.description}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 pt-1.5">
            {linksOut ? (
              <a
                href={sponsorCampaignHref(campaign, "blog-inline")}
                onClick={trackClick}
                target={isPaid ? "_blank" : undefined}
                rel={isPaid ? "sponsored noopener noreferrer" : undefined}
                className={marketingButton({ variant: "primary", size: "lg" })}
              >
                {ctaContent}
              </a>
            ) : (
              <button
                type="button"
                onClick={() => {
                  trackClick();
                  setInquiryOpen(true);
                }}
                className={marketingButton({ variant: "primary", size: "lg" })}
              >
                {ctaContent}
              </button>
            )}
            <span className="ss-mono text-ink-muted-foreground text-xs tracking-[0.04em]">
              {isPaid
                ? `Sponsored by ${campaign.sponsorName}`
                : "Direct partnership"}
            </span>
          </div>
        </div>
        <div className="border-ink-border flex flex-col justify-center border-t bg-white/[0.03] sm:border-t-0 sm:border-l">
          {campaign.proof.map((item, index) => (
            <div
              key={`${item.value}-${item.label}`}
              className={cn(
                "flex flex-col gap-1 px-6 py-[18px]",
                index > 0 && "border-ink-border border-t",
              )}
            >
              <span className="ss-num text-ink-foreground text-[30px]">
                {item.value}
              </span>
              <span className="ss-mono text-ink-muted-foreground text-xs">
                {item.label}
              </span>
            </div>
          ))}
        </div>
      </aside>
      {!isPaid && (
        <InquiryDialog
          kind="SPONSORSHIP"
          placement="blog-inline"
          open={inquiryOpen}
          onOpenChange={setInquiryOpen}
        />
      )}
    </>
  );
}
