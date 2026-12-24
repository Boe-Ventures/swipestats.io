import { z } from "zod";

import { env } from "@/env";
import {
  resolveAdConversion,
  type AdConversion,
} from "@/lib/analytics/adConversions";
import { isAdvertisingAttributionFresh } from "@/lib/analytics/advertisingAttribution";
import type {
  AnalyticsMetadata,
  ServerAnalyticsEventName,
  ServerEventPropertiesDefinition,
} from "@/lib/analytics/analytics.types";

export interface ZernioConversionsConfig {
  profileId: string;
  accountId: string;
  pixelId: string;
  testCode?: string;
}

const responseSchema = z.object({
  destinations: z
    .array(
      z.object({
        eventsSent: z.number().optional(),
        error: z.string().optional(),
      }),
    )
    .optional(),
});

/** Keep in step with Homi's zernio-conversions.client.ts. */
export function buildZernioRequest(
  { eventId, metaEvent, value, currency }: AdConversion,
  meta: AnalyticsMetadata,
  config: ZernioConversionsConfig,
) {
  const attribution = meta.advertisingAttribution;
  const campaignId = meta.acquisition?.campaignId;
  return {
    profileId: config.profileId,
    destinations: [
      { accountId: config.accountId, destinationId: config.pixelId },
    ],
    ...(config.testCode ? { testCode: config.testCode } : {}),
    events: [
      {
        // Zernio and Meta both drop a repeated event ID.
        eventId,
        eventName: metaEvent,
        eventTime: Math.floor((meta.timestamp ?? new Date()).getTime() / 1000),
        actionSource: "web",
        sourceUrl: "https://www.swipestats.io/",
        ...(value === undefined ? {} : { value, currency }),
        ...(campaignId ? { campaign: { id: campaignId } } : {}),
        user: {
          userAgent: attribution?.userAgent,
          clickIds: { fbc: attribution?.fbc, fbp: attribution?.fbp },
        },
        // Events only get here after advertising consent.
        consent: {
          adStorage: "GRANTED",
          adUserData: "GRANTED",
          adPersonalization: "GRANTED",
        },
      },
    ],
  };
}

/** Event bus provider. The bus has already checked advertising consent. */
export async function sendAdConversion<T extends ServerAnalyticsEventName>(
  userId: string,
  event: T,
  properties: ServerEventPropertiesDefinition[T],
  meta?: AnalyticsMetadata,
): Promise<void> {
  const {
    ADVERTISING_SERVER_TRACKING_ENABLED: enabled,
    ZERNIO_API_KEY: apiKey,
    ZERNIO_PROFILE_ID: profileId,
    ZERNIO_META_ACCOUNT_ID: accountId,
    ZERNIO_META_PIXEL_ID: pixelId,
    ZERNIO_META_TEST_CODE: testCode,
  } = env;
  if (enabled !== "true" || !apiKey || !profileId || !accountId || !pixelId)
    return;

  // Without a Meta click or browser ID there is no one to match.
  const attribution = meta?.advertisingAttribution;
  if (
    !attribution ||
    !isAdvertisingAttributionFresh(attribution) ||
    (!attribution.fbc && !attribution.fbp)
  )
    return;
  // A test purchase must never count as a real one.
  const { testMode } = { testMode: false, ...properties };
  if (testMode && !testCode) return;
  const conversion = resolveAdConversion(userId, event, properties);
  if (!conversion) return;

  try {
    const response = await fetch("https://zernio.com/api/v1/events", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(
        buildZernioRequest(conversion, meta, {
          profileId,
          accountId,
          pixelId,
          testCode,
        }),
      ),
    });
    if (!response.ok) throw new Error(`Zernio returned ${response.status}`);
    const destination = responseSchema.parse(await response.json())
      .destinations?.[0];
    if (!destination?.eventsSent)
      throw new Error(destination?.error ?? "Zernio sent no events");
  } catch (error) {
    console.error(
      "❌ [Zernio] Ad conversion failed:",
      error instanceof Error ? error.message : String(error),
    );
  }
}
