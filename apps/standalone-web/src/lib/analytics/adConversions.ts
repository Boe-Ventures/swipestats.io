import { createHash } from "node:crypto";

import type {
  ServerAnalyticsEventName,
  ServerEventPropertiesDefinition,
} from "./analytics.types";

type MetaEventName =
  | "CompleteRegistration"
  | "UploadCompleted"
  | "InitiateCheckout"
  | "Purchase";

interface ConversionSource {
  metaEvent: MetaEventName;
  /** The record this conversion is about; repeats of it count once. */
  sourceId: string;
  value?: number;
  currency?: string;
}

export interface AdConversion extends Omit<ConversionSource, "sourceId"> {
  eventId: string;
}

/**
 * The only events Meta ever hears about. Each is built by hand, so dating data
 * can never reach an ad provider. Standard names match Homi's
 * advertisingEvents.ts.
 */
const AD_CONVERSIONS: {
  [E in ServerAnalyticsEventName]?: (
    properties: ServerEventPropertiesDefinition[E],
    userId: string,
  ) => ConversionSource | null;
} = {
  user_account_created: (_, userId) => ({
    metaEvent: "CompleteRegistration",
    sourceId: userId,
  }),
  tinder_profile_created: ({ tinderId }) => ({
    metaEvent: "UploadCompleted",
    sourceId: tinderId,
  }),
  hinge_profile_created: ({ hingeId }) => ({
    metaEvent: "UploadCompleted",
    sourceId: hingeId,
  }),
  billing_checkout_created: ({ checkoutAttemptId }) => ({
    metaEvent: "InitiateCheckout",
    sourceId: checkoutAttemptId,
  }),
  billing_payment_successful: ({ orderId, amount, currency }) =>
    orderId && amount > 0
      ? {
          metaEvent: "Purchase",
          sourceId: orderId,
          value: amount / 100,
          currency: currency.toUpperCase(),
        }
      : null,
};

export function isAdConversionEvent(event: ServerAnalyticsEventName): boolean {
  return event in AD_CONVERSIONS;
}

export function resolveAdConversion<T extends ServerAnalyticsEventName>(
  userId: string,
  event: T,
  properties: ServerEventPropertiesDefinition[T],
): AdConversion | null {
  const source = AD_CONVERSIONS[event]?.(properties, userId);
  if (!source) return null;
  const { sourceId, ...conversion } = source;
  return {
    ...conversion,
    // Stable, so Meta drops repeats, and hashed, so it names nobody.
    eventId: createHash("sha256")
      .update(`swipestats:advertising:v1:${event}:${sourceId}`)
      .digest("hex"),
  };
}
