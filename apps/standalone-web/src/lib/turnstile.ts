/** Forms that need a bot check. Cloudflare signs the action into the token. */
export const BOT_CHECK_ACTIONS = [
  "newsletter",
  "newsletter_settings",
  "preference_link",
  "inquiry",
  "platform_request",
  "catalog_request",
  "catalog_listing",
  "catalog_claim",
] as const;

export type BotCheckAction = (typeof BOT_CHECK_ACTIONS)[number];

/**
 * Cloudflare's public test pair: every check passes. Any build but production
 * falls back to it, but the server accepts it only for local work (see
 * form-guard.service.ts). On a Preview address the forms stay closed.
 */
export const TURNSTILE_TEST_SITE_KEY = "1x00000000000000000000AA";
export const TURNSTILE_TEST_SECRET_KEY = "1x0000000000000000000000000000000AA";

/** Test keys start with a digit and a run of zeros, real keys do not. */
export function isTurnstileTestKey(key: string) {
  return /^\dx0{16,}/.test(key);
}
