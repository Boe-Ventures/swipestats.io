import { describe, expect, test } from "bun:test";

import { buildZernioRequest } from "@/server/clients/zernio-conversions.client";
import { resolveAdConversion } from "./adConversions";
import {
  attributionFromMetadata,
  attributionToMetadata,
} from "./checkoutAttribution";

const capturedAt = new Date().toISOString();
const advertising = {
  fbc: "fb.1.1700000000000.fixture",
  userAgent: "Fixture browser",
  capturedAt,
};
const acquisition = { source: "meta", campaignId: "campaign_1", capturedAt };

describe("ad conversions", () => {
  test("ad details survive the checkout", () => {
    const metadata = attributionToMetadata({ advertising, acquisition });
    // Lemon Squeezy's SDK snake_cases checkout keys, so ours must already be.
    expect(Object.keys(metadata).join()).not.toMatch(/[A-Z]/);
    expect(attributionFromMetadata({ user_id: "user", ...metadata })).toEqual({
      advertisingAttribution: advertising,
      acquisition,
    });
  });

  test("an upload sends no dating data", () => {
    const conversion = resolveAdConversion(
      "private-user",
      "tinder_profile_created",
      {
        tinderId: "private-tinder",
        matchCount: 987654,
        messageCount: 1,
        photoCount: 1,
        usageDays: 1,
        hasPhotos: true,
        processingTimeMs: 1,
        jsonSizeMB: 1,
        consentPhotos: true,
        consentWork: true,
      },
    );
    const body = JSON.stringify(
      buildZernioRequest(
        conversion!,
        { advertisingAttribution: advertising, acquisition },
        { profileId: "p", accountId: "a", pixelId: "x" },
      ),
    );
    expect(body).toContain('"eventName":"UploadCompleted"');
    expect(body).not.toMatch(/private|987654/);
  });

  test("a payment is a Purchase in dollars, a free order is not", () => {
    const payment = {
      productLine: "subscription",
      billingProvider: "lemon_squeezy",
      orderId: "order",
      subscriptionId: null,
      amount: 9900,
      currency: "usd",
      tier: "PLUS",
      billingPeriod: "lifetime",
      testMode: false,
    } as const;
    expect(
      resolveAdConversion("user", "billing_payment_successful", payment),
    ).toMatchObject({ metaEvent: "Purchase", value: 99, currency: "USD" });
    expect(
      resolveAdConversion("user", "billing_payment_successful", {
        ...payment,
        amount: 0,
      }),
    ).toBeNull();
  });
});
