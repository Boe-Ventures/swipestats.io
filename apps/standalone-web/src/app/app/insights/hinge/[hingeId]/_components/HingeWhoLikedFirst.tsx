"use client";

import { useHingeInsights } from "../HingeInsightsProvider";
import { InsightsSection } from "@/app/app/insights/_shared/InsightsSection";

const n = (v: number) => v.toLocaleString("en-US");

export function HingeWhoLikedFirst() {
  const { profile } = useHingeInsights();
  const origins = profile?.insights.origins;
  // Only JSON exports say who liked first; without them there is nothing to show.
  if (!origins || origins.yourLike + origins.theirLike === 0) return null;

  const parts = [
    { label: "Your like", value: origins.yourLike, color: "var(--data-likes)" },
    {
      label: "Their like",
      value: origins.theirLike,
      color: "var(--data-received)",
    },
    {
      label: "Not recorded",
      value: origins.notRecorded,
      color: "var(--muted-foreground)",
    },
  ].filter((part) => part.value > 0);
  const total = parts.reduce((sum, part) => sum + part.value, 0);

  return (
    <InsightsSection title="Who liked first" aside={`${n(total)} matches`}>
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
        {parts.map((part) => (
          <span
            key={part.label}
            className="min-w-1"
            style={{ flex: `${part.value} 1 0`, background: part.color }}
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
                className="h-2 w-2 rounded-full"
                style={{ background: part.color }}
              />
              {part.label}
            </span>
            <span className="ss-mono">{n(part.value)}</span>
          </div>
        ))}
      </div>
    </InsightsSection>
  );
}
