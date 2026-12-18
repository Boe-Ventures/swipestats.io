"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { cn } from "@/components/ui/lib/utils";
import { withInternalUtm } from "@/lib/cta-links";
import {
  SWIPESTATS_PRICING,
  type BillingPeriod,
} from "@/lib/constants/pricing";
import { PlusCheckoutButton } from "./PlusCheckoutButton";

type Feature = { title: string; body: string };

const free: Feature[] = [
  {
    title: "Upload Tinder, Hinge or Raya",
    body: "Your export, anonymized in your browser.",
  },
  {
    title: "Every chart from your export",
    body: "Swipes, matches and messages over time.",
  },
  {
    title: "Your funnel and activity",
    body: "Where your matches stall, and when you swipe.",
  },
  {
    title: "No account needed",
    body: "Sign up only if you want to keep it.",
  },
];

const plusFeatures: Feature[] = [
  {
    title: "All demographic comparisons",
    body: "See where you rank against people like you.",
  },
  {
    title: "Advanced percentile rankings",
    body: "Exact percentiles for your match rate and replies.",
  },
  {
    title: "AI profile review and roast",
    body: "Honest notes on your photos, bio and prompts.",
  },
  {
    title: "The Swipe Guide",
    body: "What the data says about how people swipe.",
  },
];

const plus = SWIPESTATS_PRICING.PLUS;

function FeatureList({
  items,
  plusTone,
}: {
  items: Feature[];
  plusTone?: boolean;
}) {
  return (
    <ul className="m-0 flex list-none flex-col gap-[18px] p-0">
      {items.map((item) => (
        <li key={item.title} className="flex gap-3">
          <Check
            aria-hidden
            strokeWidth={2.25}
            className={cn(
              "mt-[3px] size-4 flex-none",
              plusTone ? "text-primary" : "text-muted-foreground",
            )}
          />
          <div className="flex flex-col gap-[3px]">
            <p className="m-0 text-[15px] font-semibold">{item.title}</p>
            <p className="text-muted-foreground m-0 text-[14px] leading-normal">
              {item.body}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

// Home pricing in the pricing-12 shape: one card, the SwipeStats+ price and
// checkout on the left, what Free includes and what Plus adds on the right.
export function PlusPricingCard() {
  const [period, setPeriod] = useState<BillingPeriod>("lifetime");
  const lifetime = period === "lifetime";

  return (
    <div className="flex flex-col items-center gap-10">
      <div
        role="group"
        aria-label="Billing"
        className="border-border inline-flex gap-0.5 rounded-full border p-[3px]"
      >
        {(["monthly", "lifetime"] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={period === value}
            onClick={() => setPeriod(value)}
            className={cn(
              "inline-flex items-center gap-2 rounded-full px-3 py-[7px] text-[13px] leading-none font-medium transition-colors",
              period === value
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {value === "monthly" ? "Monthly" : "Lifetime"}
            {value === "lifetime" && (
              <span className="ss-mono bg-primary text-primary-foreground rounded-full px-1.5 py-[3px] text-[10px]">
                launch price
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="border-border bg-border flex w-full max-w-[1120px] flex-wrap gap-px overflow-hidden rounded-3xl border shadow-[0_1px_2px_oklch(0_0_0/.04),0_24px_64px_-24px_oklch(0_0_0/.16)]">
        <div className="bg-card flex flex-[1_1_340px] flex-col gap-6 p-10 max-[720px]:p-6">
          <p className="ss-mono border-border text-muted-foreground m-0 inline-flex items-center gap-2 self-start rounded-full border px-3 py-1.5 text-[12px]">
            <i className="bg-primary size-1.5 rounded-full" />
            SwipeStats+
          </p>
          <div className="flex flex-col gap-2">
            <p className="m-0 flex items-baseline gap-2.5">
              <span className="ss-num text-[72px] leading-none">
                ${lifetime ? plus.lifetimeLaunchPrice : plus.monthly}
              </span>
              <span className="text-muted-foreground text-[16px]">
                {lifetime ? "once" : "/ month"}
              </span>
              {lifetime && (
                <s className="ss-mono text-muted-foreground text-[15px]">
                  ${plus.lifetime}
                </s>
              )}
            </p>
            <p className="text-muted-foreground m-0 text-[14px]">
              {lifetime
                ? `Pay once, keep it for good. Launch price, normally $${plus.lifetime}.`
                : "Billed monthly. Cancel any time."}
            </p>
          </div>
          <PlusCheckoutButton period={period}>
            Get SwipeStats+
          </PlusCheckoutButton>
          <p className="text-muted-foreground m-0 mt-auto text-[13px] leading-normal">
            Prices in USD. Checkout by Lemon Squeezy.
          </p>
        </div>

        <div className="bg-card grid flex-[2_1_560px] grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-x-10 gap-y-8 p-10 max-[720px]:p-6">
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <p className="m-0 text-[15px] font-semibold">Free, always</p>
              <Link
                href={withInternalUtm("/upload", {
                  medium: "homepage_pricing",
                  campaign: "upload_data",
                  content: "free_plan",
                })}
                className="text-primary inline-flex items-center gap-1 text-[14px] font-semibold hover:underline"
              >
                Upload your data
                <ArrowRight aria-hidden className="size-3.5" />
              </Link>
            </div>
            <FeatureList items={free} />
          </div>
          <div className="flex flex-col gap-5">
            <p className="m-0 text-[15px] font-semibold">SwipeStats+ adds</p>
            <FeatureList items={plusFeatures} plusTone />
          </div>
        </div>
      </div>
    </div>
  );
}
