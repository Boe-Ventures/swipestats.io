"use client";

import { useMemo } from "react";

import {
  ActivityCalendar,
  metricViews,
} from "../../../_shared/ActivityCalendar";
import {
  HINGE_COLOR,
  LIKE_METRICS,
  likeDays,
} from "../../../_shared/like-days";
import { useHingeInsights } from "../HingeInsightsProvider";

export function HingeActivityCalendar() {
  const { profile, summary, isOwner, readonly } = useHingeInsights();
  const views = useMemo(
    () =>
      metricViews(
        likeDays(profile?.insights.usage ?? []),
        // A Hinge CSV has no match data, so leave the chip out.
        summary?.matchesRecorded
          ? LIKE_METRICS
          : LIKE_METRICS.filter((m) => m.key !== "matches"),
        HINGE_COLOR,
      ),
    [profile, summary],
  );
  return (
    <ActivityCalendar
      views={views}
      upload={
        isOwner && !readonly
          ? { href: "/upload/hinge", label: "Upload Hinge data" }
          : undefined
      }
    />
  );
}
