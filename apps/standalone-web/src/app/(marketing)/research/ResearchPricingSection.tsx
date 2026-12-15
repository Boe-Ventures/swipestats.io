"use client";

import { useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/components/ui/lib/utils";
import { useDomain } from "@/domain/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useAnalytics } from "@/contexts/AnalyticsProvider";
import { marketingButton } from "../_components/marketing-ui";

type Tier = {
  name: string;
  id: string;
  apiTier: "STARTER" | "STANDARD" | "FRESH" | "PREMIUM" | null;
  price: string;
  quantity?: number;
  description: string;
  features: string[];
  /** Short qualifier shown after the name in the card label. */
  badge?: string;
  popular?: boolean;
  dark?: boolean;
  cta: string;
};

const tiers: Tier[] = [
  {
    name: "Starter",
    id: "starter",
    apiTier: "STARTER",
    price: "$15",
    description: "Test your hypothesis with real data.",
    features: [
      "10 profiles",
      "Email support",
      "Personal use",
      "Great for small projects",
    ],
    cta: "Buy dataset",
  },
  {
    name: "Standard",
    id: "standard",
    apiTier: "STANDARD",
    price: "$50",
    description: "The go-to for creators and researchers.",
    badge: "Best value",
    features: [
      "1,000 profiles",
      "Commercial use",
      "Publication rights",
      "$0.05 / profile",
    ],
    cta: "Buy dataset",
  },
  {
    name: "Fresh",
    id: "fresh",
    apiTier: "FRESH",
    price: "$150",
    description: "The most recent data available.",
    badge: "Most popular",
    popular: true,
    features: [
      "1,000 newest profiles",
      "Priority support",
      "Commercial + publication",
      "Latest dating trends",
    ],
    cta: "Buy dataset",
  },
  {
    name: "Premium",
    id: "premium",
    apiTier: "PREMIUM",
    price: "$300",
    description: "Serious research with statistical significance.",
    features: [
      "3,000 newest profiles",
      "Priority support",
      "Deep market analysis",
      "Commercial + publication",
    ],
    cta: "Buy dataset",
  },
  {
    name: "Academic",
    id: "academic",
    apiTier: null,
    price: "From $1,500",
    description: "A dataset scoped to your study, prepared with our team.",
    badge: "Institutions",
    dark: true,
    features: [
      "5,000+ profiles",
      "Dated read-only database snapshot",
      "Message data by agreement",
      "Help working with the data",
    ],
    cta: "Discuss your study",
  },
];

function Price({ price }: { price: string }) {
  const from = price.startsWith("From ");
  return (
    <p className="ss-num m-0 text-[44px]">
      {from && (
        <span className="mr-1.5 align-middle text-[16px] font-semibold tracking-normal">
          From
        </span>
      )}
      {from ? price.slice(5) : price}
    </p>
  );
}

function TierCard({
  tier,
  loadingTier,
  onCheckout,
  className,
  children,
}: {
  tier: Tier;
  loadingTier: string | null;
  onCheckout: (tier: Tier) => void;
  className?: string;
  children?: ReactNode;
}) {
  const isLoading = loadingTier === tier.id;

  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-5 rounded-[18px] p-7",
        tier.dark
          ? "ss-ink dark"
          : tier.popular
            ? "border-primary border-2 p-[27px]"
            : "border-border border",
        className,
      )}
    >
      <div className="flex flex-col gap-2">
        <p className={cn("ss-label", tier.popular && "ss-label-rose")}>
          {tier.name}
          {tier.badge && ` · ${tier.badge}`}
        </p>
        <Price price={tier.price} />
        <p className="ss-body text-[14px] leading-[22px]">{tier.description}</p>
      </div>

      {children}

      <ul className="m-0 flex flex-1 list-none flex-col gap-2 p-0">
        {tier.features.map((feature) => (
          <li
            key={feature}
            className="ss-body flex gap-2 text-[14px] leading-[22px]"
          >
            <Check
              className="text-primary mt-[3px] size-4 flex-none"
              aria-hidden
            />
            {feature}
          </li>
        ))}
      </ul>

      <button
        type="button"
        onClick={() => onCheckout(tier)}
        disabled={isLoading}
        className={cn(
          "w-full",
          tier.dark
            ? cn(
                marketingButton({ variant: "bare" }),
                "bg-foreground text-background hover:opacity-90",
              )
            : marketingButton({
                variant: tier.popular ? "primary" : "ghost",
              }),
          isLoading && "cursor-wait opacity-50",
        )}
      >
        {isLoading ? "Loading…" : tier.cta}
      </button>
    </div>
  );
}

