import type { CalendarDay, CalendarMetric } from "./ActivityCalendar";

/** Hinge indigo, lighter on dark so the quiet shades stay visible. */
export const HINGE_COLOR = "light-dark(var(--data-opens), hsl(245 80% 72%))";

/** What every app exports per day, so days can be added across apps. */
export const LIKE_METRICS: CalendarMetric[] = [
  { key: "likes", label: "Likes sent" },
  { key: "matches", label: "Matches" },
  { key: "messagesSent", label: "Messages sent" },
];

type LikeUsage = {
  dateStampRaw: string;
  swipeLikes: number;
  matches: number;
  messagesSent: number;
};

/**
 * Hinge and Raya only list days with something on them, so every day counts as
 * active. Tinder lists quiet days too and passes its own check.
 */
export function likeDays<T extends LikeUsage>(
  usage: T[],
  isActive: (day: T) => boolean = () => true,
): CalendarDay[] {
  return usage.map((d) => ({
    date: d.dateStampRaw.slice(0, 10),
    active: isActive(d),
    values: {
      likes: d.swipeLikes,
      matches: d.matches,
      messagesSent: d.messagesSent,
    },
  }));
}
