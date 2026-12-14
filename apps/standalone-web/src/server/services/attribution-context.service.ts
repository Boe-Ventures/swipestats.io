import { z } from "zod";
import { readAcquisition, type Acquisition } from "@/lib/analytics/acquisition";
import {
  consentRecordSchema,
  readAdvertisingTouch,
  type AdvertisingContext,
} from "@/lib/analytics/advertising";
import {
  CONSENT_VERSION,
  type ConsentRecord,
  type AttributionRevocations,
} from "@/lib/analytics/consent";

const inputSchema = z.object({
  acquisition: z.unknown().optional(),
  advertising: z.unknown().optional(),
  consent: consentRecordSchema,
});

type AttributionContext = {
  acquisition: Acquisition | null;
  advertising: AdvertisingContext | null;
  analyticsConsent: ConsentRecord | null;
};

export function resolveAttribution(
  value: unknown,
  headers: Headers,
  durable: ConsentRecord | null,
): AttributionContext {
  const input = inputSchema.safeParse(value);
  const empty = {
    acquisition: null,
    advertising: null,
    analyticsConsent: null,
  };
  if (!input.success || headers.get("sec-gpc") === "1") return empty;
  const { consent } = input.data;
  if (Date.parse(consent.decidedAt) > Date.now()) return empty;
  const analytics =
    consent.preferences.analytics && durable?.preferences.analytics !== false;
  const ads =
    consent.preferences.advertising &&
    durable?.preferences.advertising !== false;
  const touch = ads ? readAdvertisingTouch(input.data.advertising) : null;
  const userAgent = headers.get("user-agent")?.slice(0, 512);
  const advertising: AdvertisingContext | null =
    touch && userAgent ? { ...touch, userAgent, consent } : null;
  return {
    acquisition: analytics ? readAcquisition(input.data.acquisition) : null,
    analyticsConsent: analytics ? consent : null,
    advertising,
  };
}

export function currentAnalyticsConsent(
  snapshot: ConsentRecord | null,
  durable: ConsentRecord | null,
) {
  return snapshot?.version === CONSENT_VERSION &&
    snapshot.preferences.analytics &&
    durable?.preferences.analytics !== false
    ? snapshot
    : null;
}

export function applyAttributionRevocations(
  context: ReturnType<typeof resolveAttribution>,
  revoked: AttributionRevocations | null,
): ReturnType<typeof resolveAttribution> {
  const after = (
    decision: string | undefined,
    withdrawal: string | undefined,
  ) =>
    !withdrawal ||
    (!!decision && Date.parse(decision) > Date.parse(withdrawal));
  const analytics = after(
    context.analyticsConsent?.decidedAt,
    revoked?.analytics,
  );
  const advertising = after(
    context.advertising?.consent.decidedAt,
    revoked?.advertising,
  );
  return {
    acquisition: analytics ? context.acquisition : null,
    analyticsConsent: analytics ? context.analyticsConsent : null,
    advertising: advertising ? context.advertising : null,
  };
}
