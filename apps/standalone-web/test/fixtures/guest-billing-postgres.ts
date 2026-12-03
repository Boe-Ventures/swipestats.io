// Opt-in integration: requires a disposable loopback database, never shared Neon.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { mock } from "bun:test";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { eq } from "drizzle-orm";
import { call } from "@orpc/server";
import type { DomainContext } from "@/server/domains/context";
import * as schema from "@/server/db/schema";

const url = process.env.BILLING_TEST_DATABASE_URL;
assert.ok(url, "Set BILLING_TEST_DATABASE_URL to a disposable local database");
const parsed = new URL(url);
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname));
assert.equal(parsed.pathname, "/swipestats_billing_test");
process.env.SKIP_ENV_VALIDATION = "1";
process.env.DATABASE_URL = url;
process.env.LEMON_SQUEEZY_API_KEY = "fixture-key";
process.env.LEMON_SQUEEZY_WEBHOOK_SECRET = "fixture-secret";
process.env.VERCEL_ENV = "preview";
const sql = postgres(url, { max: 5 });
const db = drizzle(sql, { schema, casing: "snake_case" });
await migrate(db, { migrationsFolder: "./drizzle" });
await mock.module("@/server/db", () => ({
  db,
  withTransaction: db.transaction.bind(db),
}));
await mock.module("@/server/services/analytics.service", () => ({
  trackServerEvent: () => undefined,
}));
await mock.module("@/server/services/swipe-rank/public-cache", () => ({
  invalidatePublicSwipeRankCache: () => undefined,
}));
await mock.module("@/server/services/datasetExport.service", () => ({
  ensureDatasetExportForLicense: () => {
    throw Error("Unexpected dataset request");
  },
  generateDatasetForExport: () => {
    throw Error("Unexpected dataset request");
  },
}));
const sdk = await import("@lemonsqueezy/lemonsqueezy.js");
let checkoutUser: string | undefined;
await mock.module("@lemonsqueezy/lemonsqueezy.js", () => ({
  ...sdk,
  createCheckout: (...args: Parameters<typeof sdk.createCheckout>) => {
    checkoutUser = args[2]?.checkoutData?.custom?.user_id as string;
    return Promise.resolve({
      data: { data: { attributes: { url: "https://example.test/checkout" } } },
      error: null,
    });
  },
}));
globalThis.fetch = Object.assign(
  () => {
    throw Error("Unexpected external request");
  },
  { preconnect: () => undefined },
) as typeof fetch;
const { POST } = await import("@/app/api/webhooks/lemon-squeezy/route");
const { billingRouter } = await import("@/server/domains/billing/router");
const { transferAnonymousUserData } =
  await import("@/server/services/anonymous.service");
const user = async (id: string) =>
  db.query.userTable.findFirst({ where: eq(schema.userTable.id, id) });
const alias = async (id: string) =>
  db.query.billingAccountAliasTable.findFirst({
    where: eq(schema.billingAccountAliasTable.previousUserId, id),
  });
