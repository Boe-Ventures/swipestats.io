/**
 * Measures how large each read tool result is for one real account, through
 * the same serialisation the MCP server and the in-app assistant use.
 *
 * Prints sizes, row counts and field shares only: never values, so no message
 * text, names or photo URLs reach the terminal.
 *
 *   bun src/scripts/measure-tool-payloads.ts [email] > report.json
 *
 * Reads whatever DATABASE_URL .env.local points at. Use a dev branch.
 */
import { mock } from "bun:test";
import { call, type AnyProcedure } from "@orpc/server";
import { desc, eq } from "drizzle-orm";

await mock.module("server-only", () => ({}));

const { db } = await import("@/server/db");
const { userTable, matchTable } = await import("@/server/db/schema");
const { domainRouter } = await import("@/server/domains/router");
const { toolProcedures } = await import("@/server/mcp/server");
const { readConsent } = await import("@/lib/analytics/consent");
const { createRouterTools } = await import("@/server/services/assistant-tools");

const email = process.argv[2] ?? "kristian.e.boe@gmail.com";
const user = await db.query.userTable.findFirst({
  where: eq(userTable.email, email),
});
if (!user?.email) throw new Error("User not found");

const context = {
  db,
  headers: new Headers(),
  analyticsConsent: readConsent(user.analyticsConsent),
  session: {
    session: { id: "measure" },
    user: {
      ...user,
      email: user.email,
      name: user.name ?? "",
      isAnonymous: user.isAnonymous ?? false,
      banned: user.banned ?? false,
      role: user.role ?? undefined,
      banReason: user.banReason ?? undefined,
      banExpires: user.banExpires ?? undefined,
    },
  },
};

/** Bytes per field path, arrays collapsed to `[]`. */
function shares(value: unknown) {
  const bytes = new Map<string, number>();
  const rows = new Map<string, number>();
  const walk = (node: unknown, path: string, depth: number) => {
    const size = Buffer.byteLength(JSON.stringify(node) ?? "");
    if (depth > 0) bytes.set(path, (bytes.get(path) ?? 0) + size);
    if (Array.isArray(node)) {
      rows.set(path, (rows.get(path) ?? 0) + node.length);
      for (const item of node) walk(item, `${path}[]`, depth);
    } else if (node && typeof node === "object" && depth < 4) {
      for (const [key, child] of Object.entries(node))
        walk(child, path ? `${path}.${key}` : key, depth + 1);
    }
  };
  walk(value, "", 0);
  return { bytes, rows };
}

function measure(value: unknown) {
  const text = JSON.stringify(value ?? null);
  const total = Buffer.byteLength(text);
  const { bytes, rows } = shares(value);
  const top = [...bytes.entries()]
    // Leaf-most paths tell more than their parents, so skip a path whose
    // child accounts for most of it.
    .filter(
      ([path, size]) =>
        ![...bytes.entries()].some(
          ([other, childSize]) =>
            other.startsWith(path) &&
            other !== path &&
            /^[.[]/.test(other.slice(path.length)) &&
            childSize > size * 0.6,
        ),
    )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([path, size]) => `${path} ${Math.round((size / total) * 100)}%`);
  return {
    bytes: total,
    tokens: Math.round(total / 4),
    top,
    rows: Object.fromEntries(
      [...rows.entries()].filter(([, n]) => n > 1).slice(0, 6),
    ),
  };
}

const profiles = await call(domainRouter.user.getUploadedProfiles, undefined, {
  context,
});
const tinderId = profiles.tinder[0]?.tinderId;
const hingeId = profiles.hinge[0]?.hingeId;
if (!tinderId) throw new Error("No Tinder profile");
const comparisons = await call(domainRouter.profileCompare.list, undefined, {
  context,
});
const comparisonId = comparisons[0]?.id;
const busiest = await db
  .select({ id: matchTable.id })
  .from(matchTable)
  .where(eq(matchTable.tinderProfileId, tinderId))
  .orderBy(desc(matchTable.totalMessageCount))
  .limit(1);
const matchId = busiest[0]?.id;

