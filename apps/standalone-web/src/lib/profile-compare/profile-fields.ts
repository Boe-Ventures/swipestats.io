/**
 * Profile Compare's own representation of a dating profile.
 *
 * Fields most apps have are typed, nullable columns on `comparison_column`,
 * holding our own value lists (not each app's wording). Fields only one app
 * has live in `providerDetails`, typed per app through `ProviderDetailsMap`.
 * A Tinder or Hinge upload only prefills these; Profile Compare works fully
 * without one.
 *
 * Client-safe: plain consts and types, no server imports.
 */
import type { DataProvider } from "@/server/db/schema";

/** Most photos one profile can hold. Raya has no fixed slots, so this is ours. */
export const MAX_PROFILE_PHOTOS = 15;

/** Compiles only when T has exactly one entry per K (none missing, none extra). */
export type ExhaustiveMap<
  K extends PropertyKey,
  T extends Record<K, unknown> & Record<Exclude<keyof T, K>, never>,
> = T;

// ---- Shared fields ------------------------------------------------

export const DATING_INTENTIONS = [
  "LIFE_PARTNER",
  "LONG_TERM",
  "LONG_TERM_OPEN_TO_SHORT",
  "SHORT_TERM_OPEN_TO_LONG",
  "SHORT_TERM",
  "NEW_FRIENDS",
  "FIGURING_IT_OUT",
] as const;
export type DatingIntention = (typeof DATING_INTENTIONS)[number];
export const DATING_INTENTION_LABELS = {
  LIFE_PARTNER: "Life partner",
  LONG_TERM: "Long-term partner",
  LONG_TERM_OPEN_TO_SHORT: "Long-term, open to short",
  SHORT_TERM_OPEN_TO_LONG: "Short-term, open to long",
  SHORT_TERM: "Short-term fun",
  NEW_FRIENDS: "New friends",
  FIGURING_IT_OUT: "Still figuring it out",
} satisfies Record<DatingIntention, string>;

export const RELATIONSHIP_TYPES = [
  "MONOGAMY",
  "NON_MONOGAMY",
  "FIGURING_OUT",
] as const;
export type RelationshipType = (typeof RELATIONSHIP_TYPES)[number];
export const RELATIONSHIP_TYPE_LABELS = {
  MONOGAMY: "Monogamy",
  NON_MONOGAMY: "Non-monogamy",
  FIGURING_OUT: "Figuring out my relationship type",
} satisfies Record<RelationshipType, string>;

export const ZODIAC_SIGNS = [
  "ARIES",
  "TAURUS",
  "GEMINI",
  "CANCER",
  "LEO",
  "VIRGO",
  "LIBRA",
  "SCORPIO",
  "SAGITTARIUS",
  "CAPRICORN",
  "AQUARIUS",
  "PISCES",
] as const;
export type ZodiacSign = (typeof ZODIAC_SIGNS)[number];
export const ZODIAC_LABELS = {
  ARIES: "Aries",
  TAURUS: "Taurus",
  GEMINI: "Gemini",
  CANCER: "Cancer",
  LEO: "Leo",
  VIRGO: "Virgo",
  LIBRA: "Libra",
  SCORPIO: "Scorpio",
  SAGITTARIUS: "Sagittarius",
  CAPRICORN: "Capricorn",
  AQUARIUS: "Aquarius",
  PISCES: "Pisces",
} satisfies Record<ZodiacSign, string>;

export const FAMILY_PLANS = [
  "WANT_CHILDREN",
  "DONT_WANT_CHILDREN",
  "OPEN_TO_CHILDREN",
  "NOT_SURE",
] as const;
export type FamilyPlans = (typeof FAMILY_PLANS)[number];
export const FAMILY_PLAN_LABELS = {
  WANT_CHILDREN: "Wants children",
  DONT_WANT_CHILDREN: "Doesn't want children",
  OPEN_TO_CHILDREN: "Open to children",
  NOT_SURE: "Not sure yet",
} satisfies Record<FamilyPlans, string>;

export const CHILDREN = ["HAS_CHILDREN", "NO_CHILDREN"] as const;
export type Children = (typeof CHILDREN)[number];
export const CHILDREN_LABELS = {
  HAS_CHILDREN: "Has children",
  NO_CHILDREN: "No children",
} satisfies Record<Children, string>;

