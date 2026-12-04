import { createHash } from "node:crypto";
import { z } from "zod";
import { env } from "@/env";
import type { campaignConversionTable } from "@/server/db/schema";

type Conversion = typeof campaignConversionTable.$inferSelect;
export function conversionDeliveryMode(testMode: boolean, config = env) {
  if (config.ZERNIO_CONVERSIONS_MODE === "off") return false;
  if (testMode)
    return (
      config.ZERNIO_CONVERSIONS_MODE === "test" &&
      !!config.ZERNIO_META_TEST_CODE
    );
  return (
    config.ZERNIO_CONVERSIONS_MODE === "live" &&
    config.NEXT_PUBLIC_IS_PRODUCTION
  );
}

export function zernioEvent(row: Conversion) {
  if (!row.advertising) throw new Error("advertising_context_missing");
  return {
    eventId: row.id,
    eventName: row.eventName,
    eventTime: Math.floor(row.occurredAt.getTime() / 1000),
    actionSource: "web",
    // A fixed public page, never the upload URL or a private profile path.
    sourceUrl: new URL(
      row.eventName === "UploadCompleted" ? "/upload" : "/pricing",
      env.NEXT_PUBLIC_BASE_URL,
    ).href,
    ...(row.amount !== null && row.currency
      ? { value: row.amount / 100, currency: row.currency.toUpperCase() }
      : {}),
    ...(row.acquisition?.campaignId &&
    ["facebook", "instagram", "meta"].includes(
      row.acquisition.source.toLowerCase(),
    )
      ? { campaign: { id: row.acquisition.campaignId } }
      : {}),
    user: {
      externalId: createHash("sha256")
        .update(`swipestats:${row.userId}`)
        .digest("hex"),
      userAgent: row.advertising.userAgent,
      clickIds: { fbc: row.advertising.fbc, fbp: row.advertising.fbp },
    },
    consent: {
      adStorage: "GRANTED",
      adUserData: "GRANTED",
      adPersonalization: "GRANTED",
      analyticsStorage: row.analyticsConsent?.preferences.analytics
        ? "GRANTED"
        : "DENIED",
    },
  };
}

const receiptSchema = z.object({
  eventsReceived: z.number(),
  stored: z.boolean(),
  queuedDestinations: z.number().optional(),
  destinations: z.array(
    z.object({
      accountId: z.string(),
      destinationId: z.string(),
      platform: z.string(),
      eventsSent: z.number().optional(),
      eventsFailed: z.number().optional(),
      eventsDropped: z.number().optional(),
      error: z.string().optional(),
    }),
  ),
});

/** Accepted means handed to Zernio, not attributed by Meta. No raw payload logs. */
export async function sendZernioConversion(
  row: Conversion,
  config = env,
): Promise<void> {
  if (!conversionDeliveryMode(row.testMode, config))
    throw new Error("delivery_disabled");
  const {
    ZERNIO_API_KEY: key,
    ZERNIO_PROFILE_ID: profileId,
    ZERNIO_META_ACCOUNT_ID: accountId,
    ZERNIO_META_PIXEL_ID: destinationId,
  } = config;
  if (!key || !profileId || !accountId || !destinationId)
    throw new Error("destination_not_configured");
  // Verify the account's platform/profile before sending any customer data.
  // In particular, a Meta test code must never reach a different ad network.
  const accountResponse = await fetch(
    `https://zernio.com/api/v1/accounts/${encodeURIComponent(accountId)}`,
    {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(10_000),
    },
  );
  if (!accountResponse.ok)
    throw new Error(`zernio_http_${accountResponse.status}`);
  const account = z
    .object({
      account: z.object({
        platform: z.literal("metaads"),
        profileId: z.union([z.string(), z.object({ _id: z.string() })]),
        isActive: z.boolean().optional(),
        needsReconnection: z.boolean().optional(),
      }),
    })
    .safeParse(await accountResponse.json());
  if (!account.success) throw new Error("zernio_destination_mismatch");
  const actualProfile =
    typeof account.data.account.profileId === "string"
      ? account.data.account.profileId
      : account.data.account.profileId._id;
  if (
    actualProfile !== profileId ||
    account.data.account.isActive === false ||
    account.data.account.needsReconnection
  )
    throw new Error("zernio_destination_mismatch");
  const body = JSON.stringify({
    profileId,
    destinations: [{ accountId, destinationId }],
    mode: row.testMode ? "sync" : "async",
    ...(row.testMode ? { testCode: config.ZERNIO_META_TEST_CODE } : {}),
    events: [zernioEvent(row)],
  });
  // Ambiguous retries reuse the request key; confirmed rejection advances its
  // revision to bypass a cached failure. The event ID always stays the same.
  const requestKey = `${row.id}:${row.requestRevision}:${createHash("sha256").update(body).digest("hex")}`;
  const response = await fetch("https://zernio.com/api/v1/events", {
    method: "POST",
    signal: AbortSignal.timeout(10_000),
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "Idempotency-Key": requestKey,
    },
    body,
  });
  if (!response.ok) throw new Error(`zernio_http_${response.status}`);
  const receipt = receiptSchema.safeParse(await response.json());
  if (!receipt.success || receipt.data.eventsReceived !== 1)
    throw new Error("zernio_invalid_receipt");
  if (
    !row.testMode &&
    response.status === 202 &&
    receipt.data.stored &&
    receipt.data.queuedDestinations === 1
  )
    return;
  const target = receipt.data.destinations.find(
    (d) =>
      d.accountId === accountId &&
      d.destinationId === destinationId &&
      d.platform === "metaads",
  );
  if (
    target?.eventsSent === 1 &&
    !target.eventsFailed &&
    !target.eventsDropped &&
    !target.error
  )
    return;
  if (target && (target.eventsFailed || target.eventsDropped || target.error))
    throw new Error("zernio_destination_not_accepted");
  throw new Error("zernio_delivery_unconfirmed");
}
