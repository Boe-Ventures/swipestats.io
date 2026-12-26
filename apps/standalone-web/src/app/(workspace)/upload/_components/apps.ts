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

export interface AddedApp {
  /** Its insights page. */
  href: string;
  first: Date | null;
  last: Date | null;
  updatedAt: Date;
  /** Null when the export doesn't say. */
  likes: number | null;
  matches: number | null;
  messages: number | null;
}

/** The apps this account already has data for. */
export function useAddedApps(): Map<UploadApp, AddedApp> {
  const domain = useDomain();
  const { data: session } = authClient.useSession();
  const { data } = useQuery({
    ...domain.user.getUploadedProfiles.queryOptions({ input: undefined }),
    enabled: !!session?.user,
  });
  const tinder = data?.tinder[0];
  const hinge = data?.hinge[0];
  const raya = data?.raya[0];
  const added = new Map<UploadApp, AddedApp>();
  if (tinder)
    added.set("tinder", {
      href: `/app/insights/tinder/${tinder.tinderId}`,
      first: tinder.firstDayOnApp,
      last: tinder.lastDayOnApp,
      updatedAt: tinder.updatedAt,
      likes: tinder.stats?.swipeLikesTotal ?? null,
      matches: tinder.stats?.matchesTotal ?? null,
      messages: tinder.stats?.messagesSentTotal ?? null,
    });
  if (hinge) {
    const meta = hinge.profileMeta[0];
    added.set("hinge", {
      href: `/app/insights/hinge/${hinge.hingeId}`,
      first: meta?.from ?? null,
      last: meta?.to ?? null,
      updatedAt: hinge.updatedAt,
      // A CSV on its own holds no match or like totals.
      likes:
        hinge.stats?.matchesTotal == null
          ? null
          : (meta?.swipeLikesTotal ?? null),
      matches: hinge.stats?.matchesTotal ?? null,
      messages: hinge.stats?.messagesSentTotal ?? null,
    });
  }
  if (raya)
    added.set("raya", {
      href: `/app/insights/raya/${raya.rayaId}`,
      first: raya.firstDayOnApp,
      last: raya.lastDayOnApp,
      updatedAt: raya.updatedAt,
      likes: raya.stats.swipeLikesTotal,
      matches: raya.stats.matchesTotal,
      messages: raya.stats.messagesSentTotal,
    });
  return added;
}
