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
import type { DomainContext } from "@/server/domains/context";
import * as schema from "@/server/db/schema";
import { ALL_ON, ALL_OFF, CONSENT_VERSION } from "@/lib/analytics/consent";
import {
  captureAcquisition,
  getAcquisition,
} from "@/lib/analytics/acquisition.client";

const connection = process.env.ATTRIBUTION_TEST_DATABASE_URL!;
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
    headers: new Headers(),
    analyticsConsent: null,
    session: { user: guest, session: { id: "fictional-session" } },
  };
  // Landing -> consent -> direct return -> checkout uses the same allowlisted touch.
  consent(false);
  captureAcquisition(href, "");
  assert.equal(getAcquisition(), null);
  consent(true);
  captureAcquisition(href, "");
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
      acquisition: touch,
      acquisitionConsentVersion: CONSENT_VERSION,
    },
    { context: context as unknown as DomainContext },
  );
  assert.equal(custom.user_id, guest.id);
  const [checkout] = await db.select().from(schema.billingCheckoutTable);
  assert.equal(checkout?.id, custom.checkout_attempt_id);
  assert.deepEqual(checkout?.acquisition, touch);

  // Account conversion before webhook: frozen checkout moves, provider metadata does not.
  await transferAnonymousUserData(guest.id, member.id);
  const responses = await Promise.all([
    deliver(order("test-order")),
    deliver(order("test-order")),
  ]);
  for (const response of responses)
    assert.equal(response.status, 200, await response.text());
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

  const memberContext = {
    ...context,
    session: { user: member, session: { id: "member-session" } },
  };
  consent(false);
  assert.equal(getAcquisition(), null);
  await call(billingRouter.clearAcquisition, undefined, {
    context: memberContext as unknown as DomainContext,
  });
  assert.equal(
    (await db.query.billingCheckoutTable.findFirst())?.acquisition,
    null,
  );
  await call(
    billingRouter.createCheckout,
    { tier: "PLUS", billingPeriod: "monthly", acquisition: touch },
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
  await db.delete(schema.userTable).where(eq(schema.userTable.id, member.id));
  assert.equal((await db.select().from(schema.billingCheckoutTable)).length, 0);
  for (const row of await db.select().from(schema.billingPaymentTable)) {
    assert.equal(row.userId, null);
    assert.equal(row.checkoutAttemptId, null);
  }
  console.log(
    "Attribution PostgreSQL regression passed: consent, delayed return, checkout, guest transfer, concurrent signed webhooks, actual money, refunds and deletion.",
  );
} finally {
  await sql.end();
}
