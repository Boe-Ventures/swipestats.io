"use client";

import { format } from "date-fns";
import { formatPercent } from "@/lib/hinge/insights-summary";
import { useHingeInsights } from "../HingeInsightsProvider";

function Cell({
  label,
  value,
  sub,
  primary = false,
}: {
  label: string;
  value: string;
  sub?: string;
  primary?: boolean;
}) {
  return (
    <div className="bg-card flex min-w-0 flex-col gap-2 p-5 sm:p-6">
      <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
        {label}
      </p>
      <p
        className={`text-3xl font-bold tabular-nums sm:text-4xl ${primary ? "text-primary" : ""}`}
      >
        {value}
      </p>
      {sub && (
        <p className="text-muted-foreground truncate text-xs tabular-nums">
          {sub}
        </p>
      )}
    </div>
  );
}

export function HingeStatCells() {
  const { summary, profile } = useHingeInsights();
  if (!summary || !profile) return null;

  const receivedFrom = profile.insights.messagesReceivedFrom;
  const likesPerActiveDay =
    summary.activeDays > 0 ? summary.likes / summary.activeDays : null;

  return (
    <div className="bg-border grid grid-cols-2 gap-px overflow-hidden rounded-xl border lg:grid-cols-4">
      <Cell
        primary
        label="Match rate"
        value={formatPercent(summary.matchRate)}
        sub={
          summary.matchRate === null
            ? "Not in this export"
            : `${summary.likedMatches.toLocaleString()} of ${summary.matchableLikes.toLocaleString()} likes`
        }
      />
      <Cell
        label="Likes"
        value={summary.likes.toLocaleString()}
        sub={[
          summary.roses > 0 && `${summary.roses.toLocaleString()} roses`,
          summary.skips > 0 && `${summary.skips.toLocaleString()} skips`,
        ]
          .filter(Boolean)
          .join(" · ")}
      />
      <Cell
        label="Messages sent"
        value={summary.messagesSent.toLocaleString()}
        sub={
          receivedFrom
            ? `${summary.messagesReceived.toLocaleString()} received since ${format(new Date(`${receivedFrom}T00:00:00Z`), "MMM yyyy")}`
            : undefined
        }
      />
      <Cell
        label="Days active"
        value={summary.activeDays.toLocaleString()}
        sub={
          likesPerActiveDay === null
            ? undefined
            : `${likesPerActiveDay.toFixed(1)} likes a day while active`
        }
      />
    </div>
  );
}
