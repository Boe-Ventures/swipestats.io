"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { format } from "date-fns";

import { AppLogo } from "@/components/AppLogo";
import { InsightsChatTrigger } from "@/components/assistant/InsightsChatShell";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/components/ui/lib/utils";
import { useDomain } from "@/domain/react";
import { summarizeHingeUsage } from "@/lib/hinge/insights-summary";

import {
  ActivityCalendar,
  mergeDays,
  type CalendarView,
} from "../_shared/ActivityCalendar";
import { HINGE_COLOR, LIKE_METRICS, likeDays } from "../_shared/like-days";
import { InsightsPageHeader } from "../_shared/InsightsPageHeader";

const n = (v: number) => v.toLocaleString("en-US");
const pct = (v: number | null) =>
  v === null ? "N/A" : `${(v * 100).toFixed(1)}%`;

const APPS = {
  tinder: { label: "Tinder", color: "var(--data-matches)" },
  hinge: { label: "Hinge", color: HINGE_COLOR },
  raya: { label: "Raya", color: "var(--foreground)" },
} as const;
type AppKey = keyof typeof APPS;

type AppRow = {
  app: AppKey;
  href: string;
  period: readonly [Date | null, Date | null];
  likes: number;
  /** Null when the export has no match data (Hinge CSV). */
  matches: number | null;
  likedMatches: number;
  matchableLikes: number;
  /** Null when the export has no conversations (Raya). */
  conversations: number | null;
  /** Conversations that belong to a counted match. */
  matchedConversations: number | null;
  messagesSent: number;
};
type CountKey = Exclude<keyof AppRow, "app" | "href" | "period">;

type Quarter = Record<AppKey, number> & {
  key: string;
  year: number;
  q: number;
};

const quarterTotal = (q: Quarter) => q.tinder + q.hinge + q.raya;

function quarterOf(dateRaw: string) {
  const year = Number(dateRaw.slice(0, 4));
  const month = Number(dateRaw.slice(5, 7));
  return { year, q: Math.floor((month - 1) / 3) + 1 };
}

/**
 * Every uploaded app on one page: combined totals, matches per quarter with
 * which app was in use, and the apps side by side.
 */
