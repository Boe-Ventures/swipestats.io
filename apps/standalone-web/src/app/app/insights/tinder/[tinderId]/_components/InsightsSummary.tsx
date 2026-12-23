"use client";

import { differenceInYears, format } from "date-fns";

import { InsightsPageHeader } from "@/app/app/insights/_shared/InsightsPageHeader";

import { useTinderProfile } from "../TinderProfileProvider";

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
  const { meta, profile } = useTinderProfile();
  if (!meta) return null;

  const swipes = meta.swipeLikesTotal + meta.swipePassesTotal;
  const chatShare =
    meta.matchesTotal > 0
      ? meta.conversationsWithMessages / meta.matchesTotal
      : 0;
  const years = differenceInYears(profile.lastDayOnApp, profile.firstDayOnApp);
  const period = `${format(profile.firstDayOnApp, "MMM yyyy")} to ${format(profile.lastDayOnApp, "MMM yyyy")}${years > 0 ? ` · ${years} ${years === 1 ? "year" : "years"}` : ""}`;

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
        <InsightsPageHeader
          app="Tinder"
          logo="tinder"
          period={period}
          actions={actions}
        />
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

/** Swipes to conversations as four bars, naming the biggest drop. */
export function MatchStallCard() {
  const { meta } = useTinderProfile();
  if (!meta) return null;
  const swipes = meta.swipeLikesTotal + meta.swipePassesTotal;
  if (swipes === 0) return null;

  const steps = [
    { label: "Swipes", value: swipes, color: "var(--muted-foreground)" },
    {
      label: "Right swipes",
      value: meta.swipeLikesTotal,
      color: "var(--data-likes)",
    },
    {
      label: "Matches",
      value: meta.matchesTotal,
      color: "var(--data-matches)",
    },
    {
      label: "Conversations",
      value: meta.conversationsWithMessages,
      color: "var(--data-opens)",
    },
  ];

  return (
    <section className="bg-card flex flex-col gap-4 self-stretch rounded-xl border p-5 sm:p-6">
      <h2 className="text-base font-semibold">Where matches stall</h2>
      {/* Beside a taller card the bars spread out to fill it. */}
      <div className="flex flex-1 flex-col justify-evenly gap-3">
        {steps.map((s) => (
          <div
            key={s.label}
            className="grid grid-cols-[112px_1fr_64px] items-center gap-3"
          >
            <span className="text-muted-foreground text-sm">{s.label}</span>
            <span className="bg-muted h-2.5 rounded-full">
              <span
                className="block h-2.5 rounded-full"
                style={{
                  width: `${Math.max(1, (s.value / swipes) * 100)}%`,
                  background: s.color,
                }}
              />
            </span>
            <span className="ss-mono text-right text-sm">{n(s.value)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
