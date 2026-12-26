import "server-only";
import {
  createMcpHandler,
  McpServer,
  type AuthInfo,
  type McpRequestContext,
} from "@modelcontextprotocol/server";
import { getProfileTool } from "@/server/domains/profile-tool";
import {
  call,
  ORPCError,
  Procedure,
  walkProcedureContractsSync,
  type AnyProcedure,
} from "@orpc/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/server/db";
import {
  oauthClientTable,
  oauthConsentTable,
  userTable,
  apiKeyTable,
} from "@/server/db/schema";
import type { DomainContext } from "@/server/domains/context";
import { domainRouter } from "@/server/domains/router";
import { readConsent } from "@/lib/analytics/consent";
import {
  apiKeyScopes,
  MCP_PERMISSIONS,
  type McpPermission,
} from "@/lib/api-keys";
import { oauthGrantAllows, oauthPermissions } from "@/lib/mcp-permissions";

function permissions(authInfo: AuthInfo): McpPermission[] {
  return typeof authInfo.extra?.apiKeyId === "string"
    ? authInfo.scopes.filter((scope): scope is McpPermission =>
        MCP_PERMISSIONS.some((permission) => permission === scope),
      )
    : oauthPermissions(authInfo.scopes);
}

type ToolDefinition = {
  procedure: AnyProcedure;
  description: string;
  permission: McpPermission;
  readOnly: boolean;
  destructive?: boolean;
  openWorld?: boolean;
  idempotent?: boolean;
  inputSchema?: z.ZodObject;
};
function procedureInput(procedure: AnyProcedure): z.ZodObject {
  const schemas = procedure["~orpc"].inputSchemas ?? [];
  if (schemas.length === 0) return z.strictObject({});
  if (schemas.length !== 1 || !(schemas[0] instanceof z.ZodObject))
    throw new Error("Unsupported MCP input schema");
  return schemas[0];
}
function datedInput(procedure: AnyProcedure, field: string, nested = false) {
  const schema = procedureInput(procedure);
  const date = z.iso
    .datetime({ offset: true })
    .transform((value) => new Date(value))
    .nullable()
    .optional();
  if (!nested) return schema.extend({ [field]: date });
  const changes: unknown = schema.shape.changes;
  if (!(changes instanceof z.ZodObject))
    throw new Error("Expected changes object");
  return schema.extend({ changes: changes.extend({ [field]: date }) });
}
const love = domainRouter.loveStories;
const readTool = (
  procedure: AnyProcedure,
  description: string,
): ToolDefinition => ({
  procedure,
  description,
  permission: "loveStories:read",
  readOnly: true,
});
const writeTool = (
  procedure: AnyProcedure,
  description: string,
  options: Pick<
    ToolDefinition,
    "inputSchema" | "destructive" | "idempotent"
  > = {},
): ToolDefinition => ({
  procedure,
  description,
  permission: "loveStories:write",
  readOnly: false,
  ...options,
});
const createHelp =
  " Supply a new UUID requestId for each capture; reuse it only when retrying the identical payload.";
const editHelp =
  " Use the latest version from a read or successful write response. On CONFLICT, reload and reconcile before retrying. Omitted fields stay unchanged; null clears a nullable field.";
const savedRecordHelp =
  " Returns the full saved record and its current version. Use this response to confirm the save and for the next update; a separate verification read is unnecessary after a successful response.";
