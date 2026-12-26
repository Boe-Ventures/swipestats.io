import { z } from "zod";

export const ADVERTISING_ATTRIBUTION_COOKIE = "swipestats_ad_attribution";
export const ADVERTISING_ATTRIBUTION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

const clickId = z.string().trim().min(1).max(512).optional();

export const advertisingAttributionSchema = z.object({
  gclid: clickId,
  gbraid: clickId,
  wbraid: clickId,
  fbclid: clickId,
  fbc: clickId,
  fbp: clickId,
  landingPageUrl: z.url().max(2048).optional(),
  userAgent: z.string().trim().min(1).max(1024).optional(),
  capturedAt: z.iso.datetime(),
});

export type AdvertisingAttribution = z.infer<
  typeof advertisingAttributionSchema
>;

export function isAdvertisingAttributionFresh(
  attribution: AdvertisingAttribution,
  now = new Date(),
): boolean {
  const capturedAt = new Date(attribution.capturedAt).getTime();
  return (
    Number.isFinite(capturedAt) &&
    capturedAt <= now.getTime() &&
    capturedAt >= now.getTime() - ADVERTISING_ATTRIBUTION_MAX_AGE_SECONDS * 1000
  );
}

function cookieValue(cookieHeader: string, name: string): string | undefined {
  for (const part of cookieHeader.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=");
  }
  return undefined;
}

function cleanLandingPageUrl(rawUrl: string): string | undefined {
  try {
    const url = new URL(rawUrl);
    return `${url.origin}${url.pathname}`;
  } catch {
    return undefined;
  }
}

/**
 * Read click identifiers from a landing URL and Meta's first-party cookies.
 * This function is pure: callers decide whether consent allows persistence.
 */
export function captureAdvertisingAttribution(params: {
  url: string;
  cookieHeader?: string;
  userAgent?: string;
  now?: Date;
}): AdvertisingAttribution | null {
  let url: URL;
  try {
    url = new URL(params.url);
  } catch {
    return null;
  }

  const cookies = params.cookieHeader ?? "";
  const fbclid = url.searchParams.get("fbclid")?.trim() || undefined;
  const capturedAt = (params.now ?? new Date()).toISOString();
  const capturedAtMs = new Date(capturedAt).getTime();
  const fbcFromCookie = cookieValue(cookies, "_fbc");
  const parsed = advertisingAttributionSchema.safeParse({
    gclid: url.searchParams.get("gclid")?.trim() || undefined,
    gbraid: url.searchParams.get("gbraid")?.trim() || undefined,
    wbraid: url.searchParams.get("wbraid")?.trim() || undefined,
    fbclid,
    fbc: fbclid ? `fb.1.${capturedAtMs}.${fbclid}` : fbcFromCookie,
    fbp: cookieValue(cookies, "_fbp"),
    landingPageUrl: cleanLandingPageUrl(params.url),
    userAgent: params.userAgent,
    capturedAt,
  });

  if (!parsed.success) return null;
  const attribution = parsed.data;
  const hasProviderSignal = Boolean(
    attribution.gclid ||
    attribution.gbraid ||
    attribution.wbraid ||
    attribution.fbclid ||
    attribution.fbc ||
    attribution.fbp,
  );
  return hasProviderSignal ? attribution : null;
}

export function mergeAdvertisingAttribution(
  earlier: AdvertisingAttribution | null | undefined,
  later: AdvertisingAttribution | null | undefined,
): AdvertisingAttribution | null {
  if (earlier && !isAdvertisingAttributionFresh(earlier)) earlier = null;
  if (later && !isAdvertisingAttributionFresh(later)) later = null;
  // A direct return with the same cookies must not renew a click's age.
  if (
    !later ||
    (!later.fbclid && !later.gclid && !later.gbraid && !later.wbraid && earlier)
  )
    return earlier ?? later ?? null;
  return later;
}

export function parseAdvertisingAttributionCookie(
  cookieHeader: string | null | undefined,
): AdvertisingAttribution | null {
  if (!cookieHeader) return null;
  const raw = cookieValue(cookieHeader, ADVERTISING_ATTRIBUTION_COOKIE);
  if (!raw) return null;
  try {
    return advertisingAttributionSchema.parse(
      JSON.parse(decodeURIComponent(raw)) as unknown,
    );
  } catch {
    return null;
  }
}

export function serializeAdvertisingAttributionCookie(
  attribution: AdvertisingAttribution,
  options?: { secure?: boolean },
): string {
  const value = encodeURIComponent(JSON.stringify(attribution));
  return [
    `${ADVERTISING_ATTRIBUTION_COOKIE}=${value}`,
    "Path=/",
    `Max-Age=${ADVERTISING_ATTRIBUTION_MAX_AGE_SECONDS}`,
    "SameSite=Lax",
    options?.secure === false ? undefined : "Secure",
  ]
    .filter(Boolean)
    .join("; ");
}

export function clearAdvertisingAttributionCookie(options?: {
  secure?: boolean;
}): string {
  return [
    `${ADVERTISING_ATTRIBUTION_COOKIE}=`,
    "Path=/",
    "Max-Age=0",
    "SameSite=Lax",
    options?.secure === false ? undefined : "Secure",
  ]
    .filter(Boolean)
    .join("; ");
}
