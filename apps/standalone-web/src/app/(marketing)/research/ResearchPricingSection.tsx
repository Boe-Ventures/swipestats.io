"use client";

import { useState } from "react";
import { ArrowRight, Check, ChevronDown, Download, Minus } from "lucide-react";
import { cn } from "@/components/ui/lib/utils";
import { useDomain } from "@/domain/react";
import { useMutation } from "@tanstack/react-query";
import { useAnalytics } from "@/contexts/AnalyticsProvider";
import { marketingButton } from "../_components/marketing-ui";
import { SAMPLE_DOWNLOAD } from "./sample";
import type { PURCHASABLE_DATASET_TIERS } from "@/lib/validators";

type Tier = {
  name: string;
  id: string;
  apiTier: (typeof PURCHASABLE_DATASET_TIERS)[number] | null;
  price: string;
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
    name: "Standard",
    id: "standard",
    apiTier: "STANDARD",
    price: "$99",
    description: "The go-to for creators, journalists and researchers.",
    features: ["1,000 profiles", "Drawn from every year", "Email support"],
    cta: "Buy dataset",
  },
  {
    name: "Premium",
    id: "premium",
    apiTier: "PREMIUM",
    price: "$499",
    description: "The newest data, at a size that holds up statistically.",
    badge: "Recommended",
    popular: true,
    features: ["3,000 profiles", "The newest uploads", "Priority support"],
    cta: "Buy dataset",
  },
  {
    name: "Academic",
    id: "academic",
    apiTier: null,
    price: "From $1,999",
    description: "The full dataset for your study, prepared with our team.",
    badge: "Institutions",
    dark: true,
    features: [
      "The full dataset, 12,000+ profiles",
      "Dated read-only database snapshot",
      "Distribution to your students",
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

function CheckoutButton({
  tier,
  loadingTier,
  onCheckout,
  className,
}: {
  tier: Tier;
  loadingTier: string | null;
  onCheckout: (tier: Tier) => void;
  className?: string;
}) {
  const isLoading = loadingTier === tier.id;
  return (
    <button
      type="button"
      onClick={() => onCheckout(tier)}
      disabled={isLoading}
      className={cn(
        tier.dark
          ? cn(
              marketingButton({ variant: "bare" }),
              "bg-foreground text-background hover:opacity-90",
            )
          : marketingButton({ variant: tier.popular ? "primary" : "ghost" }),
        isLoading && "cursor-wait opacity-50",
        className,
      )}
    >
      {isLoading ? "Loading…" : tier.cta}
      {tier.dark && !isLoading && <ArrowRight className="size-4" aria-hidden />}
    </button>
  );
}

function FeatureList({ features }: { features: string[] }) {
  return (
    <ul className="m-0 flex flex-1 list-none flex-col gap-2 p-0">
      {features.map((feature) => (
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
  );
}

/** The free sample: one full profile record, downloadable without checkout. */
function FreeSampleCard() {
  return (
    <div className="border-border flex min-w-0 flex-col gap-5 rounded-[20px] border p-7 max-sm:p-6">
      <div className="flex flex-col gap-2">
        <p className="ss-label">Free sample</p>
        <Price price="$0" />
        <p className="ss-body text-[14px] leading-[22px]">
          One full profile record, in the same format as every dataset.
        </p>
      </div>
      <FeatureList
        features={[
          "1 complete profile",
          "Every field in the data model",
          "README with the schema",
        ]}
      />
      <a
        href={SAMPLE_DOWNLOAD}
        download
        className={cn(marketingButton({ variant: "ghost" }), "w-full")}
      >
        <Download className="size-4" aria-hidden />
        Download sample
      </a>
    </div>
  );
}

/** One plan inside the paid card. */
function PaidPlan({
  tier,
  loadingTier,
  onCheckout,
}: {
  tier: Tier;
  loadingTier: string | null;
  onCheckout: (tier: Tier) => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-col gap-2">
        <p className={cn("ss-label", tier.popular && "ss-label-rose")}>
          {tier.name}
          {tier.badge && ` · ${tier.badge}`}
        </p>
        <Price price={tier.price} />
        <p className="ss-body text-[14px] leading-[22px]">{tier.description}</p>
      </div>
      <FeatureList features={tier.features} />
      <CheckoutButton
        tier={tier}
        loadingTier={loadingTier}
        onCheckout={onCheckout}
        className="w-full"
      />
    </div>
  );
}

/** Full-width band for the custom academic package. */
function AcademicBand({
  tier,
  loadingTier,
  onCheckout,
}: {
  tier: Tier;
  loadingTier: string | null;
  onCheckout: (tier: Tier) => void;
}) {
  return (
    <div className="ss-ink dark flex flex-col gap-6 rounded-[20px] p-8 max-sm:p-6 lg:flex-row lg:items-center lg:gap-12">
      <div className="flex min-w-0 flex-col gap-2 lg:w-[300px] lg:flex-none">
        <p className="ss-label">
          {tier.name} · {tier.badge}
        </p>
        <Price price={tier.price} />
        <p className="ss-body text-[14px] leading-[22px]">{tier.description}</p>
      </div>
      <ul className="m-0 grid min-w-0 flex-1 list-none grid-cols-1 gap-x-8 gap-y-2 p-0 sm:grid-cols-2">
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
      <CheckoutButton
        tier={tier}
        loadingTier={loadingTier}
        onCheckout={onCheckout}
        className="flex-none max-lg:self-start"
      />
    </div>
  );
}

/* --------------------------------------------------------- comparison */

const planCols = ["Free sample", "Standard", "Premium", "Academic"];
const POPULAR_COL = 2;

type PlanRow = { label: string; cells: (string | boolean)[] };

const planGroups: { title: string; rows: PlanRow[] }[] = [
  {
    title: "The data",
    rows: [
      { label: "Price", cells: ["$0", "$99", "$499", "$1,999+"] },
      { label: "Profiles", cells: ["1", "1,000", "3,000", "12,000+"] },
      {
        label: "Data recency",
        cells: ["Sample", "Every year", "Newest", "Full history"],
      },
      {
        label: "Database snapshot",
        cells: [false, false, false, true],
      },
    ],
  },
  {
    title: "License and support",
    rows: [
      { label: "Commercial use", cells: [false, true, true, true] },
      { label: "Publication rights", cells: [false, true, true, true] },
      { label: "Student distribution", cells: [false, false, false, true] },
      { label: "Support", cells: [false, "Email", "Priority", "Priority"] },
    ],
  },
];

function PlanCell({ value }: { value: string | boolean }) {
  if (value === true)
    return (
      <>
        <Check className="text-primary mx-auto size-4" aria-hidden />
        <span className="sr-only">Included</span>
      </>
    );
  if (value === false)
    return (
      <>
        <Minus
          className="text-muted-foreground/60 mx-auto size-4"
          aria-hidden
        />
        <span className="sr-only">Not included</span>
      </>
    );
  return (
    <span className={cn(value === "Priority" && "text-primary font-semibold")}>
      {value}
    </span>
  );
}

function Comparison() {
  return (
    <details className="group/compare">
      <summary className="ss-link flex cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
        Compare every plan
        <ChevronDown
          className="size-4 transition-transform group-open/compare:rotate-180"
          aria-hidden
        />
      </summary>
      <div
        className="border-border relative mt-6 overflow-x-auto rounded-2xl border"
        role="region"
        aria-label="Plan comparison"
        tabIndex={0}
      >
        <table className="w-full min-w-[560px] border-collapse text-[14px]">
          <thead>
            <tr>
              <th className="bg-muted border-border sticky left-0 z-[1] border-b px-[18px] py-3.5 text-left">
                <span className="sr-only">Feature</span>
              </th>
              {planCols.map((c, i) => (
                <th
                  key={c}
                  scope="col"
                  className={cn(
                    "bg-muted border-border border-b px-[18px] py-3.5 text-center text-[13px] font-semibold whitespace-nowrap",
                    i === POPULAR_COL && "text-primary",
                  )}
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          {planGroups.map((group) => (
            <tbody key={group.title}>
              <tr>
                <th
                  scope="colgroup"
                  colSpan={planCols.length + 1}
                  className="bg-background border-border border-b px-[18px] pt-6 pb-3 text-left"
                >
                  <span className="ss-label ss-label-rose">{group.title}</span>
                </th>
              </tr>
              {group.rows.map((r) => (
                <tr key={r.label} className="group">
                  <th
                    scope="row"
                    className="bg-background group-hover:bg-muted border-border sticky left-0 z-[1] border-b px-[18px] py-3.5 text-left font-semibold whitespace-nowrap"
                  >
                    {r.label}
                  </th>
                  {r.cells.map((c, i) => (
                    <td
                      key={i}
                      className={cn(
                        "ss-mono group-hover:bg-muted text-muted-foreground border-border border-b px-[18px] py-3.5 text-center text-[13px] whitespace-nowrap",
                        i === POPULAR_COL && "bg-primary/[0.04]",
                      )}
                    >
                      <PlanCell value={c} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </details>
  );
}

export function ResearchPricingSection() {
  const [loadingTier, setLoadingTier] = useState<string | null>(null);
  const domain = useDomain();
  const { trackEvent } = useAnalytics();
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
      surface: "research_pricing",
    });
  };

  const plans = tiers.filter((tier) => !tier.dark);
  const academic = tiers.find((tier) => tier.dark);

  return (
    <section
      id="pricing"
      className="scroll-mt-20 pt-28 pb-28 max-[720px]:pt-16 max-[720px]:pb-16"
    >
      <div className="ss-wrap flex flex-col gap-12">
        <div className="flex flex-wrap items-end justify-between gap-x-16 gap-y-6">
          <div className="flex max-w-[640px] flex-col gap-5">
            <p className="ss-label ss-label-rose">Pricing</p>
            <h2 className="ss-title">Choose your dataset.</h2>
          </div>
          <p className="ss-body max-w-[420px]">
            Datasets arrive as JSONL, with a license key by email. Start with
            the free sample to see exactly what you get.
          </p>
        </div>

        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <FreeSampleCard />
            <div className="border-border flex min-w-0 flex-col gap-7 rounded-[20px] border p-7 max-sm:p-6">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <span className="bg-foreground text-background rounded-full px-3 py-1 text-[14px] font-semibold">
                  Datasets
                </span>
                <p className="ss-body text-[14px] leading-[22px]">
                  One-off purchase. Commercial use and publication rights
                  included.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 sm:gap-8">
                {plans.map((tier) => (
                  <PaidPlan
                    key={tier.id}
                    tier={tier}
                    loadingTier={loadingTier}
                    onCheckout={handleCheckout}
                  />
                ))}
              </div>
            </div>
          </div>

          {academic && (
            <AcademicBand
              tier={academic}
              loadingTier={loadingTier}
              onCheckout={handleCheckout}
            />
          )}
        </div>

        <Comparison />
      </div>
    </section>
  );
}
