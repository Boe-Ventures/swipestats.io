import {
  recordCampaignConversion,
  scheduleCampaignDelivery,
} from "./campaign-conversion.service";
import type { resolveAttribution } from "./attribution-context.service";
import { withTransaction } from "@/server/db";
import { userTable } from "@/server/db/schema";
import { eq } from "drizzle-orm";
import { applyAttributionRevocations } from "./attribution-context.service";
import { billingCheckoutTable } from "@/server/db/schema";
import {
  lemonSqueezySetup,
  createCheckout,
  getCustomer,
  validateLicense,
  getSubscription,
  getOrderItem,
} from "@lemonsqueezy/lemonsqueezy.js";
import crypto from "crypto";
import { z } from "zod";
import { isResearchLicenseValid } from "@/lib/research/access-policy";

import { env, envSelect } from "@/env";
import type { BillingProvider, BillingSurface } from "@/lib/validators";
import { createId } from "@/server/db/utils";
import type { DatasetTier as StoredDatasetTier } from "@/server/db/schema";
import { isOneOf, keysOf } from "@/lib/utils/guards";

// Initialize SDK on module load
lemonSqueezySetup({ apiKey: env.LEMON_SQUEEZY_API_KEY });

// Lemon Squeezy configuration - environment-aware
const LEMON_SQUEEZY_CONFIG = {
  storeId: envSelect({
    test: "97795", // Test mode store ID
    prod: "97795", // Production store ID (update when you have prod store)
  }),
  variants: {
    PLUS: {
      monthly: envSelect({
        test: "624661",
        prod: "1269532",
      }),
      yearly: envSelect({
        test: "TBD",
        prod: "TBD",
      }),
      lifetime: envSelect({
        test: "433959",
        prod: "624630",
      }),
    },
    ELITE: {
      monthly: envSelect({
        test: "TBD",
        prod: "TBD",
      }),
      yearly: envSelect({
        test: "TBD",
        prod: "TBD",
      }),
      lifetime: envSelect({
        test: "TBD",
        prod: "TBD",
      }),
    },
  },
  datasetVariants: {
    STARTER: envSelect({
      test: "537493",
      prod: "470938",
    }),
    STANDARD: envSelect({
      test: "1269608",
      prod: "456562",
    }),
    FRESH: envSelect({
      test: "1269609",
      prod: "470945",
    }),
    PREMIUM: envSelect({
      test: "1876702",
      prod: "1783971",
    }),
  },
} as const;

// Product pricing configuration (in cents)
export const SWIPESTATS_PRODUCTS = {
  PLUS: {
    monthly: { price: 900 }, // $9/mo
    yearly: { price: 5900 }, // $59/yr
    lifetime: { price: 9900 }, // $99
  },
  ELITE: {
    monthly: { price: 2900 }, // $29/mo
    yearly: { price: 18900 }, // $189/yr
    lifetime: { price: 29900 }, // $299
  },
} as const;

// Dataset product configuration
export const DATASET_PRODUCTS = {
  STARTER: { price: 1500, profileCount: 10, recency: "MIXED" as const },
  STANDARD: { price: 5000, profileCount: 1000, recency: "MIXED" as const },
  FRESH: { price: 15000, profileCount: 1000, recency: "RECENT" as const },
  PREMIUM: { price: 30000, profileCount: 3000, recency: "RECENT" as const },
} as const;

export type SwipestatsTier = "PLUS" | "ELITE";
export type BillingPeriod = "monthly" | "yearly" | "lifetime";
export type DatasetTier = keyof typeof DATASET_PRODUCTS;

/**
 * Stored export tiers that are sold as a product. The `DatasetTier` enum also
 * holds the legacy `ACADEMIC` tier, which has no product or price.
 */
export function isPurchasableDatasetTier(
  tier: StoredDatasetTier,
): tier is DatasetTier {
  return isOneOf(keysOf(DATASET_PRODUCTS), tier);
}

// Hand-fetched JSON:API payloads (the SDK has no typed call for these); only
// the fields read below are validated.
const licenseKeyResponseSchema = z.object({
  data: z
    .object({
      attributes: z.object({ order_id: z.number().optional() }).optional(),
    })
    .optional(),
});

const orderResponseSchema = z.object({
  data: z
    .object({
      attributes: z
        .object({
          first_order_item: z
            .object({
              id: z.number().optional(),
              variant_id: z.number().optional(),
            })
            .optional(),
          user_email: z.string().optional(),
        })
        .optional(),
    })
    .optional(),
});

export interface CheckoutResult {
  checkoutUrl: string;
  billingProvider: BillingProvider;
  checkoutAttemptId: string;
  providerVariantId: string;
  amount: number;
  currency: "usd";
  testMode: boolean;
}

