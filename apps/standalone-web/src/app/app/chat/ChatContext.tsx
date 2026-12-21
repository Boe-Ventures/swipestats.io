"use client";
import { Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { PROVIDER_CONFIGS } from "@/app/app/profile-compare/[id]/provider-config";
import { cn } from "@/components/ui/lib/utils";
import type { Profile } from "./types";

const chip =
  "bg-card text-foreground inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors hover:border-primary/40";

function ProviderGlyph({ provider }: { provider: Profile["provider"] }) {
  const config = PROVIDER_CONFIGS[provider];
  if (config.iconImage)
    return (
      <span className="relative size-4 shrink-0 overflow-hidden rounded-full">
        <Image
          src={config.iconImage}
          alt=""
          fill
          sizes="16px"
          className="object-cover"
        />
      </span>
    );
  const Icon = config.icon;
  return (
    <span
      className="grid size-4 shrink-0 place-items-center rounded-full text-white"
      style={{ backgroundColor: config.brandColor }}
    >
      <Icon className="size-2.5" />
    </span>
  );
}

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
          <ProviderGlyph provider={profile.provider} />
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
