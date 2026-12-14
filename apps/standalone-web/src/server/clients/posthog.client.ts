import { createHash } from "node:crypto";
import { PostHog } from "posthog-node";

import type {
  AnalyticsMetadata,
  ServerAnalyticsEventName,
  ServerEventPropertiesDefinition,
} from "@/lib/analytics/analytics.types";
import { omitNullish } from "@/lib/analytics/analytics.utils";
import { env } from "@/env";

// =====================================================
// CLIENT INITIALIZATION
// =====================================================

/**
 * Check if PostHog is configured
 *
 * Use this to conditionally enable PostHog features without throwing.
 * For most use cases, prefer using the analytics service abstraction layer.
 */
export const isPostHogConfigured = !!env.NEXT_PUBLIC_POSTHOG_KEY;

if (!isPostHogConfigured) {
  console.warn(
    "⚠️ [PostHog] NEXT_PUBLIC_POSTHOG_KEY not configured. PostHog client will not be available.",
  );
}

/**
 * PostHog server client instance (singleton)
 *
 * Configured for serverless environments:
 * - flushAt: 1 - Send events immediately (no batching)
 * - flushInterval: 0 - No time-based flushing
 * - shutdown() is called after each operation per PostHog serverless best practices
 *
 * Null when NEXT_PUBLIC_POSTHOG_KEY is not configured.
 *
 * @see https://posthog.com/docs/libraries/node#short-lived-processes-like-serverless-environments
 */
export const posthog: PostHog | null = env.NEXT_PUBLIC_POSTHOG_KEY
  ? new PostHog(env.NEXT_PUBLIC_POSTHOG_KEY, {
      host: "https://eu.i.posthog.com", // EU endpoint (matching reverse proxy)
      flushAt: 1,
      flushInterval: 0,
    })
  : null;

/**
 * The configured client, for the calls documented to fail when PostHog is not
 * configured. Use the analytics service for graceful degradation.
 *
 * @throws {Error} If NEXT_PUBLIC_POSTHOG_KEY is not configured
 */
function requirePostHog(): PostHog {
  if (!posthog) {
    throw new Error("PostHog is not configured (NEXT_PUBLIC_POSTHOG_KEY)");
  }
  return posthog;
}

// =====================================================
// EVENT TRACKING
// =====================================================

/**
 * Capture a server-side event in PostHog
 *
 * Uses shutdown() per PostHog serverless recommendations.
 * Will fail if PostHog is not configured - use analytics service for graceful degradation.
 *
 * @example
 * ```ts
 * await captureEvent({
 *   distinctId: userId,
 *   event: "user_signed_up",
 *   properties: { plan: "pro" }
 * });
 * ```
 */
export async function captureEvent(params: {
  distinctId: string;
  event: string;
  properties?: Record<string, unknown>;
  timestamp?: Date;
  eventId?: string;
  groups?: Record<string, string | number>;
}): Promise<void> {
  const client = requirePostHog();
  client.capture({
    distinctId: params.distinctId,
    event: params.event,
    uuid: params.eventId ? conversionUuid(params.eventId) : undefined,
    properties: params.properties ?? {},
    timestamp: params.timestamp,
    groups: params.groups,
  });

  await client.shutdown(); // Required for serverless
}

/**
 * Capture an exception in PostHog
 *
 * Used by instrumentation.ts for server-side error tracking.
 * Returns without reporting when PostHog is not configured.
 *
 * @example
 * ```ts
 * await captureException(error, userId);
 * ```
 */
export async function captureException(
  err: Error,
  distinctId?: string,
): Promise<void> {
  if (!posthog) return;

  posthog.capture({
    distinctId: distinctId ?? "unknown",
    event: "$exception",
    properties: {
      $exception_message: err.message,
      $exception_type: err.name,
      $exception_stack_trace: err.stack,
    },
  });

  await posthog.shutdown();
}

// =====================================================
// LEGACY ADAPTER (for analytics.service.ts)
// =====================================================

/**
 * Track a server-side event in PostHog (legacy interface)
 *
 * This adapter maintains compatibility with the analytics service layer.
 * New code should use captureEvent() directly.
 *
 * @deprecated Use captureEvent() directly for new code
 */
export async function trackPosthogServerEvent<
  T extends ServerAnalyticsEventName,
>(
  userId: string,
  event: T,
  properties: ServerEventPropertiesDefinition[T],
  meta?: AnalyticsMetadata,
): Promise<void> {
  try {
    await captureEvent({
      distinctId: userId,
      event: event,
      eventId: meta?.eventId,
      properties: {
        ...omitNullish(properties),
        // Include $ip for PostHog's automatic GeoIP enrichment
        ...(meta?.ip ? { $ip: meta.ip } : {}),
      },
      timestamp: meta?.timestamp,
      groups: meta?.groups,
    });
  } catch (error) {
    console.error(
      "❌ [PostHog] Server track error:",
      error instanceof Error ? error.message : String(error),
    );
  }
}

