import { desc, eq } from "drizzle-orm";

import type { ColumnProfileFields } from "@/lib/profile-compare/profile-fields.schemas";
import type {
  Cannabis,
  Children,
  DatingIntention,
  Drinking,
  FamilyPlans,
  Pet,
  Politics,
  ProviderDetails,
  RelationshipType,
  Religion,
  Smoking,
  TinderDetails,
  Workout,
} from "@/lib/profile-compare/profile-fields";
import { RELIGIONS, ZODIAC_SIGNS } from "@/lib/profile-compare/profile-fields";
import { isOneOf } from "@/lib/utils/guards";

import { getRayaProfileSource } from "./raya/profile-source";
import { db } from "../db";
import {
  hingeProfileTable,
  hingePromptTable,
  tinderProfileTable,
  type DataProvider,
  type EducationLevel,
} from "../db/schema";

/**
 * Fills a new Profile Compare column from the user's latest Tinder, Raya or Hinge
 * upload. The upload is only a head start: every field stays editable and a
 * column works the same without one. Values are mapped from each app's own
 * wording onto our shared value lists.
 */

export type Prefill = {
  age?: number;
  raya?: NonNullable<Awaited<ReturnType<typeof getRayaProfileSource>>>;
  fields: ColumnProfileFields & { bio?: string | null };
  providerDetails: ProviderDetails;
  prompts?: { prompt: string; answer: string }[];
};

// ---- Tinder wording → our values --------------------------------------

const TINDER_DATING_INTENTION: Record<string, DatingIntention> = {
  "Long-term partner": "LONG_TERM",
  "Long-term, open to short": "LONG_TERM_OPEN_TO_SHORT",
  "Short-term, open to long": "SHORT_TERM_OPEN_TO_LONG",
  "Short-term fun": "SHORT_TERM",
  "New friends": "NEW_FRIENDS",
  "Still figuring it out": "FIGURING_IT_OUT",
};
const TINDER_RELATIONSHIP_TYPE: Record<string, RelationshipType> = {
  Monogamy: "MONOGAMY",
  "Ethical non-monogamy": "NON_MONOGAMY",
  "Open relationship": "NON_MONOGAMY",
  Polyamory: "NON_MONOGAMY",
  "Open to exploring": "FIGURING_OUT",
};
const TINDER_EDUCATION: Record<string, EducationLevel> = {
  "High School": "HIGH_SCHOOL",
  "In College": "IN_COLLEGE",
  Bachelors: "BACHELORS",
  "In Grad School": "IN_GRAD_SCHOOL",
  Masters: "MASTERS",
  PhD: "PHD",
  "Trade School": "TRADE_SCHOOL",
};
const TINDER_FAMILY: Record<
  string,
  { familyPlans?: FamilyPlans; children?: Children }
> = {
  "I want children": { familyPlans: "WANT_CHILDREN" },
  "I don't want children": { familyPlans: "DONT_WANT_CHILDREN" },
  "I have children and want more": {
    familyPlans: "WANT_CHILDREN",
    children: "HAS_CHILDREN",
  },
  "I have children and don't want more": {
    familyPlans: "DONT_WANT_CHILDREN",
    children: "HAS_CHILDREN",
  },
  "Not sure yet": { familyPlans: "NOT_SURE" },
};
const TINDER_DRINKING: Record<string, Drinking> = {
  "Not for me": "NO",
  Sober: "NO",
  "Sober curious": "SOBER_CURIOUS",
  "On special occasions": "SPECIAL_OCCASIONS",
  "Socially on weekends": "SOCIALLY",
  "Most Nights": "OFTEN",
};
const TINDER_SMOKING: Record<string, Smoking> = {
  "Non-smoker": "NO",
  "Social smoker": "SOCIALLY",
  "Smoker when drinking": "WHEN_DRINKING",
  "Trying to quit": "TRYING_TO_QUIT",
  Smoker: "YES",
};
const TINDER_CANNABIS: Record<string, Cannabis> = {
  Yes: "YES",
  Occasionally: "SOMETIMES",
  Socially: "SOMETIMES",
  Never: "NO",
};
const TINDER_WORKOUT: Record<string, Workout> = {
  Everyday: "EVERY_DAY",
  Often: "OFTEN",
  Sometimes: "SOMETIMES",
  Never: "NEVER",
};
const TINDER_PETS: Record<string, Pet> = {
  Dog: "DOG",
  Cat: "CAT",
  Bird: "BIRD",
  Fish: "FISH",
  Reptile: "REPTILE",
  Amphibian: "REPTILE",
  Turtle: "REPTILE",
  Hamster: "SMALL_PET",
  Rabbit: "SMALL_PET",
  Other: "OTHER",
  "All the pets": "OTHER",
  "Don't have but love": "NONE_BUT_LOVE",
  "Pet-free": "PET_FREE",
  "Allergic to pets": "ALLERGIC",
  "Want a pet": "WANTS_A_PET",
};
const TINDER_LOVE: Record<
  string,
  NonNullable<TinderDetails["loveLanguage"]>
