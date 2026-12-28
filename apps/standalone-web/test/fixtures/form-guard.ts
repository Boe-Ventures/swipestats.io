// Run in its own process: it replaces fetch and needs production-like settings.
import "../setup";
import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { mock, setSystemTime } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { call, ORPCError } from "@orpc/server";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "@/server/db/schema";
import type { DomainContext } from "@/server/domains/context";

const missingSecret = process.argv[2] === "missing-secret";
process.env.VERCEL = "1";
process.env.VERCEL_ENV = missingSecret ? "production" : "preview";
process.env.NEXT_PUBLIC_BASE_URL = "https://www.example.org";
process.env.BETTER_AUTH_SECRET = "fictional-form-guard-secret";
process.env.RESEND_API_KEY = "re_fictional";
if (missingSecret) delete process.env.TURNSTILE_SECRET_KEY;
else process.env.TURNSTILE_SECRET_KEY = "0x4AAAAAAAfictional";

// Limits count per clock window, so a real clock could split a case in two.
setSystemTime(new Date("2026-12-28T12:01:00Z"));

const pg = await PGlite.create();
for (const file of (await readdir("drizzle")).sort())
  if (file.endsWith(".sql"))
    await pg.exec(await Bun.file("drizzle/" + file).text());
const db = drizzle(pg, { schema, casing: "snake_case" });
await mock.module("server-only", () => ({}));
await mock.module("@/server/db", () => ({
  db,
  withTransaction: db.transaction.bind(db),
}));

/** Stands in for Cloudflare: a token is "<site>|<form>|<anything unique>". */
const used = new Set<string>();
let turnstileDown = false;
let checks = 0;
let resendCalls = 0;
const fakeFetch = async (
  input: string | URL | Request,
  init?: RequestInit,
): Promise<Response> => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname === "challenges.cloudflare.com") {
    checks++;
    if (turnstileDown) throw new Error("Turnstile is down");
    assert(init?.body instanceof URLSearchParams);
    assert.equal(init.body.get("secret"), "0x4AAAAAAAfictional");
    const token = init.body.get("response") ?? "";
    const [hostname, action, id] = token.split("|");
    if (!id)
      return Response.json({
        success: false,
        "error-codes": ["invalid-input-response"],
      });
    if (used.has(token))
      return Response.json({
        success: false,
        "error-codes": ["timeout-or-duplicate"],
      });
    used.add(token);
    return Response.json({ success: true, hostname, action });
  }
  assert.equal(
    url.hostname,
    "api.resend.com",
    `unexpected call to ${url.href}`,
  );
  resendCalls++;
  return Response.json({ id: "fictional", data: [] });
};
globalThis.fetch = Object.assign(fakeFetch, { preconnect: () => undefined });

const { inquiryRouter } = await import("@/server/domains/inquiry/router");
const { catalogRouter } = await import("@/server/domains/catalog/router");
const { newsletterRouter } = await import("@/server/domains/newsletter/router");
const { deleteExpiredFormLimits } =
  await import("@/server/services/form-guard.service");

let tokens = 0;
const token = (action: string, site = "www.example.org") =>
  `${site}|${action}|${++tokens}`;
const context = (
  ip: string,
  user?: { email: string; emailVerified: boolean },
): DomainContext =>
  // The test database speaks the same Drizzle API as Neon.
  ({
    db,
    headers: new Headers({
      "x-real-ip": ip,
      // What a visitor can send themselves; it must not matter.
      "x-forwarded-for": `${tokens}.9.9.9`,
      "x-client-ip": `${tokens}.9.9.9`,
    }),
    session: user
      ? { user: { id: "user", ...user }, session: { id: "session" } }
      : null,
  }) as unknown as DomainContext;
const inquiry = (ip: string, turnstileToken: string) =>
  call(
    inquiryRouter.submit,
    {
      turnstileToken,
      kind: "GENERAL",
      name: "Fictional Person",
      email: "person@example.com",
      message: "A fictional message.",
      sourcePath: "/contact",
    },
    { context: context(ip) },
  );
const inquiries = async () =>
  (await db.select().from(schema.inquiryTable)).length;
const code = async (attempt: Promise<unknown>) => {
  try {
    await attempt;
    return "OK";
  } catch (error) {
    if (error instanceof ORPCError) return String(error.code);
    throw error;
  }
};

if (missingSecret) {
  assert.equal(
    await code(inquiry("192.0.2.1", token("inquiry"))),
    "SERVICE_UNAVAILABLE",
  );
  assert.equal(await inquiries(), 0);
  process.exit(0);
}

