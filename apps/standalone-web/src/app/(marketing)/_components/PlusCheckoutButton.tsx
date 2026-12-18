"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { authClient } from "@/server/better-auth/client";
import { useDomain } from "@/domain/react";
import { useAnalytics } from "@/contexts/AnalyticsProvider";
import { cn } from "@/components/ui/lib/utils";
import {
  SWIPESTATS_PRICING,
  type BillingPeriod,
} from "@/lib/constants/pricing";
import { marketingButton } from "./marketing-ui";

// Starts SwipeStats+ checkout straight from the home pricing cards. Checkout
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
      onError: () => setError("Checkout didn't open. Please try again."),
    }),
  );

  const busy = isPending || checkout.isPending || checkout.isSuccess;

  function start() {
    if (busy) return;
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
    <div className="mt-3 flex flex-col gap-2">
      <button
        type="button"
        onClick={start}
        aria-disabled={busy}
        className={cn(
          marketingButton({
            variant: period === "lifetime" ? "primary" : "ghost",
          }),
          "w-full",
          busy && "cursor-progress",
        )}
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
