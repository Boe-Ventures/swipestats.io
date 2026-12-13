"use client";

import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { ShieldCheck } from "lucide-react";

import { BlurredPhoto } from "@/components/BlurredPhoto";
import { useDomain } from "@/domain/react";
import { photoChangeEffect } from "@/lib/photo-change-effect";
import { useTinderProfile } from "../TinderProfileProvider";

const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

/**
 * The profile's photos, faces blurred, with the match rate before and after
 * the latest photo change when there is enough data either side.
 */
export function ProfilePhotosCard() {
  const domain = useDomain();
  const { tinderId, usage, events, isOwner } = useTinderProfile();
  const mediaQuery = useQuery(
    domain.profile.getMedia.queryOptions({ input: { tinderId } }),
  );
  // The server sends visitors only approved face-blurred copies; the owner
  // also gets originals, which BlurredPhoto blurs in the browser.
  const photos = (mediaQuery.data ?? []).slice(0, 4);
  const effect = photoChangeEffect(usage, events);

  if (photos.length === 0 && !effect) return null;
  const showPrompt = !effect && isOwner;

  return (
    <section
      className={`bg-card grid items-center gap-8 rounded-xl border p-6 sm:p-7 ${effect || showPrompt ? "lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]" : "max-w-3xl"}`}
    >
      {photos.length > 0 && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <p className="ss-label">Your photos</p>
            <p className="ss-mono text-muted-foreground text-xs">
              {photos.length} · faces blurred
            </p>
          </div>
          <div className="grid grid-cols-4 gap-2.5">
            {photos.map((m, i) => (
              <BlurredPhoto
                key={m.id}
                url={m.url}
                blurredUrl={m.blurredUrl}
                alt={`Photo ${i + 1}, face blurred`}
                className={`aspect-4/5 rounded-[10px] ${i === 0 ? "ring-primary ring-offset-card ring-2 ring-offset-2" : ""}`}
              />
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-4">
        {effect ? (
          <>
            <p className="ss-label ss-label-rose">
              {effect.eventType === "NEW_FIRST_PHOTO"
                ? "After your new first photo"
                : "After your new photos"}
            </p>
            <p className="flex items-baseline gap-3">
              <span className="ss-num text-muted-foreground text-4xl sm:text-5xl">
                {pct(effect.before.rate)}
              </span>
              <span className="ss-body">to</span>
              <span className="ss-num text-primary text-4xl sm:text-5xl">
                {pct(effect.after.rate)}
              </span>
            </p>
            <p className="ss-body text-[15px] leading-6">
              Match rate in the {effect.windowDays} days before and after{" "}
              {format(effect.changedOn, "MMMM yyyy")}. Your export does not say
              which photo a match saw, so this compares the periods, not the
              photos.
            </p>
          </>
        ) : showPrompt ? (
          <>
            <p className="ss-label">Which photo moved your numbers?</p>
            <p className="ss-body text-[15px] leading-6">
              Add a &ldquo;New first photo&rdquo; event on the chart above and
              we compare your match rate before and after it.
            </p>
          </>
        ) : null}
        <p className="ss-mono text-muted-foreground flex items-center gap-1.5 text-xs">
          <ShieldCheck className="size-3.5" aria-hidden />
          Faces are blurred before photos are shown.
        </p>
      </div>
    </section>
  );
}