export const RELIGIONS = [
  "AGNOSTIC",
  "ATHEIST",
  "BUDDHIST",
  "CATHOLIC",
  "CHRISTIAN",
  "HINDU",
  "JEWISH",
  "MUSLIM",
  "SIKH",
  "SPIRITUAL",
  "OTHER",
] as const;
export type Religion = (typeof RELIGIONS)[number];
export const RELIGION_LABELS = {
  AGNOSTIC: "Agnostic",
  ATHEIST: "Atheist",
  BUDDHIST: "Buddhist",
  CATHOLIC: "Catholic",
  CHRISTIAN: "Christian",
  HINDU: "Hindu",
  JEWISH: "Jewish",
  MUSLIM: "Muslim",
  SIKH: "Sikh",
  SPIRITUAL: "Spiritual",
  OTHER: "Other",
} satisfies Record<Religion, string>;

export const POLITICS = [
  "LIBERAL",
  "MODERATE",
  "CONSERVATIVE",
  "NOT_POLITICAL",
  "OTHER",
] as const;
export type Politics = (typeof POLITICS)[number];
export const POLITICS_LABELS = {
  LIBERAL: "Liberal",
  MODERATE: "Moderate",
  CONSERVATIVE: "Conservative",
  NOT_POLITICAL: "Not political",
  OTHER: "Other",
} satisfies Record<Politics, string>;

export const DRINKING = [
  "YES",
  "NO",
  "SOBER_CURIOUS",
  "SPECIAL_OCCASIONS",
  "SOCIALLY",
  "OFTEN",
] as const;
export type Drinking = (typeof DRINKING)[number];
export const DRINKING_LABELS = {
  YES: "Drinks",
  NO: "Doesn't drink",
  SOBER_CURIOUS: "Sober curious",
  SPECIAL_OCCASIONS: "On special occasions",
  SOCIALLY: "Socially",
  OFTEN: "Most nights",
} satisfies Record<Drinking, string>;

export const SMOKING = [
  "NO",
  "SOCIALLY",
  "WHEN_DRINKING",
  "TRYING_TO_QUIT",
  "YES",
] as const;
export type Smoking = (typeof SMOKING)[number];
export const SMOKING_LABELS = {
  NO: "Non-smoker",
  SOCIALLY: "Social smoker",
  WHEN_DRINKING: "Smokes when drinking",
  TRYING_TO_QUIT: "Trying to quit",
  YES: "Smoker",
} satisfies Record<Smoking, string>;

export const CANNABIS = ["NO", "SOMETIMES", "YES"] as const;
export type Cannabis = (typeof CANNABIS)[number];
export const CANNABIS_LABELS = {
  NO: "No cannabis",
  SOMETIMES: "Cannabis sometimes",
  YES: "Uses cannabis",
} satisfies Record<Cannabis, string>;

export const WORKOUT = ["EVERY_DAY", "OFTEN", "SOMETIMES", "NEVER"] as const;
export type Workout = (typeof WORKOUT)[number];
export const WORKOUT_LABELS = {
  EVERY_DAY: "Works out every day",
  OFTEN: "Works out often",
  SOMETIMES: "Works out sometimes",
  NEVER: "Doesn't work out",
} satisfies Record<Workout, string>;

export const PETS = [
  "DOG",
  "CAT",
  "BIRD",
  "FISH",
  "REPTILE",
  "SMALL_PET",
  "OTHER",
  "NONE_BUT_LOVE",
  "PET_FREE",
  "ALLERGIC",
  "WANTS_A_PET",
] as const;
export type Pet = (typeof PETS)[number];
export const PET_LABELS = {
  DOG: "Dog",
  CAT: "Cat",
  BIRD: "Bird",
  FISH: "Fish",
  REPTILE: "Reptile",
  SMALL_PET: "Small pet",
  OTHER: "Other pet",
  NONE_BUT_LOVE: "No pets, but loves them",
  PET_FREE: "Pet-free",
  ALLERGIC: "Allergic to pets",
  WANTS_A_PET: "Wants a pet",
} satisfies Record<Pet, string>;

// ---- Fields only one app has ----------------------------------------

export const TINDER_COMMUNICATION_STYLES = [
  "BIG_TEXTER",
  "PHONE_CALLER",
  "VIDEO_CHATTER",
  "BAD_TEXTER",
  "BETTER_IN_PERSON",
] as const;
export const TINDER_COMMUNICATION_STYLE_LABELS = {
  BIG_TEXTER: "Big time texter",
  PHONE_CALLER: "Phone caller",
  VIDEO_CHATTER: "Video chatter",
  BAD_TEXTER: "Bad texter",
  BETTER_IN_PERSON: "Better in person",
} satisfies Record<(typeof TINDER_COMMUNICATION_STYLES)[number], string>;

