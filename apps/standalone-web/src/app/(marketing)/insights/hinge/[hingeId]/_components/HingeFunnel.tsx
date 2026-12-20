"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getWeMetStats } from "@/lib/types/hinge-profile";
import { formatPercent } from "@/lib/hinge/insights-summary";
import { useHingeInsights } from "../HingeInsightsProvider";

const STEP_COLORS = {
  matches: "var(--data-matches)",
  conversations: "var(--data-sent)",
  dates: "var(--data-event)",
};

export function HingeFunnel() {
  const { profile, summary } = useHingeInsights();
  if (!profile || !summary || summary.conversations === 0) return null;

  // Each step must be a subset of the one before it. Many matches start with
  // their like, so likes cannot head the chain; CSV-only exports have no
  // matches, so the chain then starts at conversations.
  const dates = getWeMetStats(profile).yes;
  const fromMatches =
    summary.matches > 0 && summary.conversations <= summary.matches;
  const steps = [
    ...(fromMatches
      ? [{ label: "Matches", n: summary.matches, color: STEP_COLORS.matches }]
      : []),
    {
      label: "Conversations",
      n: summary.conversations,
      color: STEP_COLORS.conversations,
    },
    ...(dates > 0
      ? [{ label: "Dates", n: dates, color: STEP_COLORS.dates }]
      : []),
  ];
  const base = steps[0]?.n ?? 1;

  return (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle>From match to date</CardTitle>
        <CardDescription>
          {fromMatches
            ? `Of ${summary.matches.toLocaleString()} matches, ${summary.conversations.toLocaleString()} became a conversation`
            : `${summary.conversations.toLocaleString()} conversations`}
          {dates > 0 ? ` and ${dates.toLocaleString()} a date` : ""}.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {steps.map((step, index) => {
          const previous = steps[index - 1];
          // Square root keeps small late steps visible next to the likes bar.
          const width = Math.max(1.5, Math.sqrt(step.n / base) * 100);
          return (
            <div
              key={step.label}
              className="grid grid-cols-[7.5rem_minmax(0,1fr)_4rem_3.5rem] items-center gap-3 text-sm"
            >
              <span className="font-medium">{step.label}</span>
              <div className="bg-muted h-7 rounded-md">
                <div
                  className="h-7 rounded-md"
                  style={{ width: `${width}%`, backgroundColor: step.color }}
                />
              </div>
              <span className="text-right font-semibold tabular-nums">
                {step.n.toLocaleString()}
              </span>
              <span className="text-muted-foreground text-right text-xs tabular-nums">
                {previous && previous.n > 0
                  ? formatPercent(step.n / previous.n, 0)
                  : ""}
              </span>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
