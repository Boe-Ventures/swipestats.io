"use client";

import { ActivityChart } from "@/app/app/insights/_shared/ActivityChart";
import { useTinderProfile } from "../../TinderProfileProvider";

export function MasterActivityChart() {
  const { usage, events, readonly } = useTinderProfile();

  return (
    <ActivityChart
      usage={usage ?? []}
      events={events}
      readonly={readonly}
      title="Swipe Activity"
      description={`totals from ${readonly ? "" : "your "}Tinder activity`}
    />
  );
}
