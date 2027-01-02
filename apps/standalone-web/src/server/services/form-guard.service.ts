import { createHmac } from "node:crypto";
import { ipAddress } from "@vercel/functions";
import { and, eq, lt, sql } from "drizzle-orm";
import { z } from "zod";

import { env } from "@/env";
import { isTurnstileTestKey, type BotCheckAction } from "@/lib/turnstile";
import { db } from "@/server/db";
import { insertedRow } from "@/server/db/returning";
import { verificationTable } from "@/server/db/schema";
import type { DomainContext } from "@/server/domains/context";
import { DomainError } from "@/server/domains/error";

/**
 * Bot check and rate limits for the public forms.
 *
 * Counters live in Better Auth's `verification` table: it already holds
 * short-lived values with an expiry, so this needs no migration. The key is an
 * HMAC, so no IP or email address is stored, and no visitor can guess one.
 */

const SITEVERIFY_URL =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify";
/** Longest wait for Cloudflare, reading the answer included. */
const SITEVERIFY_TIMEOUT_MS = 5000;
const LIMIT_IDENTIFIER = "form-limit";
const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

type Database = Pick<DomainContext["db"], "insert">;
type Limit = { max: number; seconds: number };

/** All forms together. Roomy, because offices and phones share addresses. */
const VISITOR_LIMITS: Limit[] = [
  { max: 10, seconds: 10 * MINUTE },
  { max: 40, seconds: DAY },
];
const EMAIL_LIMITS: Limit[] = [
  { max: 5, seconds: HOUR },
  { max: 10, seconds: DAY },
];

const siteverifySchema = z.object({
  success: z.boolean(),
  hostname: z.string().optional(),
  action: z.string().optional(),
  "error-codes": z.array(z.string()).optional(),
  metadata: z
    .object({ result_with_testing_key: z.boolean().optional() })
    .nullish(),
});

function unavailable(reason: string, cause?: unknown) {
  console.error(`[Form guard] ${reason}`, cause ?? "");
  return new DomainError({
    code: "SERVICE_UNAVAILABLE",
    message: "This form isn't working right now. Please try again later.",
    cause,
  });
}

function refused(reason: string) {
  console.warn(`[Form guard] Refused: ${reason}`);
  return new DomainError({
    code: "FORBIDDEN",
    message: "We couldn't check that you're human. Please try again.",
  });
}

/** One IPv6 customer owns a whole /64, so that is what counts as a visitor. */
export function visitorNetwork(ip: string) {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)?.[1];
  if (mapped) return mapped;
  if (!ip.includes(":")) return ip;
  const [head = "", tail] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const zeros =
    tail === undefined
      ? []
      : Array.from({ length: 8 - left.length - right.length }, () => "0");
  return [...left, ...zeros, ...right]
    .slice(0, 4)
    .map((group) => group.replace(/^0+(?=.)/, ""))
    .join(":");
}

/**
 * Vercel overwrites the header this reads, so a visitor cannot set it. Off
 * Vercel anyone could, so there every caller counts as one visitor.
 */
function visitorIp(headers: Headers) {
  return process.env.VERCEL ? ipAddress({ headers }) : undefined;
}

function counterId(kind: "visitor" | "email", value: string, limit: Limit) {
  const secret = env.BETTER_AUTH_SECRET ?? env.ADMIN_TOKEN;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set");
  const window = Math.floor(Date.now() / (limit.seconds * 1000));
  const hash = createHmac("sha256", secret)
    .update(`form-guard:${kind}:${limit.seconds}:${window}:${value}`)
    .digest("hex");
  return `${LIMIT_IDENTIFIER}:${hash}`;
}

/** Counts this try. One atomic statement, so parallel calls cannot slip by. */
async function countTry(
  db: Database,
  kind: "visitor" | "email",
  value: string,
  limits: Limit[],
) {
  let counts: number[];
  try {
    counts = await Promise.all(
      limits.map(async (limit) => {
        const row = insertedRow(
          await db
            .insert(verificationTable)
            .values({
              id: counterId(kind, value, limit),
              identifier: LIMIT_IDENTIFIER,
              value: "1",
              expiresAt: new Date(Date.now() + limit.seconds * 1000),
            })
            .onConflictDoUpdate({
              target: verificationTable.id,
              set: { value: sql`(${verificationTable.value}::int + 1)::text` },
            })
            .returning({ value: verificationTable.value }),
        );
        return Number(row.value);
      }),
    );
  } catch (error) {
    throw unavailable("Could not count tries", error);
  }
  if (limits.some((limit, index) => (counts[index] ?? 0) > limit.max)) {
    throw new DomainError({
      code: "TOO_MANY_REQUESTS",
      message: "Too many tries. Please wait a while and try again.",
    });
  }
}