export function AllAppsInsights() {
  const domain = useDomain();
  const profiles = useQuery(
    domain.user.getUploadedProfiles.queryOptions({ input: undefined }),
  );
  const tinder = profiles.data?.tinder[0];
  const hingeRef = profiles.data?.hinge[0];
  const raya = profiles.data?.raya[0];
  const tinderUsage = useQuery(
    domain.profile.getUsage.queryOptions({
      input: { tinderId: tinder?.tinderId ?? "" },
      enabled: !!tinder,
    }),
  );
  const hinge = useQuery(
    domain.hingeProfile.getWithStats.queryOptions({
      input: { hingeId: hingeRef?.hingeId ?? "" },
      enabled: !!hingeRef,
    }),
  );
  const events = useQuery(domain.event.list.queryOptions({ input: undefined }));

  const loading =
    profiles.isLoading ||
    (!!tinder && tinderUsage.isLoading) ||
    (!!hingeRef && hinge.isLoading);

  const data = useMemo(() => {
    if (loading) return null;
    const t = tinder?.stats ?? null;
    const h = hinge.data
      ? summarizeHingeUsage(hinge.data.insights.usage)
      : null;
    const tUsage = tinderUsage.data ?? [];
    const hUsage = hinge.data?.insights.usage ?? [];
    const rUsage = raya?.usage ?? [];

    // Quarters from the first to the last day any app recorded.
    const days = [
      ...tUsage.map((d) => d.dateStampRaw.slice(0, 10)),
      ...hUsage.map((d) => d.dateStampRaw.slice(0, 10)),
      ...rUsage.map((d) => d.dateStampRaw.slice(0, 10)),
    ].sort();
    const quarters: Quarter[] = [];
    if (days.length) {
      const first = quarterOf(days[0]!);
      const last = quarterOf(days.at(-1)!);
      for (
        let y = first.year, q = first.q;
        y < last.year || (y === last.year && q <= last.q);
        q === 4 ? (y++, (q = 1)) : q++
      ) {
        quarters.push({
          key: `${y}-Q${q}`,
          year: y,
          q,
          tinder: 0,
          hinge: 0,
          raya: 0,
        });
      }
    }
    const index = new Map(quarters.map((q, i) => [q.key, i]));
    const add = (app: AppKey, dateRaw: string, v: number, active: boolean) => {
      const { year, q } = quarterOf(dateRaw);
      const row = quarters[index.get(`${year}-Q${q}`)!];
      if (!row) return;
      row[app] += v;
      if (active) presence[app].add(row.key);
    };
    const presence: Record<AppKey, Set<string>> = {
      tinder: new Set(),
      hinge: new Set(),
      raya: new Set(),
    };
    for (const d of tUsage)
      add(
        "tinder",
        d.dateStampRaw,
        d.matches,
        d.swipeLikes + d.swipePasses + d.appOpens > 0,
      );
    for (const d of hUsage) add("hinge", d.dateStampRaw, d.matches, true);
    for (const d of rUsage) add("raya", d.dateStampRaw, d.matches, true);

    const best = [...quarters].sort(
      (a, b) => quarterTotal(b) - quarterTotal(a),
    )[0];

    const rows: AppRow[] = [];
    if (t && tinder) {
      rows.push({
        app: "tinder",
        href: `/app/insights/tinder/${tinder.tinderId}`,
        period: [tinder.firstDayOnApp, tinder.lastDayOnApp],
        likes: t.swipeLikesTotal,
        matches: t.matchesTotal,
        likedMatches: t.matchesTotal,
        matchableLikes: t.swipeLikesTotal,
        conversations: t.conversationsWithMessages,
        matchedConversations: t.conversationsWithMessages,
        messagesSent: t.messagesSentTotal,
      });
    }
    if (h && hingeRef) {
      rows.push({
        app: "hinge",
        href: `/app/insights/hinge/${hingeRef.hingeId}`,
        period: [
          h.firstDay ? new Date(h.firstDay) : null,
          h.lastDay ? new Date(h.lastDay) : null,
        ],
        likes: h.likes,
        matches: h.matchesRecorded ? h.matches : null,
        likedMatches: h.likedMatches,
        matchableLikes: h.matchableLikes,
        conversations: h.conversations,
        // A Hinge CSV has conversations but no matches, so only the matched
        // ones count toward the match to conversation rate.
        matchedConversations: h.matchedConversations,
        messagesSent: h.messagesSent,
      });
    }
    if (raya) {
      rows.push({
        app: "raya",
        href: `/app/insights/raya/${raya.rayaId}`,
        period: [raya.firstDayOnApp, raya.lastDayOnApp],
        likes: raya.stats.swipeLikesTotal,
        matches: raya.stats.matchesTotal,
        likedMatches: raya.stats.matchesTotal,
        matchableLikes: raya.stats.swipeLikesTotal,
        // Raya exports sent messages without saying which match they went to.
        conversations: null,
        matchedConversations: null,
        messagesSent: raya.stats.messagesSentTotal,
      });
    }

    const sumOf = (from: AppRow[], k: CountKey) =>
      from.reduce((s, r) => s + (r[k] ?? 0), 0);
    const sum = (k: CountKey) => sumOf(rows, k);
    const withChats = rows.filter((r) => r.conversations !== null);
    const appsIn = (q: Quarter) =>
      rows.filter((r) => presence[r.app].has(q.key)).map((r) => r.app);
    const isDate = (d: Date | null): d is Date => d !== null;
    const starts = rows.map((r) => r.period[0]).filter(isDate);
    const ends = rows.map((r) => r.period[1]).filter(isDate);

    return {
      rows,
      quarters,
      presence,
      shared: quarters.filter((q) => appsIn(q).length > 1).length,
      only: rows.map((r) => ({
        app: r.app,
        count: quarters.filter((q) => {
          const apps = appsIn(q);
          return apps.length === 1 && apps[0] === r.app;
        }).length,
      })),
      best,
      start: starts.length ? new Date(Math.min(...starts.map(Number))) : null,
      end: ends.length ? new Date(Math.max(...ends.map(Number))) : null,
      totals: {
        likes: sum("likes"),
        matches: sum("matches"),
        likedMatches: sum("likedMatches"),
        matchableLikes: sum("matchableLikes"),
        conversations: sum("conversations"),
        messagesSent: sum("messagesSent"),
        // Rates over the apps that export conversations.
        chatMatches: sumOf(withChats, "matches"),
        matchedConversations: sumOf(withChats, "matchedConversations"),
        chatMessages: sumOf(withChats, "messagesSent"),
      },
    };
  }, [loading, tinder, hingeRef, raya, hinge.data, tinderUsage.data]);

  const calendarViews = useMemo((): CalendarView[] => {
    const apps = (
      [
        [
          "tinder",
          likeDays(
            tinderUsage.data ?? [],
            (d) => d.swipeLikes + d.swipePasses > 0,
          ),
        ],
        ["hinge", likeDays(hinge.data?.insights.usage ?? [])],
        ["raya", likeDays(raya?.usage ?? [])],
      ] as const
    ).filter(([, days]) => days.length > 0);
    return [
      {
        key: "all",
        label: "All",
        days: mergeDays(apps.map(([, days]) => days)),
        metrics: LIKE_METRICS,
        color: "var(--primary)",
      },
      ...apps.map(([app, days]) => ({
        key: app,
        label: APPS[app].label,
        days,
        metrics: LIKE_METRICS,
        color: APPS[app].color,
        swatch: true,
      })),
    ];
  }, [tinderUsage.data, hinge.data, raya]);

  if (loading || !data) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-16 w-72" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  const { totals } = data;
  const names = new Intl.ListFormat("en-US").format(
    data.rows.map((r) => APPS[r.app].label),
  );
  const years =
    data.start && data.end
      ? data.end.getFullYear() - data.start.getFullYear()
      : 0;
  const period =
    data.start && data.end
      ? `${format(data.start, "MMM yyyy")} to ${format(data.end, "MMM yyyy")}${years > 0 ? ` · ${years} years` : ""}`
      : "No data yet";

  const tiles = [
    {
      label: "Likes sent",
      value: n(totals.likes),
      note: names,
    },
    {
      label: "Matches",
      value: n(totals.matches),
      note: `${n(totals.likedMatches)} from your likes`,
    },
    {
      label: "Match rate",
      value: pct(
        totals.matchableLikes
          ? totals.likedMatches / totals.matchableLikes
          : null,
      ),
      note: `${n(totals.likedMatches)} of ${n(totals.matchableLikes)} likes`,
      accent: true,
    },
    {
      label: "Conversations",
      value: n(totals.conversations),
      note: `${pct(totals.chatMatches ? totals.matchedConversations / totals.chatMatches : null)} of matches`,
    },
    {
      label: "Messages sent",
      value: n(totals.messagesSent),
      note: `${totals.conversations ? (totals.chatMessages / totals.conversations).toFixed(1) : "N/A"} per conversation`,
    },
  ];

  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      <InsightsPageHeader
        app="All apps"
        period={period}
        actions={<InsightsChatTrigger />}
      />

      <Card className="grid gap-0 py-0 sm:grid-cols-2 @[720px]/main:grid-cols-5 @[720px]/main:divide-x">
        {tiles.map((t) => (
          <div key={t.label} className="flex flex-col gap-1.5 p-5">
            <p className="ss-label text-[11px]">{t.label}</p>
            <p
              className={cn(
                "ss-num text-[32px] leading-tight font-bold tracking-tight",
                t.accent && "text-primary",
              )}
            >
              {t.value}
            </p>
            <p className="ss-mono text-muted-foreground text-xs">{t.note}</p>
          </div>
        ))}
      </Card>

      <QuarterChart
        quarters={data.quarters}
        presence={data.presence}
        rows={data.rows}
        events={events.data ?? []}
        stats={[
          [
            data.rows.length > 2 ? "Quarters on 2 or more" : "Quarters on both",
            n(data.shared),
          ],
          ...data.only.map((o): [string, string] => [
            `${APPS[o.app].label} only`,
            n(o.count),
          ]),
          [
            "Best quarter",
            data.best && quarterTotal(data.best) > 0
              ? `Q${data.best.q} ${data.best.year} · ${n(quarterTotal(data.best))}`
              : "N/A",
          ],
        ]}
      />

      <ActivityCalendar views={calendarViews} />

      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-xl font-semibold tracking-tight">By app</h2>
          <span className="ss-label text-[11px]">{data.rows.length} apps</span>
        </div>
        <Card className="overflow-x-auto py-0">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-muted-foreground border-b text-left">
              <tr>
                <th className="px-5 py-3 font-medium">App</th>
                <th className="px-5 py-3 font-medium">Period</th>
                <th className="px-5 py-3 text-right font-medium">Likes sent</th>
                <th className="px-5 py-3 text-right font-medium">Matches</th>
                <th className="px-5 py-3 text-right font-medium">
                  Conversations
                </th>
                <th className="px-5 py-3 text-right font-medium">
                  Messages sent
                </th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.app} className="border-b last:border-0">
                  <td className="px-5 py-3.5 font-semibold">
                    <span className="flex items-center gap-2.5">
                      <AppLogo app={r.app} className="size-5 rounded-md" />
                      {APPS[r.app].label}
                    </span>
                  </td>
                  <td className="ss-mono px-5 py-3.5 text-xs">
                    {r.period[0] && r.period[1]
                      ? `${format(r.period[0], "MMM yyyy")} to ${format(r.period[1], "MMM yyyy")}`
                      : "N/A"}
                  </td>
                  <td className="ss-mono px-5 py-3.5 text-right">
                    {n(r.likes)}
                  </td>
                  <td className="ss-mono px-5 py-3.5 text-right font-semibold">
                    {r.matches === null ? "N/A" : n(r.matches)}
                  </td>
                  <td className="ss-mono px-5 py-3.5 text-right">
                    {r.conversations === null ? "N/A" : n(r.conversations)}
                  </td>
                  <td className="ss-mono px-5 py-3.5 text-right">
                    {n(r.messagesSent)}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <Link
                      href={r.href}
                      className="text-primary inline-flex items-center gap-1 font-semibold hover:underline"
                    >
                      Open <ArrowRight className="size-3.5" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold tracking-tight">Rates by app</h2>
        <Card className="grid gap-0 divide-y py-0 md:grid-cols-3 md:divide-x md:divide-y-0">
          <RateColumn
            title="Like to match"
            rows={data.rows.map((r) => ({
              app: r.app,
              value: r.matchableLikes
                ? r.likedMatches / r.matchableLikes
                : null,
              note:
                r.matches === null
                  ? ""
                  : `${n(r.likedMatches)} of ${n(r.matchableLikes)} likes`,
            }))}
          />
          <RateColumn
            title="Match to conversation"
            rows={data.rows.map((r) => ({
              app: r.app,
              value:
                r.matches && r.matchedConversations !== null
                  ? r.matchedConversations / r.matches
                  : null,
              note:
                r.matchedConversations === null || r.matches === null
                  ? ""
                  : `${n(r.matchedConversations)} of ${n(r.matches)} matches`,
            }))}
          />
          <RateColumn
            title="Messages per conversation"
            raw
            rows={data.rows.map((r) => ({
              app: r.app,
              value: r.conversations ? r.messagesSent / r.conversations : null,
              note: `${n(r.messagesSent)} messages sent`,
            }))}
          />
        </Card>
      </section>
    </div>
  );
}

