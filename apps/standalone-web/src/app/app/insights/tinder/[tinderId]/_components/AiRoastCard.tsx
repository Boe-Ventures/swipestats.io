"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Flame } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useDomain } from "@/domain/react";
import { useTinderProfile } from "../TinderProfileProvider";
import { RoastDialog } from "./RoastDialog";

/**
 * The AI roast, beside Your Chats. Lists what the roast reads from the
 * profile so the owner knows what it will judge before running it.
 */
export function AiRoastCard() {
  const { tinderId, profile, meta, isAnonymous } = useTinderProfile();
  const domain = useDomain();
  const [dialogOpen, setDialogOpen] = useState(false);

  const roastQuery = useQuery(
    domain.roast.getByProfile.queryOptions({
      input: { tinderProfileId: tinderId },
      ...{ refetchOnWindowFocus: false, enabled: !isAnonymous },
    }),
  );
  const mediaQuery = useQuery(
    domain.profile.getMedia.queryOptions({ input: { tinderId } }),
  );

  const roast = roastQuery.data;
  const photoCount = mediaQuery.data?.length ?? 0;
  const interestCount =
    profile.userInterests?.length ?? profile.interests?.length ?? 0;
  const hasBio = !!profile.bio?.trim();
  const details = Array.isArray(profile.descriptors)
    ? profile.descriptors.length
    : 0;
  const workAndSchool = [
    profile.jobTitleDisplayed ? profile.jobTitle : null,
    profile.schoolDisplayed ? profile.school : null,
  ].filter(Boolean).length;

  const reads = [
    { label: "Photos", value: photoCount ? String(photoCount) : "None" },
    { label: "Bio", value: hasBio ? "Written" : "Empty" },
    {
      label: "Interests",
      value: interestCount ? String(interestCount) : "None",
    },
    { label: "Profile details", value: details ? String(details) : "None" },
    { label: "Job and school", value: workAndSchool ? "Listed" : "Missing" },
    {
      label: "Days of data",
      value: profile.daysInProfilePeriod.toLocaleString(),
    },
  ];

  return (
    <Card className="h-full pb-0">
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5">
            <CardTitle>{roast ? "Your AI roast" : "AI roast"}</CardTitle>
            <CardDescription className={roast ? undefined : "ss-mono text-xs"}>
              {roast?.headline ??
                (meta
                  ? `${(meta.swipeLikesTotal + meta.swipePassesTotal).toLocaleString("en-US")} swipes · ${meta.matchesTotal.toLocaleString("en-US")} matches`
                  : "What it reads from your profile")}
            </CardDescription>
          </div>
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-rose-100 text-rose-600 dark:bg-rose-950 dark:text-rose-400">
            <Flame className="size-4.5" />
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-5">
        <div>
          <p className="ss-label mb-1">What it reads</p>
          <dl>
            {reads.map((r) => (
              <div
                key={r.label}
                className="flex items-center justify-between border-b py-2.5 text-sm last:border-0"
              >
                <dt className="text-muted-foreground">{r.label}</dt>
                <dd className="ss-mono text-[13px]">{r.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </CardContent>
      <div className="mt-auto flex justify-end border-t px-6 py-4">
        <Button variant="outline" onClick={() => setDialogOpen(true)}>
          {roast ? "View your roast" : "Get roasted"}
          <ArrowRight className="size-4" />
        </Button>
      </div>
      <RoastDialog open={dialogOpen} onOpenChange={setDialogOpen} />
    </Card>
  );
}
