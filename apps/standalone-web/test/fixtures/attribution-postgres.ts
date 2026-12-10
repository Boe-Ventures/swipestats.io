// Real migration + route checks protect paid entitlement, replay safety and
// consent. External billing/analytics are mocked; no shared DB is contacted.
import "../setup";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mock } from "bun:test";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq } from "drizzle-orm";
import { call } from "@orpc/server";
import type { TransactionClient } from "@/server/db";
import type { DomainContext } from "@/server/domains/context";
import * as schema from "@/server/db/schema";
import { ALL_ON, ALL_OFF, CONSENT_VERSION } from "@/lib/analytics/consent";
import {
  captureAcquisition,
  getAcquisition,
} from "@/lib/analytics/acquisition.client";

const connection = process.env.ATTRIBUTION_TEST_DATABASE_URL!;
process.env.ZERNIO_CONVERSIONS_MODE = "test";
process.env.ZERNIO_PROFILE_ID = "fictional-profile";
process.env.ZERNIO_META_ACCOUNT_ID = "fictional-meta-account";
process.env.ZERNIO_META_PIXEL_ID = "fictional-meta-pixel";
process.env.ZERNIO_META_TEST_CODE = "TEST_FICTIONAL";
process.env.VERCEL_ENV = "development";
const tasks: Promise<unknown>[] = [];
await mock.module("@vercel/functions", () => ({
  waitUntil: (task: Promise<unknown>) => tasks.push(task),
  ipAddress: () => undefined,
}));
const flushTasks = async () => {
  await Promise.allSettled(tasks.splice(0));
};
const requests: {
  body: {
    events: Record<string, unknown>[];
    destinations: unknown[];
    testCode?: string;
    mode?: string;
  };
  key: string | null;
}[] = [];
let rejectPurchase = true;
let accountPlatform = "metaads";
let loseResponseFor: string | null = null;
const responseCache = new Map<string, Response>();
const originalFetch = globalThis.fetch;
globalThis.fetch = (async (url, init) => {
  if (url === "https://zernio.com/api/v1/accounts/fictional-meta-account")
    return Response.json({
      account: {
        platform: accountPlatform,
        profileId: "fictional-profile",
        isActive: true,
      },
    });
  assert.equal(
    url,
    "https://zernio.com/api/v1/events",
    "No live services in fixtures",
  );
  assert.ok(typeof init?.body === "string");
  const body = JSON.parse(init.body) as (typeof requests)[number]["body"];
  const key = new Headers(init?.headers).get("Idempotency-Key");
  assert.ok(key);
  requests.push({ body, key });
  const cached = responseCache.get(key);
  if (cached) return cached.clone();
  if (body.mode === "async")
    return Response.json(
      {
        eventsReceived: 1,
        stored: true,
        queuedDestinations: 1,
        destinations: [],
      },
      { status: 202 },
    );
  const failed = rejectPurchase && body.events[0]?.eventName === "Purchase";
  const response = Response.json({
    eventsReceived: 1,
    stored: false,
    testCode: "TEST_FICTIONAL",
    destinations: [
      {
        accountId: "fictional-meta-account",
        destinationId: "fictional-meta-pixel",
        platform: "metaads",
        eventsSent: failed ? 0 : 1,
        eventsFailed: failed ? 1 : 0,
      },
    ],
  });
  responseCache.set(key, response.clone());
  if (body.events[0]?.eventId === loseResponseFor) {
    loseResponseFor = null;
    throw new Error("Simulated connection lost after acceptance");
  }
  return response;
}) as typeof fetch;
assert.equal(new URL(connection).hostname, "127.0.0.1");
assert.equal(
  new URL(connection).pathname,
  "/swipestats_attribution_regression",
);
process.env.LEMON_SQUEEZY_WEBHOOK_SECRET = "fictional-attribution-secret";
const sql = postgres(connection, { max: 4, onnotice: () => undefined });
const db = drizzle(sql, { schema, casing: "snake_case" });
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
await mock.module("@/server/db", () => ({
  db,
  withTransaction: (fn: (tx: Tx) => Promise<unknown>) => db.transaction(fn),
}));
await mock.module("server-only", () => ({}));
const events: {
  user: string;
  event: string;
  props: Record<string, unknown>;
  meta: Record<string, unknown>;
}[] = [];
await mock.module("@/server/services/analytics.service", () => ({
  trackServerEvent: (
    user: string,
    event: string,
    props: Record<string, unknown>,
    meta: Record<string, unknown> = {},
  ) => events.push({ user, event, props, meta }),
  identifyServerUser: () => undefined,
}));
const sdk = await import("@lemonsqueezy/lemonsqueezy.js");
let custom: Record<string, string> = {};
await mock.module("@lemonsqueezy/lemonsqueezy.js", () => ({
  ...sdk,
  createCheckout: async (
    _store: string,
    _variant: string,
    options: { checkoutData: { custom: Record<string, string> } },
  ) => {
    custom = options.checkoutData.custom;
    return {
      data: {
        data: { attributes: { url: "https://checkout.example.invalid/test" } },
      },
      error: null,
    };
  },
}));
const { billingRouter } = await import("@/server/domains/billing/router");
const { POST } = await import("@/app/api/webhooks/lemon-squeezy/route");
const { transferAnonymousUserData } =
  await import("@/server/services/anonymous.service");
