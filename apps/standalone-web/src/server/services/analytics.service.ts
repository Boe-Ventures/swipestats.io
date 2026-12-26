import { track as vercelServerTrack } from "@vercel/analytics/server";
import { ipAddress, waitUntil } from "@vercel/functions";

import type {
  AnalyticsMetadata,
  ServerAnalyticsEventName,
  ServerEventPropertiesDefinition,
  UserTraits,
} from "@/lib/analytics/analytics.types";
import {
  omitNullish,
  sanitizeForVercel,
} from "@/lib/analytics/analytics.utils";
import {
  aliasUser,
  identifyUser,
  trackPosthogServerEvent,
} from "@/server/clients/posthog.client";
import { trackSlackEvent } from "@/server/clients/slack.client";
import {
  aliasAmplitudeServerUser,
  identifyAmplitudeServerUser,
  trackAmplitudeServerEvent,
} from "@/server/clients/amplitude.server";
import { OPERATIONAL_SERVER_EVENTS } from "@/lib/analytics/analytics.registry";
import {
  acquisitionProperties,
  readAcquisitionCookie,
} from "@/lib/analytics/acquisition";
import { isAdConversionEvent } from "@/lib/analytics/adConversions";
import { parseAdvertisingAttributionCookie } from "@/lib/analytics/advertisingAttribution";
import { attributionToMetadata } from "@/lib/analytics/checkoutAttribution";
import {
  ALL_OFF,
  CONSENT_VERSION,
  parseConsentCookie,
  type ConsentRecord,
} from "@/lib/analytics/consent";
import { sendAdConversion } from "@/server/clients/zernio-conversions.client";
import { db } from "@/server/db";
import { userTable } from "@/server/db/schema";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";

/**
 * Read the user's durable analytics consent (mirror of their localStorage
 * decision). Returns null if undecided; a failed read counts as declined.
 */
async function loadConsent(userId: string): Promise<ConsentRecord | null> {
  try {
    const user = await db.query.userTable.findFirst({
      where: eq(userTable.id, userId),
      columns: { analyticsConsent: true },
    });
    return user?.analyticsConsent ?? null;
  } catch {
    // Unknown is not undecided: a withdrawal we cannot read must still count.
    return {
      preferences: ALL_OFF,
      version: CONSENT_VERSION,
      decidedAt: new Date().toISOString(),
    };
  }
}

/** Request headers, or undefined in background jobs. */
async function loadHeaders(): Promise<Headers | undefined> {
  try {
    return await headers();
  } catch {
    return undefined;
  }
}

/** Global Privacy Control: the browser asks not to be tracked for ads. */
function hasGpc(requestHeaders: Headers | undefined): boolean {
  return requestHeaders?.get("sec-gpc") === "1";
}

/**
 * Advertising needs a decision made under the current consent text. The account
 * decision wins over this browser's cookie, and Global Privacy Control wins
 * over both. Undefined means nobody has decided yet.
 */
function advertisingDecision(
  durable: ConsentRecord | null,
  requestHeaders: Headers | undefined,
): boolean | undefined {
  if (hasGpc(requestHeaders)) return false;
  const consent =
    durable?.version === CONSENT_VERSION
      ? durable
      : parseConsentCookie(requestHeaders?.get("cookie"));
  return consent?.preferences.advertising;
}

/** The consented ad details to carry through a provider checkout. */
export async function checkoutAttributionMetadata(
  userId: string,
): Promise<Record<string, string>> {
  const requestHeaders = await loadHeaders();
  const cookie = requestHeaders?.get("cookie");
  const durable = await loadConsent(userId);
  const analytics = (durable ?? parseConsentCookie(cookie))?.preferences
    .analytics;
  return attributionToMetadata({
    advertising: advertisingDecision(durable, requestHeaders)
      ? parseAdvertisingAttributionCookie(cookie)
      : null,
    acquisition:
      analytics && !hasGpc(requestHeaders)
        ? readAcquisitionCookie(cookie)
        : null,
  });
}

// =====================================================
// PROVIDER INTERFACE
// =====================================================

interface ServerAnalyticsProvider {
  id: string;
  /** Advertising providers need advertising consent, never analytics consent. */
  category?: "advertising";
  trackServerEvent?: <T extends ServerAnalyticsEventName>(
    userId: string,
    event: T,
    properties: ServerEventPropertiesDefinition[T],
    meta?: AnalyticsMetadata,
  ) => Promise<unknown> | void;
  identifyServerUser?: (
    userId: string,
    traits: UserTraits,
  ) => Promise<unknown> | void;
  /** Merge an anonymous user's history into the real user. */
  aliasServerUser?: (
    anonymousUserId: string,
    newUserId: string,
  ) => Promise<unknown> | void;
}

// =====================================================
// PROVIDER CONFIGURATION
// =====================================================

