import { useQuery } from "@tanstack/react-query";

import { useDomain } from "@/domain/react";
import { authClient } from "@/server/better-auth/client";

export type UploadApp = "tinder" | "hinge" | "raya" | "bumble";

export const UPLOAD_APPS: readonly UploadApp[] = [
  "tinder",
  "hinge",
  "raya",
  "bumble",
];

export const APP_NAMES: Record<UploadApp, string> = {
  tinder: "Tinder",
  hinge: "Hinge",
  raya: "Raya",
  bumble: "Bumble",
};

/** The apps this account already has data for, each with its insights page. */
export function useAddedApps(): Map<UploadApp, string> {
  const domain = useDomain();
  const { data: session } = authClient.useSession();
  const { data } = useQuery({
    ...domain.user.getUploadedProfiles.queryOptions({ input: undefined }),
    enabled: !!session?.user,
  });
  const tinder = data?.tinder[0];
  const hinge = data?.hinge[0];
  const raya = data?.raya[0];
  const added = new Map<UploadApp, string>();
  if (tinder) added.set("tinder", `/app/insights/tinder/${tinder.tinderId}`);
  if (hinge) added.set("hinge", `/app/insights/hinge/${hinge.hingeId}`);
  if (raya) added.set("raya", `/app/insights/raya/${raya.rayaId}`);
  return added;
}
