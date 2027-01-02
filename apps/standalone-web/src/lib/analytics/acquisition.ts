import { z } from "zod";

export const ACQUISITION_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const label = z.string().trim().min(1).max(160);
const identifier = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);

// First-party campaign measurement only. Never retain URLs, click IDs, email,
// profile data or arbitrary query parameters in the checkout snapshot.
export const acquisitionSchema = z.object({
  source: label,
  medium: label.optional(),
  campaign: label.optional(),
  content: label.optional(),
  campaignId: identifier.optional(),
  adSetId: identifier.optional(),
  adId: identifier.optional(),
  capturedAt: z.iso.datetime(),
});
export type Acquisition = z.infer<typeof acquisitionSchema>;

export function readAcquisition(
  value: unknown,
  now = Date.now(),
): Acquisition | null {
  const parsed = acquisitionSchema.safeParse(value);
  if (!parsed.success) return null;
  const age = now - Date.parse(parsed.data.capturedAt);
  if (age < 0 || age > ACQUISITION_WINDOW_MS) return null;
  if (
    ["swipestats", "swipestats.io", "www.swipestats.io"].includes(
      parsed.data.source.toLowerCase(),
    )
  )
    return null;
  return parsed.data;
}

export function acquisitionFromUrl(
  href: string,
  referrer: string,
  now = Date.now(),
): Acquisition | null {
  try {
    const url = new URL(href);
    // Internal navigation must not become a new acquisition touch.
    if (
      referrer &&
      new URL(referrer).hostname.replace(/^www\./, "") ===
        url.hostname.replace(/^www\./, "")
    )
      return null;
    const params = url.searchParams;
    return readAcquisition(
      {
        source: params.get("utm_source"),
        medium: params.get("utm_medium") ?? undefined,
        campaign: params.get("utm_campaign") ?? undefined,
        content: params.get("utm_content") ?? undefined,
        campaignId: params.get("utm_id") ?? undefined,
        adSetId: params.get("adset_id") ?? undefined,
        adId: params.get("ad_id") ?? undefined,
        capturedAt: new Date(now).toISOString(),
      },
      now,
    );
  } catch {
    return null;
  }
}

export const ACQUISITION_COOKIE = "swipestats_acquisition";
export function readAcquisitionCookie(header: string | null | undefined) {
  try {
    const raw = header
      ?.split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${ACQUISITION_COOKIE}=`));
    return raw
      ? readAcquisition(
          JSON.parse(
            decodeURIComponent(raw.slice(ACQUISITION_COOKIE.length + 1)),
          ),
        )
      : null;
  } catch {
    return null;
  }
}
export function acquisitionCookie(value: Acquisition | null, secure = true) {
  return `${ACQUISITION_COOKIE}=${value ? encodeURIComponent(JSON.stringify(value)) : ""}; Path=/; SameSite=Lax; Max-Age=${value ? 30 * 86400 : 0}${secure ? "; Secure" : ""}`;
}

/** Flat, namespaced chart properties avoid overwriting product event fields. */
export function acquisitionProperties(
  value: Acquisition | null | undefined,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(value ?? {})
      .filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      )
      .map(([key, value]) => [`acquisition_${key}`, value]),
  );
}