async function pair(label: string, sourcePaid = false, targetPaid = false) {
  const source = `fixture-${label}-guest`,
    target = `fixture-${label}-member`;
  await db.insert(schema.userTable).values([
    {
      id: source,
      isAnonymous: true,
      swipestatsTier: sourcePaid ? "PLUS" : "FREE",
      isLifetime: sourcePaid,
    },
    {
      id: target,
      isAnonymous: false,
      swipestatsTier: targetPaid ? "ELITE" : "FREE",
      isLifetime: targetPaid,
    },
  ]);
  return { source, target };
}
async function deliver(
  id: string,
  event = "order_created",
  extra: Record<string, unknown> = {},
  resourceId?: string,
) {
  const body = JSON.stringify({
    meta: { event_name: event, test_mode: true, custom_data: { user_id: id } },
    data: {
      id: resourceId ?? `order-${id}`,
      attributes: {
        store_id: 97795,
        test_mode: true,
        status: "paid",
        refunded: false,
        refunded_amount: 0,
        first_order_item: { variant_id: 433959 },
        ...extra,
      },
    },
  });
  const signature = crypto
    .createHmac("sha256", "fixture-secret")
    .update(body)
    .digest("hex");
  const response = await POST(
    new Request("http://localhost/api/webhooks/lemon-squeezy", {
      method: "POST",
      headers: { "X-Signature": signature, "X-Event-Name": event },
      body,
    }),
  );
  return response.status;
}
try {
  const early = await pair("early");
  // Fictional profile: its stable Tinder ID follows authenticated ownership;
  // the ID itself is never used to claim another account's purchase.
  await db.insert(schema.tinderProfileTable).values({
    tinderId: "fixture-tinder-profile",
    userId: early.source,
    birthDate: new Date("1990-01-01"),
    ageAtUpload: 30,
    ageAtLastUsage: 30,
    createDate: new Date("2020-01-01"),
    gender: "UNKNOWN",
    genderStr: "unknown",
    instagramConnected: false,
    spotifyConnected: false,
    interestedIn: "UNKNOWN",
    interestedInStr: "unknown",
    genderFilter: "UNKNOWN",
    genderFilterStr: "unknown",
    swipestatsVersion: "SWIPESTATS_3",
    firstDayOnApp: new Date("2020-01-01"),
    lastDayOnApp: new Date("2020-01-02"),
    daysInProfilePeriod: 2,
  });
  const context = {
    db,
    session: {
      user: await user(early.source),
      session: { id: "fixture-session" },
    },
    headers: new Headers(),
    analyticsConsent: null,
  } as unknown as DomainContext;
  await call(
    billingRouter.createCheckout,
    { tier: "PLUS", billingPeriod: "lifetime" },
    { context },
  );
  assert.equal(checkoutUser, early.source);
  assert.equal(await deliver(early.source), 200);
  await transferAnonymousUserData(early.source, early.target);
  assert.equal((await user(early.target))?.isLifetime, true);
  assert.equal(await user(early.source), undefined);
  assert.equal((await alias(early.source))?.userId, early.target);
  assert.equal(
    (await db.query.tinderProfileTable.findFirst({
      where: eq(schema.tinderProfileTable.tinderId, "fixture-tinder-profile"),
    }))?.userId,
    early.target,
  );
  assert.equal(await deliver(early.source), 200);
  assert.equal(
    await deliver(early.source, "subscription_updated", {
      variant_id: 624661,
      renews_at: new Date(Date.now() + 86400000).toISOString(),
    }),
    200,
  );
  assert.equal((await user(early.target))?.isLifetime, true);
  assert.equal(
    await deliver(early.source, "order_refunded", {
      status: "refunded",
      refunded: true,
      refunded_amount: 4900,
      total: 4900,
    }),
    409,
  );
  assert.equal((await user(early.target))?.swipestatsTier, "PLUS");

  const late = await pair("late");
  await transferAnonymousUserData(late.source, late.target);
  assert.equal(await deliver(late.source), 200);
  assert.equal((await user(late.target))?.isLifetime, true);
  for (let i = 0; i < 6; i++) {
    const concurrent = await pair(`concurrent-${i}`);
    const [status] = await Promise.all([
      deliver(concurrent.source),
      transferAnonymousUserData(concurrent.source, concurrent.target),
    ]);
    assert.equal(status, 200);
    assert.equal((await user(concurrent.target))?.isLifetime, true);
    assert.equal(await user(concurrent.source), undefined);
  }

  const recurring = await pair("recurring");
  const end = new Date(Date.now() + 86400000);
  await db
    .update(schema.userTable)
    .set({
      swipestatsTier: "PLUS",
      subscriptionProviderId: "fixture-subscription",
      subscriptionCurrentPeriodEnd: end,
    })
    .where(eq(schema.userTable.id, recurring.source));
  await transferAnonymousUserData(recurring.source, recurring.target);
  assert.equal(
    (await user(recurring.target))?.subscriptionProviderId,
    "fixture-subscription",
  );
  assert.equal(
    (await user(recurring.target))?.subscriptionCurrentPeriodEnd?.getTime(),
    end.getTime(),
  );
  assert.equal(
    await deliver(
      recurring.source,
      "subscription_expired",
      {
        variant_id: 624661,
      },
      "fixture-subscription",
    ),
    200,
  );
  assert.equal((await user(recurring.target))?.swipestatsTier, "FREE");

  const conflict = await pair("conflict", true, true);
  await assert.rejects(
    transferAnonymousUserData(conflict.source, conflict.target),
    /Both accounts have billing history/,
  );
  assert.equal((await user(conflict.source))?.isLifetime, true);
  assert.equal((await user(conflict.target))?.swipestatsTier, "ELITE");
  assert.equal(await alias(conflict.source), undefined);
  const preserve = await pair("preserve", false, true);
  await transferAnonymousUserData(preserve.source, preserve.target);
  assert.equal((await user(preserve.target))?.swipestatsTier, "ELITE");
  assert.equal(await deliver(preserve.source), 200);
  assert.equal((await user(preserve.target))?.swipestatsTier, "ELITE");
  assert.equal(
    await deliver(preserve.source, "order_refunded", {
      status: "refunded",
      refunded: true,
    }),
    409,
  );
  assert.equal((await user(preserve.target))?.swipestatsTier, "ELITE");
  const independent = await pair("independent-subscription");
  await db
    .update(schema.userTable)
    .set({
      swipestatsTier: "PLUS",
      subscriptionProviderId: "fixture-existing-sub",
      subscriptionCurrentPeriodEnd: end,
    })
    .where(eq(schema.userTable.id, independent.target));
  await transferAnonymousUserData(independent.source, independent.target);
  assert.equal(
    await deliver(
      independent.source,
      "subscription_created",
      { variant_id: 624661, renews_at: end.toISOString() },
      "fixture-new-sub",
    ),
    409,
  );
  assert.equal(
    (await user(independent.target))?.subscriptionProviderId,
    "fixture-existing-sub",
  );
  assert.equal(
    await deliver(
      independent.source,
      "subscription_expired",
      { variant_id: 624661 },
      "fixture-new-sub",
    ),
    200,
  );
  assert.equal((await user(independent.target))?.swipestatsTier, "PLUS");
  await assert.rejects(
    transferAnonymousUserData(preserve.target, late.target),
    /anonymous source/,
  );
  assert.equal(await deliver("fixture-unlinked-identity"), 409);

  const rollback = await pair("rollback", true);
  await sql.unsafe(
    `CREATE FUNCTION fixture_reject_delete() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF OLD.id = 'fixture-rollback-guest' THEN RAISE EXCEPTION 'fixture forced rollback'; END IF; RETURN OLD; END $$`,
  );
  await sql.unsafe(
    `CREATE TRIGGER fixture_reject_delete BEFORE DELETE ON "user" FOR EACH ROW EXECUTE FUNCTION fixture_reject_delete()`,
  );
  await assert.rejects(
    transferAnonymousUserData(rollback.source, rollback.target),
  );
  assert.equal((await user(rollback.source))?.isLifetime, true);
  assert.equal((await user(rollback.target))?.swipestatsTier, "FREE");
  assert.equal(await alias(rollback.source), undefined);
  await sql.unsafe('DROP TRIGGER fixture_reject_delete ON "user"');
  await sql.unsafe("DROP FUNCTION fixture_reject_delete()");
  await db.delete(schema.userTable).where(eq(schema.userTable.id, late.target));
  assert.equal(await alias(late.source), undefined);
  assert.equal(await deliver(late.source), 409);
  console.log(
    "PASS real Postgres: guest checkout; callback before/after conversion; 6 concurrent races; recurring handoff and expiry; ambiguous refunds held; unrelated subscriptions preserved; paid conflict rollback; destination preservation; unlinked identity rejection; forced transaction rollback; alias deletion",
  );
} finally {
  await sql.end();
}
