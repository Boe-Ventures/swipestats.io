"use client";

import { differenceInYears, format } from "date-fns";

import { InsightsPageHeader } from "@/app/app/insights/_shared/InsightsPageHeader";

import { useTinderProfile } from "../TinderProfileProvider";

export function TinderPageHeader({ actions }: { actions?: React.ReactNode }) {
  const { profile, tinderId, isOwner } = useTinderProfile();
  const years = differenceInYears(profile.lastDayOnApp, profile.firstDayOnApp);
  const period = `${format(profile.firstDayOnApp, "MMM yyyy")} to ${format(profile.lastDayOnApp, "MMM yyyy")}${years > 0 ? ` · ${years} ${years === 1 ? "year" : "years"}` : ""}`;

  return (
    <InsightsPageHeader
      app="Tinder"
      logo="tinder"
      period={period}
      actions={actions}
      tabs={isOwner ? `/app/insights/tinder/${tinderId}` : undefined}
    />
  );
}