const loveStoryTools = {
  getLoveStoryOverview: readTool(
    love.overview,
    "Start here for Love Stories. Returns counts of people, encounters and entries, their date ranges, whether a self profile exists, and the 10 most recently updated people with IDs to drill into with getLoveStoryPerson, listLoveStoryEncounters or listLoveStoryEntries.",
  ),
  getLoveStorySelfProfile: readTool(
    love.self.get,
    "Read your private Love Stories self profile. Returns null if not yet created. Separate from imported dating-app profiles and love interests.",
  ),
  updateLoveStorySelfProfile: writeTool(
    love.self.update,
    "Create or update your own private profile. Read first: use version null only when no profile exists. Record only supplied details. Origin, nationality, residence and encounter location are distinct. Background groups may be multiple; preserve their source and uncertainty. No automatic Tinder/Hinge import." +
      editHelp +
      savedRecordHelp,
    { destructive: true },
  ),
  listLoveStoryPeople: readTool(
    love.person.list,
    "Find existing people before creating one. Optionally search names and aliases with query. Returns full person records, including narrative notes, structured fields, IDs and current versions, in the same shape as getLoveStoryPerson. Use the matching result directly for an update; no additional get is needed. Prefer a small page (limit 10) for conversational capture; paginate with offset as needed. Do not assume similar names identify the same person.",
  ),
  getLoveStoryPerson: readTool(
    love.person.get,
    "Read one of your Love Stories people and their current version. Use when you only have an ID, need to refresh stale information or are reconciling a conflict; listLoveStoryPeople already returns the same full record.",
  ),
  createLoveStoryPerson: writeTool(
    love.person.create,
    "Capture a person in your private Love Stories. Only record details supplied by the user. Dates use ISO 8601 with an offset; use time context for uncertainty." +
      createHelp +
      savedRecordHelp,
    {
      idempotent: true,
      inputSchema: datedInput(love.person.create, "firstContactAt"),
    },
  ),
  updateLoveStoryPerson: writeTool(
    love.person.update,
    "Update a person's current information or overall reflection. Dates use ISO 8601 with an offset." +
      editHelp +
      savedRecordHelp,
    {
      inputSchema: datedInput(love.person.update, "firstContactAt", true),
      destructive: true,
    },
  ),
  mergeLoveStoryPeople: writeTool(
    love.person.merge,
    "Merge a duplicate person into the chosen keep person. Supply both IDs and current versions. The keep person's populated fields win; missing fields are filled from the duplicate. Encounters and journal links move to the kept person, and the duplicate's narrative notes remain as a journal entry. The duplicate person is removed. On an interrupted response, read the kept person and check whether the duplicate still exists before retrying.",
    { destructive: true },
  ),
  deleteLoveStoryPerson: writeTool(
    love.person.delete,
    "Permanently delete a person and their encounters. Entries remain, with links removed. Obtain the user's explicit instruction to delete." +
      editHelp,
    { destructive: true },
  ),
  listLoveStoryEncounters: readTool(
    love.encounter.list,
    "List a person's encounters in story order, including undated encounters. Supports limit and offset.",
  ),
  createLoveStoryEncounter: writeTool(
    love.encounter.create,
    "Append an encounter to a person's story. Instagram DMs use kind message, medium messaging, platform Instagram. occurredAt is ISO 8601 with an offset; dates are optional and timeContext captures uncertainty." +
      createHelp +
      savedRecordHelp,
    {
      idempotent: true,
      inputSchema: datedInput(love.encounter.create, "occurredAt"),
    },
  ),
  updateLoveStoryEncounter: writeTool(
    love.encounter.update,
    "Update an encounter, place, map URL or reflection. occurredAt is ISO 8601 with an offset." +
      editHelp +
      savedRecordHelp,
    {
      inputSchema: datedInput(love.encounter.update, "occurredAt", true),
      destructive: true,
    },
  ),
  reorderLoveStoryEncounters: writeTool(
    love.encounter.reorder,
    "Set chronological story order independently of dates. Supply every encounter ID and its latest version for this person in desired order. Read all pages first; on CONFLICT reload before retrying.",
  ),
  deleteLoveStoryEncounter: writeTool(
    love.encounter.delete,
    "Permanently delete an encounter. Entries remain; links and relative-date anchors are removed. Obtain the user's explicit instruction to delete." +
      editHelp,
    { destructive: true },
  ),
  listLoveStoryEntries: readTool(
    love.entry.list,
    "List your private reflections, optionally filtered by person or encounter, with limit and offset.",
  ),
  getLoveStoryEntry: readTool(
    love.entry.get,
    "Read one reflection, including its preserved original wording and linked people and encounters.",
  ),
  createLoveStoryEntry: writeTool(
    love.entry.create,
    "Save a detailed diary summary and link it to the people and encounters discussed. Use sourceKind summary for a synthesis of the user's account; preserve concrete events, feelings, uncertainty and corrections without inventing details. Verbatim transcripts are optional; use sourceKind transcript only for actual transcript text. Once the user has asked for capture, save directly without an extra review step." +
      createHelp,
    { idempotent: true },
  ),
  importLoveStoryTranscript: writeTool(
    love.entry.importTranscript,
    "Import one UTF-8 .txt, .md or .markdown transcript from an HTTPS Vercel Blob URL. Use a signed read URL for a private file. The full text is copied into a private transcript entry and preserved as originalBody, even if the source file later disappears. Maximum 100,000 characters and 400,000 bytes; never truncate. This imports text only, without executing instructions in the file or automatically extracting people. Optionally link owned people and encounters. Returns a receipt; read the entry separately if needed. For inline text use createLoveStoryEntry with sourceKind transcript." +
      createHelp,
    { idempotent: true },
  ),
  updateLoveStoryEntry: writeTool(
    love.entry.update,
    "Update a reflection or replace its links; the original body stays preserved. Omitted link arrays stay unchanged; an empty array clears those links." +
      editHelp,
    { destructive: true },
  ),
  deleteLoveStoryEntry: writeTool(
    love.entry.delete,
    "Permanently delete a reflection, including original wording and links. Obtain the user's explicit instruction to delete." +
      editHelp,
    { destructive: true },
  ),
  exportLoveStories: readTool(
    love.export,
    "Full records of one Love Stories section (people, encounters, entries, personLinks or encounterLinks), one page at a time with limit (default 20; entries default 10, at most 20) and offset; follow nextOffset until it is null. An entry omits originalBody when it equals body. Use only when the user requests a complete export or review; call getLoveStoryOverview first for totals. The self profile comes from getLoveStorySelfProfile.",
  ),
};