const withoutWww = (host: string) => host.toLowerCase().replace(/^www\./, "");

/** localhost, and the names `dev:local` gives each checkout. */
function isTestAddress(host: string) {
  return /^(?:(?:[a-z0-9-]+\.)*swipestats-draupnir\.)?localhost(?::\d+)?$/i.test(
    host.trim(),
  );
}

/**
 * A test key lets every bot through, so it only counts for local work. Never on
 * Vercel, whose Preview addresses are public. A visitor can forge the host
 * headers, so the site's own address must be local as well. Every condition
 * only narrows this: no setting can open it elsewhere.
 */
function testKeyAllowed(headers: Headers) {
  if (process.env.VERCEL || process.env.VERCEL_ENV) return false;
  if (headers.has("x-vercel-id")) return false;
  const forwarded = headers.get("x-forwarded-host");
  return [
    new URL(env.NEXT_PUBLIC_BASE_URL).hostname,
    headers.get("host") ?? "",
    ...(forwarded === null ? [] : forwarded.split(",")),
  ].every(isTestAddress);
}

async function checkToken(input: {
  headers: Headers;
  token: string | undefined;
  action: BotCheckAction;
  ip: string | undefined;
}) {
  const secret = env.TURNSTILE_SECRET_KEY;
  const usesTestKey = !!secret && isTurnstileTestKey(secret);
  if (!secret || (usesTestKey && !testKeyAllowed(input.headers))) {
    throw unavailable("TURNSTILE_SECRET_KEY is missing or a test key");
  }
  if (!input.token) throw refused("no token");

  let result: z.infer<typeof siteverifySchema>;
  try {
    const body = new URLSearchParams({ secret, response: input.token });
    if (input.ip) body.set("remoteip", input.ip);
    const response = await fetch(SITEVERIFY_URL, {
      method: "POST",
      body,
      signal: AbortSignal.timeout(SITEVERIFY_TIMEOUT_MS),
    });
    result = siteverifySchema.parse(await response.json());
    // A secret Cloudflare does not know also answers with an error status.
    if (!response.ok) {
      const codes = result["error-codes"]?.join(", ");
      throw new Error(`Turnstile answered ${response.status} (${codes})`);
    }
  } catch (error) {
    throw unavailable("No usable answer from Turnstile", error);
  }

  const errors = result["error-codes"] ?? [];
  if (errors.some((code) => code.endsWith("-input-secret"))) {
    throw unavailable("Turnstile does not accept TURNSTILE_SECRET_KEY");
  }
  if (errors.includes("internal-error")) {
    throw unavailable("Turnstile has an internal error");
  }
  // Turnstile accepts each token once, so a reused one fails here too.
  if (!result.success) throw refused(errors.join(", ") || "not successful");
  // Test keys answer with a made-up site and no action.
  if (usesTestKey) {
    if (result.metadata?.result_with_testing_key === true) return;
    throw unavailable("A test key got an answer that is not a test answer");
  }
  const site = withoutWww(new URL(env.NEXT_PUBLIC_BASE_URL).hostname);
  if (!result.hostname || withoutWww(result.hostname) !== site) {
    throw refused(`token from another site (${result.hostname})`);
  }
  if (result.action !== input.action) {
    throw refused(`token for another form (${result.action})`);
  }
}

/** Throws unless this is a person who has not sent too many forms. */
export async function guardPublicForm(input: {
  context: Pick<DomainContext, "db" | "headers">;
  action: BotCheckAction;
  token: string | undefined;
}) {
  const ip = visitorIp(input.context.headers);
  await countTry(
    input.context.db,
    "visitor",
    ip ? visitorNetwork(ip) : "unknown",
    VISITOR_LIMITS,
  );
  await checkToken({
    headers: input.context.headers,
    token: input.token,
    action: input.action,
    ip,
  });
}

/** Call after the bot check, so bots cannot use up someone else's tries. */
export async function limitFormEmail(db: Database, email: string) {
  await countTry(db, "email", email.trim().toLowerCase(), EMAIL_LIMITS);
}

export async function deleteExpiredFormLimits(now = new Date()) {
  await db
    .delete(verificationTable)
    .where(
      and(
        eq(verificationTable.identifier, LIMIT_IDENTIFIER),
        lt(verificationTable.expiresAt, now),
      ),
    );
}