/**
 * Get tier and billing period from variant ID
 * Used by webhook handler to identify purchases
 */
export function getTierFromVariantId(
  variantId: string | number | undefined,
): { tier: SwipestatsTier; billingPeriod: BillingPeriod } | null {
  if (!variantId) return null;
  const variantIdStr = String(variantId);

  // Check all tiers and billing periods
  for (const tier of ["PLUS", "ELITE"] as const) {
    for (const period of ["monthly", "yearly", "lifetime"] as const) {
      if (LEMON_SQUEEZY_CONFIG.variants[tier][period] === variantIdStr) {
        return { tier, billingPeriod: period };
      }
    }
  }

  return null;
}

// Creates checkout URL for upgrade
export async function createUpgradeCheckout(
  userId: string,
  email: string | undefined,
  tier: SwipestatsTier,
  billingPeriod: BillingPeriod,
  surface: BillingSurface = "unknown",
  attribution: ReturnType<typeof resolveAttribution> = {
    acquisition: null,
    advertising: null,
    analyticsConsent: null,
  },
): Promise<CheckoutResult> {
  const variantId = LEMON_SQUEEZY_CONFIG.variants[tier][billingPeriod];
  const checkoutAttemptId = createId("chk");
  const amount = SWIPESTATS_PRODUCTS[tier][billingPeriod].price;

  // Validate variant ID is configured
  if (!variantId || variantId === "TBD") {
    throw new Error(
      `Variant ID for ${tier} ${billingPeriod} is not configured. Please set the variant ID in lemonSqueezy.service.ts`,
    );
  }

  await withTransaction(async (tx) => {
    const [owner] = await tx
      .select({ revoked: userTable.attributionRevocations })
      .from(userTable)
      .where(eq(userTable.id, userId))
      .for("update");
    if (!owner) throw new Error("Billing account no longer exists");
    await tx.insert(billingCheckoutTable).values({
      id: checkoutAttemptId,
      userId,
      providerVariantId: variantId,
      testMode: !env.NEXT_PUBLIC_IS_PRODUCTION,
      ...applyAttributionRevocations(attribution, owner.revoked),
    });
  });

  const { data, error } = await createCheckout(
    LEMON_SQUEEZY_CONFIG.storeId,
    variantId,
    {
      checkoutData: {
        email,
        custom: {
          user_id: userId,
          product_line: "subscription",
          checkout_attempt_id: checkoutAttemptId,
          checkout_surface: surface,
        }, // Passed to webhooks
      },
      productOptions: {
        redirectUrl: `${env.NEXT_PUBLIC_BASE_URL}/app/dashboard?upgraded=true`,
      },
    },
  );

  if (error) {
    throw new Error(
      `Failed to create checkout: ${error.message}. Check that variant ID ${variantId} exists in your LemonSqueezy store.`,
    );
  }

  if (!data?.data?.attributes?.url) {
    throw new Error("Checkout URL not returned from LemonSqueezy");
  }

  await recordCampaignConversion({
    id: checkoutAttemptId,
    userId,
    eventName: "InitiateCheckout",
    occurredAt: new Date(),
    nextAttemptAt: new Date(),
    testMode: !env.NEXT_PUBLIC_IS_PRODUCTION,
    ...attribution,
  });
  scheduleCampaignDelivery(checkoutAttemptId);

  return {
    checkoutUrl: data.data.attributes.url,
    billingProvider: "lemon_squeezy",
    checkoutAttemptId,
    providerVariantId: variantId,
    amount,
    currency: "usd",
    testMode: !env.NEXT_PUBLIC_IS_PRODUCTION,
  };
}

// Get customer portal URL for managing subscription
export async function getCustomerPortalUrl(
  customerId: string,
): Promise<string> {
  const { data, error } = await getCustomer(customerId);
  if (error) throw new Error(error.message);
  const portalUrl = data.data.attributes.urls.customer_portal;
  if (!portalUrl) throw new Error("Customer portal URL not available");
  return portalUrl;
}