// =====================================================
// USER IDENTIFICATION
// =====================================================

/**
 * Identify a user in PostHog with their traits
 *
 * Will fail if PostHog is not configured - use analytics service for graceful degradation.
 *
 * @example
 * ```ts
 * await identifyUser({
 *   distinctId: userId,
 *   properties: {
 *     email: "user@example.com",
 *     name: "John Doe",
 *     plan: "pro"
 *   }
 * });
 * ```
 */
export async function identifyUser(params: {
  distinctId: string;
  properties: Record<string, unknown>;
}): Promise<void> {
  const client = requirePostHog();
  client.identify({
    distinctId: params.distinctId,
    properties: params.properties,
  });

  await client.shutdown(); // Required for serverless
}

/**
 * Alias two user IDs in PostHog to merge their event history
 *
 * This is used when an anonymous user converts to a real user.
 * All events tracked under the anonymous ID will be linked to the new user.
 * Will fail if PostHog is not configured - use analytics service for graceful degradation.
 *
 * @example
 * ```ts
 * await aliasUser({
 *   anonymousId: "anon_123",
 *   userId: "user_456"
 * });
 * ```
 */
export async function aliasUser(params: {
  anonymousId: string;
  userId: string;
}): Promise<void> {
  const client = requirePostHog();
  client.alias({
    distinctId: params.userId,
    alias: params.anonymousId,
  });

  await client.shutdown(); // Required for serverless
}

// =====================================================
// GROUP ANALYTICS
// =====================================================

/**
 * Identify a group (organization, team, etc.) in PostHog
 *
 * Will fail if PostHog is not configured - use analytics service for graceful degradation.
 *
 * @example
 * ```ts
 * await identifyGroup({
 *   groupType: "organization",
 *   groupKey: "org_123",
 *   properties: {
 *     name: "Acme Corp",
 *     plan: "enterprise",
 *     seats: 50
 *   }
 * });
 * ```
 */
export async function identifyGroup(params: {
  groupType: string;
  groupKey: string;
  properties: Record<string, unknown>;
}): Promise<void> {
  const client = requirePostHog();
  client.groupIdentify({
    groupType: params.groupType,
    groupKey: params.groupKey,
    properties: params.properties,
  });

  await client.shutdown(); // Required for serverless
}

// =====================================================
// FEATURE FLAGS
// =====================================================

/**
 * Check if a feature flag is enabled for a user
 *
 * Will fail if PostHog is not configured.
 * For graceful degradation, wrap in try-catch or check isPostHogConfigured before calling.
 *
 * @example
 * ```ts
 * const isEnabled = await isFeatureEnabled({
 *   distinctId: userId,
 *   featureFlag: "new-dashboard"
 * });
 *
 * if (isEnabled) {
 *   // Show new dashboard
 * }
 * ```
 */
export async function isFeatureEnabled(params: {
  distinctId: string;
  featureFlag: string;
  groups?: Record<string, string | number>;
}): Promise<boolean> {
  const client = requirePostHog();
  const isEnabled = await client.isFeatureEnabled(
    params.featureFlag,
    params.distinctId,
    {
      groups: params.groups
        ? Object.fromEntries(
            Object.entries(params.groups).map(([k, v]) => [k, String(v)]),
          )
        : undefined,
    },
  );

  await client.shutdown(); // Required for serverless

  return isEnabled ?? false;
}

/**
 * Get the value of a feature flag (for multivariate flags)
 *
 * Will fail if PostHog is not configured.
 * For graceful degradation, wrap in try-catch or check isPostHogConfigured before calling.
 *
 * @example
 * ```ts
 * const variant = await getFeatureFlagValue({
 *   distinctId: userId,
 *   featureFlag: "button-color"
 * });
 *
 * if (variant === "blue") {
 *   // Show blue button
 * }
 * ```
 */
export async function getFeatureFlagValue(params: {
  distinctId: string;
  featureFlag: string;
  groups?: Record<string, string | number>;
}): Promise<string | boolean | undefined> {
  const client = requirePostHog();
  const value = await client.getFeatureFlag(
    params.featureFlag,
    params.distinctId,
    {
      groups: params.groups
        ? Object.fromEntries(
            Object.entries(params.groups).map(([k, v]) => [k, String(v)]),
          )
        : undefined,
    },
  );

  await client.shutdown(); // Required for serverless

  return value;
}

// PostHog deduplicates by UUID (not an $insert_id property). Use a stable
// application-specific UUIDv8 for the provider payment identity.
function conversionUuid(eventId: string): string {
  const hex = createHash("sha256")
    .update(`swipestats:${eventId}`)
    .digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