const { readAcquisition } = await import("@/lib/analytics/acquisition");
const { captureAttribution, getAttribution } =
  await import("@/lib/analytics/attribution.client");
const { resolveAttribution } =
  await import("@/server/services/attribution-context.service");
const {
  deliverCampaignConversions,
  recordUploadConversion,
  clearAttributionInTx,
  uploadConversionId,
} = await import("@/server/services/campaign-conversion.service");
const { GET: runConversions } =
  await import("@/app/api/cron/campaign-conversions/route");
Object.defineProperty(globalThis, "document", {
  value: { cookie: "" },
  configurable: true,
});
const storage = new Map<string, string>();
Object.defineProperty(globalThis, "window", { value: {}, configurable: true });
Object.defineProperty(globalThis, "localStorage", {
  value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  },
  configurable: true,
});
Object.defineProperty(globalThis, "navigator", {
  value: { globalPrivacyControl: false },
  configurable: true,
});
function consent(allowed: boolean) {
  storage.set(
    "swipestats_consent",
    JSON.stringify({
      preferences: allowed ? ALL_ON : ALL_OFF,
      version: CONSENT_VERSION,
      decidedAt: new Date().toISOString(),
    }),
  );
}
const now = Date.now();
const href =
  "https://www.swipestats.io/?utm_source=facebook&utm_medium=paid_social&utm_campaign=wrapped&utm_id=123&adset_id=456&ad_id=789&fbclid=never-retain&email=private";
const payEvents = () =>
  events.filter((e) => e.event === "billing_payment_successful");