// Get full subscription details from LemonSqueezy
export async function getSubscriptionDetails(subscriptionId: string): Promise<{
  status: string;
  statusFormatted: string;
  productName: string;
  variantName: string;
  cardBrand: string | null;
  cardLastFour: string | null;
  renewsAt: string | null;
  endsAt: string | null;
  trialEndsAt: string | null;
  cancelled: boolean;
  customerPortalUrl: string;
  updatePaymentMethodUrl: string;
} | null> {
  const { data, error } = await getSubscription(subscriptionId);

  if (error || !data?.data?.attributes) {
    console.error("Failed to get subscription:", error?.message);
    return null;
  }

  const attrs = data.data.attributes;
  return {
    status: attrs.status,
    statusFormatted: attrs.status_formatted,
    productName: attrs.product_name,
    variantName: attrs.variant_name,
    cardBrand: attrs.card_brand,
    cardLastFour: attrs.card_last_four,
    renewsAt: attrs.renews_at,
    endsAt: attrs.ends_at,
    trialEndsAt: attrs.trial_ends_at,
    cancelled: attrs.cancelled,
    customerPortalUrl: attrs.urls.customer_portal,
    updatePaymentMethodUrl: attrs.urls.update_payment_method,
  };
}

// Validate license key for dataset downloads (returns full details)
export async function validateDatasetLicenseKey(licenseKey: string): Promise<{
  valid: boolean;
  tier?: DatasetTier | null;
  licenseKeyId?: number;
  status?: string;
  activationLimit?: number;
  activationUsage?: number;
  expiresAt?: string | null;
}> {
  const { data, error, statusCode } = await validateLicense(licenseKey);
  // The license API can return a negative validation result with HTTP 400.
  if (
    data?.valid === false &&
    statusCode !== null &&
    statusCode < 500 &&
    statusCode !== 429
  )
    return { valid: false };
  if (error || !data)
    throw new Error("Dataset license validation is temporarily unavailable");

  return {
    valid: isResearchLicenseValid(data, {
      storeId: LEMON_SQUEEZY_CONFIG.storeId,
      variantIds: Object.values(LEMON_SQUEEZY_CONFIG.datasetVariants),
      production: env.NEXT_PUBLIC_IS_PRODUCTION,
    }),
    tier: getDatasetTierFromVariant(data.meta?.variant_id),
    licenseKeyId: data.license_key?.id,
    status: data.license_key?.status,
    activationLimit: data.license_key?.activation_limit,
    activationUsage: data.license_key?.activation_usage,
    expiresAt: data.license_key?.expires_at,
  };
}

// Get order details from license key
export async function getOrderFromLicenseKey(licenseKey: string): Promise<{
  orderId: string;
  variantId: number;
  customerEmail: string;
  quantity: number;
} | null> {
  // First validate the license to get license key ID
  const { data: validationData } = await validateLicense(licenseKey);

  if (!validationData?.license_key?.id) return null;

  // Fetch the license key details which includes order_id
  // Using LemonSqueezy API: GET /v1/license-keys/{id}
  const response = await fetch(
    `https://api.lemonsqueezy.com/v1/license-keys/${validationData.license_key.id}`,
    {
      headers: {
        Authorization: `Bearer ${env.LEMON_SQUEEZY_API_KEY}`,
        Accept: "application/vnd.api+json",
      },
    },
  );

  if (!response.ok) return null;

  const licenseData = licenseKeyResponseSchema.safeParse(await response.json());
  const orderId = licenseData.data?.data?.attributes?.order_id;

  if (!orderId) return null;

  return getOrderDetails(orderId.toString());
}

export async function getOrderDetails(orderId: string): Promise<{
  orderId: string;
  variantId: number;
  customerEmail: string;
  quantity: number;
} | null> {
  const orderResponse = await fetch(
    `https://api.lemonsqueezy.com/v1/orders/${orderId}`,
    {
      headers: {
        Authorization: `Bearer ${env.LEMON_SQUEEZY_API_KEY}`,
        Accept: "application/vnd.api+json",
      },
    },
  );

  if (!orderResponse.ok) return null;

  const parsedOrder = orderResponseSchema.safeParse(await orderResponse.json());
  const attributes = parsedOrder.data?.data?.attributes;

  const variantId = attributes?.first_order_item?.variant_id;
  const customerEmail = attributes?.user_email;

  if (!variantId || !customerEmail) return null;

  const itemId = attributes?.first_order_item?.id;
  if (!itemId) return null;
  const { data: item, error: itemError } = await getOrderItem(itemId);
  if (itemError || !item?.data) return null;
  const quantity = item.data.attributes.quantity;
  if (!Number.isSafeInteger(quantity) || quantity < 1) return null;

  return {
    quantity,
    orderId: orderId.toString(),
    variantId,
    customerEmail,
  };
}

// Get dataset tier from variant ID
export function getDatasetTierFromVariant(
  variantId: string | number | undefined,
): DatasetTier | null {
  if (!variantId) return null;
  const variantIdStr = String(variantId);

  for (const tier of keysOf(LEMON_SQUEEZY_CONFIG.datasetVariants)) {
    if (LEMON_SQUEEZY_CONFIG.datasetVariants[tier] === variantIdStr) {
      return tier;
    }
  }

  return null;
}

