export type SwipeRankPeriodKind = "MONTH" | "QUARTER" | "YEAR";

export const DEFAULT_SWIPE_RANK_PERIOD_KIND = "MONTH";

export interface SwipeRankPeriodLabelInput {
  kind: SwipeRankPeriodKind;
  start: string;
}

export function formatSwipeRankPeriodLabel(
  period: SwipeRankPeriodLabelInput,
  locales?: Intl.LocalesArgument,
) {
  const [yearValue, monthValue] = period.start.split("-");
  const year = Number(yearValue);
  const month = Number(monthValue);
  if (period.kind === "YEAR") return String(year);
  if (period.kind === "QUARTER") {
    return `Q${Math.floor((month - 1) / 3) + 1} ${year}`;
  }
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(locales, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Deliberately does not clamp unusual source-backed yields above 100%. */
export function formatMatchYield(
  value: number | null,
  locales?: Intl.LocalesArgument,
) {
  if (value === null) return "N/A";
  return `${(value * 100).toLocaleString(locales, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}

export function swipeRankPeriodKey(period: {
  kind: SwipeRankPeriodKind;
  start: string;
  end: string;
}) {
  return `${period.kind}:${period.start}:${period.end}`;
}

/** "Top 20%" style label; keeps one decimal below 1% so ranks stay distinct. */
export function formatSwipeRankTopShare(value: number | null) {
  if (value === null) return null;
  return `Top ${value.toLocaleString(undefined, {
    minimumFractionDigits: value < 1 ? 1 : 0,
    maximumFractionDigits: value < 1 ? 1 : 0,
  })}%`;
}
