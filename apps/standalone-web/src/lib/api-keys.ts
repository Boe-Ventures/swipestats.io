export const SWIPESTATS_API_KEY_PREFIX = "swipestats_";
export const SWIPESTATS_API_KEY_PERMISSIONS = { swipestats: ["read"] };
export const API_KEY_LIFETIMES = [30, 90, 365, null] as const;
export const KEY_ACCESS = ["none", "read", "write"] as const;
export type KeyAccess = (typeof KEY_ACCESS)[number];
export const MCP_PERMISSIONS = [
  "swipestats:read",
  "loveStories:read",
  "loveStories:write",
  "profileCompare:read",
  "profileCompare:write",
] as const;
export type McpPermission = (typeof MCP_PERMISSIONS)[number];

function actions(access: KeyAccess) {
  return access === "write"
    ? ["read", "write"]
    : access === "read"
      ? ["read"]
      : [];
}

export function apiKeyPermissions(
  loveStories: KeyAccess,
  compare: KeyAccess = "none",
) {
  return {
    ...SWIPESTATS_API_KEY_PERMISSIONS,
    loveStories: actions(loveStories),
    profileCompare: actions(compare),
  };
}

export function apiKeyScopes(value: unknown): McpPermission[] {
  let permissions: unknown = value;
  if (typeof permissions === "string") {
    try {
      permissions = JSON.parse(permissions);
    } catch {
      return [];
    }
  }
  if (!permissions || typeof permissions !== "object") return [];
  const has = (resource: string, action: string) => {
    const actions: unknown = Reflect.get(permissions, resource);
    return Array.isArray(actions) && actions.includes(action);
  };
  const scopes: McpPermission[] = [];
  if (has("swipestats", "read")) scopes.push("swipestats:read");
  if (has("loveStories", "read")) {
    scopes.push("loveStories:read");
    if (has("loveStories", "write")) scopes.push("loveStories:write");
  }
  if (has("profileCompare", "read")) {
    scopes.push("profileCompare:read");
    if (has("profileCompare", "write")) scopes.push("profileCompare:write");
  }
  return scopes;
}

export function keyAccess(
  value: unknown,
  resource: "loveStories" | "profileCompare",
): KeyAccess {
  const scopes = apiKeyScopes(value);
  return scopes.includes(`${resource}:write`)
    ? "write"
    : scopes.includes(`${resource}:read`)
      ? "read"
      : "none";
}