function RateColumn({
  title,
  rows,
  raw = false,
}: {
  title: string;
  rows: { app: AppKey; value: number | null; note: string }[];
  /** A plain number scaled to the largest row, not a share of 100%. */
  raw?: boolean;
}) {
  const max = Math.max(...rows.map((r) => r.value ?? 0), 0);
  return (
    <div className="flex flex-col gap-5 p-5">
      <p className="ss-label text-[11px]">{title}</p>
      {rows.map((r) => {
        const width =
          r.value === null
            ? 0
            : raw
              ? max
                ? r.value / max
                : 0
              : Math.min(r.value, 1);
        return (
          <div key={r.app} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm">
                <AppLogo app={r.app} />
                {APPS[r.app].label}
              </span>
              <span className="ss-num text-2xl font-bold">
                {r.value === null
                  ? "N/A"
                  : raw
                    ? r.value.toFixed(1)
                    : pct(r.value)}
              </span>
            </div>
            <div className="bg-muted h-2 overflow-hidden rounded-full">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${width * 100}%`,
                  background: APPS[r.app].color,
                }}
              />
            </div>
            <span className="ss-mono text-muted-foreground text-xs">
              {r.note}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function QuarterChart({
  quarters,
  presence,
  rows,
  events,
  stats,
}: {
  quarters: Quarter[];
  presence: Record<AppKey, Set<string>>;
  rows: { app: AppKey; matches: number | null }[];
  events: { id: string; name: string; startDate: Date; endDate: Date | null }[];
  stats: [string, string][];
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...quarters.map(quarterTotal));
  const step = max > 200 ? 80 : max > 100 ? 40 : max > 40 ? 20 : 10;
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from(
    { length: top / step + 1 },
    (_, i) => top - i * step,
  );
  const count = quarters.length;
  const pos = (d: Date) => {
    if (!count) return 0;
    const first = quarters[0]!;
    const qi =
      (d.getFullYear() - first.year) * 4 +
      Math.floor(d.getMonth() / 3) -
      (first.q - 1);
    const within = (d.getMonth() % 3) / 3 + d.getDate() / 90;
    return Math.max(0, Math.min(1, (qi + within) / count));
  };
  const h = hover !== null ? quarters[hover] : null;

  return (
    <Card className="gap-5 px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <p className="ss-label text-[11px]">
            {rows.length === 2 ? "Both apps" : "All apps"} · quarterly
          </p>
          <h2 className="text-lg font-semibold tracking-tight">
            Matches by quarter
          </h2>
        </div>
        <div className="flex gap-4 text-sm">
          {rows.map((r) => (
            <span key={r.app} className="flex items-center gap-1.5">
              <span
                className="size-2.5 rounded-[3px]"
                style={{ background: APPS[r.app].color }}
              />
              {APPS[r.app].label}
              <span className="ss-mono text-muted-foreground text-xs">
                {r.matches === null ? "N/A" : n(r.matches)}
              </span>
            </span>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-[40px_1fr] gap-x-2">
        <div className="ss-mono text-muted-foreground relative mt-6 h-56 text-right text-[10px]">
          {ticks.map((t) => (
            <span
              key={t}
              className="absolute right-0 -translate-y-1/2"
              style={{ top: `${(1 - t / top) * 100}%` }}
            >
              {t}
            </span>
          ))}
        </div>
        <div className="relative">
          {/* Life events as bands (spans) or lines (single days). */}
          <div className="relative h-6">
            {events.map((e) => {
              const start = pos(new Date(e.startDate));
              const end = e.endDate ? pos(new Date(e.endDate)) : start;
              // A label stops where the next event's label begins.
              const next = Math.min(
                1,
                ...events
                  .map((o) => pos(new Date(o.startDate)))
                  .filter((s) => s > start),
              );
              return (
                <span
                  key={e.id}
                  className="ss-mono text-data-event absolute top-1 truncate text-[10px] uppercase"
                  style={{
                    left: `${start * 100}%`,
                    maxWidth: `${Math.max(Math.min(next - start, 0.25), end - start, 0.01) * 100 - 0.5}%`,
                  }}
                >
                  {e.name}
                </span>
              );
            })}
          </div>
          <div className="relative h-56">
            {ticks.map((t) => (
              <div
                key={t}
                className="border-border/60 absolute inset-x-0 border-t"
                style={{ top: `${(1 - t / top) * 100}%` }}
              />
            ))}
            {events.map((e) => {
              const start = pos(new Date(e.startDate));
              const end = e.endDate ? pos(new Date(e.endDate)) : null;
              return end !== null && end > start ? (
                <div
                  key={e.id}
                  className="bg-data-event/10 absolute inset-y-0"
                  style={{
                    left: `${start * 100}%`,
                    width: `${(end - start) * 100}%`,
                  }}
                />
              ) : (
                <div
                  key={e.id}
                  className="border-data-event absolute inset-y-0 border-l border-dashed"
                  style={{ left: `${start * 100}%` }}
                />
              );
            })}
            <div className="absolute inset-0 flex items-end gap-[2px]">
              {quarters.map((q, i) => (
                <div
                  key={q.key}
                  className="relative flex h-full flex-1 flex-col justify-end"
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                >
                  {/* Stacked with the first app at the bottom. */}
                  <div className="flex h-full flex-col-reverse gap-[2px] overflow-hidden">
                    {rows
                      .filter(({ app }) => q[app] > 0)
                      .map(({ app }, layer, shown) => (
                        <div
                          key={app}
                          className={cn(
                            "mx-auto w-[70%] max-w-4 shrink-0",
                            layer === shown.length - 1 && "rounded-t-[3px]",
                          )}
                          style={{
                            height: `${(q[app] / top) * 100}%`,
                            background: APPS[app].color,
                          }}
                        />
                      ))}
                  </div>
                  {hover === i && (
                    <div className="bg-muted/50 pointer-events-none absolute inset-0 -z-10 rounded-sm" />
                  )}
                </div>
              ))}
            </div>
            {h && hover !== null && (
              <div
                className="bg-popover pointer-events-none absolute top-2 z-10 w-44 -translate-x-1/2 rounded-md border px-3 py-2 text-xs shadow-md"
                style={{
                  left: `${Math.min(88, Math.max(12, ((hover + 0.5) / count) * 100))}%`,
                }}
              >
                <p className="mb-1 font-semibold">
                  Q{h.q} {h.year}
                </p>
                {rows.map(({ app }) => (
                  <p key={app} className="flex justify-between">
                    <span className="flex items-center gap-1.5">
                      <span
                        className="size-2 rounded-[2px]"
                        style={{ background: APPS[app].color }}
                      />
                      {APPS[app].label}
                    </span>
                    <span className="ss-mono">{n(h[app])}</span>
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* Which app was in use each quarter. */}
          {rows.map(({ app }) => (
            <div key={app} className="mt-2 flex gap-[2px]">
              {quarters.map((q) => (
                <span
                  key={q.key}
                  className="h-1.5 flex-1 rounded-full"
                  style={{
                    background: presence[app].has(q.key)
                      ? APPS[app].color
                      : "var(--muted)",
                  }}
                />
              ))}
            </div>
          ))}
          <div className="ss-mono text-muted-foreground relative mt-2 h-4 text-[10px]">
            {quarters.map((q, i) =>
              q.q === 1 ? (
                <span
                  key={q.key}
                  // Every third year on a phone, where a long history overlaps.
                  className={cn(
                    "absolute",
                    count > 20 &&
                      (q.year - quarters[0]!.year) % 3 !== 0 &&
                      "max-sm:hidden",
                  )}
                  style={{ left: `${(i / count) * 100}%` }}
                >
                  {q.year}
                </span>
              ) : null,
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-x-12 gap-y-4 border-t pt-4">
        {stats.map(([k, v]) => (
          <div key={k} className="flex flex-col gap-1">
            <span className="ss-label text-[11px]">{k}</span>
            <span className="ss-num text-xl font-bold">{v}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}
