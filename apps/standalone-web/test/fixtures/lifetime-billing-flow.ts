// Isolate provider/database module mocks from the rest of the retained suite.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { mock } from "bun:test";
import { call } from "@orpc/server";
import type { DomainContext } from "@/server/domains/context";

process.env.SKIP_ENV_VALIDATION = "1";
process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/test";
process.env.LEMON_SQUEEZY_API_KEY = "fixture-key";
process.env.LEMON_SQUEEZY_WEBHOOK_SECRET = "fixture-signing-secret";
process.env.VERCEL_ENV = "preview";

let user = {
  id: "fixture-member",
  email: "fixture@example.com",
  emailVerified: true,
  isAnonymous: false,
  swipestatsTier: "FREE",
  isLifetime: false,
  subscriptionCurrentPeriodEnd: null,
};
let missingAccount = false;
let updates = 0;
const fakeDb = {
  query: {
    userTable: { findFirst: async () => (missingAccount ? undefined : user) },
  },
  update: () => ({
    set: (values: Partial<typeof user>) => ({
      where: () => ({
        returning: async () => {
          if (missingAccount) return [];
          user = { ...user, ...values };
          updates += 1;
          return [{ id: user.id }];
        },
      }),
    }),
  }),
};
await mock.module("@/server/db", () => ({ db: fakeDb }));
await mock.module("@/server/services/analytics.service", () => ({
  trackServerEvent: () => undefined,
}));
await mock.module("@/server/services/datasetExport.service", () => ({
  ensureDatasetExportForLicense: () => {
    throw Error("Unexpected dataset fulfillment");
  },
  generateDatasetForExport: () => {
    throw Error("Unexpected dataset generation");
  },
}));
const sdk = await import("@lemonsqueezy/lemonsqueezy.js");
const checkoutCalls: Parameters<typeof sdk.createCheckout>[] = [];
await mock.module("@lemonsqueezy/lemonsqueezy.js", () => ({
  ...sdk,
  createCheckout: (...args: Parameters<typeof sdk.createCheckout>) => {
    checkoutCalls.push(args);
    return Promise.resolve({
      data: { data: { attributes: { url: "https://example.test/checkout" } } },
      error: null,
    });
  },
}));
// All other network calls fail closed. No production/shared service is a fixture.
globalThis.fetch = Object.assign(
  () => {
    throw Error("Unexpected network access");
  },
  { preconnect: () => undefined },
) as typeof fetch;
const { billingRouter } = await import("@/server/domains/billing/router");
const { POST } = await import("@/app/api/webhooks/lemon-squeezy/route");
const context = {
  db: fakeDb,
  session: {
    user: {
      id: user.id,
      email: "stale@anonymous.swipestats.io",
      isAnonymous: true,
    },
    session: { id: "fixture-session" },
  },
  headers: new Headers(),
  analyticsConsent: null,
} as unknown as DomainContext;
const input = { tier: "PLUS" as const, billingPeriod: "lifetime" as const };

// No checkout may bind a purchase to a disposable guest ID.
user.isAnonymous = true;
await assert.rejects(call(billingRouter.createCheckout, input, { context }), {
  code: "FORBIDDEN",
});
assert.equal(checkoutCalls.length, 0);
user.isAnonymous = false;
await call(billingRouter.createCheckout, input, { context });
const checkout = checkoutCalls.at(-1)?.[2];
assert.equal(checkout?.checkoutData?.email, "fixture@example.com");
assert.equal(checkout?.checkoutData?.custom?.user_id, user.id);
assert.ok(
  checkout?.productOptions?.redirectUrl?.endsWith(
    "/app/dashboard?upgraded=true",
  ),
);
user.email = "registered@anonymous.swipestats.io";
await call(billingRouter.createCheckout, input, { context });
assert.equal(checkoutCalls.at(-1)?.[2]?.checkoutData?.email, undefined);

const attributes = {
  store_id: 97795,
  test_mode: true,
  status: "paid",
  refunded: false,
  refunded_amount: 0,
  first_order_item: { variant_id: 433959 },
};
async function deliver(
  changes: Record<string, unknown> = {},
  signatureValid = true,
) {
  const body = JSON.stringify({
    meta: {
      event_name: "order_created",
      test_mode: true,
      custom_data: checkout?.checkoutData?.custom,
    },
    data: { id: "fixture-order", attributes: { ...attributes, ...changes } },
  });
  const signature = crypto
    .createHmac("sha256", process.env.LEMON_SQUEEZY_WEBHOOK_SECRET!)
    .update(body)
    .digest("hex");
  return POST(
    new Request("http://localhost/api/webhooks/lemon-squeezy", {
      method: "POST",
      headers: {
        "X-Signature": signatureValid ? signature : "0".repeat(64),
        "X-Event-Name": "order_created",
      },
      body,
    }),
  );
}
assert.equal((await deliver({}, false)).status, 401);
for (const changes of [
  { status: "pending" },
  { status: "failed" },
  { status: "refunded", refunded: true },
  { refunded_amount: 100 },
]) {
  const result = (await (await deliver(changes)).json()) as { reason?: string };
  assert.equal(result.reason, "order_not_paid");
}
for (const changes of [{ store_id: 123 }, { test_mode: false }])
  assert.equal((await deliver(changes)).status, 400);
assert.equal(updates, 0);
missingAccount = true;
assert.equal((await deliver()).status, 409);
assert.equal(updates, 0);
missingAccount = false;
assert.equal((await deliver()).status, 200);
assert.equal((await deliver()).status, 200);
const status = await call(billingRouter.getStatus, undefined, { context });
assert.equal(status.tier, "PLUS");
assert.equal(status.isLifetime, true);
assert.equal(status.hasActiveSubscription, true);
assert.equal(status.currentPeriodEnd, null);
const before = checkoutCalls.length;
await assert.rejects(call(billingRouter.createCheckout, input, { context }), {
  code: "CONFLICT",
});
assert.equal(checkoutCalls.length, before);
console.log(
  "PASS checkout identity -> signed webhook -> confirmed billing status; rejected unpaid/refunded/wrong-environment/missing-account cases; repeated delivery and duplicate checkout guards",
);