// No token: every public form refuses, before anything is checked or stored.
const email = "person@example.com";
const noToken = { context: context("192.0.2.1") };
const text = "A fictional text that is long enough.";
/* oxlint-disable typescript/no-explicit-any, typescript/no-unsafe-argument -- a direct call can leave out what the types require */
const direct: [string, Promise<unknown>][] = [
  [
    "subscribe",
    call(
      newsletterRouter.subscribe,
      { email, source: "general_newsletter_cta" } as any,
      noToken,
    ),
  ],
  [
    "requestPreferenceLink",
    call(newsletterRouter.requestPreferenceLink, { email } as any, noToken),
  ],
  [
    "submit",
    call(
      inquiryRouter.submit,
      {
        kind: "GENERAL",
        name: "Fictional",
        email,
        message: text,
        sourcePath: "/",
      } as any,
      noToken,
    ),
  ],
  [
    "requestPlatform",
    call(
      inquiryRouter.requestPlatform,
      { platform: "Bumble", sourcePath: "/" } as any,
      noToken,
    ),
  ],
  [
    "requestHelp",
    call(
      catalogRouter.requestHelp,
      { category: "dating_coach", email, brief: text } as any,
      noToken,
    ),
  ],
  [
    "submitListing",
    call(
      catalogRouter.submitListing,
      {
        category: "dating_coach",
        name: "Fictional",
        email,
        description: text,
      } as any,
      noToken,
    ),
  ],
  [
    "claim",
    call(
      catalogRouter.claim,
      { entryId: "none", email, relationship: "Owner" } as any,
      noToken,
    ),
  ],
];
/* oxlint-enable typescript/no-explicit-any, typescript/no-unsafe-argument */
for (const [name, attempt] of direct)
  assert.equal(await code(attempt), "BAD_REQUEST", name);
assert.equal(checks, 0);

// Wrong, reused, from another site, for another form, Cloudflare unreachable.
const ip = "192.0.2.2";
const good = token("inquiry");
assert.equal(await code(inquiry(ip, "made-up")), "FORBIDDEN");
assert.equal(await code(inquiry(ip, good)), "OK");
assert.equal(await code(inquiry(ip, good)), "FORBIDDEN");
assert.equal(
  await code(inquiry(ip, token("inquiry", "evil.example"))),
  "FORBIDDEN",
);
assert.equal(await code(inquiry(ip, token("newsletter"))), "FORBIDDEN");
turnstileDown = true;
assert.equal(await code(inquiry(ip, token("inquiry"))), "SERVICE_UNAVAILABLE");
turnstileDown = false;
assert.equal(await code(inquiry(ip, token("inquiry", "example.org"))), "OK");
assert.equal(await inquiries(), 2);

// Too many tries from one visitor, also all at once. Others are not affected.
const burst = await Promise.all(
  Array.from({ length: 25 }, () =>
    code(inquiry("192.0.2.3", token("inquiry"))),
  ),
);
assert.equal(burst.filter((result) => result === "OK").length, 10);
assert.equal(
  burst.filter((result) => result === "TOO_MANY_REQUESTS").length,
  15,
);
assert.equal(await code(inquiry("192.0.2.4", token("inquiry"))), "OK");
// A new address inside one IPv6 network is still the same visitor.
for (let index = 1; index <= 10; index++)
  await inquiry(`2001:db8::${index}`, token("inquiry"));
assert.equal(
  await code(inquiry("2001:db8:0:0:ffff::1", token("inquiry"))),
  "TOO_MANY_REQUESTS",
);
assert.equal(await code(inquiry("2001:db8:0:1::1", token("inquiry"))), "OK");

// One address cannot be signed up again and again from many places.
const subscribe = (index: number, address: string) =>
  code(
    call(
      newsletterRouter.subscribe,
      {
        turnstileToken: token("newsletter"),
        email: address,
        source: "general_newsletter_cta",
      },
      { context: context(`198.51.100.${index}`) },
    ),
  );
for (let index = 1; index <= 5; index++)
  assert.equal(await subscribe(index, "target@example.com"), "OK");
const before = resendCalls;
assert.equal(await subscribe(6, "Target@example.com"), "TOO_MANY_REQUESTS");
assert.equal(resendCalls, before);
assert.equal(await subscribe(6, "other@example.com"), "OK");

// An account with an unproven address is no way around the form.
const settings = (emailVerified: boolean) =>
  code(
    call(
      newsletterRouter.updateMyTopics,
      { topics: ["newsletter-general"] },
      {
        context: context("203.0.113.1", {
          email: "someone@example.com",
          emailVerified,
        }),
      },
    ),
  );
const calls = resendCalls;
assert.equal(await settings(false), "FORBIDDEN");
assert.equal(resendCalls, calls);
assert.equal(await settings(true), "OK");
assert(resendCalls > calls);

// Counters hold no IP or email address, and expired ones are deleted.
const counters = await db.select().from(schema.verificationTable);
assert(counters.length > 0);
for (const row of counters) {
  assert.match(row.id, /^form-limit:[0-9a-f]{64}$/);
  assert.match(row.value, /^\d+$/);
  assert.equal(row.identifier, "form-limit");
}
await deleteExpiredFormLimits(new Date("2026-12-29T12:02:00Z"));
assert.equal((await db.select().from(schema.verificationTable)).length, 0);
process.exit(0);
