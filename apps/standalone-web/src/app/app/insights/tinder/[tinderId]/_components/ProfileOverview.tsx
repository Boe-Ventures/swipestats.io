"use client";

import { MapPin, Calendar as CalendarIcon } from "lucide-react";
import { useTinderProfile } from "../TinderProfileProvider";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { format, intervalToDuration, formatDuration } from "date-fns";

function getGenderDisplay(gender: string) {
  switch (gender) {
    case "MALE":
      return { symbol: "♂", text: "Man" };
    case "FEMALE":
      return { symbol: "♀", text: "Woman" };
    default:
      return { symbol: "◦", text: "Person" };
  }
}

/**
 * Who the profile is and how long it ran. Pages that already show the
 * headline numbers hide the stats; the hero demo passes its photos in.
 */
export function ProfileOverview({
  className,
  showStats = true,
  photos,
  footer,
}: {
  className?: string;
  showStats?: boolean;
  photos?: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const { profile, meta } = useTinderProfile();

  if (!profile) {
    return <div>Loading...</div>;
  }

  const globalMeta = meta;
  const genderDisplay = getGenderDisplay(profile.gender);
  const age = profile.ageAtUpload;

  return (
    <Card className={`gap-5 self-stretch ${className ?? ""}`}>
      <CardHeader className="pb-0">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1">
            <h2 className="ss-heading">
              {genderDisplay.text}, {age}
            </h2>
          </div>
        </div>

        {/* Where they are; the join date only stands in when that is unknown. */}
        <div className="text-muted-foreground mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {profile.city ? (
            <div className="flex items-center gap-1">
              <MapPin className="h-4 w-4" />
              <span>
                {profile.city}
                {profile.region && `, ${profile.region}`}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1">
              <CalendarIcon className="h-4 w-4" />
              <span>
                {profile.createDateSource === "INFERRED_FROM_USAGE"
                  ? "Observed since"
                  : "Joined"}{" "}
                {format(profile.createDate, "MMM d, yyyy")}
              </span>
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-5">
        {photos}

        {/* Main Stats - Compact Row */}
        {showStats && (
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:gap-x-6 xl:grid-cols-4">
            <StatItem
              label="Total Swipes"
              value={
                globalMeta
                  ? (
                      (globalMeta.swipeLikesTotal ?? 0) +
                      (globalMeta.swipePassesTotal ?? 0)
                    ).toLocaleString()
                  : "N/A"
              }
            />
            <StatItem
              label="Matches"
              value={
                globalMeta?.matchesTotal != null
                  ? globalMeta.matchesTotal.toLocaleString()
                  : "N/A"
              }
            />
            <StatItem
              label="Messages Sent"
              description="Messages sent recorded in Tinder's usage history."
              value={
                globalMeta?.messagesSentTotal != null
                  ? globalMeta.messagesSentTotal.toLocaleString()
                  : "N/A"
              }
            />
            <StatItem
              label="Match Rate"
              value={
                globalMeta?.matchRate != null
                  ? `${(globalMeta.matchRate * 100).toFixed(1)}%`
                  : "N/A"
              }
            />
          </div>
        )}

        {/* Profile Period - Compact */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <div>
            <span className="text-muted-foreground font-medium">
              Profile Period
            </span>
            <span className="ml-2">
              {profile.firstDayOnApp.toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}{" "}
              -{" "}
              {profile.lastDayOnApp.toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </span>
          </div>
          <div>
            <span className="text-muted-foreground font-medium">
              On Tinder for
            </span>
            <span className="ml-2 font-bold">
              {formatDuration(
                intervalToDuration({
                  start: profile.firstDayOnApp,
                  end: profile.lastDayOnApp,
                }),
                { format: ["years", "months"], delimiter: ", " },
              )}
            </span>
          </div>
        </div>
      </CardContent>
      {footer && <div className="mt-auto -mb-6">{footer}</div>}
    </Card>
  );
}

function StatItem({
  label,
  value,
  description,
}: {
  label: string;
  value: string;
  description?: string;
}) {
  return (
    <div className="flex min-w-0 flex-col">
      <p
        className="text-muted-foreground text-sm font-medium"
        title={description}
      >
        {label}
      </p>
      <p className="mt-auto text-2xl font-bold tabular-nums">{value}</p>
    </div>
  );
}
