import { useMemo, useSyncExternalStore } from "react";

import { authClient } from "@/server/better-auth/client";
import type { SwipestatsTier } from "@/server/db/schema";

type SubscriptionState = {
  tier: SwipestatsTier;
  effectiveTier: SwipestatsTier;
  isSubscribed: boolean;
  isLifetime: boolean;
  periodEnd: Date | null;
  isActive: boolean;
};

export function useSubscription() {
  const { data, ...sessionQuery } = authClient.useSession();
  // The browser can know the session before React has taken over the server's
  // markup. Match the server until then, or React throws that markup away.
  const hydrated = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
  const session = hydrated ? data : null;

  const subscription = useMemo((): SubscriptionState => {
    if (!session?.user) {
      return {
        tier: "FREE",
        effectiveTier: "FREE",
        isSubscribed: false,
        isLifetime: false,
        periodEnd: null,
        isActive: false,
      };
    }

    const { user } = session;

    // Determine if subscription is active
    const isLifetime = user.isLifetime ?? false;
    const periodEnd = user.subscriptionCurrentPeriodEnd
      ? new Date(user.subscriptionCurrentPeriodEnd)
      : null;
    const isActive = isLifetime || (periodEnd ? periodEnd > new Date() : false);

    // Compute effective tier (considering expiry)
    const storedTier = user.swipestatsTier ?? "FREE";
    const effectiveTier: SwipestatsTier = isActive ? storedTier : "FREE";

    return {
      tier: storedTier,
      effectiveTier,
      isSubscribed: effectiveTier !== "FREE",
      isLifetime,
      periodEnd,
      isActive,
    };
  }, [session]);

  return {
    ...subscription,
    session,
    refetch: sessionQuery.refetch,
    isLoading: !hydrated || sessionQuery.isPending,
  };
}
