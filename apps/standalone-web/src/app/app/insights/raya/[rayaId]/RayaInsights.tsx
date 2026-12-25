"use client";

import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";

import { useDomain } from "@/domain/react";
import { formatPercent } from "@/lib/hinge/insights-summary";
import type { RayaUsage } from "@/server/db/schema";

import { HingeSection } from "../../hinge/[hingeId]/_components/HingeInsightsSummary";
import {
  ActivityChart,
  type ActivityMetric,
} from "../../_shared/ActivityChart";
import { DEFAULT_ACTIVITY_TOOLTIP_LABELS } from "../../_shared/ActivityTooltipContent";
import { LikeHeatmap } from "../../_shared/LikeHeatmap";
import { InsightsNextRow } from "../../_shared/InsightsNextRow";
import { InsightsPageHeader } from "../../_shared/InsightsPageHeader";
import { RayaMessages, type RayaMessageDay } from "./RayaMessages";

const n = (v: number) => v.toLocaleString("en-US");
const month = (day: string) => format(new Date(`${day}T00:00:00`), "MMM yyyy");

const SERIES_LABELS = { swipeLikes: "Likes", swipePasses: "Passes" };
const TOOLTIP_LABELS = {
  ...DEFAULT_ACTIVITY_TOOLTIP_LABELS,
  swipes: "Likes and passes",
  swipeLikes: "Likes",
  swipePasses: "Passes",
};
/** Raya exports neither app opens nor received messages. */
const HIDDEN_METRICS: ActivityMetric[] = ["appOpens", "messagesReceived"];

/** The owner's Raya page, in the same layout as Hinge. */
export function RayaInsights({
  usage,
  messageDays,
  facts,
}: {
  usage: RayaUsage[];
  /** Newest first. */
  messageDays: RayaMessageDay[];
  facts: [string, string][];
}) {
  const domain = useDomain();
  const events = useQuery(
    domain.event.list.queryOptions({
      input: undefined,
      refetchOnWindowFocus: false,
    }),
  );

  const total = (
    key: "swipeLikes" | "swipePasses" | "matches" | "messagesSent",
  ) => usage.reduce((sum, day) => sum + day[key], 0);
  const likes = total("swipeLikes");
  const passes = total("swipePasses");
  const matches = total("matches");
  const sent = total("messagesSent");
  const first = usage[0]?.dateStampRaw.slice(0, 10);
  const last = usage.at(-1)?.dateStampRaw.slice(0, 10);

  const cells = [
    {
      label: "Likes",
      value: n(likes),
      note: `${n(passes)} passes`,
    },
    {
      label: "Match rate",
      value: formatPercent(likes > 0 ? matches / likes : null),
      note: `${n(matches)} of ${n(likes)} likes`,
      rose: true,
    },
    { label: "Messages sent", value: n(sent), note: "Raya leaves out replies" },
    {
      label: "Days active",
      value: n(usage.length),
      note:
        usage.length > 0
          ? `${(likes / usage.length).toFixed(1)} likes a day while active`
          : "",
    },
  ];

  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      <InsightsPageHeader
        app="Raya"
        logo="raya"
        period={first && last ? `${month(first)} to ${month(last)}` : null}
      />
      <div className="ss-cells grid-cols-2 lg:grid-cols-4">
        {cells.map((c) => (
          <div
            key={c.label}
            className="flex flex-col gap-2 px-5 py-4 sm:px-6 sm:py-5"
          >
            <p className="ss-label text-[11px]">{c.label}</p>
            <p
              className={`ss-num text-3xl whitespace-nowrap sm:text-4xl ${c.rose ? "text-primary" : ""}`}
            >
              {c.value}
            </p>
            <p className="ss-mono text-muted-foreground text-xs">{c.note}</p>
          </div>
        ))}
      </div>

      <ActivityChart
        usage={usage.map((day) => ({
          ...day,
          appOpens: 0,
          messagesReceived: 0,
        }))}
        events={events.data ?? []}
        readonly={false}
        title="Raya activity"
        description="totals from your Raya activity"
        seriesLabels={SERIES_LABELS}
        tooltipLabels={TOOLTIP_LABELS}
        hiddenMetrics={HIDDEN_METRICS}
      />

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <HingeSection title="Profile">
          <Facts items={facts} />
        </HingeSection>
        <LikeHeatmap likeTimes={usage.flatMap((day) => day.likeTimes ?? [])} />
      </div>

      <RayaMessages days={messageDays} />

      <InsightsNextRow
        app="raya"
        dataTo={last ? new Date(`${last}T00:00:00`) : null}
      />
    </div>
  );
}

function Facts({ items }: { items: [string, string][] }) {
  return (
    <dl className="divide-y text-sm">
      {items.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-6 py-2.5">
          <dt className="text-muted-foreground shrink-0">{label}</dt>
          <dd className="text-right">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
