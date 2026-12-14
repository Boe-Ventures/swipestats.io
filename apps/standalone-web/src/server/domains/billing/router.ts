import { resolveAttribution } from "@/server/services/attribution-context.service";
import {
  clearAttributionForUser,
  paymentAnalyticsContext,
} from "@/server/services/campaign-conversion.service";
import { eq } from "drizzle-orm";

import { z } from "zod";

import { userTable } from "@/server/db/schema";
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
  clearAcquisition: protectedProcedure
    .input(
      z.object({ analytics: z.boolean(), advertising: z.boolean() }).optional(),
    )
    .handler(async ({ context: ctx, input }) => {
      await clearAttributionForUser(ctx.session.user.id, input);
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
        attribution: z.unknown().optional(),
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

      const attribution = resolveAttribution(
        input.attribution,
        ctx.headers,
        ctx.analyticsConsent,
      );
      const checkout = await createUpgradeCheckout(
        ctx.session.user.id,
        email,
        input.tier,
        input.billingPeriod,
        input.surface,
        attribution,
      );

      const analytics = await paymentAnalyticsContext(
        checkout.checkoutAttemptId,
        ctx.session.user.id,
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
        {
          ...analytics,
          eventId: checkout.checkoutAttemptId,
        },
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