const serverAnalyticsProviders: ServerAnalyticsProvider[] = [
  {
    id: "posthog",
    trackServerEvent: trackPosthogServerEvent,
    identifyServerUser: (userId, traits) =>
      identifyUser({ distinctId: userId, properties: omitNullish(traits) }),
    aliasServerUser: (anonymousUserId, newUserId) =>
      aliasUser({ anonymousId: anonymousUserId, userId: newUserId }),
  },
  {
    id: "vercel",
    trackServerEvent: <T extends ServerAnalyticsEventName>(
      userId: string,
      event: T,
      properties: ServerEventPropertiesDefinition[T],
    ) => {
      try {
        return vercelServerTrack(
          event,
          sanitizeForVercel({
            userId,
            ...properties,
          }),
        );
      } catch (error) {
        console.error("❌ [Vercel] Server track error:", error);
      }
    },
  },
  {
    id: "amplitude",
    trackServerEvent: <T extends ServerAnalyticsEventName>(
      userId: string,
      event: T,
      properties: ServerEventPropertiesDefinition[T],
      meta?: AnalyticsMetadata,
    ) =>
      trackAmplitudeServerEvent(userId, event, properties, {
        timestamp: meta?.timestamp,
        groups: meta?.groups,
        ip: meta?.ip,
      }),
    identifyServerUser: (userId, traits) =>
      identifyAmplitudeServerUser(userId, traits),
    aliasServerUser: aliasAmplitudeServerUser,
  },
  {
    id: "slack",
    trackServerEvent: trackSlackEvent,
  },
  {
    id: "zernio",
    category: "advertising",
    trackServerEvent: sendAdConversion,
  },
];

// =====================================================
// PUBLIC API
// =====================================================

/**
 * Track a server-side analytics event
 *
 * Fire-and-forget operation using waitUntil - doesn't block HTTP response.
 *
 * @example
 * ```ts
 * trackServerEvent(userId, "user_signed_up", {
 *   email: "user@example.com",
 *   method: "google"
 * });
 * ```
 */
export function trackServerEvent<T extends ServerAnalyticsEventName>(
  userId: string,
  event: T,
  properties: ServerEventPropertiesDefinition[T],
  meta?: AnalyticsMetadata,
): void {
  console.log("🟢 [Analytics] Server event:", {
    userId,
    event,
    properties,
  });

  waitUntil(
    (async () => {
      const operational = OPERATIONAL_SERVER_EVENTS.has(event);

      const conversion = isAdConversionEvent(event);

      // Consent: prefer what the request context passed (ctx.analyticsConsent);
      // otherwise load it. Guests have no account record, so their browser's
      // consent cookie speaks for them.
      const requestHeaders = await loadHeaders();
      const cookie = requestHeaders?.get("cookie");
      const durableConsent =
        meta?.consent !== undefined ? meta.consent : await loadConsent(userId);
      const consent = durableConsent ?? parseConsentCookie(cookie);
      const analyticsAllowed = consent?.preferences.analytics === true;

      // Ad details passed in by a webhook were saved with consent at checkout,
      // so they count unless the account has since said no.
      const advertisingAllowed =
        conversion &&
        (advertisingDecision(durableConsent, requestHeaders) ??
          Boolean(meta?.advertisingAttribution));

      // Behavioral analytics needs consent; operational events run under
      // legitimate interest.
      const analyticsRuns = operational || analyticsAllowed;
      if (!analyticsRuns && !advertisingAllowed) return;

      // IP (PostHog GeoIP) is personal data - only forward it with consent,
      // and strip any caller-provided IP when consent is absent. Operational
      // events only carry one when the caller passed the user's consent: a
      // webhook's address belongs to the payment provider, not the user.
      const ip =
        analyticsAllowed && (!operational || meta?.consent !== undefined)
          ? (meta?.ip ??
            (requestHeaders
              ? ipAddress({ headers: requestHeaders })
              : undefined))
          : undefined;
      const acquisition =
        analyticsAllowed && !hasGpc(requestHeaders)
          ? (meta?.acquisition ?? readAcquisitionCookie(cookie))
          : null;
      const analyticsMeta: AnalyticsMetadata = {
        ...meta,
        ip,
        advertisingAttribution: undefined,
      };

      for (const provider of serverAnalyticsProviders) {
        if (!provider.trackServerEvent) continue;
        if (provider.category === "advertising") {
          if (!advertisingAllowed) continue;
          await provider.trackServerEvent(userId, event, properties, {
            ...meta,
            acquisition,
            advertisingAttribution:
              meta?.advertisingAttribution ??
              parseAdvertisingAttributionCookie(cookie),
          });
        } else if (analyticsRuns) {
          await provider.trackServerEvent(
            userId,
            event,
            { ...properties, ...acquisitionProperties(acquisition) },
            analyticsMeta,
          );
        }
      }
    })(),
  );
}

/**
 * Set the user's traits across analytics providers (PostHog + Amplitude).
 *
 * Gated strictly on `analytics` consent - identifying is pure analytics, so it
 * never runs under legitimate interest (unlike operational events). This is
 * where server-only traits (tier, city, country) reach analytics - the client
 * session doesn't carry them. Fire-and-forget via waitUntil.
 */
export function identifyServerUser(userId: string, traits: UserTraits): void {
  console.log("🟢 [Analytics] Server identify:", { userId });

  waitUntil(
    (async () => {
      const consent = await loadConsent(userId);
      if (consent?.preferences.analytics !== true) return;

      for (const provider of serverAnalyticsProviders) {
        await provider.identifyServerUser?.(userId, traits);
      }
    })(),
  );
}

/**
 * Merge an anonymous user's analytics history into the real user on conversion
 * (PostHog alias + Amplitude user mapping). Gated on the ANON user's consent - they're the one whose
 * tracked history we're merging; without their analytics consent there's
 * nothing to merge anyway. Fire-and-forget via waitUntil.
 */
export function aliasServerUser(
  anonymousUserId: string,
  newUserId: string,
): void {
  console.log("🟢 [Analytics] Server alias:", { anonymousUserId, newUserId });

  waitUntil(
    (async () => {
      const consent = await loadConsent(anonymousUserId);
      if (consent?.preferences.analytics !== true) return;

      for (const provider of serverAnalyticsProviders) {
        await provider.aliasServerUser?.(anonymousUserId, newUserId);
      }
    })(),
  );
}
