"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useHingeInsights } from "../HingeInsightsProvider";

export function HingeWhoLikedFirst() {
  const { profile } = useHingeInsights();
  const origins = profile?.insights.origins;
  // Only JSON exports say who liked first; without them there is nothing to show.
  if (!origins || origins.yourLike + origins.theirLike === 0) return null;

  const parts = [
    { label: "Your like", n: origins.yourLike, color: "var(--data-likes)" },
    {
      label: "Their like",
      n: origins.theirLike,
      color: "var(--data-received)",
    },
    {
      label: "Not recorded",
      n: origins.notRecorded,
      color: "var(--muted-foreground)",
    },
  ].filter((part) => part.n > 0);
  const total = parts.reduce((sum, part) => sum + part.n, 0);

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-baseline justify-between gap-3">
        <CardTitle>Who liked first</CardTitle>
        <span className="text-muted-foreground text-xs tabular-nums">
          {total.toLocaleString()} matches
        </span>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex h-9 gap-0.5 overflow-hidden rounded-lg">
          {parts.map((part) => (
            <div
              key={part.label}
              className="min-w-1"
              style={{ flex: `${part.n} 1 0`, backgroundColor: part.color }}
            />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
          {parts.map((part) => (
            <div
              key={part.label}
              className="flex items-center justify-between gap-2"
            >
              <span className="text-muted-foreground flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: part.color }}
                />
                {part.label}
              </span>
              <span className="font-semibold tabular-nums">
                {part.n.toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
