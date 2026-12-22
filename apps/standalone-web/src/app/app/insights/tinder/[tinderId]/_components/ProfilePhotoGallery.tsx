"use client";

import { useQuery } from "@tanstack/react-query";
import { format, formatDistanceToNowStrict } from "date-fns";
import { ArrowRight, Columns2 } from "lucide-react";

import { ButtonLink } from "@/components/ui/button";
import { useDomain } from "@/domain/react";
import { photoChangeEffect } from "@/lib/photo-change-effect";
import { useTinderProfile } from "../TinderProfileProvider";

const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

/**
 * The profile's photos in a scrollable row. The owner sees their own
 * originals; visitors only get the reviewed face-blurred copies the server
 * sends them. Below it, the match rate either side of the latest photo
 * change when there is enough data.
 */
export function ProfilePhotoGallery() {
  const domain = useDomain();
  const { tinderId, usage, events } = useTinderProfile();
  const mediaQuery = useQuery(
    domain.profile.getMedia.queryOptions({ input: { tinderId } }),
  );
  const photos = (mediaQuery.data ?? []).flatMap((m) => {
    const src = m.url ?? m.blurredUrl;
    return src ? [{ id: m.id, src }] : [];
  });
  const effect = photoChangeEffect(usage, events);

  if (photos.length === 0 && !effect) return null;

  return (
    <div className="flex flex-col gap-4">
      {photos.length > 0 && (
        <div className="-mx-6 flex snap-x scroll-px-6 gap-2.5 overflow-x-auto px-6 py-1 [scrollbar-width:thin]">
          {photos.map((p, i) => (
            // eslint-disable-next-line @next/next/no-img-element -- user photos from third-party CDNs
            <img
              key={p.id}
              src={p.src}
              alt={`Photo ${i + 1}`}
              loading="lazy"
              className={`aspect-4/5 w-28 shrink-0 snap-start rounded-[10px] object-cover ${i === 0 ? "ring-primary ring-offset-card ring-2 ring-offset-2" : ""}`}
            />
          ))}
        </div>
      )}

      {effect && (
        <div
          className="flex items-baseline justify-between gap-3 border-t pt-4"
          title={`Match rate in the ${effect.windowDays} days before and after the change. Your export does not say which photo a match saw, so this compares the periods, not the photos.`}
        >
          <p className="ss-label">
            {effect.eventType === "NEW_FIRST_PHOTO"
              ? "New first photo"
              : "New photos"}{" "}
            · {format(effect.changedOn, "MMM yyyy")}
          </p>
          <p className="flex items-baseline gap-1.5">
            <span className="ss-num text-muted-foreground text-xl">
              {pct(effect.before.rate)}
            </span>
            <span className="text-muted-foreground text-xs">to</span>
            <span className="ss-num text-primary text-xl">
              {pct(effect.after.rate)}
            </span>
          </p>
        </div>
      )}
    </div>
  );
}

/** The owner's latest Profile Compare board, at the foot of the profile card. */
export function ProfileCompareRow() {
  const domain = useDomain();
  const { isAnonymous } = useTinderProfile();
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

/** Who the profile says it is, from the export's profile fields. */
export function ProfileFacts() {
  const { profile } = useTinderProfile();
  const interests = (profile.userInterests ?? []).filter(Boolean);
  const lookingFor = [
    profile.interestedInStr,
    profile.ageFilterMin && profile.ageFilterMax
      ? `${profile.ageFilterMin} to ${profile.ageFilterMax}`
      : null,
  ]
    .filter(Boolean)
    .join(", ");
  const work = profile.jobTitleDisplayed
    ? [profile.jobTitle, profile.companyDisplayed ? profile.company : null]
        .filter(Boolean)
        .join(" at ")
    : "";
  const school = profile.schoolDisplayed ? profile.school : null;

  const rows = [
    { label: "Looking for", value: lookingFor },
    { label: "Work", value: work },
    { label: "School", value: school },
  ].filter((r) => r.value);

  return (
    <div className="flex flex-col gap-4 border-t pt-4">
      <div className="flex flex-col gap-1.5">
        <p className="ss-label text-[11px]">Bio</p>
        <p
          className={`line-clamp-3 text-sm leading-6 ${profile.bio?.trim() ? "" : "text-muted-foreground"}`}
        >
          {profile.bio?.trim() || "Empty"}
        </p>
      </div>
      {interests.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="ss-label text-[11px]">Interests</p>
          <div className="flex flex-wrap gap-1.5">
            {interests.map((i) => (
              <span
                key={i}
                className="bg-muted rounded-full px-2.5 py-1 text-xs font-medium"
              >
                {i}
              </span>
            ))}
          </div>
        </div>
      )}
      {rows.length > 0 && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
          {rows.map((r) => (
            <div key={r.label} className="contents">
              <dt className="text-muted-foreground">{r.label}</dt>
              <dd className="truncate">{r.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
