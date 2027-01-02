import "server-only";
import { call, Procedure, type AnyProcedure } from "@orpc/server";
import { tool, type Tool } from "ai";
import { z } from "zod";
import { getProfileTool } from "@/server/domains/profile-tool";
import type { DomainContext } from "@/server/domains/context";
import { domainRouter } from "@/server/domains/router";

/**
 * The chat sees the whole oRPC router by default: every procedure becomes a
 * tool named after its path (`profileCompare_get`). Ownership and paid access
 * are enforced by each procedure, exactly as for the app's own calls, so this
 * list only removes what makes no sense in a chat, or what reaches outside the
 * user's own account.
 */
const EXCLUDED = [
  // Operator and account plumbing.
  /^admin\./,
  /^swipeRank\.(admin|setAdminExclusion|reviewAdminProfile)/,
  /^apiKeys\./,
  /^connections\./,
  /^billing\./,
  /^research\./,
  /^consent\./,
  /^newsletter\.(subscribe|requestPreferenceLink|.*ByToken)$/,
  /^user\.delete$/,
  /^post\./,
  // The chat's own threads.
  /^assistant\.(access|threads|create|thread|delete)$/,
  // Already in the instructions (see preloadAssistantData).
  /^assistant\.(profiles|insights)$/,
  // Uploads arrive as files, never as chat text.
  /^blob\.uploadFromBase64$/,
  /^(profile|hingeProfile|rayaProfile)\.saveProfile$/,
  // These send something to another person or business.
  /^inquiry\./,
  /^catalog\.(requestHelp|submitListing|claim)$/,
  // Friend and public-share flows answer for someone else's session.
  /^profileCompare\.(getPublic|getDemo|getForFriendCreation|createFriendColumn|updateAnonymousUserName)$/,
  // Whole-history page loaders (up to 1.5 MB each). Agents page through
  // assistant.days, assistant.matches and assistant.messages instead.
  /^profile\.(getUsage|getWithUsage)$/,
  /^match\.(listChats|getMessages)$/,
  /^hingeProfile\.getWithStats$/,
];

const MAX_RESULT_CHARS = 24_000;

/** Bookkeeping fields the model never needs; nulls are dropped too. */
const NOISE = new Set([
  "createdAt",
  "updatedAt",
  "deletedAt",
  "uploadedBy",
  "url",
  "filename",
  "originalFilename",
  "mimeType",
  "size",
  "blobPathname",
  "resourceType",
  "resourceId",
  "analyzedAt",
  "tinderId",
  "uploadType",
]);

/**
 * Loaded every turn; the rest load through tool search when needed. Every
 * tool the system prompt names belongs here: BM25 search can miss it.
 */
const ALWAYS_LOADED = new Set([
  "assistant_activity",
  "assistant_days",
  "assistant_matches",
  "realConversations_summary",
  "assistant_messages",
  "assistant_openingLines",
  "profileCompare_list",
  "profileCompare_get",
  "profileCompare_listPhotos",
  "roast_getProfileRoast",
]);

/** Short notes for tools whose path alone does not say enough. */
const NOTES: Record<string, string> = {
  assistant_activity:
    "Monthly Tinder likes, matches and messages, up to 24 months ending at until (YYYY-MM). Use for trends.",
  assistant_days:
    "Tinder daily activity for one window of at most 92 days (from, to as YYYY-MM-DD). Use only after assistant_activity narrows the period.",
  assistant_matches:
    "One page of a profile's matches with message counts, saved analysis and dates. Use progress to compare plans with open questions, filtered by from/to and sorted longest, recent or oldest. Returns total and nextCursor; pass the cursor for the next page.",
  assistant_messages:
    "One page of a match's messages, oldest first, for a matchId from assistant_matches. Returns total and nextCursor.",
  assistant_openingLines:
    "The user's opening lines (openers, first messages) with how each conversation went. Use for any question about what to say first.",
  match_setOutcome:
    "Marks how a match went (never met, met, dated). Only when the user says so.",
  roast_roastProfile:
    "Runs a paid AI roast of one Profile Compare column. Only when the user asks for a new roast.",
  roast_reroastPhoto: "Runs a paid AI re-read of one photo. Only when asked.",
  roast_applyRoast:
    "Applies a roast's suggestions, in place or as a new version of the column.",
  roast_generate: "Runs a paid AI roast of an upload. Only when asked.",
  roast_roastDatingLife: "Runs a paid AI dating-life roast. Only when asked.",
  realConversations_summary:
    "Owner's measured reply counts and times, plus saved AI estimates of engagement, flirting, meeting plans and contact exchanges. No new analysis. Empty means no exported messages. Partial and inferred chats are excluded from measured counts.",
  realConversations_request:
    "Starts the paid AI estimate of real conversations. Only when asked.",
  photoAnalysis_analyze: "Runs a paid AI photo analysis. Only when asked.",
  profileCompose_compose: "Drafts a new AI profile column. Only when asked.",
  event_list:
    "List the user's private timeline events (trips, new photos, moves). List before adding or updating to avoid duplicates.",
  event_create:
    "Add a timeline event the user asked for. Never guess dates; ask for missing ones.",
};

