import type { McpPermission } from "./api-keys";

export const SWIPESTATS_ACCOUNT_SCOPE = "swipestats:all";
export const SWIPESTATS_LEGACY_READ_SCOPE = "swipestats:read";

// Existing account grants predate access to private comparisons.
export const PROFILE_COMPARE_SCOPE = "profileCompare:write";
export const PROFILE_COMPARE_READ_SCOPE = "profileCompare:read";

export function oauthPermissions(scopes: readonly string[]): McpPermission[] {
  const permissions: McpPermission[] = [];
  if (scopes.includes(SWIPESTATS_ACCOUNT_SCOPE))
    permissions.push(
      "swipestats:read",
      "loveStories:read",
      "loveStories:write",
    );
  else if (scopes.includes(SWIPESTATS_LEGACY_READ_SCOPE))
    permissions.push("swipestats:read");
  if (scopes.includes(PROFILE_COMPARE_SCOPE))
    permissions.push(PROFILE_COMPARE_READ_SCOPE, PROFILE_COMPARE_SCOPE);
  else if (scopes.includes(PROFILE_COMPARE_READ_SCOPE))
    permissions.push(PROFILE_COMPARE_READ_SCOPE);
  return permissions;
}

export function oauthGrantAllows(
  tokenScopes: readonly string[],
  consentScopes: readonly string[],
  permission: McpPermission,
) {
  return (
    oauthPermissions(tokenScopes).includes(permission) &&
    oauthPermissions(consentScopes).includes(permission)
  );
}