function order(id: string, overrides = {}) {
  return {
    id,
    attributes: {
      status: "paid",
      total: 4900,
      currency: "EUR",
      refunded_amount: 0,
      created_at: new Date(now).toISOString(),
      test_mode: true,
      first_order_item: { variant_id: 433959 },
      ...overrides,
    },
  };
}
async function deliver(
  data: unknown,
  event = "order_created",
  metadata = custom,
) {
  const body = JSON.stringify({
    meta: { event_name: event, test_mode: true, custom_data: metadata },
    data,
  });
  return POST(
    new Request("http://localhost/api/webhooks/lemon-squeezy", {
      method: "POST",
      headers: {
        "X-Event-Name": event,
        "X-Signature": createHmac(
          "sha256",
          process.env.LEMON_SQUEEZY_WEBHOOK_SECRET!,
        )
          .update(body)
          .digest("hex"),
      },
      body,
    }),
  );
}
try {
  const [guest, member] = await db
    .insert(schema.userTable)
    .values([
      {
        id: "attribution-guest",
        email: "guest@anonymous.swipestats.io",
        name: "Fictional Guest",
        isAnonymous: true,
      },
      {
        id: "attribution-member",
        email: "member@example.invalid",
        name: "Fictional Member",
        isAnonymous: false,
        emailVerified: true,
      },
    ])
    .returning();
  assert.ok(guest && member);
  const context = {
    db,
    headers: new Headers({ "user-agent": "Fictional Browser" }),
    analyticsConsent: null,
    session: { user: guest, session: { id: "fictional-session" } },
  };
  // Landing -> consent -> direct return -> checkout uses the same allowlisted touch.
  consent(false);
  captureAcquisition(href, "");
  assert.equal(getAcquisition(), null);
  consent(true);
  captureAttribution(href, "");
  const touch = getAcquisition()!;
  assert.equal(touch.adId, "789");
  assert.ok(!JSON.stringify(touch).includes("private"));
  assert.ok(!JSON.stringify(touch).includes("never-retain"));
  captureAcquisition("https://www.swipestats.io/upload/tinder", "");
  captureAcquisition(
    "https://www.swipestats.io/try?utm_source=swipestats&utm_campaign=internal",
    "https://www.swipestats.io/",
  );
  assert.deepEqual(getAcquisition(), touch);
  assert.equal(readAcquisition(touch, now + 31 * 86400000), null);
  await call(
    billingRouter.createCheckout,
    {
      tier: "PLUS",
      billingPeriod: "lifetime",
      attribution: getAttribution(),
    },
    { context: context as unknown as DomainContext },
  );
  assert.equal(custom.user_id, guest.id);
  const [checkout] = await db.select().from(schema.billingCheckoutTable);
  assert.equal(checkout?.id, custom.checkout_attempt_id);
  assert.deepEqual(checkout?.acquisition, touch);
  assert.ok(checkout?.advertising?.fbc?.endsWith(".never-retain"));
  await flushTasks();
  const adsOnly = {
    ...getAttribution()!,
    consent: {
      ...getAttribution()!.consent!,
      preferences: { ...ALL_ON, analytics: false },
    },
  };
  assert.equal(
    resolveAttribution(adsOnly, context.headers, null).acquisition,
    null,
  );
  assert.ok(resolveAttribution(adsOnly, context.headers, null).advertising);
  assert.equal(
    resolveAttribution(getAttribution(), new Headers({ "sec-gpc": "1" }), null)
      .advertising,
    null,
  );
  assert.equal(
    resolveAttribution(
      {
        ...getAttribution(),
        consent: { ...getAttribution()!.consent!, version: 1 },
      },
      context.headers,
      null,
    ).advertising,
    null,
  );
  const denied = {
    preferences: ALL_OFF,
    version: CONSENT_VERSION,
    decidedAt: new Date().toISOString(),
  };
  assert.equal(
    resolveAttribution(getAttribution(), context.headers, denied).advertising,
    null,
  );
  const upload = await recordUploadConversion(
    context as unknown as DomainContext,
    "fictional-confirmed-upload",
    getAttribution(),
  );
  await recordUploadConversion(
    context as unknown as DomainContext,
    "fictional-confirmed-upload",
    getAttribution(),
  );
  assert.ok(upload?.acquisition);
  await flushTasks();

  assert.equal(
    requests.filter((r) => r.body.events[0]?.eventName === "UploadCompleted")
      .length,
    1,
  );

  // Account conversion before webhook: frozen checkout moves, provider metadata does not.
  await transferAnonymousUserData(guest.id, member.id);
  const responses = await Promise.all([
    deliver(order("test-order")),
    deliver(order("test-order")),
  ]);
  for (const response of responses)
    assert.equal(response.status, 200, await response.text());
  await flushTasks();
  const conversionId = "lemon_squeezy:test:order:test-order";
  let conversion = await db.query.campaignConversionTable.findFirst({
    where: eq(schema.campaignConversionTable.id, conversionId),
  });
  assert.equal(
    conversion?.acceptedAt,
    null,
    "HTTP 200 with a failed destination is not delivery",
  );
  assert.equal(conversion?.lastError, "zernio_destination_not_accepted");
  assert.equal(conversion?.userId, member.id);
  rejectPurchase = false;
  await db
    .update(schema.campaignConversionTable)
    .set({ nextAttemptAt: new Date(0) })
    .where(eq(schema.campaignConversionTable.id, conversionId));
  await Promise.all([
    deliverCampaignConversions(conversionId),
    deliverCampaignConversions(conversionId),
  ]);
  conversion = await db.query.campaignConversionTable.findFirst({
    where: eq(schema.campaignConversionTable.id, conversionId),
  });
  assert.ok(conversion?.acceptedAt);
  const { sendZernioConversion, conversionDeliveryMode } =
    await import("@/server/clients/zernio-conversions.client");
  const { env } = await import("@/env");
  const liveConfig = {
    ...env,
    ZERNIO_CONVERSIONS_MODE: "live" as const,
    NEXT_PUBLIC_IS_PRODUCTION: true,
  };
  assert.equal(conversionDeliveryMode(true, liveConfig), false);
  assert.equal(conversionDeliveryMode(false, env), false);
  assert.equal(
    conversionDeliveryMode(false, {
      ...liveConfig,
      NEXT_PUBLIC_IS_PRODUCTION: false,
    }),
    false,
  );
  assert.equal(
    conversionDeliveryMode(false, {
      ...liveConfig,
      ZERNIO_CONVERSIONS_MODE: "off",
    }),
    false,
  );
  accountPlatform = "googleads";
  const beforeWrongAccount = requests.length;
  await assert.rejects(
    sendZernioConversion(conversion),
    /zernio_destination_mismatch/,
  );
  assert.equal(requests.length, beforeWrongAccount);
  accountPlatform = "metaads";
  const liveRow = {
    ...conversion,
    id: "fictional-live-check",
    testMode: false,
  };
  await sendZernioConversion(liveRow, liveConfig);
  assert.equal(requests.at(-1)?.body.mode, "async");
  assert.equal(requests.at(-1)?.body.testCode, undefined);
  await assert.rejects(
    sendZernioConversion({ ...liveRow, testMode: true }, liveConfig),
    /delivery_disabled/,
  );

  const purchaseRequests = requests.filter(
    (r) =>
      r.body.events[0]?.eventName === "Purchase" &&
      r.body.events[0]?.eventId === conversionId,
  );
  assert.equal(purchaseRequests.length, 2);
  assert.notEqual(
    purchaseRequests[0]?.key,
    purchaseRequests[1]?.key,
    "A definite destination failure requires a fresh request key",
  );
  assert.deepEqual(
    purchaseRequests[0]?.body.events,
    purchaseRequests[1]?.body.events,
  );
  assert.equal(purchaseRequests[0]?.body.events[0]?.value, 49);
  assert.equal(purchaseRequests[0]?.body.events[0]?.currency, "EUR");
  assert.equal(purchaseRequests[0]?.body.testCode, "TEST_FICTIONAL");
  assert.deepEqual(purchaseRequests[0]?.body.destinations, [
    {
      accountId: "fictional-meta-account",
      destinationId: "fictional-meta-pixel",
    },
  ]);
  assert.ok(!JSON.stringify(purchaseRequests).includes("matchCount"));
  assert.ok(!JSON.stringify(purchaseRequests).includes("email"));
  assert.deepEqual(payEvents()[0]?.meta.acquisition, touch);
  assert.equal(payEvents()[0]?.meta.captureRequestIp, false);
  assert.equal(payEvents().length, 1);
  assert.equal(payEvents()[0]?.user, member.id);
  assert.equal(payEvents()[0]?.props.amount, 4900);
  assert.equal(payEvents()[0]?.props.currency, "eur");
  assert.equal(
    payEvents()[0]?.meta.eventId,
    "lemon_squeezy:test:order:test-order",
  );
  const [payment] = await db.select().from(schema.billingPaymentTable);
  assert.equal(payment?.checkoutAttemptId, checkout?.id);
  assert.equal(payment?.userId, member.id);
  assert.equal(
    (
      await db.query.userTable.findFirst({
        where: eq(schema.userTable.id, member.id),
      })
    )?.isLifetime,
    true,
  );
  // Browser success reloads have no payment write path. Provider replay is inert.
  assert.equal((await deliver(order("test-order"))).status, 200);
  assert.equal(payEvents().length, 1);

  const partial = order("test-order", {
    status: "partial_refund",
    refunded_amount: 1000,
  });
  assert.equal((await deliver(partial, "order_refunded")).status, 200);
  assert.equal(
    (
      await deliver(
        order("test-order", { status: "refunded", refunded_amount: 4900 }),
        "order_refunded",
      )
    ).status,
    200,
  );
  await deliver(partial, "order_refunded");
  await deliver(order("test-order"));
  assert.equal(
    (await db.query.billingPaymentTable.findFirst())?.refundedAmount,
    4900,
  );
  assert.equal(
    (
      await db.query.userTable.findFirst({
        where: eq(schema.userTable.id, member.id),
      })
    )?.isLifetime,
    false,
  );
  assert.equal(payEvents().length, 1);
  // Invalid/failed money cannot grant access or count as a conversion.
  assert.equal(
    (await deliver(order("failed", { status: "failed" }))).status,
    200,
  );
  assert.equal((await deliver(order("bad-money", { total: -1 }))).status, 500);
  assert.equal(
    (
      await deliver(
        order("wrong-variant", { first_order_item: { variant_id: 624661 } }),
      )
    ).status,
    500,
  );
  assert.equal((await db.select().from(schema.billingPaymentTable)).length, 1);

  // A partial refund can arrive first. Retained paid value must still grant
  // Lifetime access; the later order notification must not erase the refund.
  const partialFirst = order("partial-first", {
    status: "partial_refund",
    refunded_amount: 1000,
  });
  assert.equal((await deliver(partialFirst, "order_refunded")).status, 200);
  assert.equal(
    (
      await db.query.userTable.findFirst({
        where: eq(schema.userTable.id, member.id),
      })
    )?.isLifetime,
    true,
  );
  await deliver(order("partial-first"));
  assert.equal(
    (
      await db.query.billingPaymentTable.findFirst({
        where: eq(schema.billingPaymentTable.orderId, "partial-first"),
      })
    )?.refundedAmount,
    1000,
  );
  await deliver(
    order("partial-first", { status: "refunded", refunded_amount: 4900 }),
    "order_refunded",
  );
  // Fully refunded orders first seen through a refund must never grant access,
  // even if an older partial refund or the original payment arrives later.
  await deliver(
    order("full-first", { status: "refunded", refunded_amount: 4900 }),
    "order_refunded",
  );
  await deliver(
    order("full-first", { status: "partial_refund", refunded_amount: 1000 }),
    "order_refunded",
  );
  await deliver(order("full-first"));
  assert.equal(
    (
      await db.query.userTable.findFirst({
        where: eq(schema.userTable.id, member.id),
      })
    )?.isLifetime,
    false,
  );
  assert.equal(payEvents().length, 1);

  // A lost response is ambiguous: reuse the same key and get the cached success.
  loseResponseFor = uploadConversionId("lost-response-upload");
  const lost = await recordUploadConversion(
    {
      ...context,
      session: { user: member, session: { id: "member-session" } },
    } as unknown as DomainContext,
    "lost-response-upload",
    getAttribution(),
  );
  await flushTasks();
  assert.ok(lost);
  await db
    .update(schema.campaignConversionTable)
    .set({ nextAttemptAt: new Date(0) })
    .where(eq(schema.campaignConversionTable.id, lost.id));
  await deliverCampaignConversions(lost.id);
  const lostRequests = requests.filter(
    (r) => r.body.events[0]?.eventId === lost.id,
  );
  assert.equal(lostRequests.length, 2);
  assert.equal(lostRequests[0]?.key, lostRequests[1]?.key);
  assert.ok(
    (
      await db.query.campaignConversionTable.findFirst({
        where: eq(schema.campaignConversionTable.id, lost.id),
      })
    )?.acceptedAt,
  );

  // Hold the guest owner lock while a payment reads the old checkout, then
  // complete the actual withdrawal before allowing the payment to proceed.
  const [raceGuest] = await db
    .insert(schema.userTable)
    .values({
      id: "race-guest",
      email: "race@anonymous.swipestats.io",
      name: "Fictional Race",
      isAnonymous: true,
    })
    .returning();
  assert.ok(raceGuest);
  const staleAttribution = getAttribution();
  const raceContext = {
    ...context,
    session: { user: raceGuest, session: { id: "race-session" } },
  } as unknown as DomainContext;
  await db.insert(schema.billingCheckoutTable).values({
    id: "race-checkout",
    userId: raceGuest.id,
    providerVariantId: "433959",
    testMode: true,
    ...resolveAttribution(staleAttribution, context.headers, null),
  });
  let racingPayment: Promise<Response> | undefined;
  await db.transaction(async (tx) => {
    await tx
      .select()
      .from(schema.userTable)
      .where(eq(schema.userTable.id, raceGuest.id))
      .for("update");
    racingPayment = deliver(order("race-order"), "order_created", {
      user_id: raceGuest.id,
      checkout_attempt_id: "race-checkout",
      product_line: "subscription",
    });
    let blocked = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      const waits =
        await sql`SELECT 1 FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND query LIKE '%"user"%' AND query LIKE '%for update%'`;
      if (waits.length) {
        blocked = true;
        break;
      }
      await Bun.sleep(10);
    }
    assert.ok(
      blocked,
      "Payment must have read the checkout and be waiting for its owner lock",
    );
    await clearAttributionInTx(
      tx as unknown as TransactionClient,
      raceGuest.id,
      { analytics: true, advertising: true },
    );
  });
  assert.ok(racingPayment);
  assert.equal((await racingPayment).status, 200);
  await flushTasks();
  const raced = await db.query.campaignConversionTable.findFirst({
    where: eq(
      schema.campaignConversionTable.id,
      "lemon_squeezy:test:order:race-order",
    ),
  });
  assert.equal(raced?.advertising, null);
  assert.equal(raced?.acquisition, null);
  assert.equal(
    requests.filter((r) => r.body.events[0]?.eventId === raced?.id).length,
    0,
  );
  const staleUpload = await recordUploadConversion(
    raceContext,
    "stale-after-withdrawal",
    staleAttribution,
  );
  assert.equal(staleUpload?.advertising, null);
  await flushTasks();
  // A genuinely later explicit decision can opt in again.
  await Bun.sleep(2);
  consent(true);
  const regranted = await recordUploadConversion(
    raceContext,
    "new-explicit-grant",
    getAttribution(),
  );
  assert.ok(regranted?.advertising);
  await flushTasks();
  await db
    .delete(schema.userTable)
    .where(eq(schema.userTable.id, raceGuest.id));

  const memberContext = {
    ...context,
    session: { user: member, session: { id: "member-session" } },
  };
  const beforeDenial = requests.length;
  const pending = await recordUploadConversion(
    memberContext as unknown as DomainContext,
    "pending-revoked-upload",
    getAttribution(),
  );
  // Await its first attempt, then make a fresh pending row without invoking delivery.
  await flushTasks();
  assert.ok(pending);
  await db
    .update(schema.campaignConversionTable)
    .set({ acceptedAt: null })
    .where(eq(schema.campaignConversionTable.id, pending.id));
  consent(false);
  assert.equal(getAttribution()?.advertising, null);
  assert.equal(getAcquisition(), null);
  await call(billingRouter.clearAcquisition, undefined, {
    context: memberContext as unknown as DomainContext,
  });
  assert.equal(
    (await db.query.billingCheckoutTable.findFirst())?.acquisition,
    null,
  );
  await flushTasks();
  const afterDenial = requests.length;
  await deliverCampaignConversions();
  assert.equal(requests.length, afterDenial);
  assert.ok(afterDenial >= beforeDenial);
  assert.equal(
    (
      await db.query.campaignConversionTable.findFirst({
        where: eq(schema.campaignConversionTable.id, pending.id),
      })
    )?.advertising,
    null,
  );
  assert.equal(
    (
      await runConversions(
        new Request("http://localhost/api/cron/campaign-conversions"),
      )
    ).status,
    401,
  );
  await call(
    billingRouter.createCheckout,
    {
      tier: "PLUS",
      billingPeriod: "monthly",
      attribution: { acquisition: touch },
    },
    { context: memberContext as unknown as DomainContext },
  );
  assert.equal(
    (
      await db.query.billingCheckoutTable.findFirst({
        where: eq(schema.billingCheckoutTable.id, custom.checkout_attempt_id!),
      })
    )?.acquisition,
    null,
  );
  // Initial recurring orders are payments; subscription creation alone is not.
  await deliver(
    order("monthly-order", {
      first_order_item: { variant_id: 624661 },
      total: 700,
    }),
  );
  const beforeActivation = payEvents().length;
  await deliver(
    {
      id: "test-subscription",
      attributes: { variant_id: 624661, renews_at: "2027-01-01T00:00:00Z" },
    },
    "subscription_created",
  );
  assert.equal(payEvents().length, beforeActivation);
  await flushTasks();
  await db.delete(schema.userTable).where(eq(schema.userTable.id, member.id));
  assert.equal((await db.select().from(schema.billingCheckoutTable)).length, 0);
  for (const row of await db.select().from(schema.billingPaymentTable)) {
    assert.equal(row.userId, null);
    assert.equal(row.checkoutAttemptId, null);
  }
  assert.equal(
    (await db.select().from(schema.campaignConversionTable)).length,
    0,
  );
  console.log(
    "Attribution PostgreSQL regression passed: Meta consent, explicit destination, failed delivery retry, Amplitude attribution, consent, delayed return, checkout, guest transfer, concurrent signed webhooks, actual money, refunds and deletion.",
  );
} finally {
  await flushTasks();
  globalThis.fetch = originalFetch;
  await sql.end();
}
