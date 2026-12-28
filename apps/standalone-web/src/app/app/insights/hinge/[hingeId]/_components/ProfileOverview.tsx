"use client";

import { countryDisplayName } from "@/lib/swipe-rank/country";
import { MapPin, Calendar as CalendarIcon, BadgeCheck } from "lucide-react";
import { ProfileCompareRow } from "@/app/app/insights/_components/ProfileCompareRow";
import { useHingeInsights } from "../HingeInsightsProvider";
import { Card, CardHeader } from "@/components/ui/card";
import { format, intervalToDuration, formatDuration } from "date-fns";

function getGenderDisplay(gender: string | null) {
  switch (gender) {
    case "MALE":
      return { symbol: "♂", text: "Man" };
    case "FEMALE":
      return { symbol: "♀", text: "Woman" };
    default:
      return { symbol: "◦", text: "Person" };
  }
}

export function ProfileOverview({ className }: { className?: string }) {
  const { profile, summary, isOwner, isAnonymous } = useHingeInsights();

  if (!profile) {
    return <div>Loading...</div>;
  }

  const genderDisplay = getGenderDisplay(profile.gender);
  const age = profile.ageAtUpload;

  const from = summary?.firstDay
    ? new Date(`${summary.firstDay}T00:00:00Z`)
    : null;
  const to = summary?.lastDay ? new Date(`${summary.lastDay}T00:00:00Z`) : null;

  return (
    <Card
      className={`overflow-hidden shadow-lg transition-shadow hover:shadow-xl ${isOwner ? "pb-0" : ""} ${className ?? ""}`}
    >
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <h2 className="ss-heading">
                {genderDisplay.text}, {age}
              </h2>
              {profile.selfieVerified && (
                <BadgeCheck className="h-5 w-5 text-blue-500" />
              )}
            </div>
          </div>
        </div>

        {/* Location and Active Period */}
        <div className="text-muted-foreground mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {profile.country && (
            <div className="flex items-center gap-1">
              <MapPin className="h-4 w-4" />
              <span>{countryDisplayName(profile.country)}</span>
            </div>
          )}
          {from && to && (
            <div className="flex items-center gap-1">
              <CalendarIcon className="h-4 w-4" />
              <span>
                {format(from, "MMM yyyy")} to {format(to, "MMM yyyy")},{" "}
                {formatDuration(intervalToDuration({ start: from, end: to }), {
                  format: ["years", "months"],
                  delimiter: ", ",
                }) || "less than a month"}
              </span>
            </div>
          )}
        </div>
      </CardHeader>
      {isOwner && <ProfileCompareRow isAnonymous={isAnonymous} />}
    </Card>
  );
}
