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

const mode = process.argv[2];
const missingSecret = mode === "missing-secret";
/** Off Vercel without keys, so env falls back to Cloudflare's test secret. */
const testKey = mode === "test-key-local" || mode === "test-key-public";
if (testKey) {
  delete process.env.VERCEL;
  delete process.env.VERCEL_ENV;
} else {
  process.env.VERCEL = "1";
  process.env.VERCEL_ENV = missingSecret ? "production" : "preview";
}
process.env.NEXT_PUBLIC_BASE_URL =
  mode === "test-key-local"
    ? "http://localhost:3000"
    : mode === "test-key-public"
      ? "https://www.swipestats.io"
      : "https://www.example.org";
process.env.BETTER_AUTH_SECRET = "fictional-form-guard-secret";
process.env.RESEND_API_KEY = "re_fictional";
if (missingSecret || testKey) delete process.env.TURNSTILE_SECRET_KEY;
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
/** Tokens for which Cloudflare is having trouble. */
const outages = new Map<string, (init?: RequestInit) => Promise<Response>>();
let testAnswer: object = { result_with_testing_key: true };
let checks = 0;
let resendCalls = 0;
const fakeFetch = async (
  input: string | URL | Request,
  init?: RequestInit,
): Promise<Response> => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname === "challenges.cloudflare.com") {
    checks++;
    assert(init?.body instanceof URLSearchParams);
    const outage = outages.get(init.body.get("response") ?? "");
    if (outage) return outage(init);
    // What Cloudflare really answers to its always-passes test secret.
    if (testKey) {
      assert.match(init.body.get("secret") ?? "", /^1x0+AA$/);
      return Response.json({
        success: true,
        "error-codes": [],
        hostname: "example.com",
        metadata: testAnswer,
      });
    }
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
const realFetch = globalThis.fetch;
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
  extra: Record<string, string> = {},
): DomainContext =>
  // The test database speaks the same Drizzle API as Neon.
  ({
    db,
    headers: new Headers({
      "x-real-ip": ip,
      // What a visitor can send themselves; it must not matter.
      "x-forwarded-for": `${tokens}.9.9.9`,
      "x-client-ip": `${tokens}.9.9.9`,
      ...extra,
    }),
    session: user
      ? { user: { id: "user", ...user }, session: { id: "session" } }
      : null,
  }) as unknown as DomainContext;
const inquiry = (
  ip: string,
  turnstileToken: string,
  extra?: Record<string, string>,
) =>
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
    { context: context(ip, undefined, extra) },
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

// A test key lets every bot through, so it only counts for local work.
if (testKey) {
  const from = async (headers: Record<string, string>) => {
    // Off Vercel everyone is one visitor, so start each case at zero.
    await deleteExpiredFormLimits(new Date("2026-12-31T00:00:00Z"));
    return code(inquiry("192.0.2.1", "any-token", headers));
  };
  const local = {
    host: "localhost:3000",
    "x-forwarded-host": "localhost:3000",
  };
  if (mode === "test-key-public") {
    // A public server off Vercel: a visitor can write any host they like.
    assert.equal(await from(local), "SERVICE_UNAVAILABLE");
    assert.equal(checks, 0);
    assert.equal(await inquiries(), 0);
    process.exit(0);
  }
  assert.equal(await from({ host: "localhost" }), "OK");
  assert.equal(await from(local), "OK");
  // The address `dev:local` gives a checkout.
  assert.equal(
    await from({ host: "abc123.swipestats-draupnir.localhost:1355" }),
    "OK",
  );
  const [stored, asked] = [await inquiries(), checks];
  const elsewhere: Record<string, string>[] = [
    {},
    { host: "swipestats-git-branch-team.vercel.app" },
    { host: "swipestats.io" },
    { host: "www.swipestats.io" },
    { host: "localhost.swipestats.io" },
    { host: "localhost.evil.example" },
    { host: "evil-localhost" },
    { host: "www.swipestats.io", "x-forwarded-host": "localhost" },
    { host: "localhost", "x-forwarded-host": "www.swipestats.io" },
    { host: "localhost", "x-forwarded-host": "localhost, www.swipestats.io" },
    { ...local, "x-vercel-id": "fra1::fictional" },
  ];
  for (const headers of elsewhere)
    assert.equal(
      await from(headers),
      "SERVICE_UNAVAILABLE",
      JSON.stringify(headers),
    );
  // On Vercel no host helps, forged or not.
  for (const name of ["VERCEL", "VERCEL_ENV"]) {
    process.env[name] = name === "VERCEL" ? "1" : "preview";
    for (const headers of [local, ...elsewhere])
      assert.equal(
        await from(headers),
        "SERVICE_UNAVAILABLE",
        `${name} ${JSON.stringify(headers)}`,
      );
    delete process.env[name];
  }
  assert.equal(checks, asked);
  // An answer that does not say it came from a test key does not count.
  for (testAnswer of [{}, { result_with_testing_key: false }])
    assert.equal(await from(local), "SERVICE_UNAVAILABLE");
  assert.equal(await inquiries(), stored);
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

// No usable answer from Cloudflare within five seconds: the form closes.
const silent = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  fetch: (request) =>
    new URL(request.url).pathname === "/half"
      ? new Response(
          new ReadableStream({
            start: (stream) => stream.enqueue('{"success":true,'),
          }),
        )
      : new Promise<Response>(() => undefined),
});
const answer = (body: string, status = 200) =>
  Promise.resolve(new Response(body, { status }));
const troubles: [string, (init?: RequestInit) => Promise<Response>][] = [
  ["no connection", () => Promise.reject(new Error("Turnstile is down"))],
  ["never answers", (init) => realFetch(new URL("/", silent.url), init)],
  ["stops halfway", (init) => realFetch(new URL("/half", silent.url), init)],
  ["error page", () => answer("<html>502 Bad gateway</html>", 502)],
  ["error status", () => answer('{"success":true}', 500)],
  ["unreadable JSON", () => answer('{"success":')],
  ["no verdict", () => answer("{}")],
  [
    "internal error",
    () => answer('{"success":false,"error-codes":["internal-error"]}'),
  ],
];
await Promise.all(
  troubles.map(async ([name, trouble], index) => {
    const turnstileToken = token("inquiry");
    outages.set(turnstileToken, trouble);
    const started = performance.now();
    await assert.rejects(
      inquiry(`192.0.2.${100 + index}`, turnstileToken),
      { code: "SERVICE_UNAVAILABLE", message: /isn't working right now/ },
      name,
    );
    const seconds = (performance.now() - started) / 1000;
    const waits = name === "never answers" || name === "stops halfway";
    assert(
      waits ? seconds > 4.5 && seconds < 6.5 : seconds < 4,
      `${name} took ${seconds} s`,
    );
  }),
);
await silent.stop(true);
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
