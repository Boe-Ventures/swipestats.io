"use client";

import { format } from "date-fns";

import { useTinderProfile } from "../TinderProfileProvider";

const n = (v: number) => v.toLocaleString("en-US");
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

/** Headline, the five numbers and the period, from the precomputed meta. */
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
  const perMatch =
    meta.matchesTotal > 0
      ? Math.max(1, Math.round(meta.swipeLikesTotal / meta.matchesTotal))
      : null;
  const chatShare =
    meta.matchesTotal > 0
      ? meta.conversationsWithMessages / meta.matchesTotal
      : 0;
  const period = `${format(profile.firstDayOnApp, "MMM yyyy")} to ${format(profile.lastDayOnApp, "MMM yyyy")}`;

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
    {
      label: "Days swiping",
      value: n(meta.daysActive),
      note: `${meta.swipesPerDay.toFixed(1)} swipes a day`,
    },
  ];

  return (
    <div className={compact ? "flex flex-col gap-4" : "flex flex-col gap-7"}>
      {compact ? (
        <div className="flex flex-col gap-1">
          <p className="ss-label text-[10px]">Dashboard · demo profile</p>
          <p className="text-xl font-bold tracking-tight">
            {n(meta.matchesTotal)} matches from {n(meta.swipeLikesTotal)} right
            swipes
          </p>
        </div>
      ) : (
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="flex max-w-3xl flex-col gap-4">
            <p className="ss-label">Tinder · {period}</p>
            <h1 className="ss-title">
              {n(meta.matchesTotal)} matches from {n(meta.swipeLikesTotal)}{" "}
              right swipes.
            </h1>
            {perMatch && (
              <p className="ss-lede">
                About one match for every {perMatch} right{" "}
                {perMatch === 1 ? "swipe" : "swipes"}.
              </p>
            )}
          </div>
          {actions}
        </div>
      )}
      <div className="ss-cells grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        {cells.map((c) => (
          <div
            key={c.label}
            className={`flex flex-col gap-2 max-sm:last:col-span-2 ${compact ? "px-4 py-3.5" : "px-5 py-4 sm:px-6 sm:py-5"}`}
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
  // Biggest relative drop between consecutive steps, ignoring the swipe-to-like
  // step (that one is a choice, not a stall).
  const drops = steps.slice(1).map((s, i) => ({
    from: steps[i]!.label,
    to: s.label,
    keep: steps[i]!.value > 0 ? s.value / steps[i]!.value : 1,
  }));
  const worst = drops.slice(1).sort((a, b) => a.keep - b.keep)[0];

  return (
    <section className="bg-card flex flex-col gap-4 rounded-xl border p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">Where matches stall</h2>
        {worst && (
          <p className="ss-mono text-muted-foreground text-xs">
            Biggest drop: {worst.from.toLowerCase()} to {worst.to.toLowerCase()}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-3">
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
