"use client";

import { useMemo, useState } from "react";
import { Upload } from "lucide-react";

import { ButtonLink } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  SelectRoot,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/components/ui/lib/utils";

/** One day in one app. The date is YYYY-MM-DD, days without data can be left out. */
export type CalendarDay = {
  date: string;
  active: boolean;
  values: Record<string, number>;
};
export type CalendarMetric = { key: string; label: string };
/** One chip above the grid: which days it reads, what it counts, its colour. */
export type CalendarView = {
  key: string;
  label: string;
  days: CalendarDay[];
  metrics: CalendarMetric[];
  color: string;
  /** Shows the colour on the chip, for views that differ by app. */
  swatch?: boolean;
};

type Cell = { date: Date; shade: number; summary: string };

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

/** Share of the view's colour, from quiet to busy. */
const SHADE = ["", "25%", "50%", "75%", "100%"];

/** Days of several apps added together, one row per date. */
export function mergeDays(lists: CalendarDay[][]): CalendarDay[] {
  const byDate = new Map<string, CalendarDay>();
  for (const day of lists.flat()) {
    const sum = byDate.get(day.date);
    if (!sum) {
      byDate.set(day.date, { ...day, values: { ...day.values } });
      continue;
    }
    sum.active ||= day.active;
    for (const [key, v] of Object.entries(day.values))
      sum.values[key] = (sum.values[key] ?? 0) + v;
  }
  return [...byDate.values()];
}

/** The "All" chip, then one chip per metric, for a single app. */
export function metricViews(
  days: CalendarDay[],
  metrics: CalendarMetric[],
  color: string,
): CalendarView[] {
  return [
    { key: "all", label: "All", days, metrics, color },
    ...metrics.map((m) => ({ ...m, days, metrics: [m], color })),
  ];
}

/**
 * A year of activity, one cell a day, Monday to Sunday: the stronger the
 * colour, the busier the day. A view with several metrics weighs them equally.
 * The first view holds every day, so it decides which years are offered.
 */
