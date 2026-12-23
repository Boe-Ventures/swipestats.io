"use client";
import { Plus } from "lucide-react";
import Link from "next/link";
import { PROVIDER_CONFIGS } from "@/app/app/profile-compare/[id]/provider-config";
import { AppLogo } from "@/components/AppLogo";
import { cn } from "@/components/ui/lib/utils";
import type { Profile } from "./types";

const chip =
  "bg-card text-foreground inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors hover:border-primary/40";

const LOGO = { TINDER: "tinder", HINGE: "hinge" } as const;

/** The data this chat can read, shown as chips inside the composer. */
export function DataScope({
  profiles,
  loading,
  activeProfileId,
}: {
  profiles: Profile[];
  loading: boolean;
  activeProfileId?: string;
}) {
  if (loading)
    return (
      <span className="flex gap-2" role="status" aria-label="Loading your data">
        <span className="bg-muted h-7 w-20 animate-pulse rounded-full" />
        <span className="bg-muted h-7 w-20 animate-pulse rounded-full" />
      </span>
    );
  return (
    <span className="flex min-w-0 flex-wrap gap-2">
      {profiles.map((profile) => (
        <Link
          key={profile.id}
          href={profile.href}
          className={cn(
            chip,
            profile.id === activeProfileId &&
              "border-primary/40 bg-primary/5 text-primary",
          )}
        >
          <AppLogo app={LOGO[profile.provider]} />
          {PROVIDER_CONFIGS[profile.provider].name}
        </Link>
      ))}
      <Link href="/upload" className={cn(chip, "text-muted-foreground")}>
        <Plus className="size-3" /> Add data
      </Link>
    </span>
  );
}

/** The plan's chat allowance, shown under the composer. */
export function planQuota(tier?: string) {
  if (!tier) return undefined;
  if (tier === "FREE") return "Free · one AI reply on us";
  return `${tier === "ELITE" ? "Elite" : "Plus"} · up to 60 replies a day`;
}
