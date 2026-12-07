import { env } from "@/env";
import { captureException } from "@/server/clients/posthog.client";
import type { DatasetTier } from "./lemonSqueezy.service";

// Only operational fields belong here. Never pass customer or provider payloads.
export async function reportDatasetCheckoutFailure(context: {
  checkoutAttemptId: string;
  tier: DatasetTier;
  reason: "provider_error" | "request_exception" | "missing_checkout_url";
  statusCode: number | null;
}): Promise<void> {
  try {
    await captureException(
      new Error("Dataset checkout failed"),
      `dataset_checkout:${context.checkoutAttemptId}`,
      {
        feature: "dataset_checkout",
        checkoutAttemptId: context.checkoutAttemptId,
        tier: context.tier,
        reason: context.reason,
        statusCode: context.statusCode,
        environment: env.NEXT_PUBLIC_IS_PRODUCTION
          ? "production"
          : "non-production",
        $process_person_profile: false,
        $geoip_disable: true,
      },
    );
  } catch {
    // Alerting cannot replace the checkout error or leak the rejected payload.
    console.error("[PostHog] Dataset checkout error reporting failed");
  }
}
