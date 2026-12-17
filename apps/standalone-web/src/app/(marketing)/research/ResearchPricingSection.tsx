"use client";

import { useState, type ReactNode } from "react";
import { ArrowRight, Check, ChevronDown, Minus } from "lucide-react";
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
      "Custom fields and time periods",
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

/** One cell of the joined plan panel. */
function PlanColumn({
  tier,
  loadingTier,
  onCheckout,
  children,
}: {
  tier: Tier;
  loadingTier: string | null;
  onCheckout: (tier: Tier) => void;
  children?: ReactNode;
}) {
  return (
    <div className="relative flex min-w-0 flex-col gap-5 p-7 max-sm:p-6">
      {tier.popular && (
        <span
          className="bg-primary absolute inset-x-0 top-0 h-[3px]"
          aria-hidden
        />
      )}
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

const planCols = [
  "Free sample",
  "Starter",
  "Standard",
  "Fresh",
  "Premium",
  "Academic",
];
const POPULAR_COL = 3;

type PlanRow = { label: string; cells: (string | boolean)[] };

const planGroups: { title: string; rows: PlanRow[] }[] = [
  {
    title: "The data",
    rows: [
      {
        label: "Price",
        cells: ["$0", "$15", "$50–$600", "$150", "$300", "$1,500+"],
      },
      {
        label: "Profiles",
        cells: ["1", "10", "1,000–12,000", "1,000", "3,000", "5,000+"],
      },
      {
        label: "Price / profile",
        cells: ["$0", "$1.50", "$0.05", "$0.15", "$0.10", "$0.30"],
      },
      {
        label: "Data recency",
        cells: ["Sample", "Mixed", "Mixed", "Newest", "Newest", "By request"],
      },
    ],
  },
  {
    title: "License and support",
    rows: [
      {
        label: "Commercial use",
        cells: [false, false, true, true, true, true],
      },
      {
        label: "Publication rights",
        cells: [false, false, true, true, true, true],
      },
      {
        label: "Student distribution",
        cells: [false, false, false, false, false, true],
      },
      {
        label: "Support",
        cells: [false, "Email", "Email", "Priority", "Priority", "Priority"],
      },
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
        <table className="w-full min-w-[760px] border-collapse text-[14px]">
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

  const plans = shownTiers.filter((tier) => !tier.dark);
  const academic = shownTiers.find((tier) => tier.dark);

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
            One-off downloads, delivered as JSONL with a license key by email.
            Not sure? Start with the free sample profile.
          </p>
        </div>

        <div className="flex flex-col gap-4">
          <div className="ss-cells grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
            {plans.map((tier) => (
              <PlanColumn
                key={tier.id}
                tier={tier}
                loadingTier={loadingTier}
                onCheckout={handleCheckout}
              >
                {tier.id === "standard" && (
                  <div className="flex flex-col gap-2">
                    <label htmlFor="standard-quantity" className="sr-only">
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
                            {(quantity * 1000).toLocaleString("en-US")} profiles
                            · ${quantity * 50}
                            {quantity > maxQuantity
                              ? " (currently unavailable)"
                              : ""}
                          </option>
                        ),
                      )}
                    </select>
                    <p className="ss-body text-[13px] leading-5">
                      Up to 12,000 profiles from across our upload history.
                    </p>
                  </div>
                )}
              </PlanColumn>
            ))}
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