export function ActivityCalendar({
  views,
  upload,
}: {
  views: CalendarView[];
  /** Shown for a year without data. Leave out for visitors. */
  upload?: { href: string; label: string };
}) {
  const today = new Date().toISOString().slice(0, 10);
  const currentYear = Number(today.slice(0, 4));
  const todayUtc = Date.parse(today);

  const [viewKey, setViewKey] = useState(views[0]!.key);
  const [year, setYear] = useState<number | null>(null);
  const current = views.find((v) => v.key === viewKey) ?? views[0]!;
  const allDays = views[0]!.days;

  const { years, defaultYear, recorded } = useMemo(() => {
    const recorded = new Set<number>();
    let latestActivity = 0;
    for (const day of allDays) {
      if (day.date > today) continue;
      const y = Number(day.date.slice(0, 4));
      recorded.add(y);
      if (day.active || Object.values(day.values).some((v) => v > 0))
        latestActivity = Math.max(latestActivity, y);
    }
    const years = [...recorded].sort((a, b) => b - a);
    const defaultYear = latestActivity || years[0] || currentYear;
    if (!recorded.has(currentYear)) years.unshift(currentYear);
    return { years, defaultYear, recorded };
  }, [allDays, today, currentYear]);
  const activeYear = year ?? defaultYear;
  const empty = !recorded.has(activeYear);
  const hasFutureDays = utc(activeYear, 11, 31).getTime() > todayUtc;

  const view = useMemo(() => {
    const { metrics } = current;
    const list = current.days.filter(
      (d) => d.date.startsWith(`${activeYear}-`) && d.date <= today,
    );
    const byDate = new Map(list.map((d) => [d.date, d]));
    const scales = metrics.map((m) => ({
      key: m.key,
      level: levels(list.map((d) => d.values[m.key] ?? 0)),
    }));
    const start = utc(activeYear, 0, 1);
    const end = utc(activeYear, 11, 31);
    const offset = weekdayIndex(start);
    const single = metrics.length === 1 ? metrics[0]! : null;
    const cells: (Cell | null)[] = Array.from({ length: offset }, () => null);
    let streak = 0;
    let longest = 0;
    let busiest: { date: Date; value: number } | null = null;
    for (let t = start.getTime(); t <= end.getTime(); t += 86_400_000) {
      const date = new Date(t);
      const values = byDate.get(date.toISOString().slice(0, 10))?.values ?? {};
      cells.push({
        date,
        shade: Math.ceil(
          scales.reduce((s, m) => s + m.level(values[m.key] ?? 0), 0) /
            scales.length,
        ),
        summary: metrics
          .map((m) => `${n(values[m.key] ?? 0)} ${m.label.toLowerCase()}`)
          .join(", "),
      });
      if (single) {
        const value = values[single.key] ?? 0;
        streak = value > 0 ? streak + 1 : 0;
        longest = Math.max(longest, streak);
        if (value > (busiest?.value ?? 0)) busiest = { date, value };
      }
    }
    const daysWith = (key: string) =>
      n(list.filter((d) => (d.values[key] ?? 0) > 0).length);

    // Month labels sit over the week that holds the 1st.
    const months = Array.from({ length: 12 }, (_, m) => ({
      label: monthLabel.format(utc(activeYear, m, 1)),
      week: Math.floor((offset + dayOfYear(utc(activeYear, m, 1))) / 7),
    }));

    const stats: [string, string][] = single
      ? [
          [`Days with ${single.label.toLowerCase()}`, daysWith(single.key)],
          ["Longest streak", `${n(longest)} ${longest === 1 ? "day" : "days"}`],
        ]
      : [["Active days", n(list.filter((d) => d.active).length)]];
    if (busiest)
      stats.push([
        "Busiest day",
        `${dayLabel.format(busiest.date)} · ${n(busiest.value)}`,
      ]);
    if (!single) {
      if (metrics.some((m) => m.key === "matches"))
        stats.push(["Match days", daysWith("matches")]);
      if (metrics.some((m) => m.key === "messagesSent"))
        stats.push(["Message days", daysWith("messagesSent")]);
    }
    return {
      cells,
      weeks: Math.ceil(cells.length / 7),
      months,
      stats,
      noData: !list.length,
    };
  }, [current, activeYear, today]);

  /** A metric's chip carries its total for the year. */
  const chipTotal = (v: CalendarView) =>
    v.metrics.length === 1
      ? n(
          v.days.reduce(
            (sum, d) =>
              d.date.startsWith(`${activeYear}-`) && d.date <= today
                ? sum + (d.values[v.metrics[0]!.key] ?? 0)
                : sum,
            0,
          ),
        )
      : null;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-4">
          <CardTitle className="text-lg @sm/card-header:text-2xl">
            Activity calendar
          </CardTitle>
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
        {empty ? (
          <div
            className="flex flex-wrap items-center justify-between gap-3"
            role="status"
          >
            {upload ? (
              <>
                <p className="text-muted-foreground text-sm">
                  Upload newer data to see your {activeYear} activity.
                </p>
                <ButtonLink href={upload.href} size="sm">
                  <Upload className="size-4" />
                  {upload.label}
                </ButtonLink>
              </>
            ) : (
              <p className="text-muted-foreground text-sm">
                No activity data available for {activeYear}.
              </p>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {views.map((v) => {
              const on = v.key === current.key;
              const total = chipTotal(v);
              return (
                <button
                  key={v.key}
                  type="button"
                  onClick={() => setViewKey(v.key)}
                  aria-pressed={on}
                  className={cn(
                    "flex h-8 items-center gap-2 rounded-full px-3.5 text-sm font-medium transition-colors",
                    on
                      ? "bg-foreground text-background"
                      : "bg-muted hover:bg-muted/70",
                  )}
                >
                  {v.swatch && (
                    <span
                      className="border-background size-2.5 rounded-[3px] border"
                      style={{ background: v.color }}
                    />
                  )}
                  {v.label}
                  {total !== null && (
                    <span
                      className={cn(
                        "ss-mono text-xs",
                        on ? "opacity-75" : "text-muted-foreground",
                      )}
                    >
                      {total}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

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
                  <DayCell
                    key={i}
                    cell={c}
                    color={current.color}
                    empty={view.noData}
                    future={c.date.getTime() > todayUtc}
                  />
                ) : (
                  <span key={i} />
                ),
              )}
            </div>
          </div>
        </div>

        <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t pt-4 text-sm">
          {!view.noData && (
            <div className="flex flex-wrap gap-x-6 gap-y-1">
              {view.stats.map(([label, value]) => (
                <Stat key={label} label={label} value={value} />
              ))}
            </div>
          )}
          <div className="flex items-center gap-1.5 text-xs">
            {hasFutureDays && (
              <span className="mr-3 flex items-center gap-1.5">
                <span className="border-border size-2.5 rounded-[3px] border" />
                Future
              </span>
            )}
            {view.noData ? (
              <>
                <span className="bg-muted size-2.5 rounded-[3px]" />
                No data
              </>
            ) : (
              <>
                Less
                {SHADE.map((_, l) => (
                  <span
                    key={l}
                    className="bg-muted size-2.5 rounded-[3px]"
                    style={shade(l, current.color)}
                  />
                ))}
                More
              </>
            )}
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

function shade(level: number, color: string) {
  if (!level) return undefined;
  return {
    background: `color-mix(in oklch, ${color} ${SHADE[level]}, var(--muted))`,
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
  cell,
  color,
  empty,
  future,
}: {
  cell: Cell;
  color: string;
  empty: boolean;
  future: boolean;
}) {
  const note = future ? "Future" : empty ? "No data" : cell.summary;
  return (
    <span
      title={`${dayLabel.format(cell.date)}: ${note}`}
      className={cn(
        "aspect-square rounded-[3px]",
        future ? "border-border border" : "bg-muted",
      )}
      style={future || empty ? undefined : shade(cell.shade, color)}
    />
  );
}
