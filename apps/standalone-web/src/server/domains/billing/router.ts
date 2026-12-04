import { CONSENT_VERSION } from "@/lib/analytics/consent";
import { eq } from "drizzle-orm";

import { z } from "zod";

import { readAcquisition } from "@/lib/analytics/acquisition";
import { billingCheckoutTable, userTable } from "@/server/db/schema";
import {
  getEffectiveTier,
  getFeatureLimits,
} from "@/server/services/gating.service";
import {
  createUpgradeCheckout,
  getSubscriptionDetails,
} from "@/server/services/lemonSqueezy.service";
import {
  billingPeriodSchema,
  paidTierSchema,
  subscriptionCheckoutSurfaceSchema,
} from "@/lib/validators";
import { trackServerEvent } from "@/server/services/analytics.service";

import { protectedProcedure } from "../procedure";

export const billingRouter = {
  // Also available to guest sessions, whose consent is deliberately local-only.
  clearAcquisition: protectedProcedure.handler(async ({ context: ctx }) => {
    await ctx.db
      .update(billingCheckoutTable)
      .set({ acquisition: null })
      .where(eq(billingCheckoutTable.userId, ctx.session.user.id));
    return { cleared: true };
  }),
  // Get current subscription status
  getStatus: protectedProcedure.handler(async ({ context: ctx }) => {
    const user = await ctx.db.query.userTable.findFirst({
      where: eq(userTable.id, ctx.session.user.id),
    });

    if (!user) throw new Error("User not found");

    return {
      tier: getEffectiveTier(user),
      storedTier: user.swipestatsTier,
      isLifetime: user.isLifetime,
      currentPeriodEnd: user.subscriptionCurrentPeriodEnd,
      hasActiveSubscription: getEffectiveTier(user) !== "FREE",
      features: getFeatureLimits(user),
    };
  }),

  // Create checkout session for upgrade
  createCheckout: protectedProcedure
    .input(
      z.object({
        tier: paidTierSchema,
        billingPeriod: billingPeriodSchema,
        surface: subscriptionCheckoutSurfaceSchema.optional(),
        acquisition: z.unknown().optional(),
        acquisitionConsentVersion: z.number().optional(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      // Username-only accounts can still have an internal placeholder email.
      const email =
        ctx.session.user.isAnonymous === true ||
        ctx.session.user.email
          ?.toLowerCase()
          .endsWith("@anonymous.swipestats.io")
          ? undefined
          : (ctx.session.user.email ?? undefined);

      const checkout = await createUpgradeCheckout(
        ctx.session.user.id,
        email,
        input.tier,
        input.billingPeriod,
        input.surface,
        ctx.headers.get("sec-gpc") === "1" ||
          input.acquisitionConsentVersion !== CONSENT_VERSION ||
          ctx.analyticsConsent?.preferences.analytics === false
          ? null
          : readAcquisition(input.acquisition),
      );

      trackServerEvent(
        ctx.session.user.id,
        "billing_checkout_created",
        {
          productLine: "subscription",
          billingProvider: checkout.billingProvider,
          checkoutAttemptId: checkout.checkoutAttemptId,
          surface: input.surface ?? "unknown",
          tier: input.tier,
          billingPeriod: input.billingPeriod,
          amount: checkout.amount,
          currency: checkout.currency,
          providerVariantId: checkout.providerVariantId,
          testMode: checkout.testMode,
        },
        { consent: ctx.analyticsConsent },
      );

      return { checkoutUrl: checkout.checkoutUrl };
    }),

  // Get customer portal URL (for managing subscription)
  getPortalUrl: protectedProcedure.handler(async ({ context: ctx }) => {
    const user = await ctx.db.query.userTable.findFirst({
      where: eq(userTable.id, ctx.session.user.id),
    });

    if (!user?.subscriptionProviderId) {
      return { portalUrl: null };
    }

    // Fetch subscription details which includes pre-signed portal URL
    const subscriptionDetails = await getSubscriptionDetails(
      user.subscriptionProviderId,
    );

    return {
      portalUrl: subscriptionDetails?.customerPortalUrl ?? null,
    };
  }),

  // Get full subscription status including LemonSqueezy details
  getFullStatus: protectedProcedure.handler(async ({ context: ctx }) => {
    const user = await ctx.db.query.userTable.findFirst({
      where: eq(userTable.id, ctx.session.user.id),
    });

    if (!user) throw new Error("User not found");

    const baseStatus = {
      tier: getEffectiveTier(user),
      storedTier: user.swipestatsTier,
      isLifetime: user.isLifetime,
      currentPeriodEnd: user.subscriptionCurrentPeriodEnd,
      hasActiveSubscription: getEffectiveTier(user) !== "FREE",
      features: getFeatureLimits(user),
    };

    // If user has a subscription, fetch additional details from LemonSqueezy
    if (user.subscriptionProviderId && !user.isLifetime) {
      const subscriptionDetails = await getSubscriptionDetails(
        user.subscriptionProviderId,
      );

      return {
        ...baseStatus,
        subscription: subscriptionDetails
          ? {
              status: subscriptionDetails.status,
              statusFormatted: subscriptionDetails.statusFormatted,
              productName: subscriptionDetails.productName,
              variantName: subscriptionDetails.variantName,
              cardBrand: subscriptionDetails.cardBrand,
              cardLastFour: subscriptionDetails.cardLastFour,
              renewsAt: subscriptionDetails.renewsAt,
              endsAt: subscriptionDetails.endsAt,
              cancelled: subscriptionDetails.cancelled,
              customerPortalUrl: subscriptionDetails.customerPortalUrl,
              updatePaymentMethodUrl:
                subscriptionDetails.updatePaymentMethodUrl,
            }
          : null,
      };
    }

    return {
      ...baseStatus,
      subscription: null,
    };
  }),
};