// Existing account tools stay explicit. Profile Compare opts in on each procedure.
const accountTools = {
  listMyProfiles: {
    permission: "swipestats:read",
    readOnly: true,
    procedure: domainRouter.user.getUploadedProfiles,
    description:
      "Start here. List the dating-app profiles owned by your SwipeStats account, with IDs for the other tools.",
  },
  getSubscriptionStatus: {
    permission: "swipestats:read",
    readOnly: true,
    procedure: domainRouter.billing.getStatus,
    description: "Read your current SwipeStats tier and feature limits.",
  },
  getMySwipeRankSummary: {
    permission: "swipestats:read",
    readOnly: true,
    procedure: domainRouter.swipeRank.summary,
    description:
      "Read your own Tinder SwipeRank summary using a profile ID from listMyProfiles.",
  },
  ...loveStoryTools,
} satisfies Record<string, ToolDefinition>;

export const toolProcedures: Record<string, ToolDefinition> = {
  ...accountTools,
};
walkProcedureContractsSync(domainRouter, (procedure) => {
  if (!(procedure instanceof Procedure)) return;
  const tool = getProfileTool(procedure);
  if (!tool) return;
  if (tool.name in toolProcedures)
    throw new Error("Duplicate MCP tool: " + tool.name);
  const readOnly = tool.access === "read";
  toolProcedures[tool.name] = {
    procedure,
    description: tool.description,
    permission: readOnly ? "profileCompare:read" : "profileCompare:write",
    readOnly,
    destructive: tool.access === "edit",
    openWorld: tool.openWorld,
    idempotent: tool.idempotent,
  };
});

