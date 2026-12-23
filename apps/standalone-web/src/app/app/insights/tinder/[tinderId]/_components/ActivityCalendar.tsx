"use client";

import { useMemo, useState } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  SelectRoot,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/components/ui/lib/utils";
import { useTinderProfile } from "../TinderProfileProvider";

type MetricKey = "swipes" | "matches" | "messagesSent" | "appOpens";
type Metric = "all" | MetricKey;

const METRICS: { key: MetricKey; label: string }[] = [
  { key: "swipes", label: "Swipes" },
  { key: "matches", label: "Matches" },
  { key: "messagesSent", label: "Messages sent" },
  { key: "appOpens", label: "App opens" },
];

type Day = {
  date: Date;
  swipes: number;
  matches: number;
  messagesSent: number;
  appOpens: number;
};

// Days are stored as UTC dates, so they are named in UTC too.
const monthLabel = new Intl.DateTimeFormat("en-US", {
  month: "short",
  timeZone: "UTC",
});
const dayLabel = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const n = (v: number) => v.toLocaleString("en-US");
// Monday is the first row.
const weekdayIndex = (d: Date) => (d.getUTCDay() + 6) % 7;
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));

/** 0 for none, else 1 to 4 by where the value sits among the year's days. */
function levels(values: number[]) {
  const sorted = values.filter((v) => v > 0).sort((a, b) => a - b);
  const q = (p: number) =>
    sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0;
  const cuts = [q(0.25), q(0.5), q(0.75)];
  return (v: number) =>
    v <= 0 ? 0 : v <= cuts[0]! ? 1 : v <= cuts[1]! ? 2 : v <= cuts[2]! ? 3 : 4;
}

/** SwipeStats red, from quiet to busy. */
const SHADE = ["", "25%", "50%", "75%", "100%"];

/**
 * A year of Tinder activity, one cell a day, Monday to Sunday: the redder the
 * day, the busier it was. "All" weighs the four metrics equally.
 */
