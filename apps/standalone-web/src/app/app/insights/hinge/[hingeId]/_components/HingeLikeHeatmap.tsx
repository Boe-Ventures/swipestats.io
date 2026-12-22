"use client";

import { useMemo } from "react";
import { useHingeInsights } from "../HingeInsightsProvider";
import { HingeSection } from "./HingeInsightsSummary";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
const HOUR_TICKS = [0, 6, 12, 18];
const LIKES_COLOR = "var(--data-likes)";

/** Likes by weekday and hour, in the viewer's local time. */
export function HingeLikeHeatmap() {
  const { profile } = useHingeInsights();
  const likeTimes = profile?.insights.likeTimes;

  const grid = useMemo(() => {
    const cells = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
    for (const seconds of likeTimes ?? []) {
      const date = new Date(seconds * 1000);
      const row = cells[(date.getDay() + 6) % 7];
      if (row) row[date.getHours()] = (row[date.getHours()] ?? 0) + 1;
    }
    let max = 0;
    let peak = { day: 0, hour: 0 };
    cells.forEach((row, day) =>
      row.forEach((count, hour) => {
        if (count > max) {
          max = count;
          peak = { day, hour };
        }
      }),
    );
    return { cells, max, peak };
  }, [likeTimes]);

  if (!likeTimes || likeTimes.length < 20) return null;

  const { cells, max, peak } = grid;
  const peakHour = `${String(peak.hour).padStart(2, "0")}:00`;

  return (
    <HingeSection
      title="When you like"
      description={`${DAY_NAMES[peak.day]} around ${peakHour} is when you like the most.`}
    >
      <div>
        <div className="grid grid-cols-[2.25rem_repeat(24,minmax(0,1fr))] gap-0.5">
          {cells.map((row, day) => (
            <div key={DAYS[day]} className="contents">
              <span className="ss-mono text-muted-foreground pr-1 text-right text-[11px] leading-5">
                {DAYS[day]}
              </span>
              {row.map((count, hour) => (
                <div
                  key={hour}
                  className="h-5 rounded-[3px]"
                  title={`${DAYS[day]} ${String(hour).padStart(2, "0")}:00, ${count} likes`}
                  style={{
                    backgroundColor: LIKES_COLOR,
                    opacity: max > 0 ? 0.08 + 0.92 * (count / max) : 0.08,
                  }}
                />
              ))}
            </div>
          ))}
          <span />
          {Array.from({ length: 24 }, (_, hour) => (
            <span
              key={hour}
              className="ss-mono text-muted-foreground pt-1 text-[11px]"
            >
              {HOUR_TICKS.includes(hour)
                ? `${String(hour).padStart(2, "0")}`
                : ""}
            </span>
          ))}
        </div>
      </div>
    </HingeSection>
  );
}
