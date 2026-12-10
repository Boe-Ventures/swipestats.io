import { acquisitionFromUrl, readAcquisition } from "./acquisition";
import {
  getStoredConsent,
  isConsentStale,
  isGpcEnabled,
} from "./consent.storage";

const KEY = "swipestats_acquisition_v1";

export function clearAcquisition(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* Storage is optional. */
  }
}

export function captureAcquisition(
  href: string,
  referrer: string,
  capturedAt = Date.now(),
): void {
  const consent = getStoredConsent();
  if (
    isGpcEnabled() ||
    isConsentStale(consent) ||
    !consent?.preferences.analytics
  ) {
    clearAcquisition();
    return;
  }
  const touch = acquisitionFromUrl(href, referrer, capturedAt);
  if (touch) {
    try {
      localStorage.setItem(KEY, JSON.stringify(touch));
    } catch {
      /* Storage is optional. */
    }
  }
}

export function getAcquisition(): ReturnType<typeof readAcquisition> {
  const consent = getStoredConsent();
  if (
    isGpcEnabled() ||
    isConsentStale(consent) ||
    !consent?.preferences.analytics
  ) {
    clearAcquisition();
    return null;
  }
  try {
    const touch = readAcquisition(
      JSON.parse(localStorage.getItem(KEY) ?? "null"),
    );
    if (!touch) clearAcquisition();
    return touch;
  } catch {
    return null;
  }
}
