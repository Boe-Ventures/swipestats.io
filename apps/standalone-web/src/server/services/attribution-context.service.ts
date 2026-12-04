import { z } from "zod";
import { readAcquisition } from "@/lib/analytics/acquisition";
import {
  consentRecordSchema,
  readAdvertisingTouch,
  type AdvertisingContext,
} from "@/lib/analytics/advertising";
import { CONSENT_VERSION, type ConsentRecord } from "@/lib/analytics/consent";

const inputSchema = z.object({
  acquisition: z.unknown().optional(),
  advertising: z.unknown().optional(),
  consent: consentRecordSchema,
});

export function resolveAttribution(
  value: unknown,
  headers: Headers,
  durable: ConsentRecord | null,
) {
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