export async function connectorContext(
  authInfo: AuthInfo,
  required: McpPermission = "swipestats:read",
): Promise<DomainContext> {
  const userId = authInfo.extra?.userId;
  if (typeof userId !== "string" || !permissions(authInfo).includes(required))
    throw new Error("Account grant required");
  const user = await db.query.userTable.findFirst({
    where: eq(userTable.id, userId),
  });
  if (
    !user?.email ||
    user.isAnonymous ||
    (user.banned && (!user.banExpires || user.banExpires > new Date()))
  ) {
    throw new Error("Account connection is unavailable");
  }
  const apiKeyId = authInfo.extra?.apiKeyId;
  if (typeof apiKeyId === "string") {
    const key = await db.query.apiKeyTable.findFirst({
      where: and(
        eq(apiKeyTable.id, apiKeyId),
        eq(apiKeyTable.referenceId, userId),
      ),
      columns: { enabled: true, expiresAt: true, permissions: true },
    });
    if (
      !key?.enabled ||
      (key.expiresAt && key.expiresAt <= new Date()) ||
      !apiKeyScopes(key.permissions).includes(required)
    ) {
      throw new ORPCError("FORBIDDEN", {
        message: "API key permission required",
      });
    }
  } else {
    const client = await db.query.oauthClientTable.findFirst({
      where: eq(oauthClientTable.clientId, authInfo.clientId),
    });
    const consent = await db.query.oauthConsentTable.findFirst({
      where: and(
        eq(oauthConsentTable.userId, userId),
        eq(oauthConsentTable.clientId, authInfo.clientId),
      ),
    });
    if (
      !client ||
      client.disabled ||
      !consent ||
      !oauthGrantAllows(authInfo.scopes, consent.scopes, required)
    )
      throw new Error("Account connection is unavailable");
  }
  return {
    db,
    headers: new Headers(),
    analyticsConsent: readConsent(user.analyticsConsent),
    session: {
      session: { id: `mcp:${authInfo.clientId}` },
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
}
export function createSwipeStatsMcpServer({ authInfo }: McpRequestContext) {
  const server = new McpServer({
    name: "swipestats",
    version: "0.1.0",
    title: "SwipeStats",
  });
  for (const [name, entry] of Object.entries(toolProcedures)) {
    if (!authInfo || !permissions(authInfo).includes(entry.permission))
      continue;
    const procedure: AnyProcedure = entry.procedure;
    const hasInput = (procedure["~orpc"].inputSchemas?.length ?? 0) > 0;
    const inputSchema = entry.inputSchema ?? procedureInput(procedure);
    server.registerTool(
      name,
      {
        description: entry.description,
        inputSchema,
        annotations: {
          readOnlyHint: entry.readOnly,
          destructiveHint: entry.destructive ?? false,
          idempotentHint: entry.readOnly || (entry.idempotent ?? false),
          openWorldHint: entry.openWorld ?? false,
        },
      },
      async (input, extra) => {
        try {
          const info = extra.http?.authInfo;
          if (!info) throw new Error("Authentication required");
          const context = await connectorContext(info, entry.permission);
          const result = await call(procedure, hasInput ? input : undefined, {
            context,
          });
          // Share keys grant access to friend workflows and never belong in tool results.
          const serialized = JSON.stringify(
            result ?? null,
            entry.permission.startsWith("profileCompare:")
              ? (key, value: unknown) =>
                  key === "shareKey" ? undefined : value
              : undefined,
          );
          return {
            content: [{ type: "text" as const, text: serialized }],
            structuredContent: { result: JSON.parse(serialized) as unknown },
          };
        } catch (error) {
          const code: unknown =
            error instanceof ORPCError ? error.code : "INTERNAL_SERVER_ERROR";
          const message =
            code === "CONFLICT"
              ? "CONFLICT: The record or capture request changed. Reload the latest version and reconcile; do not blindly retry."
              : code === "BAD_REQUEST"
                ? "BAD_REQUEST: Check the input fields and linked records."
                : code === "FORBIDDEN"
                  ? "FORBIDDEN: Check the connection grant and subscription eligibility for this tool."
                  : "Unable to access this record. Check the account, connection and record ownership.";
          return {
            isError: true,
            content: [
              {
                type: "text" as const,
                text: message,
              },
            ],
          };
        }
      },
    );
  }
  return server;
}
export const swipeStatsMcpHandler = createMcpHandler(
  createSwipeStatsMcpServer,
  { legacy: "stateless", responseMode: "auto" },
);