export function ActivityCalendar() {
  const { usage } = useTinderProfile();

  const byYear = useMemo(() => {
    const map = new Map<number, Map<string, Day>>();
    for (const u of usage) {
      const key = u.dateStampRaw.slice(0, 10);
      const year = Number(key.slice(0, 4));
      const [y, m, d] = key.split("-").map(Number);
      if (!map.has(year)) map.set(year, new Map());
      map.get(year)!.set(key, {
        date: utc(y!, m! - 1, d!),
        swipes: u.swipeLikes + u.swipePasses,
        matches: u.matches,
        messagesSent: u.messagesSent,
        appOpens: u.appOpens,
      });
    }
    return map;
  }, [usage]);
  const years = [...byYear.keys()].sort((a, b) => b - a);
  const [year, setYear] = useState<number | null>(null);
  const [metric, setMetric] = useState<Metric>("all");
  const activeYear = year ?? years[0];

  const view = useMemo(() => {
    if (activeYear === undefined) return null;
    const days = byYear.get(activeYear) ?? new Map<string, Day>();
    const start = utc(activeYear, 0, 1);
    const end = utc(activeYear, 11, 31);
    const offset = weekdayIndex(start);
    const cells: (Day | null)[] = [];
    for (let i = 0; i < offset; i++) cells.push(null);
    for (let t = start.getTime(); t <= end.getTime(); t += 86_400_000) {
      const date = new Date(t);
      const key = date.toISOString().slice(0, 10);
      cells.push(
        days.get(key) ?? {
          date,
          swipes: 0,
          matches: 0,
          messagesSent: 0,
          appOpens: 0,
        },
      );
    }
    const weeks = Math.ceil(cells.length / 7);
    const list = [...days.values()];
    const total = (k: MetricKey) => list.reduce((s, d) => s + d[k], 0);
    const scale = (k: MetricKey) => levels(list.map((d) => d[k]));
    const totals: Record<MetricKey, number> = {
      swipes: total("swipes"),
      matches: total("matches"),
      messagesSent: total("messagesSent"),
      appOpens: total("appOpens"),
    };
    const level: Record<MetricKey, (v: number) => number> = {
      swipes: scale("swipes"),
      matches: scale("matches"),
      messagesSent: scale("messagesSent"),
      appOpens: scale("appOpens"),
    };

    // Month labels sit over the week that holds the 1st.
    const months = Array.from({ length: 12 }, (_, m) => ({
      label: monthLabel.format(utc(activeYear, m, 1)),
      week: Math.floor((offset + dayOfYear(utc(activeYear, m, 1))) / 7),
    }));

    const active = list.filter((d) => d.swipes > 0);
    let streak = 0;
    let best = 0;
    for (const c of cells) {
      streak = c && c.swipes > 0 ? streak + 1 : 0;
      best = Math.max(best, streak);
    }
    const busiest = [...list].sort((a, b) => b.swipes - a.swipes)[0];
    return {
      cells,
      weeks,
      totals,
      level,
      months,
      stats: {
        active: active.length,
        matchDays: list.filter((d) => d.matches > 0).length,
        messageDays: list.filter((d) => d.messagesSent > 0).length,
        streak: best,
        busiest,
      },
    };
  }, [byYear, activeYear]);

  if (!view || activeYear === undefined) return null;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-4">
          <CardTitle>Activity calendar</CardTitle>
          <SelectRoot
            value={String(activeYear)}
            onValueChange={(v) => v !== null && setYear(Number(v))}
          >
            <SelectTrigger size="sm" className="w-24" aria-label="Year">
              <SelectValue>{activeYear}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {years.map((y) => (
                <SelectItem key={y} value={String(y)}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </SelectRoot>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-wrap gap-2">
          {[{ key: "all" as const, label: "All" }, ...METRICS].map((m) => {
            const on = metric === m.key;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => setMetric(m.key)}
                aria-pressed={on}
                className={cn(
                  "flex h-8 items-center gap-2 rounded-full px-3.5 text-sm font-medium transition-colors",
                  on
                    ? "bg-foreground text-background"
                    : "bg-muted hover:bg-muted/70",
                )}
              >
                {m.label}
                {m.key !== "all" && (
                  <span
                    className={cn(
                      "ss-mono text-xs",
                      on ? "opacity-75" : "text-muted-foreground",
                    )}
                  >
                    {n(view.totals[m.key])}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="overflow-x-auto">
          <div className="grid min-w-[720px] grid-cols-[32px_1fr] gap-x-2">
            <span />
            <div
              className="text-muted-foreground relative h-5 text-[11px]"
              style={{
                display: "grid",
                gridTemplateColumns: `repeat(${view.weeks}, minmax(0, 1fr))`,
              }}
            >
              {view.months.map((m) => (
                <span
                  key={m.label}
                  className="ss-mono"
                  style={{ gridColumnStart: m.week + 1, gridRowStart: 1 }}
                >
                  {m.label}
                </span>
              ))}
            </div>
            <div className="ss-mono text-muted-foreground grid grid-rows-7 gap-[3px] text-[10px]">
              {["Mon", "", "Wed", "", "Fri", "", "Sun"].map((d, i) => (
                <span key={i} className="flex items-center">
                  {d}
                </span>
              ))}
            </div>
            <div
              className="grid grid-flow-col grid-rows-7 gap-[3px]"
              style={{
                gridTemplateColumns: `repeat(${view.weeks}, minmax(0, 1fr))`,
              }}
            >
              {view.cells.map((c, i) =>
                c ? (
                  <DayCell key={i} day={c} metric={metric} level={view.level} />
                ) : (
                  <span key={i} />
                ),
              )}
            </div>
          </div>
        </div>

        <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t pt-4 text-sm">
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            {metric === "all" ? (
              <>
                <Stat label="Active days" value={n(view.stats.active)} />
                <Stat label="Match days" value={n(view.stats.matchDays)} />
                <Stat label="Message days" value={n(view.stats.messageDays)} />
              </>
            ) : (
              <>
                <Stat label="Active days" value={n(view.stats.active)} />
                <Stat
                  label="Longest streak"
                  value={`${n(view.stats.streak)} days`}
                />
                {view.stats.busiest && view.stats.busiest.swipes > 0 && (
                  <Stat
                    label="Busiest day"
                    value={`${dayLabel.format(view.stats.busiest.date)} · ${n(view.stats.busiest.swipes)}`}
                  />
                )}
              </>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            Less
            {SHADE.map((_, l) => (
              <span
                key={l}
                className="bg-muted size-2.5 rounded-[3px]"
                style={shade(l)}
              />
            ))}
            More
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function dayOfYear(d: Date) {
  return Math.round(
    (d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86_400_000,
  );
}

function shade(level: number) {
  if (!level) return undefined;
  return {
    background: `color-mix(in oklch, var(--primary) ${SHADE[level]}, var(--muted))`,
  };
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <span>
      {label}{" "}
      <span className="ss-mono text-foreground font-semibold">{value}</span>
    </span>
  );
}

function DayCell({
  day,
  metric,
  level,
}: {
  day: Day;
  metric: Metric;
  level: Record<MetricKey, (v: number) => number>;
}) {
  const shown =
    metric === "all"
      ? Math.ceil(
          METRICS.reduce((sum, m) => sum + level[m.key](day[m.key]), 0) /
            METRICS.length,
        )
      : level[metric](day[metric]);
  return (
    <span
      title={`${dayLabel.format(day.date)}: ${n(day.swipes)} swipes, ${n(day.matches)} matches, ${n(day.messagesSent)} messages sent, ${n(day.appOpens)} app opens`}
      className="bg-muted aspect-square rounded-[3px]"
      style={shade(shown)}
    />
  );
}
