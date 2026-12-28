import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";
import {
  isTurnstileTestKey,
  TURNSTILE_TEST_SECRET_KEY,
  TURNSTILE_TEST_SITE_KEY,
} from "./lib/turnstile";

const isProductionDeployment = process.env.VERCEL_ENV === "production";

/**
 * Production needs a real key. Elsewhere runtimeEnv fills in a test key so the
 * build succeeds, but the form guard accepts that one only for local work.
 */
function turnstileKey(name: string) {
  const message = `${name} must be a real Cloudflare Turnstile key in production. Without it the public forms would be open to bots or dead.`;
  return z
    .string({ error: message })
    .refine((key) => !isProductionDeployment || !isTurnstileTestKey(key), {
      error: message,
    });
}

export const env = createEnv({
  /**
   * Specify your server-side environment variables schema here. This way you can ensure the app
   * isn't built with invalid env vars.
   */
  server: {
    BETTER_AUTH_SECRET:
      process.env.NODE_ENV === "production"
        ? z.string()
        : z.string().optional(),
    // Optional dedicated HMAC key for season-scoped public SwipeRank aliases.
    // Falls back to BETTER_AUTH_SECRET so existing environments keep working.
    SWIPE_RANK_PUBLIC_ID_SECRET: z.string().min(32).optional(),
    DATABASE_URL: z.string().url(),
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    RESEND_API_KEY: z.string().optional(),
    LEMON_SQUEEZY_API_KEY: z.string(),
    LEMON_SQUEEZY_WEBHOOK_SECRET: z.string(),
    ADMIN_TOKEN: z.string().min(32), // Require strong token (32+ chars)
    BLOB_READ_WRITE_TOKEN: z.string().optional(), // Optional for dev without Vercel Blob
    // Token of a second, private Blob store. Original photos are kept only when
    // this is set; until then their provider links are all there is.
    BLOB_PRIVATE_READ_WRITE_TOKEN: z.string().optional(),
    // Required in production: the AI Roast / prompt-suggest features call
    // Anthropic and will 500 at runtime if this is unset.
    ANTHROPIC_API_KEY:
      process.env.NODE_ENV === "production"
        ? z.string()
        : z.string().optional(),
    // Jev reads chats for "Go further with AI" and screens uploaded photos.
    TYPESAFE_API_KEY: z.string().optional(),
    VERCEL_DEPLOY_HOOK_URL: z.string().url().optional(),
    // Slack webhooks
    SLACK_WEBHOOK_BOT_MESSAGES: z.string().url(),
    SLACK_WEBHOOK_AI_PHOTOS: z.string().url(),
    SLACK_WEBHOOK_BOT_DEVELOPER: z.string().url(),
    SLACK_WEBHOOK_SALES: z.string().url(),
    SLACK_WEBHOOK_RICH_MESSAGE_TEST: z.string().url(),
    // Amplitude SECRET key (server-only - never expose to the client).
    // Pairs with NEXT_PUBLIC_AMPLITUDE_API_KEY for Basic Auth on the
    // Amplitude Taxonomy API. Optional: taxonomy tooling no-ops when unset.
    AMPLITUDE_SECRET_KEY: z.string().optional(),
    // Checks the bot check of the public forms (Cloudflare Turnstile).
    TURNSTILE_SECRET_KEY: turnstileKey("TURNSTILE_SECRET_KEY"),
  },

  /**
   * Specify your shared environment variables schema here (accessible on both client and server).
   */
  shared: {
    NEXT_PUBLIC_VERCEL_ENV: z
      .enum(["development", "preview", "production"])
      .optional(),
    NEXT_PUBLIC_IS_PRODUCTION: z.boolean().default(false), // True production: VERCEL_ENV=production
  },

  /**
   * Specify your client-side environment variables schema here. This way you can ensure the app
   * isn't built with invalid env vars. To expose them to the client, prefix them with
   * `NEXT_PUBLIC_`.
   */
  client: {
    NEXT_PUBLIC_BASE_URL: z.string().url().default("http://localhost:3000"),
    NEXT_PUBLIC_MAPBOX_PUBLIC_API_KEY: z.string().optional(),
    NEXT_PUBLIC_POSTHOG_KEY: z.string().optional(),
    // Amplitude browser SDK (publishable key). Optional: when unset the
    // Amplitude provider no-ops. Dev/staging project key today; swap per
    // environment for a separate prod project later.
    NEXT_PUBLIC_AMPLITUDE_API_KEY: z.string().optional(),
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: turnstileKey(
      "NEXT_PUBLIC_TURNSTILE_SITE_KEY",
    ),
    // Set in next.config.ts: private when the private Blob store is set up.
    NEXT_PUBLIC_UPLOAD_DATA_ACCESS: z
      .enum(["private", "public"])
      .default("public"),
  },

  /**
   * You can't destruct `process.env` as a regular object in the Next.js edge runtimes (e.g.
   * middlewares) or client-side so we need to destruct manually.
   */
  runtimeEnv: {
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
    SWIPE_RANK_PUBLIC_ID_SECRET: process.env.SWIPE_RANK_PUBLIC_ID_SECRET,
    DATABASE_URL: process.env.DATABASE_URL,
    NODE_ENV: process.env.NODE_ENV,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    LEMON_SQUEEZY_API_KEY: process.env.LEMON_SQUEEZY_API_KEY,
    LEMON_SQUEEZY_WEBHOOK_SECRET: process.env.LEMON_SQUEEZY_WEBHOOK_SECRET,
    ADMIN_TOKEN: process.env.ADMIN_TOKEN,
    BLOB_READ_WRITE_TOKEN: process.env.BLOB_READ_WRITE_TOKEN,
    BLOB_PRIVATE_READ_WRITE_TOKEN: process.env.BLOB_PRIVATE_READ_WRITE_TOKEN,
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
    TYPESAFE_API_KEY: process.env.TYPESAFE_API_KEY,
    // Slack webhooks
    VERCEL_DEPLOY_HOOK_URL: process.env.VERCEL_DEPLOY_HOOK_URL,
    SLACK_WEBHOOK_BOT_MESSAGES: process.env.SLACK_WEBHOOK_BOT_MESSAGES,
    SLACK_WEBHOOK_AI_PHOTOS: process.env.SLACK_WEBHOOK_AI_PHOTOS,
    SLACK_WEBHOOK_BOT_DEVELOPER: process.env.SLACK_WEBHOOK_BOT_DEVELOPER,
    SLACK_WEBHOOK_SALES: process.env.SLACK_WEBHOOK_SALES,
    SLACK_WEBHOOK_RICH_MESSAGE_TEST:
      process.env.SLACK_WEBHOOK_RICH_MESSAGE_TEST,
    AMPLITUDE_SECRET_KEY: process.env.AMPLITUDE_SECRET_KEY,
    // `||`: an empty value counts as missing, also when validation is skipped.
    TURNSTILE_SECRET_KEY:
      process.env.TURNSTILE_SECRET_KEY ||
      (isProductionDeployment ? undefined : TURNSTILE_TEST_SECRET_KEY),
    NEXT_PUBLIC_TURNSTILE_SITE_KEY:
      process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ||
      (isProductionDeployment ? undefined : TURNSTILE_TEST_SITE_KEY),
    // Priority: Portless > explicit override > true production > branch URL >
    // localhost default. Portless sets PORTLESS_URL before spawning Next.js;
    // it must win over a localhost URL that may already be present in .env.
    NEXT_PUBLIC_BASE_URL:
      process.env.NEXT_PUBLIC_BASE_URL ??
      process.env.PORTLESS_URL ??
      (process.env.VERCEL_ENV === "production"
        ? "https://www.swipestats.io"
        : process.env.VERCEL_BRANCH_URL
          ? `https://${process.env.VERCEL_BRANCH_URL}`
          : undefined),
    NEXT_PUBLIC_MAPBOX_PUBLIC_API_KEY:
      process.env.NEXT_PUBLIC_MAPBOX_PUBLIC_API_KEY,
    NEXT_PUBLIC_VERCEL_ENV: process.env.NEXT_PUBLIC_VERCEL_ENV,
    NEXT_PUBLIC_POSTHOG_KEY: process.env.NEXT_PUBLIC_POSTHOG_KEY,
    NEXT_PUBLIC_AMPLITUDE_API_KEY: process.env.NEXT_PUBLIC_AMPLITUDE_API_KEY,
    NEXT_PUBLIC_UPLOAD_DATA_ACCESS: process.env.NEXT_PUBLIC_UPLOAD_DATA_ACCESS,
    // True production = trust Vercel's VERCEL_ENV
    NEXT_PUBLIC_IS_PRODUCTION: process.env.VERCEL_ENV === "production",
  },
  /**
   * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation. This is especially
   * useful for Docker builds.
   */
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
  /**
   * Makes it so that empty strings are treated as undefined. `SOME_VAR: z.string()` and
   * `SOME_VAR=''` will throw an error.
   */
  emptyStringAsUndefined: true,
});

/**
 * Environment-aware value selector
 * Selects values based on current environment (production vs test)
 * Matches LemonSqueezy's test mode (dev/preview) vs production mode
 */
export function envSelect<T>(values: { prod: T; test: T }): T {
  return env.NEXT_PUBLIC_IS_PRODUCTION ? values.prod : values.test;
}