export function ResearchPricingSection() {
  const [standardQuantity, setStandardQuantity] = useState(1);
  const [loadingTier, setLoadingTier] = useState<string | null>(null);
  const domain = useDomain();
  const { trackEvent } = useAnalytics();
  const availability = useQuery(domain.research.availability.queryOptions());

  const createCheckout = useMutation(
    domain.research.createCheckout.mutationOptions({
      onSuccess: (data) => {
        window.location.href = data.checkoutUrl;
      },
      onError: (error) => {
        console.error("Failed to create checkout:", error);
        alert("Failed to create checkout. Please try again.");
        setLoadingTier(null);
      },
    }),
  );

  const handleCheckout = (tier: Tier) => {
    if (tier.id === "academic") {
      trackEvent("dataset_academic_inquiry_clicked", {
        source: "research_pricing",
        price: tier.price,
      });
      window.location.href =
        "mailto:kris@swipestats.io?subject=Academic%20License%20Inquiry";
      return;
    }

    if (!tier.apiTier) return;

    setLoadingTier(tier.id);
    const price = Number(tier.price.replace(/[^0-9.]/g, ""));
    trackEvent("dataset_checkout_clicked", {
      tier: tier.apiTier,
      price,
      source: "research_pricing",
    });
    createCheckout.mutate({
      tier: tier.apiTier,
      quantity: tier.quantity ?? 1,
      surface: "research_pricing",
    });
  };

  const maxQuantity = availability.data?.maxQuantity ?? 1;
  const shownTiers = tiers.map((tier) =>
    tier.id === "standard"
      ? {
          ...tier,
          quantity: standardQuantity,
          price: `$${50 * standardQuantity}`,
          features: [
            `${(1000 * standardQuantity).toLocaleString("en-US")} profiles`,
            ...tier.features.slice(1),
          ],
        }
      : tier,
  );

  return (
    <section
      id="pricing"
      className="scroll-mt-20 pt-28 pb-16 max-[720px]:pt-16"
    >
      <div className="ss-wrap flex flex-col gap-12">
        <div className="flex flex-wrap items-end justify-between gap-x-16 gap-y-6">
          <div className="flex max-w-[640px] flex-col gap-5">
            <p className="ss-label ss-label-rose">Pricing</p>
            <h2 className="ss-title">Choose your dataset.</h2>
          </div>
          <p className="ss-body max-w-[420px]">
            Buy a fixed-size download, or work with us on a larger academic
            dataset. Not sure? Start with the free sample profile.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {shownTiers.map((tier) => (
            <TierCard
              key={tier.id}
              tier={tier}
              loadingTier={loadingTier}
              onCheckout={handleCheckout}
              className={
                tier.id === "academic"
                  ? "sm:col-span-2 xl:col-span-1"
                  : undefined
              }
            >
              {tier.id === "standard" && (
                <div className="flex flex-col gap-2">
                  <label
                    htmlFor="standard-quantity"
                    className="ss-label text-foreground"
                  >
                    Dataset size
                  </label>
                  <select
                    id="standard-quantity"
                    value={standardQuantity}
                    onChange={(event) =>
                      setStandardQuantity(Number(event.target.value))
                    }
                    className="border-border bg-background text-foreground focus-visible:ring-primary/40 h-10 w-full min-w-0 rounded-[10px] border px-3 text-[14px] focus-visible:ring-2 focus-visible:outline-none"
                  >
                    {Array.from({ length: 12 }, (_, index) => index + 1).map(
                      (quantity) => (
                        <option
                          key={quantity}
                          value={quantity}
                          disabled={quantity > maxQuantity}
                        >
                          {(quantity * 1000).toLocaleString("en-US")} profiles ·
                          ${quantity * 50}
                          {quantity > maxQuantity
                            ? " (currently unavailable)"
                            : ""}
                        </option>
                      ),
                    )}
                  </select>
                  <p className="ss-body text-[13px] leading-5">
                    Up to 12,000 Tinder profiles in one download, subject to
                    availability. Drawn from across our upload history at $0.05
                    per profile.
                  </p>
                </div>
              )}
            </TierCard>
          ))}
        </div>

        <div className="ss-cells grid-cols-1 md:grid-cols-2">
          <div className="flex flex-col gap-3 p-8 max-[720px]:p-6">
            <h3 className="ss-heading text-[19px] leading-7">
              Purchased datasets
            </h3>
            <p className="ss-body text-[15px] leading-6">
              Choose Starter, Standard, Fresh, or Premium. After checkout, use
              your emailed license key to download the JSONL file once it is
              ready. Each package contains a fixed number of profiles.
            </p>
          </div>
          <div className="flex flex-col gap-3 p-8 max-[720px]:p-6">
            <h3 className="ss-heading text-[19px] leading-7">
              Academic research packages
            </h3>
            <p className="ss-body text-[15px] leading-6">
              For larger studies, we agree on the profile count, fields, and
              delivery date with you. We can prepare a dated database snapshot
              with read-only access. Message-level data and later refreshes are
              agreed as part of your package.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
