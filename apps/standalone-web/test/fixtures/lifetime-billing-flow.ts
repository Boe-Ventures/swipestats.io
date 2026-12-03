// Isolate provider/database module mocks from the rest of the retained suite.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { mock } from "bun:test";
import { call } from "@orpc/server";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import type { TransactionClient } from "@/server/db";
import { billingAccountAliasTable } from "@/server/db/schema";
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
  subscriptionProviderId: null as string | null,
  subscriptionCurrentPeriodEnd: null as Date | null,
};
let missingAccount = false;
let updates = 0;
const aliases = new Map<string, string>();
const dialect = new PgDialect();
const idIn = (where: SQL) => dialect.sqlToQuery(where).params[0] as string;
const fakeDb = {
  execute: async () => undefined,
  query: {
    userTable: { findFirst: async () => (missingAccount ? undefined : user) },
    billingAccountAliasTable: {
      findFirst: async ({ where }: { where: SQL }) => {
        const userId = aliases.get(idIn(where));
        return userId ? { userId } : undefined;
      },
    },
  },
  select: () => ({
    from: () => ({
      where: (where: SQL) => ({
        for: () => ({
          limit: async () =>
            missingAccount || idIn(where) !== user.id ? [] : [{ ...user }],
        }),
      }),
    }),
  }),
  insert: () => ({
    values: async (value: { previousUserId: string; userId: string }) => {
      aliases.set(value.previousUserId, value.userId);
    },
  }),
  update: (table: unknown) => ({
    set: (values: Partial<typeof user> & { userId?: string }) => ({
      where: (where: SQL) => {
        if (table === billingAccountAliasTable) {
          for (const [originalId, currentId] of aliases) {
            if (currentId === idIn(where))
              aliases.set(originalId, values.userId!);
          }
          return Promise.resolve([]);
        }
        return {
          returning: async () => {
            if (missingAccount || idIn(where) !== user.id) return [];
            user = { ...user, ...values };
            updates += 1;
            return [{ id: user.id }];
          },
        };
      },
    }),
  }),
};
await mock.module("@/server/db", () => ({
  db: fakeDb,
  withTransaction: async (callback: (tx: unknown) => unknown) =>
    callback(fakeDb),
}));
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

// Guests may buy immediately; account creation is never a checkout prerequisite.
user.isAnonymous = true;
await call(billingRouter.createCheckout, input, { context });
assert.equal(checkoutCalls.at(-1)?.[2]?.checkoutData?.email, undefined);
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
  eventName = "order_created",
) {
  const body = JSON.stringify({
    meta: {
      event_name: eventName,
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
        "X-Event-Name": eventName,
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
const { getGuestBillingTransfer, recordGuestBillingTransferInTx } =
  await import("@/server/services/billing-account.service");
const tx = fakeDb as unknown as TransactionClient;
const free = {
  ...user,
  id: "fixture-registered",
  isAnonymous: false,
  swipestatsTier: "FREE" as const,
  isLifetime: false,
  subscriptionProviderId: null,
  subscriptionCurrentPeriodEnd: null,
};
const paidGuest = {
  ...user,
  isAnonymous: true,
  swipestatsTier: "PLUS" as const,
};
const fields = getGuestBillingTransfer(paidGuest, free);
await recordGuestBillingTransferInTx(tx, user.id, free.id);
user = { ...free, ...fields };
assert.equal((await deliver()).status, 200); // Callback to the old guest ID resolves to its authenticated owner.
assert.equal(user.isLifetime, true);
assert.equal(user.swipestatsTier, "PLUS");
assert.throws(
  () =>
    getGuestBillingTransfer(paidGuest, {
      ...free,
      swipestatsTier: "ELITE",
      isLifetime: true,
    }),
  /Both accounts have billing history/,
);
assert.deepEqual(
  getGuestBillingTransfer(
    { ...free, isAnonymous: true },
    { ...free, swipestatsTier: "ELITE", isLifetime: true },
  ),
  {},
);
assert.throws(
  () => getGuestBillingTransfer({ ...paidGuest, isAnonymous: false }, free),
  /authenticated guest/,
);

// Conversion may precede fulfillment: the alias is saved even with no paid flag yet.
user = { ...free };
assert.equal((await deliver()).status, 200);
assert.equal(user.swipestatsTier, "PLUS");
assert.equal(user.isLifetime, true);
assert.equal(
  (
    await deliver(
      { status: "refunded", refunded: true },
      true,
      "order_refunded",
    )
  ).status,
  409,
);
assert.equal(user.swipestatsTier, "PLUS");
assert.equal(user.isLifetime, true);
console.log(
  "PASS guest checkout, signed fulfillment, confirmed status, and callbacks on both sides of authenticated account conversion",
);