> = {
  "Thoughtful gestures": "THOUGHTFUL_GESTURES",
  Presents: "PRESENTS",
  Touch: "TOUCH",
  Compliments: "COMPLIMENTS",
  "Time together": "TIME_TOGETHER",
};
const TINDER_COMMUNICATION: Record<
  string,
  NonNullable<TinderDetails["communicationStyle"]>
> = {
  "Big time texter": "BIG_TEXTER",
  "Phone caller": "PHONE_CALLER",
  "Video chatter": "VIDEO_CHATTER",
  "Bad texter": "BAD_TEXTER",
  "Better in person": "BETTER_IN_PERSON",
};
const TINDER_SOCIAL: Record<
  string,
  NonNullable<TinderDetails["socialMedia"]>
> = {
  "Influencer status": "INFLUENCER",
  "Socially active": "SOCIALLY_ACTIVE",
  "Off the grid": "OFF_THE_GRID",
  "Passive scroller": "PASSIVE_SCROLLER",
};
const TINDER_SLEEP: Record<
  string,
  NonNullable<TinderDetails["sleepingHabits"]>
> = {
  "Early bird": "EARLY_BIRD",
  "Night owl": "NIGHT_OWL",
  "In a spectrum": "IN_A_SPECTRUM",
};

/** "193 cm" or `6' 4"` → centimetres. */
function parseHeight(value: string): number | undefined {
  const cm = /(\d{3})\s*cm/i.exec(value);
  if (cm?.[1]) return Number(cm[1]);
  const imperial = /(\d)'\s*(\d{1,2})/.exec(value);
  if (imperial?.[1] && imperial[2]) {
    return Math.round((Number(imperial[1]) * 12 + Number(imperial[2])) * 2.54);
  }
  return undefined;
}

type TinderDescriptor = { name: string; choices: string[] };

function fromTinderDescriptors(descriptors: readonly TinderDescriptor[]) {
  const fields: ColumnProfileFields = {};
  const details: TinderDetails = {};

  const apply = (name: string, choice: string) => {
    switch (name) {
      case "Looking for":
      case "Looking For":
      case "Relationship Goals":
        fields.datingIntention ??= TINDER_DATING_INTENTION[choice];
        return;
      case "Relationship Type":
        fields.relationshipType ??= TINDER_RELATIONSHIP_TYPE[choice];
        return;
      case "Height":
        fields.heightCm ??= parseHeight(choice);
        return;
      case "Languages I Know":
        fields.languages = [...(fields.languages ?? []), choice];
        return;
      case "Pets": {
        const pet = TINDER_PETS[choice];
        if (pet) fields.pets = [...(fields.pets ?? []), pet];
        return;
      }
      case "Communication Style":
        details.communicationStyle ??= TINDER_COMMUNICATION[choice];
        return;
      case "Love Style":
      case "Love Language":
        details.loveLanguage ??= TINDER_LOVE[choice];
        return;
      case "Social Media":
        details.socialMedia ??= TINDER_SOCIAL[choice];
        return;
      case "Sleeping Habits":
        details.sleepingHabits ??= TINDER_SLEEP[choice];
        return;
      case "Personality Type":
      case "MBTI":
        details.personalityType ??= choice;
        return;
      case "Cannabis":
        fields.cannabis ??= TINDER_CANNABIS[choice];
        return;
      default:
        // Zodiac, Education, Family Plans, Drinking, Smoking, Workout, and
        // the legacy mixed "Basics" / "Lifestyle" descriptors: match by value.
        applyByValue(choice);
    }
  };

  const applyByValue = (choice: string) => {
    const sign = choice.toUpperCase();
    if (isOneOf(ZODIAC_SIGNS, sign)) fields.zodiac ??= sign;
    fields.educationLevel ??= TINDER_EDUCATION[choice];
    const family = TINDER_FAMILY[choice];
    if (family) {
      fields.familyPlans ??= family.familyPlans;
      fields.children ??= family.children;
    }
    fields.drinking ??= TINDER_DRINKING[choice];
    fields.smoking ??= TINDER_SMOKING[choice];
    fields.workout ??= TINDER_WORKOUT[choice];
  };

  for (const descriptor of descriptors) {
    for (const choice of descriptor.choices) apply(descriptor.name, choice);
  }
  return { fields, details };
}