type Entry = { name: string; path: string; procedure: AnyProcedure };

function collect(node: unknown, path: string[], out: Entry[]) {
  if (node instanceof Procedure) {
    const dotted = path.join(".");
    if (!EXCLUDED.some((rule) => rule.test(dotted)))
      out.push({ name: path.join("_"), path: dotted, procedure: node });
    return;
  }
  if (node && typeof node === "object")
    for (const [key, child] of Object.entries(node))
      collect(child, [...path, key], out);
}

const isoDate = z
  .union([z.iso.date(), z.iso.datetime({ offset: true })])
  .transform((value) => new Date(value));

/** Dates travel as ISO strings in a chat, so swap each z.date() for one. */
function withIsoDates(schema: z.core.$ZodType): z.core.$ZodType {
  if (schema instanceof z.ZodDate) return isoDate;
  if (schema instanceof z.ZodOptional)
    return z.optional(withIsoDates(schema.unwrap()));
  if (schema instanceof z.ZodNullable)
    return z.nullable(withIsoDates(schema.unwrap()));
  if (schema instanceof z.ZodArray)
    return z.array(withIsoDates(schema.element));
  if (schema instanceof z.ZodObject) return objectWithIsoDates(schema);
  return schema;
}

function objectWithIsoDates(schema: z.ZodObject): z.ZodObject {
  const shape: z.core.$ZodShape = schema.shape;
  return z.object(
    Object.fromEntries(
      Object.entries(shape).map(([key, value]) => [key, withIsoDates(value)]),
    ),
  );
}

/** The procedure's input as one JSON-describable object, or null to skip it. */
function inputOf(procedure: AnyProcedure): z.ZodObject | "none" | null {
  const schemas: unknown[] = procedure["~orpc"].inputSchemas ?? [];
  if (schemas.length === 0) return "none";
  const objects = schemas.map((schema) =>
    schema instanceof z.ZodOptional ? schema.unwrap() : schema,
  );
  if (!objects.every((schema) => schema instanceof z.ZodObject)) return null;
  const merged = objectWithIsoDates(
    objects.reduce((all, next) => all.extend(next.shape)),
  );
  try {
    // Dates, transforms and the like cannot be described to the model.
    z.toJSONSchema(merged, { io: "input" });
    return merged;
  } catch {
    return null;
  }
}

function describe(entry: Entry): string {
  const note =
    NOTES[entry.name] ?? getProfileTool(entry.procedure)?.description;
  return note ? `${entry.path}: ${note}` : `Calls ${entry.path}.`;
}

/** Keys and list lengths of an oversized result, without its values. */
function shape(value: unknown, depth = 0): unknown {
  if (Array.isArray(value))
    return { items: value.length, item: shape(value[0], depth + 1) };
  if (!value || typeof value !== "object" || depth > 2) return typeof value;
  return Object.fromEntries(
    Object.entries(value).map(([key, child]) => [key, shape(child, depth + 1)]),
  );
}

export function compact(result: unknown): unknown {
  const json = JSON.stringify(result ?? null, (key, value: unknown) =>
    key !== "" && (value === null || NOISE.has(key)) ? undefined : value,
  );
  if (json.length <= MAX_RESULT_CHARS) return JSON.parse(json);
  // A cut-off slice of JSON is unreadable and costs the whole budget, so
  // return the shape and point at the paged tools.
  return {
    truncated: true,
    chars: json.length,
    shape: shape(JSON.parse(json)),
    note: "Too large to return. Page with assistant_activity, assistant_days, assistant_matches or assistant_messages, or pass a narrower filter.",
  };
}

const ENTRIES = (() => {
  const all: Entry[] = [];
  collect(domainRouter, [], all);
  return all.flatMap((entry) => {
    const input = inputOf(entry.procedure);
    return input ? [{ ...entry, input }] : [];
  });
})();

export const assistantToolNames = ENTRIES.map((entry) => entry.name);

export function createRouterTools(context: DomainContext) {
  const tools: Record<string, Tool> = {};
  for (const entry of ENTRIES) {
    const schema: z.ZodObject =
      entry.input === "none" ? z.object({}) : entry.input;
    const none = entry.input === "none";
    tools[entry.name] = tool({
      description: describe(entry),
      inputSchema: schema,
      providerOptions: {
        anthropic: { deferLoading: !ALWAYS_LOADED.has(entry.name) },
      },
      execute: async (input: Record<string, unknown>) =>
        compact(
          await call(entry.procedure, none ? undefined : input, { context }),
        ),
    });
  }
  return tools;
}
