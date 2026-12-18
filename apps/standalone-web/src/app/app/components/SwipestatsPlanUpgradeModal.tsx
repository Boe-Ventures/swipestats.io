"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { Check, Loader2 } from "lucide-react";
import { SimpleDialog } from "@/components/ui/dialog";
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/components/ui/lib/utils";
import { useDomain } from "@/domain/react";
import { useAnalytics } from "@/contexts/AnalyticsProvider";
import { useSubscription } from "@/hooks/useSubscription";
import { authClient } from "@/server/better-auth/client";
import {
  SWIPESTATS_PRICING,
  type BillingPeriod,
} from "@/lib/constants/pricing";

interface SwipestatsPlanUpgradeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const plus = SWIPESTATS_PRICING.PLUS;

const features = [
  "All demographic comparisons",
  "Advanced percentile rankings",
  "AI profile review and roast",
  "The Swipe Guide",
];

const plans: {
  period: BillingPeriod;
  label: string;
  price: number;
  unit: string;
  note: string;
}[] = [
  {
    period: "lifetime",
    label: "Lifetime",
    price: plus.lifetimeLaunchPrice,
    unit: "once",
    note: "Pay once, keep it for good.",
  },
  {
    period: "monthly",
    label: "Monthly",
    price: plus.monthly,
    unit: "/ month",
    note: "Cancel any time.",
  },
];

// The SwipeStats+ upgrade dialog: pick Lifetime or Monthly, then one checkout
// button. Lifetime is preselected, matching the home pricing card.
export function SwipestatsPlanUpgradeModal({
  open,
  onOpenChange,
}: SwipestatsPlanUpgradeModalProps) {
  const { effectiveTier } = useSubscription();
  const hasPlus = effectiveTier === "PLUS" || effectiveTier === "ELITE";

  return (
    <SimpleDialog
      open={open}
      onOpenChange={onOpenChange}
      title={hasPlus ? "You have SwipeStats+" : "See how you compare"}
      description={
        hasPlus
          ? "Every comparison, ranking and the AI review are unlocked."
          : "SwipeStats+ adds comparisons, rankings and an AI review of your profile."
      }
      size="lg"
    >
      {hasPlus ? <PlusActive /> : <PlanPicker />}
    </SimpleDialog>
  );
}

function FeatureList() {
  return (
    <ul className="m-0 grid list-none grid-cols-1 gap-2.5 p-0 sm:grid-cols-2">
      {features.map((feature) => (
        <li key={feature} className="flex gap-2.5 text-sm">
          <Check
            aria-hidden
            strokeWidth={2.25}
            className="text-primary mt-0.5 size-4 flex-none"
          />
          {feature}
        </li>
      ))}
    </ul>
  );
}

function PlusActive() {
  return (
    <div className="flex flex-col gap-6">
      <FeatureList />
      <ButtonLink href="/app/dashboard" className="self-start">
        Go to your dashboard
      </ButtonLink>
    </div>
  );
}

function PlanPicker() {
  const router = useRouter();
  const pathname = usePathname();
  const domain = useDomain();
  const { trackEvent } = useAnalytics();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const [period, setPeriod] = useState<BillingPeriod>("lifetime");
  const [error, setError] = useState<string | null>(null);

  const selected = plans.find((p) => p.period === period)!;

  const checkout = useMutation(
    domain.billing.createCheckout.mutationOptions({
      onSuccess: (data) => window.location.assign(data.checkoutUrl),
      onError: () => setError("Checkout didn't open. Please try again."),
    }),
  );
  const opening = checkout.isPending || checkout.isSuccess;

  function pick(next: BillingPeriod) {
    setPeriod(next);
    trackEvent("upgrade_plan_selected", {
      tier: "PLUS",
      billingPeriod: next,
      price: plans.find((p) => p.period === next)!.price,
    });
  }

  function start() {
    if (opening || sessionPending) return;
    trackEvent("upgrade_checkout_clicked", {
      tier: "PLUS",
      billingPeriod: period,
      price: selected.price,
      source: "feature_gate",
    });
    if (!session) {
      router.push(`/signup?returnTo=${encodeURIComponent(pathname)}`);
      return;
    }
    setError(null);
    checkout.mutate({
      tier: "PLUS",
      billingPeriod: period,
      surface: "upgrade_modal",
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div
        role="radiogroup"
        aria-label="Plan"
        className="flex flex-wrap gap-3 pt-2"
      >
        {plans.map((plan) => {
          const on = plan.period === period;
          return (
            <button
              key={plan.period}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => pick(plan.period)}
              className={cn(
                "bg-card relative flex flex-[1_1_220px] flex-col gap-1.5 rounded-2xl border p-5 text-left transition-shadow",
                on
                  ? "border-foreground ring-foreground ring-1"
                  : "border-border hover:border-foreground/40",
              )}
            >
              {plan.period === "lifetime" && (
                <span className="bg-primary text-primary-foreground absolute -top-2.5 left-4 rounded-full px-2 py-0.5 font-mono text-[10px] tracking-wide uppercase">
                  Launch price
                </span>
              )}
              <span
                aria-hidden
                className={cn(
                  "absolute top-[18px] right-[18px] size-[18px] rounded-full border",
                  on ? "border-foreground border-[5px]" : "border-border",
                )}
              />
              <span className="text-sm font-semibold">{plan.label}</span>
              <span className="flex items-baseline gap-2">
                <span className="text-[34px] leading-none font-bold tracking-tight tabular-nums">
                  ${plan.price}
                </span>
                <span className="text-muted-foreground text-[13px]">
                  {plan.unit}
                </span>
                {plan.period === "lifetime" && (
                  <s className="text-muted-foreground font-mono text-xs">
                    ${plus.lifetime}
                  </s>
                )}
              </span>
              <span className="text-muted-foreground text-[13px]">
                {plan.note}
              </span>
            </button>
          );
        })}
      </div>

      <div className="border-border border-t pt-5">
        <FeatureList />
      </div>

      <div className="flex flex-col gap-2.5">
        <Button size="lg" onClick={start} aria-disabled={opening}>
          {opening ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden />
              Opening checkout…
            </>
          ) : (
            `Continue to checkout · $${selected.price}${
              period === "monthly" ? " a month" : ""
            }`
          )}
        </Button>
        {error && (
          <p role="alert" className="text-destructive m-0 text-center text-sm">
            {error}
          </p>
        )}
        <p className="text-muted-foreground m-0 text-center text-[13px]">
          Secure checkout by Lemon Squeezy. Your free insights stay free.
        </p>
      </div>
    </div>
  );
}
