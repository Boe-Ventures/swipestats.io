"use client";

import { useMemo, useState } from "react";
import { format } from "date-fns";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/components/ui/lib/utils";
import { useTinderProfile } from "../TinderProfileProvider";

type MetricKey = "swipes" | "matches" | "messagesSent" | "appOpens";
type Metric = "all" | MetricKey;

const METRICS: { key: Exclude<Metric, "all">; label: string; color: string }[] =
  [
    { key: "swipes", label: "Swipes", color: "var(--data-likes)" },
    { key: "matches", label: "Matches", color: "var(--data-matches)" },
    { key: "messagesSent", label: "Messages sent", color: "var(--data-sent)" },
    { key: "appOpens", label: "App opens", color: "var(--data-opens)" },
  ];

type Day = {
  date: Date;
  swipes: number;
  matches: number;
  messagesSent: number;
  appOpens: number;
};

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

const SHADE = ["", "20%", "40%", "65%", "100%"];
/** The All view reads as one strong red ramp. */
const ALL_SHADE = ["", "30%", "55%", "80%", "100%"];
const ALL_COLOR = "var(--primary)";

/**
 * A year of Tinder activity, one cell a day, Monday to Sunday. One metric at
 * a time, or "All": swipes shade the cell in SwipeStats red, a white dot
 * marks match days, a dark band marks days you sent messages and a red ring
 * marks days you opened the app without swiping.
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
      label: format(utc(activeYear, m, 1), "MMM"),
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
        openedOnly: list.filter((d) => d.appOpens > 0 && d.swipes === 0).length,
        streak: best,
        busiest,
      },
    };
  }, [byYear, activeYear]);

  if (!view || activeYear === undefined) return null;
  const single = METRICS.find((m) => m.key === metric);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <CardTitle>Activity calendar</CardTitle>
            <CardDescription className="ss-mono text-xs">
              {single
                ? `${single.label} per day · Mon to Sun`
                : "Swipes · matches · messages sent · app opens · Mon to Sun"}
            </CardDescription>
          </div>
          <Select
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
          </Select>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setMetric("all")}
            aria-pressed={metric === "all"}
            className={cn(
              "h-8 rounded-full px-3.5 text-sm font-medium transition-colors",
              metric === "all"
                ? "bg-foreground text-background"
                : "bg-muted hover:bg-muted/70",
            )}
          >
            All
          </button>
          {METRICS.map((m) => {
            const on = metric === m.key;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => setMetric(m.key)}
                aria-pressed={on}
                className={cn(
                  "flex h-8 items-center gap-2 rounded-full px-3.5 text-sm font-medium transition-colors",
                  on ? "text-white" : "bg-muted hover:bg-muted/70",
                )}
                style={on ? { background: m.color } : undefined}
              >
                <span
                  className="size-2 rounded-full"
                  style={{ background: on ? "white" : m.color }}
                />
                {m.label}
                <span
                  className={cn(
                    "ss-mono text-xs",
                    on ? "text-white/85" : "text-muted-foreground",
                  )}
                >
                  {n(view.totals[m.key])}
                </span>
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
                  <DayCell key={i} day={c} metric={metric} view={view} />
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
                <Stat
                  label="Opened, no swipes"
                  value={n(view.stats.openedOnly)}
                />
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
                    value={`${format(view.stats.busiest.date, "EEE MMM d")} · ${n(view.stats.busiest.swipes)}`}
                  />
                )}
              </>
            )}
          </div>
          {metric === "all" ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              <span className="flex items-center gap-1.5">
                Swipes
                {[1, 2, 3, 4].map((l) => (
                  <span
                    key={l}
                    className="size-2.5 rounded-[3px]"
                    style={{ background: shade(ALL_COLOR, l, ALL_SHADE) }}
                  />
                ))}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="bg-primary flex size-2.5 items-center justify-center rounded-[3px]">
                  <span className="size-1 rounded-full bg-white" />
                </span>
                Matches
              </span>
              <span className="flex items-center gap-1.5">
                <span className="bg-muted relative size-2.5 overflow-hidden rounded-[3px]">
                  <span className="bg-foreground absolute inset-x-0 bottom-0 h-[3px]" />
                </span>
                Messages sent
              </span>
              <span className="flex items-center gap-1.5">
                <span className="border-primary size-2.5 rounded-[3px] border-[1.5px]" />
                Opened, no swipes
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-xs">
              Less
              {[0, 1, 2, 3, 4].map((l) => (
                <span
                  key={l}
                  className="bg-muted size-2.5 rounded-[3px]"
                  style={
                    l ? { background: shade(single!.color, l) } : undefined
                  }
                />
              ))}
              More
            </div>
          )}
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

function shade(color: string, level: number, steps = SHADE) {
  return `color-mix(in oklch, ${color} ${steps[level]}, var(--muted))`;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <span>
      {label}{" "}
      <span className="ss-mono text-foreground font-semibold">{value}</span>
    </span>
  );
}

type View = {
  level: Record<Exclude<Metric, "all">, (v: number) => number>;
};

function DayCell({
  day,
  metric,
  view,
}: {
  day: Day;
  metric: Metric;
  view: View;
}) {
  const title = `${format(day.date, "EEE MMM d")}: ${n(day.swipes)} swipes, ${n(day.matches)} matches, ${n(day.messagesSent)} messages sent, ${n(day.appOpens)} app opens`;
  if (metric !== "all") {
    const m = METRICS.find((x) => x.key === metric)!;
    const l = view.level[metric](day[metric]);
    return (
      <span
        title={title}
        className="bg-muted aspect-square rounded-[3px]"
        style={l ? { background: shade(m.color, l) } : undefined}
      />
    );
  }
  const l = view.level.swipes(day.swipes);
  const openedOnly = day.appOpens > 0 && day.swipes === 0;
  return (
    <span
      title={title}
      className={cn(
        "bg-muted relative flex aspect-square items-center justify-center overflow-hidden rounded-[3px]",
        openedOnly && "border-primary border-[1.5px]",
      )}
      style={l ? { background: shade(ALL_COLOR, l, ALL_SHADE) } : undefined}
    >
      {day.matches > 0 && (
        <span
          className={cn(
            "rounded-full",
            l ? "bg-white" : "bg-primary",
            day.matches >= 3 ? "size-[40%]" : "size-[24%]",
          )}
        />
      )}
      {day.messagesSent > 0 && (
        <span className="bg-foreground/80 absolute inset-x-0 bottom-0 h-[18%]" />
      )}
    </span>
  );
}
