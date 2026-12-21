"use client";

import { useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/lib/utils";
import { useDomain } from "@/domain/react";
import { Spinner } from "@/components/ui/spinner";

/** The Tinder upload's profile id, when the user has one with photos. */
export function useTinderPhotos() {
  const domain = useDomain();
  const profiles = useQuery(
    domain.user.getUploadedProfiles.queryOptions({ input: undefined }),
  );
  const tinderId = profiles.data?.tinder[0]?.tinderId;
  const media = useQuery(
    domain.profile.getMedia.queryOptions({
      input: { tinderId: tinderId ?? "" },
      enabled: !!tinderId,
    }),
  );
  const urls = (media.data ?? []).flatMap((m) => (m.url ? [m.url] : []));
  return { tinderId: urls.length > 0 ? tinderId : undefined, urls };
}

/** "Photos from your Tinder upload" with a few thumbnails and one action. */
export function TinderPhotosRow({
  urls,
  actionLabel,
  busy = false,
  onUse,
  className,
}: {
  className?: string;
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
          {/* Tinder links can be on any host, so a plain img. */}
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
          Photos from your Tinder upload
        </span>
      </div>
      <Button variant="outline" size="sm" onClick={onUse} disabled={busy}>
        {busy && <Spinner className="size-4" />}
        {actionLabel}
      </Button>
    </div>
  );
}