export const TINDER_LOVE_LANGUAGES = [
  "THOUGHTFUL_GESTURES",
  "PRESENTS",
  "TOUCH",
  "COMPLIMENTS",
  "TIME_TOGETHER",
] as const;
export const TINDER_LOVE_LANGUAGE_LABELS = {
  THOUGHTFUL_GESTURES: "Thoughtful gestures",
  PRESENTS: "Presents",
  TOUCH: "Touch",
  COMPLIMENTS: "Compliments",
  TIME_TOGETHER: "Time together",
} satisfies Record<(typeof TINDER_LOVE_LANGUAGES)[number], string>;

export const TINDER_SOCIAL_MEDIA = [
  "INFLUENCER",
  "SOCIALLY_ACTIVE",
  "OFF_THE_GRID",
  "PASSIVE_SCROLLER",
] as const;
export const TINDER_SOCIAL_MEDIA_LABELS = {
  INFLUENCER: "Influencer status",
  SOCIALLY_ACTIVE: "Socially active",
  OFF_THE_GRID: "Off the grid",
  PASSIVE_SCROLLER: "Passive scroller",
} satisfies Record<(typeof TINDER_SOCIAL_MEDIA)[number], string>;

export const TINDER_SLEEPING_HABITS = [
  "EARLY_BIRD",
  "NIGHT_OWL",
  "IN_A_SPECTRUM",
] as const;
export const TINDER_SLEEPING_HABIT_LABELS = {
  EARLY_BIRD: "Early bird",
  NIGHT_OWL: "Night owl",
  IN_A_SPECTRUM: "In a spectrum",
} satisfies Record<(typeof TINDER_SLEEPING_HABITS)[number], string>;

export type TinderDetails = {
  communicationStyle?: (typeof TINDER_COMMUNICATION_STYLES)[number];
  loveLanguage?: (typeof TINDER_LOVE_LANGUAGES)[number];
  socialMedia?: (typeof TINDER_SOCIAL_MEDIA)[number];
  sleepingHabits?: (typeof TINDER_SLEEPING_HABITS)[number];
  /** MBTI type as Tinder shows it, e.g. "ENTJ". */
  personalityType?: string;
};

export const HINGE_DRUGS = ["NO", "SOMETIMES", "YES"] as const;
export const HINGE_DRUG_LABELS = {
  NO: "No drugs",
  SOMETIMES: "Drugs sometimes",
  YES: "Uses drugs",
} satisfies Record<(typeof HINGE_DRUGS)[number], string>;

export type HingeDetails = {
  ethnicities?: string[];
  drugs?: (typeof HINGE_DRUGS)[number];
};

export type RayaDetails = {
  /** Handle without the @. */
  instagram?: string;
  website?: string;
  /** "Song by Artist", as the profile shows it. */
  profileSong?: string;
};

/** Apps with nothing of their own yet. */
type NoDetails = Record<never, never>;

/** What `providerDetails` holds for each app. Adding a provider breaks the build until it has an entry. */
export type ProviderDetailsMap = ExhaustiveMap<
  DataProvider,
  {
    TINDER: TinderDetails;
    HINGE: HingeDetails;
    BUMBLE: NoDetails;
    GRINDR: NoDetails;
    BADOO: NoDetails;
    BOO: NoDetails;
    OK_CUPID: NoDetails;
    FEELD: NoDetails;
    RAYA: RayaDetails;
  }
>;

/** The stored `providerDetails` value, before it is tied to its column's app. */
export type ProviderDetails = ProviderDetailsMap[DataProvider];

/**
 * A row narrowed by its app: inside `if (p.dataProvider === "TINDER")`,
 * `p.providerDetails` is `TinderDetails`.
 */
export type WithProviderDetails<
  C extends { dataProvider: DataProvider; providerDetails: ProviderDetails },
> = {
  [P in DataProvider]: Omit<C, "dataProvider" | "providerDetails"> & {
    dataProvider: P;
    providerDetails: ProviderDetailsMap[P];
  };
}[DataProvider];

/**
 * Ties a loaded row's `providerDetails` to its `dataProvider`. Drizzle cannot
 * link two columns, so this is the one assertion: every write validates
 * `providerDetails` against the column's own app.
 */
export function withProviderDetails<
  C extends { dataProvider: DataProvider; providerDetails: ProviderDetails },
>(row: C): WithProviderDetails<C> {
  // The one deliberate assertion, see the doc comment above.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return row as WithProviderDetails<C>;
}
