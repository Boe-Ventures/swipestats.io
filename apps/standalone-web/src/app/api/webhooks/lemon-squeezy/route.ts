import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { waitUntil } from "@vercel/functions";
import { z } from "zod";

import { db } from "@/server/db";
import { userTable } from "@/server/db/schema";
import {
  verifyWebhookSignature,
  getTierFromVariantId,
  getOrderDetails,
  getDatasetTierFromVariant,
  DATASET_PRODUCTS,
  validateDatasetLicenseKey,
  SWIPESTATS_PRODUCTS,
} from "@/server/services/lemonSqueezy.service";
import {
  ensureDatasetExportForLicense,
  generateDatasetForExport,
} from "@/server/services/datasetExport.service";
import { trackServerEvent } from "@/server/services/analytics.service";
import { attributionFromMetadata } from "@/lib/analytics/checkoutAttribution";

// Enhanced logging helper
function formatDate(dateString: string | null | undefined): string {
  if (!dateString) return "N/A";
  const date = new Date(dateString);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function logWebhookEvent(
  eventName: string,
  userId: string,
  details: {
    action: string;
    tierChange?: { from?: string; to: string };
    billing?: string;
    periodStart?: string;
    periodEnd?: string;
    testMode: boolean;
    reason?: string;
  },
) {
  const emoji =
    {
      order_created: "💳",
      order_refunded: "↩️",
      subscription_created: "✨",
      subscription_updated: "🔄",
      subscription_cancelled: "⏸️",
      subscription_expired: "❌",
      subscription_resumed: "▶️",
    }[eventName] || "📦";

  const testModeIndicator = details.testMode ? "🧪 TEST MODE" : "";

  console.log(
    `\n${emoji} [Webhook] ${eventName.toUpperCase()} ${testModeIndicator}`,
  );
  console.log(`  └─ User: ${userId}`);

  if (details.tierChange) {
    const from = details.tierChange.from || "FREE";
    const to = details.tierChange.to;
    const billing = details.billing ? ` (${details.billing})` : "";
    console.log(`  └─ Tier: ${from} → ${to}${billing}`);
  }

  if (details.periodStart && details.periodEnd) {
    console.log(
      `  └─ Period: ${formatDate(details.periodStart)} - ${formatDate(details.periodEnd)}`,
    );
  } else if (details.periodEnd) {
    console.log(`  └─ Access Until: ${formatDate(details.periodEnd)}`);
  }

  if (details.reason) {
    console.log(`  └─ Reason: ${details.reason}`);
  }

  console.log(`  └─ Action: ${details.action}\n`);
}

/**
 * The parts of a Lemon Squeezy webhook body we read. `event_name` stays a
 * string: Lemon Squeezy also sends events we do not handle (for example
 * `subscription_payment_success`), which fall through to the default branch.
 * Handled events: order_created, order_refunded, subscription_created,
 * subscription_updated, subscription_cancelled, subscription_expired,
 * subscription_resumed, license_key_created.
 */
const webhookPayloadSchema = z.object({
  meta: z.object({
    event_name: z.string(),
    test_mode: z.boolean().optional(),
    // Loose: consented ad details travel here too (attributionFromMetadata).
    custom_data: z
      .looseObject({
        user_id: z.string().optional(),
        checkout_attempt_id: z.string().optional(),
      })
      .nullish(),
  }),
  data: z.object({
    id: z.string(),
    attributes: z.object({
      // Order attributes (order_created, order_refunded).
      // See: https://docs.lemonsqueezy.com/api/orders#the-order-object
      first_order_item: z.object({ variant_id: z.number() }).optional(),
      status: z.string().optional(),
      total_usd: z.number().optional(), // Amount charged, in USD cents
      // License key attributes (license_key_created).
      order_id: z.number().optional(),
      product_id: z.number().optional(),
      key: z.string().optional(),
      expires_at: z.string().nullish(),
      // Subscription attributes (subscription_* events).
      // See: https://docs.lemonsqueezy.com/api/subscriptions#the-subscription-object
      variant_id: z.number().optional(),
      renews_at: z.string().nullish(), // Next renewal date (active subscriptions)
      ends_at: z.string().nullish(), // End date (cancelled subscriptions)
    }),
  }),
});

export async function POST(request: Request) {
  try {
    // 1. Get raw body and signature
    const rawBody = await request.text();
    const signature = request.headers.get("X-Signature");
    const eventNameHeader = request.headers.get("X-Event-Name");

    if (!signature) {
      return NextResponse.json({ error: "Missing signature" }, { status: 401 });
    }

    // 2. Verify signature
    const isValid = verifyWebhookSignature(rawBody, signature);
    if (!isValid) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }

    // 3. Parse payload and validate event name
    const parsedPayload = webhookPayloadSchema.safeParse(JSON.parse(rawBody));
    if (!parsedPayload.success) {
      console.warn("[Webhook] Invalid payload", parsedPayload.error.issues);
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }
    const payload = parsedPayload.data;

    // Use event_name from payload as source of truth (per LemonSqueezy docs)
    const eventNameFromPayload = payload.meta.event_name;

    // Validate header matches payload (security check)
    if (!eventNameHeader) {
      return NextResponse.json(
        { error: "Missing X-Event-Name header" },
        { status: 400 },
      );
    }

    if (eventNameHeader !== eventNameFromPayload) {
      console.warn(
        `[Webhook] Event name mismatch: header=${eventNameHeader}, payload=${eventNameFromPayload}`,
      );
      return NextResponse.json(
        { error: "Event name mismatch between header and payload" },
        { status: 400 },
      );
    }

    const eventName = eventNameFromPayload;
    const userId = payload.meta.custom_data?.user_id;
    const checkoutAttemptId = payload.meta.custom_data?.checkout_attempt_id;
    const testMode = payload.meta.test_mode ?? false;

    // Track what action we took for response
    let action = "processed";
    let details: Record<string, unknown> = {};

    if (eventName === "license_key_created") {
      const licenseKey = payload.data.attributes.key;
      const orderId = payload.data.attributes.order_id?.toString();
      const licenseKeyId = payload.data.id;

      if (!licenseKey) {
        console.warn("[Webhook] License key event missing key", {
          eventName,
          licenseKeyId,
          orderId,
        });

        return NextResponse.json({
          received: true,
          event: eventName,
          action: "skipped",
          reason: "missing_license_key",
          test_mode: testMode,
        });
      }

      const validation = await validateDatasetLicenseKey(licenseKey);
      // Fulfillment follows the purchased order item, never editable checkout metadata.
      if (!orderId) throw new Error("License event is missing its order ID");
      const orderDetails = await getOrderDetails(orderId);
      if (!orderDetails)
        throw new Error("Unable to retrieve the purchased order item");
      const orderTier = getDatasetTierFromVariant(orderDetails.variantId);
      const datasetTier =
        validation.valid && validation.tier === orderTier ? orderTier : null;
      const customerEmail = orderDetails.customerEmail;

      if (!datasetTier) {
        console.log("[Webhook] Skipping non-dataset license key", {
          eventName,
          licenseKeyId,
          orderId,
          productId: payload.data.attributes.product_id,
        });

        return NextResponse.json({
          received: true,
          event: eventName,
          action: "skipped",
          reason: "non_dataset_license_key",
          test_mode: testMode,
        });
      }

      const product = DATASET_PRODUCTS[datasetTier];
      const { exportRecord, created } = await ensureDatasetExportForLicense({
        licenseKey,
        licenseKeyId,
        orderId,
        tier: datasetTier,
        quantity: orderDetails.quantity,
        customerEmail,
        expiresAt: payload.data.attributes.expires_at
          ? new Date(payload.data.attributes.expires_at)
          : null,
      });

      const analyticsUserId =
        userId ?? `dataset_license:${licenseKeyId ?? orderId ?? "unknown"}`;

      trackServerEvent(analyticsUserId, "dataset_purchase_completed", {
        productLine: "dataset",
        billingProvider: "lemon_squeezy",
        checkoutAttemptId,
        orderId: orderId ?? null,
        licenseKeyId,
        tier: datasetTier,
        amount: product.price * orderDetails.quantity,
        currency: "usd",
        profileCount: product.profileCount * orderDetails.quantity,
        recency: product.recency,
        testMode,
      });

      if (exportRecord) {
        trackServerEvent(analyticsUserId, "dataset_export_queued", {
          exportId: exportRecord.id,
          checkoutAttemptId,
          orderId: orderId ?? null,
          licenseKeyId,
          tier: datasetTier,
          profileCount: product.profileCount * orderDetails.quantity,
          recency: product.recency,
          source: "webhook",
          alreadyExisted: !created,
          testMode,
        });
      }

      if (exportRecord && created) {
        waitUntil(
          generateDatasetForExport(exportRecord.id).catch((error) => {
            console.error(
              `Failed to generate dataset ${exportRecord.id}:`,
              error,
            );
          }),
        );
      }

      return NextResponse.json({
        received: true,
        event: eventName,
        action: created ? "dataset_export_queued" : "dataset_export_exists",
        export_id: exportRecord?.id,
        tier: datasetTier,
        test_mode: testMode,
      });
    }

    // 4. User subscription events require userId.
    if (!userId) {
      console.warn(`[Webhook] No user_id for ${eventName}`, { eventName });
      return NextResponse.json({
        received: true,
        event: eventName,
        action: "skipped",
        reason: "no_user_id",
        test_mode: testMode,
      });
    }

    // 5. Handle user subscription events
    switch (eventName) {
      case "order_created": {
        // Lifetime subscription purchase
        const variantId = payload.data.attributes.first_order_item?.variant_id;
        const variantInfo = getTierFromVariantId(variantId);

        if (variantInfo?.billingPeriod === "lifetime") {
          const [upgraded] = await db
            .update(userTable)
            .set({
              swipestatsTier: variantInfo.tier,
              isLifetime: true,
              subscriptionCurrentPeriodEnd: null,
            })
            .where(eq(userTable.id, userId))
            .returning({ id: userTable.id });

          if (!upgraded) {
            return NextResponse.json(
              { error: "Billing account no longer exists. Contact support." },
              { status: 409 },
            );
          }

          logWebhookEvent(eventName, userId, {
            action: "upgraded",
            tierChange: { to: variantInfo.tier },
            billing: "lifetime",
            testMode,
          });

          action = "upgraded";
          details = { tier: variantInfo.tier, lifetime: true };

          trackServerEvent(userId, "subscription_activated", {
            tier: variantInfo.tier,
            source: "direct_purchase",
            billingPeriod: variantInfo.billingPeriod,
            checkoutAttemptId,
          });
        } else {
          logWebhookEvent(eventName, userId, {
            action: "skipped",
            reason: "non_lifetime_order",
            testMode,
          });
          action = "skipped";
          details = { reason: "non_lifetime_order" };
        }

        // Every first purchase, lifetime or subscription, starts with one paid
        // order. It carries the amount actually charged.
        const { status, total_usd } = payload.data.attributes;
        if (variantInfo && (status === undefined || status === "paid")) {
          trackServerEvent(
            userId,
            "billing_payment_successful",
            {
              productLine: "subscription",
              billingProvider: "lemon_squeezy",
              orderId: payload.data.id,
              subscriptionId: null,
              amount:
                total_usd ??
                SWIPESTATS_PRODUCTS[variantInfo.tier][variantInfo.billingPeriod]
                  .price,
              currency: "usd",
              tier: variantInfo.tier,
              billingPeriod: variantInfo.billingPeriod,
              checkoutAttemptId,
              testMode,
            },
            attributionFromMetadata(payload.meta.custom_data ?? {}),
          );
        }
        break;
      }

      case "order_refunded": {
        // Refunded lifetime purchase - downgrade to FREE
        const variantId = payload.data.attributes.first_order_item?.variant_id;
        const variantInfo = getTierFromVariantId(variantId);

        if (variantInfo?.billingPeriod === "lifetime") {
          await db
            .update(userTable)
            .set({
              swipestatsTier: "FREE",
              isLifetime: false,
              subscriptionCurrentPeriodEnd: null,
            })
            .where(eq(userTable.id, userId));

          logWebhookEvent(eventName, userId, {
            action: "downgraded",
            tierChange: { from: variantInfo.tier, to: "FREE" },
            billing: "lifetime",
            testMode,
          });
          action = "downgraded";
          details = { tier: "FREE", lifetime: false };
        } else {
          logWebhookEvent(eventName, userId, {
            action: "skipped",
            reason: "non_lifetime_refund",
            testMode,
          });
          action = "skipped";
          details = { reason: "non_lifetime_refund" };
        }
        break;
      }

      case "subscription_created":
      case "subscription_updated":
      case "subscription_resumed": {
        const variantId = payload.data.attributes.variant_id;
        const variantInfo = getTierFromVariantId(variantId);
        // Use renews_at for active subscriptions (when current period ends)
        // For cancelled subscriptions, ends_at is set but we handle that separately
        const periodEnd =
          payload.data.attributes.renews_at ?? payload.data.attributes.ends_at;

        if (variantInfo) {
          // Lifetime wins: a monthly plan bought before or after it still
          // sends these events, and must not replace lifetime access.
          const [updated] = await db
            .update(userTable)
            .set({
              swipestatsTier: variantInfo.tier,
              subscriptionProviderId: payload.data.id,
              subscriptionCurrentPeriodEnd: periodEnd
                ? new Date(periodEnd)
                : null,
            })
            .where(
              and(eq(userTable.id, userId), eq(userTable.isLifetime, false)),
            )
            .returning({ id: userTable.id });

          if (!updated) {
            action = "skipped";
            const reason = "lifetime_access_kept_or_no_account";
            details = { reason };
            logWebhookEvent(eventName, userId, { action, reason, testMode });
            break;
          }

          logWebhookEvent(eventName, userId, {
            action:
              eventName === "subscription_created" ? "activated" : "updated",
            tierChange: { to: variantInfo.tier },
            billing: variantInfo.billingPeriod,
            periodEnd: periodEnd ?? undefined,
            testMode,
          });

          action =
            eventName === "subscription_created" ? "activated" : "updated";
          details = {
            tier: variantInfo.tier,
            billing: variantInfo.billingPeriod,
            period_end: periodEnd,
          };

          if (eventName === "subscription_created") {
            trackServerEvent(userId, "subscription_activated", {
              tier: variantInfo.tier,
              source: "direct_purchase",
              billingPeriod: variantInfo.billingPeriod,
              checkoutAttemptId,
            });
          } else {
            trackServerEvent(userId, "billing_subscription_updated", {
              subscriptionId: payload.data.id,
              changeType: "plan_changed",
              newTier: variantInfo.tier,
            });
          }
        } else {
          logWebhookEvent(eventName, userId, {
            action: "skipped",
            reason: "unknown_variant",
            testMode,
          });
          action = "skipped";
          details = { reason: "unknown_variant" };
        }
        break;
      }

      case "subscription_cancelled": {
        // Update period end to ends_at so user keeps access until cancellation date
        // Don't downgrade immediately - getEffectiveTier() will handle access based on period end
        const endsAt = payload.data.attributes.ends_at;
        const variantInfo = getTierFromVariantId(
          payload.data.attributes.variant_id,
        );
        const cancelledTier = variantInfo?.tier ?? "PLUS";

        if (endsAt) {
          await db
            .update(userTable)
            .set({
              subscriptionCurrentPeriodEnd: new Date(endsAt),
            })
            .where(eq(userTable.id, userId));

          logWebhookEvent(eventName, userId, {
            action: "cancelled",
            periodEnd: endsAt ?? undefined,
            testMode,
          });

          action = "cancelled";
          details = { access_until: endsAt };

          trackServerEvent(userId, "subscription_cancelled", {
            tier: cancelledTier,
            reason: "user_requested",
            hadActiveSubscription: true,
          });
        } else {
          logWebhookEvent(eventName, userId, {
            action: "cancelled",
            reason: "no_ends_at",
            testMode,
          });
          action = "cancelled";
          details = { access_until: null };
        }
        break;
      }

      case "subscription_expired": {
        const variantInfo = getTierFromVariantId(
          payload.data.attributes.variant_id,
        );
        const expiredTier = variantInfo?.tier ?? "PLUS";

        // A recurring subscription can expire after the account gains lifetime access.
        const [downgraded] = await db
          .update(userTable)
          .set({
            swipestatsTier: "FREE",
            subscriptionCurrentPeriodEnd: null,
          })
          .where(and(eq(userTable.id, userId), eq(userTable.isLifetime, false)))
          .returning({ id: userTable.id });

        if (!downgraded) {
          action = "skipped";
          const reason = "no_recurring_entitlement_to_expire";
          details = { reason };
          logWebhookEvent(eventName, userId, {
            action,
            reason,
            testMode,
          });
          break;
        }

        logWebhookEvent(eventName, userId, {
          action: "expired",
          tierChange: { to: "FREE" },
          testMode,
        });
        action = "expired";
        details = { tier: "FREE" };

        trackServerEvent(userId, "subscription_cancelled", {
          tier: expiredTier,
          reason: "payment_failed",
          hadActiveSubscription: true,
        });
        break;
      }

      default: {
        // Log unhandled events but don't fail
        logWebhookEvent(eventName, userId, {
          action: "ignored",
          reason: "unhandled_event",
          testMode,
        });
        action = "ignored";
        details = { reason: "unhandled_event" };
        break;
      }
    }

    return NextResponse.json({
      received: true,
      event: eventName,
      action,
      ...details,
      test_mode: testMode,
    });
  } catch (error) {
    console.error("[Webhook] Error processing:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

// Dataset generation continues after the response via waitUntil.
export const maxDuration = 800;