// ---- Hinge wording → our values ---------------------------------------

const HINGE_DATING_INTENTION: Record<string, DatingIntention> = {
  "Life partner": "LIFE_PARTNER",
  "Long-term relationship": "LONG_TERM",
  "Long-term relationship, open to short": "LONG_TERM_OPEN_TO_SHORT",
  "Short-term relationship, open to long": "SHORT_TERM_OPEN_TO_LONG",
  "Short-term relationship": "SHORT_TERM",
  "Figuring out my dating goals": "FIGURING_IT_OUT",
};
const HINGE_FAMILY_PLANS: Record<string, FamilyPlans> = {
  "Want children": "WANT_CHILDREN",
  "Don't want children": "DONT_WANT_CHILDREN",
  "Open to children": "OPEN_TO_CHILDREN",
  "Not sure yet": "NOT_SURE",
};
const HINGE_CHILDREN: Record<string, Children> = {
  "Have children": "HAS_CHILDREN",
  "Don't have children": "NO_CHILDREN",
};
const HINGE_POLITICS: Record<string, Politics> = {
  Liberal: "LIBERAL",
  Moderate: "MODERATE",
  Conservative: "CONSERVATIVE",
  "Not Political": "NOT_POLITICAL",
  Other: "OTHER",
};
const HINGE_EDUCATION: Record<string, EducationLevel> = {
  "High School": "HIGH_SCHOOL",
  Undergraduate: "BACHELORS",
  Postgraduate: "MASTERS",
};

function hingeRelationshipType(value: string): RelationshipType | undefined {
  if (value.includes("Figuring out")) return "FIGURING_OUT";
  if (value.includes("Non-monogamy")) return "NON_MONOGAMY";
  if (value.includes("Monogamy")) return "MONOGAMY";
  return undefined;
}

function hingeReligion(values: readonly string[] | null): Religion | undefined {
  const first = values?.[0]?.toUpperCase();
  return isOneOf(RELIGIONS, first) ? first : undefined;
}

/** Hinge exports a boolean per habit, shown only when displayed. */
function hingeHabit<T extends string>(
  displayed: boolean,
  value: boolean,
  yes: T,
  no: T,
): T | undefined {
  if (!displayed) return undefined;
  return value ? yes : no;
}

