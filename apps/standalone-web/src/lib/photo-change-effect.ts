/**
 * Match rate before and after the user's latest photo change.
 *
 * Exports do not say which photo a match saw, so this compares two periods
 * (the days before and after a NEW_FIRST_PHOTO or NEW_PHOTOS event), never
 * individual photos. Copy built on it must say so.
 */

type UsageDay = {
  dateStamp: Date | string;
  matches: number;
  swipeLikes: number;
};

type LifeEvent = {
  type: string;
  startDate: Date | string;
};

export type PhotoChangeEffect = {
  eventType: "NEW_FIRST_PHOTO" | "NEW_PHOTOS";
  changedOn: Date;
  windowDays: number;
  before: { likes: number; matches: number; rate: number };
  after: { likes: number; matches: number; rate: number };
};

const DAY_MS = 86_400_000;

export function photoChangeEffect(
  usage: readonly UsageDay[],
  events: readonly LifeEvent[],
  { windowDays = 90, minLikes = 50 } = {},
): PhotoChangeEffect | null {
  const change = events
    .flatMap((e): { type: PhotoChangeEffect["eventType"]; at: number }[] =>
      e.type === "NEW_FIRST_PHOTO" || e.type === "NEW_PHOTOS"
        ? [{ type: e.type, at: new Date(e.startDate).getTime() }]
        : [],
    )
    .sort((a, b) => b.at - a.at)[0];
  if (!change) return null;

  const window = (from: number, to: number) => {
    let likes = 0;
    let matches = 0;
    for (const day of usage) {
      const t = new Date(day.dateStamp).getTime();
      if (t >= from && t < to) {
        likes += day.swipeLikes;
        matches += day.matches;
      }
    }
    return { likes, matches, rate: likes > 0 ? matches / likes : 0 };
  };

  const span = windowDays * DAY_MS;
  const before = window(change.at - span, change.at);
  const after = window(change.at, change.at + span);
  if (before.likes < minLikes || after.likes < minLikes) return null;

  return {
    eventType: change.type,
    changedOn: new Date(change.at),
    windowDays,
    before,
    after,
  };
}
