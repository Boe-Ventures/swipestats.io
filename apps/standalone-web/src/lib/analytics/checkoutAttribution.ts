import type { Acquisition } from "./acquisition";
import type { AdvertisingAttribution } from "./advertisingAttribution";
import { acquisitionProperties, readAcquisition } from "./acquisition";
import { advertisingAttributionSchema } from "./advertisingAttribution";

// A payment webhook has no browser cookies, so the consented ad details travel
// on the checkout's metadata, which the provider copies to the order.
// Keep in step with Homi's checkoutAttribution.ts.

// Keys are snake_case because Lemon Squeezy's SDK rewrites camelCase ones.
const toSnake = (key: string) =>
  key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
const toCamel = (key: string) =>
  key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());

const AD_FIELDS = ["fbc", "fbp", "userAgent", "capturedAt"] as const;

export function attributionToMetadata(context: {
  advertising: AdvertisingAttribution | null;
  acquisition: Acquisition | null;
}): Record<string, string> {
  const metadata = acquisitionProperties(context.acquisition);
  for (const field of AD_FIELDS) {
    const value = context.advertising?.[field];
    if (value) metadata[`ad_${field}`] = value;
  }
  // Keep checkout values short, matching the limit Homi's provider enforces.
  return Object.fromEntries(
    Object.entries(metadata)
      .filter(([, value]) => value.length <= 500)
      .map(([key, value]) => [toSnake(key), value]),
  );
}

export function attributionFromMetadata(metadata: Record<string, unknown>): {
  advertisingAttribution: AdvertisingAttribution | undefined;
  acquisition: Acquisition | null;
} {
  const pick = (prefix: string) =>
    Object.fromEntries(
      Object.entries(metadata)
        .filter(([key]) => key.startsWith(prefix))
        .map(([key, value]) => [toCamel(key.slice(prefix.length)), value]),
    );
  return {
    advertisingAttribution: advertisingAttributionSchema.safeParse(pick("ad_"))
      .data,
    acquisition: readAcquisition(pick("acquisition_")),
  };
}
