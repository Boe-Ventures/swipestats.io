// =====================================================
// CONSENT STORAGE - web (localStorage)
// =====================================================
//
// Browser-specific read/write for the consent record. Pre-login this IS the
// source of truth; after real-user login it is mirrored into `user.analyticsConsent`
// (DB) so the server can read it too. Types live in `./consent`.

import { z } from "zod";

import {
  CONSENT_COOKIE_NAME,
  CONSENT_VERSION,
  consentPreferencesSchema,
  normalizeConsent,
  type ConsentPreferences,
  type ConsentRecord,
} from "./consent";

/** Older records may lack a version or timestamp; those default on read. */
const storedConsentSchema = z.object({
  preferences: consentPreferencesSchema,
  version: z.number().optional(),
  decidedAt: z.string().optional(),
});

const STORAGE_KEY = "swipestats_consent";

/** Read the stored decision, or null if none / unreadable. */
export function getStoredConsent(): ConsentRecord | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = storedConsentSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;
    return {
      preferences: parsed.data.preferences,
      version: parsed.data.version ?? 0,
      decidedAt: parsed.data.decidedAt ?? new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

/** Persist a decision (essential always forced true) and return the record. */
export function setStoredConsent(
  preferences: Partial<ConsentPreferences>,
): ConsentRecord {
  return setStoredConsentRecord({
    preferences: normalizeConsent(preferences),
    version: CONSENT_VERSION,
    decidedAt: new Date().toISOString(),
  });
}

/**
 * Persist an existing decision, keeping the time it was made. The cookie lets
 * the server read this browser's decision, which guests have no account for.
 */
export function setStoredConsentRecord(record: ConsentRecord): ConsentRecord {
  const storedRecord: ConsentRecord = {
    preferences: normalizeConsent(record.preferences),
    version: record.version,
    decidedAt: record.decidedAt,
  };

  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(storedRecord));
      const secure = window.location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${CONSENT_COOKIE_NAME}=${encodeURIComponent(JSON.stringify(storedRecord))}; Path=/; Max-Age=${60 * 60 * 24 * 365}; SameSite=Lax${secure}`;
    } catch {
      // localStorage unavailable - non-fatal
    }
  }

  return storedRecord;
}

/** Remove the stored decision (reverts to "undecided" → banner shows again). */
export function clearStoredConsent(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(STORAGE_KEY);
    document.cookie = `${CONSENT_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax`;
  } catch {
    // ignore
  }
}

/** A decision is stale if it predates the current consent version. */
export function isConsentStale(record: ConsentRecord | null): boolean {
  return !record || record.version < CONSENT_VERSION;
}

/** Browser Global Privacy Control signal - a legally recognized opt-out. */
export function isGpcEnabled(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    (navigator as Navigator & { globalPrivacyControl?: boolean })
      .globalPrivacyControl === true
  );
}
