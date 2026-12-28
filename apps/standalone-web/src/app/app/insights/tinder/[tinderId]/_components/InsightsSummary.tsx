"use client";

import { useTinderProfile } from "../TinderProfileProvider";
import { TinderPageHeader } from "./TinderPageHeader";

const n = (v: number) => v.toLocaleString("en-US");
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

/** Headline, the four numbers and the period, from the precomputed meta. */
export function InsightsSummary({
  actions,
  compact = false,
}: {
  actions?: React.ReactNode;
  /** Smaller, non-heading version for the marketing demo window. */
  compact?: boolean;
}) {
  const { meta } = useTinderProfile();
  if (!meta) return null;

  const swipes = meta.swipeLikesTotal + meta.swipePassesTotal;
  const chatShare =
    meta.matchesTotal > 0
      ? meta.conversationsWithMessages / meta.matchesTotal
      : 0;

  const cells = [
    {
      label: "Swipes",
      value: n(swipes),
      note: `${n(meta.swipeLikesTotal)} right`,
    },
    {
      label: "Matches",
      value: n(meta.matchesTotal),
      note: `${pct(swipes > 0 ? meta.matchesTotal / swipes : 0)} per swipe`,
    },
    {
      label: "Match rate",
      value: pct(meta.matchRate),
      note: "of right swipes",
      rose: true,
    },
    {
      label: "Conversations",
      value: n(meta.conversationsWithMessages),
      note: `${Math.round(chatShare * 100)}% of matches`,
    },
  ];

  return (
    <div className={compact ? "flex flex-col gap-4" : "flex flex-col gap-7"}>
      {compact ? (
        <div className="flex flex-col gap-1">
          <p className="ss-label text-[10px]">Tinder insights · demo profile</p>
          <p className="text-xl font-bold tracking-tight">
            {n(meta.matchesTotal)} matches from {n(meta.swipeLikesTotal)} right
            swipes
          </p>
        </div>
      ) : (
        <TinderPageHeader actions={actions} />
      )}
      <div
        className={`ss-cells grid-cols-2 ${compact ? "@xl/demo:grid-cols-4" : "lg:grid-cols-4"}`}
      >
        {cells.map((c) => (
          <div
            key={c.label}
            className={`flex flex-col gap-2 ${compact ? "px-4 py-3.5" : "px-5 py-4 sm:px-6 sm:py-5"}`}
          >
            <p className="ss-label text-[11px]">{c.label}</p>
            <p
              className={`ss-num whitespace-nowrap ${compact ? "text-3xl" : "text-3xl sm:text-4xl"} ${c.rose ? "text-primary" : ""}`}
            >
              {c.value}
            </p>
            <p className="ss-mono text-muted-foreground text-xs">{c.note}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
