"use client";

import { useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/lib/utils";
import { useDomain } from "@/domain/react";
import { Spinner } from "@/components/ui/spinner";

/** The user's Tinder and Hinge uploads that have photos. */
export function useUploadPhotos() {
  const domain = useDomain();
  return (
    useQuery(domain.profileCompare.listUploadPhotos.queryOptions()).data ?? []
  );
}

/** "Photos from your Tinder upload" with a few thumbnails and one action. */
export function UploadPhotosRow({
  appName,
  urls,
  actionLabel,
  busy = false,
  onUse,
  className,
}: {
  className?: string;
  appName: string;
  urls: string[];
  actionLabel: string;
  busy?: boolean;
  onUse: () => void;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3.5 border-t pt-4",
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <span className="flex" aria-hidden>
          {/* The links can be on any host, so a plain img. */}
          {urls.slice(0, 4).map((url, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={url}
              src={url}
              alt=""
              className="border-card h-[38px] w-[30px] rounded-md border-2 object-cover"
              style={{ marginLeft: i === 0 ? 0 : -8 }}
            />
          ))}
        </span>
        <span className="text-sm font-semibold">
          Photos from your {appName} upload
        </span>
      </div>
      <Button variant="outline" size="sm" onClick={onUse} disabled={busy}>
        {busy && <Spinner className="size-4" />}
        {actionLabel}
      </Button>
    </div>
  );
}
