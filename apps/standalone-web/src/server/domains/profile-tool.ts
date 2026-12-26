import { defineMeta } from "@orpc/server";

type ProfileTool = {
  name: string;
  description: string;
  access: "read" | "write" | "edit";
  openWorld?: boolean;
  idempotent?: boolean;
};

// Only annotated owner operations are discoverable. Edits can overwrite data.
export const [profileTool, getProfileTool] = defineMeta(
  "swipestats.profileCompare",
  (tool: ProfileTool) => tool,
);
