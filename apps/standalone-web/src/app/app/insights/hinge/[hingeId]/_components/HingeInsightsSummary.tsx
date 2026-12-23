"use client";

import { format } from "date-fns";

import { InsightsPageHeader } from "@/app/app/insights/_shared/InsightsPageHeader";
import { formatPercent } from "@/lib/hinge/insights-summary";
import { useHingeInsights } from "../HingeInsightsProvider";

const n = (v: number) => v.toLocaleString("en-US");
const month = (day: string) => format(new Date(`${day}T00:00:00Z`), "MMM yyyy");

/** Page header and the four numbers, from the daily series. */
export function HingeInsightsSummary({
  actions,
}: {
  actions?: React.ReactNode;
}) {
  const { summary, profile } = useHingeInsights();
  if (!summary || !profile) return null;

  const period =
    summary.firstDay && summary.lastDay
      ? `${month(summary.firstDay)} to ${month(summary.lastDay)}`
      : null;
  const receivedFrom = profile.insights.messagesReceivedFrom;
  const likesPerDay =
    summary.activeDays > 0 ? summary.likes / summary.activeDays : null;
  const likeNotes = [
    summary.roses > 0 && `${n(summary.roses)} roses`,
    summary.skips > 0 && `${n(summary.skips)} skips`,
  ].filter(Boolean);

  const cells = [
    {
      label: "Likes",
      value: n(summary.likes),
      note: likeNotes.length > 0 ? likeNotes.join(" · ") : "sent",
    },
    {
      label: "Match rate",
      value: formatPercent(summary.matchRate),
      note:
        summary.matchRate === null
          ? "not in this export"
          : `${n(summary.likedMatches)} of ${n(summary.matchableLikes)} likes`,
      rose: true,
    },
    {
      label: "Messages sent",
      value: n(summary.messagesSent),
      note: receivedFrom
        ? `${n(summary.messagesReceived)} received since ${month(receivedFrom)}`
        : "",
    },
    {
      label: "Days active",
      value: n(summary.activeDays),
      note:
        likesPerDay === null
          ? ""
          : `${likesPerDay.toFixed(1)} likes a day while active`,
    },
  ];

  return (
    <div className="flex flex-col gap-7">
      <InsightsPageHeader
        app="Hinge"
        logo="hinge"
        period={period}
        actions={actions}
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
            <p className="ss-mono text-muted-foreground truncate text-xs">
              {c.note}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

/** The bordered card each Hinge section sits in, as on the Tinder page. */
export function HingeSection({
  title,
  aside,
  description,
  footer,
  children,
}: {
  title: string;
  aside?: React.ReactNode;
  description?: React.ReactNode;
  /** Full-width strip along the card's bottom edge. */
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-card flex min-w-0 flex-col gap-4 self-stretch rounded-xl border p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="ss-heading">{title}</h2>
          {aside && (
            <span className="ss-mono text-muted-foreground text-xs">
              {aside}
            </span>
          )}
        </div>
        {description && (
          <p className="text-muted-foreground text-sm">{description}</p>
        )}
      </div>
      {children}
      {footer && (
        <div className="-mx-5 mt-2 -mb-5 overflow-hidden rounded-b-[inherit] sm:-mx-6 sm:-mb-6">
          {footer}
        </div>
      )}
    </section>
  );
}
