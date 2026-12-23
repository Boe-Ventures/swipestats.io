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

/** The apps this account already has data for. */
export function useAddedApps(): Set<UploadApp> {
  const domain = useDomain();
  const { data: session } = authClient.useSession();
  const { data } = useQuery({
    ...domain.user.getUploadedProfiles.queryOptions({ input: undefined }),
    enabled: !!session?.user,
  });
  return new Set(
    (["tinder", "hinge", "raya"] as const).filter((app) => data?.[app].length),
  );
}
