"use client";

import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNowStrict } from "date-fns";
import { ArrowRight, Columns2 } from "lucide-react";

import { ButtonLink } from "@/components/ui/button";
import { useDomain } from "@/domain/react";

/** The owner's latest Profile Compare board, at the foot of the profile card. */
export function ProfileCompareRow({ isAnonymous }: { isAnonymous: boolean }) {
  const domain = useDomain();
  const listQuery = useQuery(
    domain.profileCompare.list.queryOptions({
      input: undefined,
      ...{ enabled: !isAnonymous, refetchOnWindowFocus: false },
    }),
  );
  const latest = listQuery.data?.[0];

  return (
    <div className="bg-muted/40 mt-auto flex items-center gap-3 border-t px-6 py-4">
      <div className="bg-card flex size-9 shrink-0 items-center justify-center rounded-lg border">
        <Columns2 className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="ss-label text-[11px]">Profile Compare</p>
        {latest ? (
          <>
            <p className="flex items-center gap-2 truncate text-sm font-semibold">
              {latest.name || "Untitled"}
              {latest.isPublic && (
                <span className="rounded-full border px-2 py-0.5 text-[11px] font-medium">
                  Public
                </span>
              )}
            </p>
            <p className="ss-mono text-muted-foreground truncate text-xs">
              {latest.columns.length}{" "}
              {latest.columns.length === 1 ? "profile" : "profiles"} · updated{" "}
              {formatDistanceToNowStrict(latest.updatedAt, { addSuffix: true })}
            </p>
          </>
        ) : (
          <p className="text-sm font-semibold">Test which photo should lead</p>
        )}
      </div>
      <ButtonLink
        href={
          latest ? `/app/profile-compare/${latest.id}` : "/app/profile-compare"
        }
        variant="outline"
        size="sm"
      >
        {latest ? "Open" : "Start"}
        <ArrowRight className="size-4" />
      </ButtonLink>
    </div>
  );
}