function splitList(value: string): string[] {
  return value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

// ---- Entry point --------------------------------------------------------

/**
 * The prefill for a new column of `provider`. A Tinder column reads the
 * Tinder upload, a Hinge column the Hinge upload. Raya uses only its own source.
 * Other apps take shared fields from whichever upload exists (Tinder first).
 */
export async function prefillColumn(
  userId: string,
  provider: DataProvider,
): Promise<Prefill> {
  if (provider === "RAYA") {
    const raya = await getRayaProfileSource(userId);
    return {
      age: raya?.age,
      fields: raya?.fields ?? {},
      providerDetails: {},
      raya: raya ?? undefined,
    };
  }
  const [tinder, hinge] = await Promise.all([
    db.query.tinderProfileTable.findFirst({
      where: eq(tinderProfileTable.userId, userId),
      orderBy: [desc(tinderProfileTable.createdAt)],
      columns: {
        ageAtUpload: true,
        bio: true,
        city: true,
        jobTitle: true,
        jobTitleDisplayed: true,
        company: true,
        companyDisplayed: true,
        school: true,
        schoolDisplayed: true,
        userInterests: true,
        descriptors: true,
      },
    }),
    db.query.hingeProfileTable.findFirst({
      where: eq(hingeProfileTable.userId, userId),
      orderBy: [desc(hingeProfileTable.createdAt)],
      with: {
        // The export holds every prompt ever written. Hinge shows three.
        prompts: {
          where: eq(hingePromptTable.type, "text"),
          orderBy: [desc(hingePromptTable.updatedPromptAt)],
          limit: 3,
        },
      },
    }),
  ]);

  const fromTinder = (): Prefill | null => {
    if (!tinder) return null;
    const { fields, details } = fromTinderDescriptors(tinder.descriptors ?? []);
    return {
      age: tinder.ageAtUpload,
      fields: {
        ...fields,
        bio: tinder.bio,
        city: tinder.city,
        jobTitle: tinder.jobTitleDisplayed === false ? null : tinder.jobTitle,
        company: tinder.companyDisplayed === false ? null : tinder.company,
        school: tinder.schoolDisplayed === false ? null : tinder.school,
        interests: tinder.userInterests?.length ? tinder.userInterests : null,
      },
      providerDetails: details,
    };
  };

  const fromHinge = (): Prefill | null => {
    if (!hinge) return null;
    const shown = <T>(displayed: boolean, value: T) =>
      displayed ? value : undefined;
    return {
      age: hinge.ageAtUpload,
      prompts: hinge.prompts.flatMap(({ prompt, answerText }) =>
        prompt && answerText ? [{ prompt, answer: answerText }] : [],
      ),
      fields: {
        heightCm: hinge.heightCentimeters || null,
        jobTitle: shown(hinge.jobTitleDisplayed, hinge.jobTitle) || null,
        company: shown(hinge.workplacesDisplayed, hinge.workplaces?.[0]),
        school: shown(hinge.schoolsDisplayed, hinge.schools?.[0]),
        hometown: shown(hinge.hometownsDisplayed, hinge.hometowns?.[0]),
        educationLevel: HINGE_EDUCATION[hinge.educationAttained],
        languages: shown(
          hinge.languagesSpokenDisplayed,
          splitList(hinge.languagesSpoken),
        ),
        verified: hinge.selfieVerified,
        datingIntention: shown(
          hinge.datingIntentionDisplayed,
          HINGE_DATING_INTENTION[hinge.datingIntention],
        ),
        relationshipType: shown(
          hinge.relationshipTypeDisplayed,
          hingeRelationshipType(hinge.relationshipType),
        ),
        familyPlans: shown(
          hinge.familyPlansDisplayed,
          HINGE_FAMILY_PLANS[hinge.familyPlans],
        ),
        children: shown(
          hinge.childrenDisplayed,
          HINGE_CHILDREN[hinge.children],
        ),
        religion: shown(
          hinge.religionsDisplayed,
          hingeReligion(hinge.religions),
        ),
        politics: shown(
          hinge.politicsDisplayed,
          HINGE_POLITICS[hinge.politics],
        ),
        drinking: hingeHabit<Drinking>(
          hinge.drinkingDisplayed,
          hinge.drinking,
          "SOCIALLY",
          "NO",
        ),
        smoking: hingeHabit<Smoking>(
          hinge.smokingDisplayed,
          hinge.smoking,
          "YES",
          "NO",
        ),
        cannabis: hingeHabit<Cannabis>(
          hinge.marijuanaDisplayed,
          hinge.marijuana,
          "YES",
          "NO",
        ),
      },
      providerDetails:
        provider === "HINGE"
          ? {
              ethnicities: shown(
                hinge.ethnicitiesDisplayed,
                hinge.ethnicities ?? undefined,
              ),
              drugs: hingeHabit(hinge.drugsDisplayed, hinge.drugs, "YES", "NO"),
            }
          : {},
    };
  };

  const primary =
    provider === "HINGE"
      ? (fromHinge() ?? fromTinder())
      : (fromTinder() ?? fromHinge());
  if (!primary) return { fields: {}, providerDetails: {} };

  // Provider details and prompts only carry over from the column's own app.
  const ownApp =
    (provider === "TINDER" && tinder) || (provider === "HINGE" && hinge);
  return {
    age: primary.age,
    fields: primary.fields,
    // Undefined keys drop out when the jsonb is serialized.
    providerDetails: ownApp ? primary.providerDetails : {},
    prompts: ownApp ? primary.prompts : undefined,
  };
}
