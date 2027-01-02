// =====================================================
// CONSENT CORE - portable, platform-neutral
// =====================================================
//
// Types + pure helpers for granular cookie/tracking consent. No React, no
// `window`, no storage - so it imports cleanly on both client and server, and
// is copy-paste portable to other projects (the only thing that differs per
// project is the `ConsentPolicy`).
//
// Categories follow the standard CMP taxonomy (OneTrust / Cookiebot / IAB):
//   - essential   : always on, cannot be disabled
//   - functional  : remembered preferences (non-tracking)
//   - analytics   : product analytics + session replay (PostHog, Amplitude, Vercel)
//   - advertising : ad conversions sent to Meta through Zernio
// =====================================================

import { z } from "zod";

export const CONSENT_CATEGORIES = [
  "essential",
  "functional",
  "analytics",
  "advertising",
] as const;

export type ConsentCategory = (typeof CONSENT_CATEGORIES)[number];

export type ConsentPreferences = Record<ConsentCategory, boolean>;

/**
 * Bump when categories (or what they cover) change - a stored decision with an
 * older version is treated as stale and the banner is shown again.
 */
export const CONSENT_VERSION = 2;
export const CONSENT_COOKIE_NAME = "swipestats_consent";

export interface ConsentRecord {
  preferences: ConsentPreferences;
  version: number;
  decidedAt: string; // ISO-8601
}

/** EU/strict default - only essential on. */
export const ALL_OFF: ConsentPreferences = {
  essential: true,
  functional: false,
  analytics: false,
  advertising: false,
};

/** Everything on (used by Accept-All and the CCPA/opt-out default). */
export const ALL_ON: ConsentPreferences = {
  essential: true,
  functional: true,
  analytics: true,
  advertising: true,
};

/**
 * Stored preferences, leniently: a missing or null category reads as off and
 * `essential` is always forced on (see `normalizeConsent`).
 */
export const consentPreferencesSchema = z
  .object({
    essential: z.boolean().nullish(),
    functional: z.boolean().nullish(),
    analytics: z.boolean().nullish(),
    advertising: z.boolean().nullish(),
  })
  .transform((preferences) => normalizeConsent(preferences));

/** A stored `ConsentRecord` (DB column or a server response). */
export const consentRecordSchema = z.object({
  preferences: consentPreferencesSchema,
  version: z.number(),
  decidedAt: z.string(),
}) satisfies z.ZodType<ConsentRecord>;

/**
 * Read a consent value off a loosely-typed source (e.g. `session.user`).
 *
 * Better Auth's `json` additionalFields infer a broken TS type (#5900), so the
 * value is parsed here; anything that is not a consent record reads as null.
 */
export function readConsent(value: unknown): ConsentRecord | null {
  const parsed = consentRecordSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** The browser's current decision, as sent with each request. */
export function parseConsentCookie(
  cookieHeader: string | null | undefined,
): ConsentRecord | null {
  const raw = cookieHeader
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${CONSENT_COOKIE_NAME}=`));
  if (!raw) return null;
  try {
    const record = readConsent(
      JSON.parse(decodeURIComponent(raw.slice(CONSENT_COOKIE_NAME.length + 1))),
    );
    return record?.version === CONSENT_VERSION ? record : null;
  } catch {
    return null;
  }
}

/** Force `essential` true and default any missing category to false. */
export function normalizeConsent(
  partial?: Partial<Record<ConsentCategory, boolean | null>> | null,
): ConsentPreferences {
  return {
    essential: true,
    functional: partial?.functional ?? false,
    analytics: partial?.analytics ?? false,
    advertising: partial?.advertising ?? false,
  };
}

/** Is a given category allowed under these preferences? Essential is always allowed. */
export function isAllowed(
  preferences: ConsentPreferences | null | undefined,
  category: ConsentCategory,
): boolean {
  if (category === "essential") return true;
  return preferences?.[category] === true;
}

// GDPR-strict everywhere: the initial (pre-decision) state is always ALL_OFF  -
// nothing non-essential runs until the user explicitly opts in. (No geo/opt-out
// policy: we're GDPR-forward in every region.)

// =====================================================
// UI METADATA
// =====================================================

export interface ConsentCategoryMeta {
  key: ConsentCategory;
  label: string;
  description: string;
  /** Cannot be toggled off in the UI. */
  locked?: boolean;
}

export const CONSENT_CATEGORY_META: ConsentCategoryMeta[] = [
  {
    key: "essential",
    label: "Essential",
    description:
      "Required for the site to work - sign-in, security, and remembering your cookie choice. These can't be turned off.",
    locked: true,
  },
  {
    key: "functional",
    label: "Functional",
    description:
      "Remembers preferences to improve your experience (e.g. pre-filling a form you already submitted). No cross-site tracking.",
  },
  {
    key: "analytics",
    label: "Analytics",
    description:
      "Helps us understand how the product is used so we can improve it - anonymous usage events and session replays (PostHog, Amplitude, Vercel). Inputs are masked in replays.",
  },
  {
    key: "advertising",
    label: "Advertising",
    description:
      "Tells Meta, through Zernio, when someone who came from an ad signs up, uploads a profile, starts a checkout or buys, so we can measure and improve our ads. Your dating data, messages, photos and statistics are never included.",
  },
];
