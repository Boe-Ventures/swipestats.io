import { countryDisplayName } from "@/lib/swipe-rank/country";
import { formatSwipeRankOrientation } from "@/lib/swipe-rank/orientation";
import type { PublicSwipeRankEntry } from "@/server/services/swipe-rank/public.service";

/** "Woman, 27", or "Dater" when gender is unknown. */
export function swipeRankWhoLabel(entry: PublicSwipeRankEntry) {
  const gender =
    entry.gender === "MALE"
      ? "Man"
      : entry.gender === "FEMALE"
        ? "Woman"
        : "Dater";
  return entry.age ? `${gender}, ${entry.age}` : gender;
}

/** City, else region, else country name. */
export function swipeRankPlaceLabel(entry: PublicSwipeRankEntry) {
  if (entry.city) return entry.city;
  if (entry.region) return entry.region;
  return entry.country ? countryDisplayName(entry.country) : "Somewhere";
}

/** "Into men", "Into women", "Into everyone". */
export function swipeRankIntoLabel(entry: PublicSwipeRankEntry) {
  const into = entry.interestedIn;
  if (into === "MALE") return "Into men";
  if (into === "FEMALE") return "Into women";
  if (into === "MORE") return "Into everyone";
  return formatSwipeRankOrientation(entry.gender, into);
}

/** The board's short "Into" column: Men, Women, Everyone or N/A. */
export function swipeRankIntoShort(entry: PublicSwipeRankEntry) {
  const into = entry.interestedIn;
  if (into === "MALE") return "Men";
  if (into === "FEMALE") return "Women";
  if (into === "MORE") return "Everyone";
  return "N/A";
}

export function swipeRankPhotosLabel(count: number) {
  if (count === 0) return "no photos";
  return `${count} photo${count === 1 ? "" : "s"}`;
}

export function swipeRankPercent(value: number) {
  return `${value.toLocaleString("en-US", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}
