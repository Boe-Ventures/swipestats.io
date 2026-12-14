import { captureAcquisition, getAcquisition } from "./acquisition.client";
import { readAdvertisingTouch } from "./advertising";
import {
  getStoredConsent,
  isConsentStale,
  isGpcEnabled,
} from "./consent.storage";

const KEY = "swipestats_advertising_v2";
export function clearAdvertising(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* Optional storage. */
  }
}

export function captureAttribution(
  href: string,
  referrer: string,
  capturedAt = Date.now(),
): void {
  captureAcquisition(href, referrer, capturedAt);
  const consent = getStoredConsent();
  if (
    isGpcEnabled() ||
    isConsentStale(consent) ||
    !consent?.preferences.advertising
  ) {
    clearAdvertising();
    return;
  }
  try {
    const url = new URL(href);
    const internal =
      referrer &&
      new URL(referrer).hostname.replace(/^www\./, "") ===
        url.hostname.replace(/^www\./, "");
    const click = !internal && url.searchParams.get("fbclid");
    const cookie = (name: string) =>
      document.cookie
        .split("; ")
        .find((part) => part.startsWith(`${name}=`))
        ?.slice(name.length + 1);
    const existing = readAdvertisingTouch(
      JSON.parse(localStorage.getItem(KEY) ?? "null"),
    );
    const now = capturedAt;
    const touch = readAdvertisingTouch({
      fbc:
        click && /^[A-Za-z0-9_-]{1,400}$/.test(click)
          ? `fb.1.${now}.${click}`
          : (existing?.fbc ?? cookie("_fbc")),
      fbp: cookie("_fbp") ?? existing?.fbp,
      capturedAt: click
        ? new Date(now).toISOString()
        : (existing?.capturedAt ?? new Date(now).toISOString()),
    });
    if (touch) localStorage.setItem(KEY, JSON.stringify(touch));
  } catch {
    /* Malformed optional context never blocks the product. */
  }
}

/** Submit only the allowlisted context under the current explicit decision. */
export function getAttribution() {
  const consent = getStoredConsent();
  if (isGpcEnabled() || isConsentStale(consent)) {
    clearAdvertising();
    return null;
  }
  let advertising = null;
  if (consent?.preferences.advertising) {
    try {
      advertising = readAdvertisingTouch(
        JSON.parse(localStorage.getItem(KEY) ?? "null"),
      );
    } catch {
      /* Optional. */
    }
  } else clearAdvertising();
  if (!advertising) clearAdvertising();
  return { acquisition: getAcquisition(), advertising, consent };
}