type Case = { tool: string; input?: Record<string, unknown>; label?: string };
const tinder = { provider: "TINDER", profileId: tinderId };
const cases: Case[] = [
  { tool: "listMyProfiles" },
  { tool: "getSubscriptionStatus" },
  { tool: "getMySwipeRankSummary", input: { tinderId } },
  { tool: "getLoveStoryOverview" },
  { tool: "getLoveStorySelfProfile" },
  { tool: "listLoveStoryPeople", input: {} },
  { tool: "listLoveStoryEntries", input: {} },
  { tool: "exportLoveStories", input: { section: "people" }, label: "people" },
  {
    tool: "exportLoveStories",
    input: { section: "encounters" },
    label: "encounters",
  },
  {
    tool: "exportLoveStories",
    input: { section: "entries" },
    label: "entries",
  },
  { tool: "getRayaProfileSource" },
  { tool: "listProfilePhotos", input: {} },
  { tool: "listProfileComparisons" },
  ...(comparisonId
    ? [{ tool: "getProfileComparison", input: { id: comparisonId } }]
    : []),
  { tool: "assistant_profiles", input: {} },
  { tool: "assistant_insights", input: tinder },
  { tool: "assistant_activity", input: { profileId: tinderId } },
  {
    tool: "assistant_activity",
    input: { profileId: tinderId, months: 24 },
    label: "24 months",
  },
  { tool: "assistant_days", input: { profileId: tinderId } },
  {
    tool: "assistant_days",
    input: { profileId: tinderId, from: "2026-09-01", to: "2026-11-30" },
    label: "92 days",
  },
  { tool: "assistant_matches", input: tinder },
  {
    tool: "assistant_matches",
    input: { ...tinder, limit: 100 },
    label: "limit 100",
  },
  ...(matchId
    ? [
        {
          tool: "assistant_messages",
          input: { matchId },
          label: "busiest match",
        },
        {
          tool: "assistant_messages",
          input: { matchId, limit: 200 },
          label: "busiest, limit 200",
        },
      ]
    : []),
  { tool: "assistant_openingLines", input: tinder },
  { tool: "user_me" },
  { tool: "profile_get", input: { tinderId } },
  { tool: "profile_getWithUsage", input: { tinderIds: [tinderId] } },
  { tool: "profile_getUsage", input: { tinderId } },
  { tool: "profile_getMedia", input: { tinderId } },
  { tool: "match_listMatches", input: { tinderId } },
  { tool: "match_getConversationReplay", input: { tinderId } },
  ...(matchId
    ? [
        {
          tool: "match_getMessages",
          input: { matchId },
          label: "busiest match",
        },
      ]
    : []),
  { tool: "swipeRank_summary", input: { tinderId } },
  { tool: "swipeRank_availablePeriods", input: { tinderId } },
  { tool: "event_list" },
  { tool: "blob_getUserUploads", input: {} },
  { tool: "blob_getStorageStats" },
  { tool: "roast_getByProfile", input: { tinderProfileId: tinderId } },
  { tool: "realConversations_status", input: tinder },
  { tool: "customData_get", input: { tinderProfileId: tinderId } },
  { tool: "catalog_overview" },
  { tool: "directory_getFilterOptions" },
  { tool: "directory_list", input: {} },
  ...(hingeId
    ? [
        {
          tool: "assistant_insights",
          input: { provider: "HINGE", profileId: hingeId },
          label: "Hinge",
        },
        {
          tool: "assistant_matches",
          input: { provider: "HINGE", profileId: hingeId },
          label: "Hinge",
        },
        { tool: "hingeProfile_get", input: { hingeId } },
        { tool: "hingeProfile_getWithStats", input: { hingeId } },
        { tool: "hingeProfile_getComparison", input: { hingeIds: [hingeId] } },
        {
          tool: "realConversations_status",
          input: { provider: "HINGE", profileId: hingeId },
          label: "Hinge",
        },
      ]
    : []),
];

const assistantTools = createRouterTools(context);
const results = [];
for (const entry of cases) {
  const mcp = toolProcedures[entry.tool];
  const procedure: AnyProcedure | undefined =
    mcp?.procedure ??
    (entry.tool
      .split("_")
      .reduce<unknown>(
        (node, key) => (node as Record<string, unknown> | undefined)?.[key],
        domainRouter,
      ) as AnyProcedure | undefined);
  const label = `${entry.tool}${entry.label ? ` (${entry.label})` : ""}`;
  if (!procedure) {
    results.push({ tool: label, error: "unknown tool" });
    continue;
  }
  const started = performance.now();
  try {
    const hasInput = (procedure["~orpc"].inputSchemas?.length ?? 0) > 0;
    const raw = await call(
      procedure,
      hasInput ? (entry.input ?? {}) : undefined,
      {
        context,
      },
    );
    const ms = Math.round(performance.now() - started);
    // The in-app assistant compacts (drops nulls and bookkeeping) and caps.
    const assistant = assistantTools[entry.tool];
    const assistantOutput: unknown = assistant?.execute
      ? await assistant.execute(entry.input ?? {}, {
          toolCallId: "measure",
          messages: [],
          context: undefined,
        })
      : undefined;
    results.push({
      tool: label,
      surface: mcp
        ? "mcp"
        : assistantTools[entry.tool]
          ? "assistant"
          : "app only",
      input: Object.keys(entry.input ?? {}),
      ms,
      ...measure(raw),
      assistantBytes:
        assistantOutput === undefined
          ? undefined
          : Buffer.byteLength(JSON.stringify(assistantOutput)),
      assistantTruncated:
        (assistantOutput as { truncated?: boolean } | undefined)?.truncated ===
        true,
    });
  } catch (error) {
    results.push({
      tool: label,
      error: error instanceof Error ? error.message.slice(0, 120) : "failed",
    });
  }
}

console.log(
  JSON.stringify(
    {
      measuredAt: new Date().toISOString(),
      tinderProfiles: profiles.tinder.length,
      hingeProfiles: profiles.hinge.length,
      results,
    },
    null,
    2,
  ),
);
process.exit(0);
