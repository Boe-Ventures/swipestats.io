"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { ORPCError } from "@orpc/client";
import { authClient } from "@/server/better-auth/client";
import { useDomain } from "@/domain/react";
import { useAnalytics } from "@/contexts/AnalyticsProvider";
import { cn } from "@/components/ui/lib/utils";
import {
  SWIPESTATS_PRICING,
  type BillingPeriod,
} from "@/lib/constants/pricing";
import { marketingButton } from "./marketing-ui";

// Starts SwipeStats+ checkout straight from the home pricing card. Checkout
// needs a session, so visitors without one sign up first and come back here.
export function PlusCheckoutButton({
  period,
  children,
}: {
  period: BillingPeriod;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const domain = useDomain();
  const { trackEvent } = useAnalytics();
  const { data: session, isPending } = authClient.useSession();
  const [error, setError] = useState<string | null>(null);

  const checkout = useMutation(
    domain.billing.createCheckout.mutationOptions({
      onSuccess: (data) => window.location.assign(data.checkoutUrl),
      onError: (error) =>
        setError(
          error instanceof ORPCError && error.code === "CONFLICT"
            ? error.message
            : "Checkout didn't open. Please try again.",
        ),
    }),
  );

  // Session loading is not shown as busy: the server always renders it as
  // pending, so styling on it would mismatch at hydration. A click during
  // that moment is simply ignored.
  const busy = checkout.isPending || checkout.isSuccess;

  function start() {
    if (busy || isPending) return;
    trackEvent("upgrade_checkout_clicked", {
      tier: "PLUS",
      billingPeriod: period,
      price:
        period === "lifetime"
          ? SWIPESTATS_PRICING.PLUS.lifetimeLaunchPrice
          : SWIPESTATS_PRICING.PLUS.monthly,
      source: "pricing_page",
    });
    if (!session) {
      router.push(`/signup?returnTo=${encodeURIComponent("/#pricing")}`);
      return;
    }
    setError(null);
    checkout.mutate({
      tier: "PLUS",
      billingPeriod: period,
      surface: "pricing_page",
    });
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={start}
        aria-disabled={busy}
        className={cn(marketingButton(), busy && "cursor-progress")}
      >
        {checkout.isPending || checkout.isSuccess
          ? "Opening checkout…"
          : children}
      </button>
      {error && (
        <p role="alert" className="text-destructive m-0 text-[13px]">
          {error}
        </p>
      )}
    </div>
  );
}
