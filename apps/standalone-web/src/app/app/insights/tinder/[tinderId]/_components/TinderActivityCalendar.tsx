"use client";

import { useMemo } from "react";

import {
  ActivityCalendar,
  metricViews,
} from "../../../_shared/ActivityCalendar";
import { useTinderProfile } from "../TinderProfileProvider";

const METRICS = [
  { key: "swipes", label: "Swipes" },
  { key: "matches", label: "Matches" },
  { key: "messagesSent", label: "Messages sent" },
  { key: "appOpens", label: "App opens" },
];

export function TinderActivityCalendar() {
  const { usage, isOwner, readonly } = useTinderProfile();
  const views = useMemo(
    () =>
      metricViews(
        usage.map((d) => {
          const swipes = d.swipeLikes + d.swipePasses;
          return {
            date: d.dateStampRaw.slice(0, 10),
            active: swipes > 0,
            values: {
              swipes,
              matches: d.matches,
              messagesSent: d.messagesSent,
              appOpens: d.appOpens,
            },
          };
        }),
        METRICS,
        "var(--primary)",
      ),
    [usage],
  );
  return (
    <ActivityCalendar
      views={views}
      upload={
        isOwner && !readonly
          ? { href: "/upload/tinder", label: "Upload Tinder data" }
          : undefined
      }
    />
  );
}
