"use client";

import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";

import { BlurredPhoto } from "@/components/BlurredPhoto";
import { useDomain } from "@/domain/react";
import { photoChangeEffect } from "@/lib/photo-change-effect";
import { useTinderProfile } from "../TinderProfileProvider";

const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

/**
 * The profile's first four photos in a 2x2 grid, faces blurred, with the
 * match rate either side of the latest photo change when there is enough
 * data. Sits inside the profile card and grows to fill it.
 */
export function ProfilePhotoGallery() {
  const domain = useDomain();
  const { tinderId, usage, events } = useTinderProfile();
  const mediaQuery = useQuery(
    domain.profile.getMedia.queryOptions({ input: { tinderId } }),
  );
  // The server sends visitors only approved face-blurred copies; the owner
  // also gets originals, which BlurredPhoto blurs in the browser.
  const photos = (mediaQuery.data ?? []).slice(0, 4);
  const effect = photoChangeEffect(usage, events);

  if (photos.length === 0 && !effect) return null;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {photos.length > 0 && (
        <div className="grid min-h-64 flex-1 auto-rows-[minmax(0,1fr)] grid-cols-2 gap-2.5">
          {photos.map((m, i) => (
            <BlurredPhoto
              key={m.id}
              url={m.url}
              blurredUrl={m.blurredUrl}
              alt={`Photo ${i + 1}, face blurred`}
              className={`h-full min-h-28 rounded-[10px] ${i === 0 ? "ring-primary ring-offset-card ring-2 ring-offset-2" : ""}`}
            />
          ))}
        </div>
      )}

      {effect && (
        <p
          className="text-muted-foreground flex flex-wrap items-baseline gap-x-2 text-sm"
          title={`Match rate in the ${effect.windowDays} days before and after the change. Your export does not say which photo a match saw, so this compares the periods, not the photos.`}
        >
          <span className="text-foreground font-medium">
            {effect.eventType === "NEW_FIRST_PHOTO"
              ? "New first photo"
              : "New photos"}
          </span>
          <span>· {format(effect.changedOn, "MMM yyyy")}</span>
          <span className="ss-mono text-foreground tabular-nums">
            {pct(effect.before.rate)} to {pct(effect.after.rate)}
          </span>
        </p>
      )}
    </div>
  );
}
