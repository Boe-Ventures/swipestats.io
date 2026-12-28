"use client";

import {
  ActivityChart,
  type ActivityMetric,
} from "../../../_shared/ActivityChart";
import { DEFAULT_ACTIVITY_TOOLTIP_LABELS } from "../../../_shared/ActivityTooltipContent";
import { useHingeInsights } from "../HingeInsightsProvider";

const SERIES_LABELS = {
  swipeLikes: "Likes",
  swipePasses: "Skips",
  appOpens: "Days active",
} satisfies Partial<Record<ActivityMetric, string>>;

const TOOLTIP_LABELS = {
  ...DEFAULT_ACTIVITY_TOOLTIP_LABELS,
  swipes: "Likes and skips",
  swipeLikes: "Likes",
  swipePasses: "Skips",
  appOpens: "Days active",
  messages: "Messages",
  messagesSent: "Sent",
  messagesReceived: "Received",
  likeRatio: "Like share",
  sentShare: "Sent share",
};

export function HingeActivityChart() {
  const { profile, summary, events, readonly } = useHingeInsights();
  if (!profile || !summary) return null;

  // Leave out series the exports never provided rather than drawing zeros.
  const hiddenMetrics: ActivityMetric[] = [];
  if (!summary.matchesRecorded) hiddenMetrics.push("matches");
  if (summary.skips === 0) hiddenMetrics.push("swipePasses");
  if (!profile.insights.messagesReceivedFrom)
    hiddenMetrics.push("messagesReceived");

  return (
    <ActivityChart
      usage={profile.insights.usage}
      events={events}
      readonly={readonly}
      title="Hinge activity"
      description={`totals from ${readonly ? "" : "your "}Hinge activity`}
      seriesLabels={SERIES_LABELS}
      tooltipLabels={TOOLTIP_LABELS}
      hiddenMetrics={hiddenMetrics}
    />
  );
}