// Check if variant is a dataset product
export function isDatasetVariant(
  variantId: string | number | undefined,
): boolean {
  return getDatasetTierFromVariant(variantId) !== null;
}

// Creates checkout URL for dataset purchase
export async function createDatasetCheckout(
  tier: DatasetTier,
  email?: string,
  surface: BillingSurface = "research_pricing",
  quantity = 1,
): Promise<CheckoutResult> {
  const variantId = LEMON_SQUEEZY_CONFIG.datasetVariants[tier];
  const checkoutAttemptId = createId("chk");
  if (
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > (tier === "STANDARD" ? 12 : 1)
  ) {
    throw new Error(
      "Choose between 1 and 12 Standard packs, or one of the other datasets.",
    );
  }
  const amount = DATASET_PRODUCTS[tier].price * quantity;

  // Validate variant ID is configured
  if (!variantId || variantId === "TBD") {
    throw new Error(
      `Variant ID for ${tier} dataset is not configured. Please set the variant ID in lemonSqueezy.service.ts`,
    );
  }

  const checkoutFailure = (
    reason: "provider_error" | "request_exception" | "missing_checkout_url",
    statusCode: number | null = null,
    validationFields: string[] = [],
  ) => {
    // Never include provider messages, thrown errors, or checkout payloads.
    console.error("Dataset checkout creation failed", {
      checkoutAttemptId,
      tier,
      variantId,
      reason,
      statusCode,
      validationFields,
    });
    return new Error(
      "Unable to create dataset checkout. Please try again shortly.",
    );
  };

  let checkout: Awaited<ReturnType<typeof createCheckout>>;
  try {
    checkout = await createCheckout(LEMON_SQUEEZY_CONFIG.storeId, variantId, {
      expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      checkoutData: {
        email,
        variantQuantities: [{ variantId: Number(variantId), quantity }],
        custom: {
          product_line: "dataset",
          dataset_tier: tier,
          checkout_attempt_id: checkoutAttemptId,
          checkout_surface: surface,
        },
      },
      productOptions: {
        ...(tier === "STANDARD"
          ? {
              name: "Standard Tinder dataset (1,000 profiles per pack)",
              description:
                "Choose your pack quantity on SwipeStats. All packs in this order are delivered together in one dataset download.",
            }
          : {}),
        redirectUrl: `${env.NEXT_PUBLIC_BASE_URL}/research/download#licenseKey=[license_key]`,
        receiptButtonText: "Download your dataset",
        // Do not add a fragment here: Lemon Squeezy rejects receipt-link fragments
        // and checkout creation fails. The redirect URL above accepts them.
        // Customers can paste the license key from their receipt on this page.
        receiptLinkUrl: `${env.NEXT_PUBLIC_BASE_URL}/research/download`,
        enabledVariants: [Number(variantId)],
      },
    });
  } catch {
    throw checkoutFailure("request_exception");
  }

  const { data, error, statusCode } = checkout;
  if (error) {
    // Only log known field names, never provider details or checkout payloads.
    const validationFields = Array.isArray(error.cause)
      ? error.cause.flatMap((issue: unknown) => {
          if (
            !issue ||
            typeof issue !== "object" ||
            !("source" in issue) ||
            !issue.source ||
            typeof issue.source !== "object" ||
            !("pointer" in issue.source)
          )
            return [];
          const pointer = issue.source.pointer;
          return typeof pointer === "string" &&
            [
              "/data/attributes/product_options/receipt_link_url",
              "/data/attributes/product_options/redirect_url",
              "/data/attributes/checkout_data/email",
              "/data/attributes/checkout_data/variant_quantities",
              "/data/relationships/store",
              "/data/relationships/variant",
            ].includes(pointer)
            ? [pointer]
            : [];
        })
      : [];
    throw checkoutFailure("provider_error", statusCode, validationFields);
  }

  if (!data?.data?.attributes?.url) {
    throw checkoutFailure("missing_checkout_url", statusCode);
  }

  return {
    checkoutUrl: data.data.attributes.url,
    billingProvider: "lemon_squeezy",
    checkoutAttemptId,
    providerVariantId: variantId,
    amount,
    currency: "usd",
    testMode: !env.NEXT_PUBLIC_IS_PRODUCTION,
  };
}

// Verify webhook signature (per LS docs)
export function verifyWebhookSignature(
  rawBody: string,
  signature: string,
): boolean {
  const hmac = crypto.createHmac("sha256", env.LEMON_SQUEEZY_WEBHOOK_SECRET);
  const digest = hmac.update(rawBody).digest("hex");
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(digest));
}
