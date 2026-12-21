/**
 * Write validation for Profile Compare's profile fields. The types come from
 * profile-fields.ts; these schemas are checked against them so the two cannot
 * drift.
 */
import { z } from "zod";

import { educationLevelEnum, type DataProvider } from "@/server/db/schema";

import {
  CANNABIS,
  CHILDREN,
  DATING_INTENTIONS,
  DRINKING,
  FAMILY_PLANS,
  HINGE_DRUGS,
  PETS,
  POLITICS,
  RELATIONSHIP_TYPES,
  RELIGIONS,
  SMOKING,
  TINDER_COMMUNICATION_STYLES,
  TINDER_LOVE_LANGUAGES,
  TINDER_SLEEPING_HABITS,
  TINDER_SOCIAL_MEDIA,
  WORKOUT,
  ZODIAC_SIGNS,
  type ProviderDetails,
  type ProviderDetailsMap,
} from "./profile-fields";

const text = (max: number) => z.string().trim().max(max).nullable().optional();

/** The shared profile columns. null clears a field; undefined leaves it. */
export const columnProfileFieldsSchema = z.object({
  heightCm: z.number().int().min(100).max(250).nullable().optional(),
  city: text(80),
  hometown: text(80),
  jobTitle: text(80),
  company: text(80),
  school: text(120),
  educationLevel: z.enum(educationLevelEnum.enumValues).nullable().optional(),
  languages: z
    .array(z.string().trim().min(1).max(40))
    .max(10)
    .nullable()
    .optional(),
  verified: z.boolean().optional(),
  datingIntention: z.enum(DATING_INTENTIONS).nullable().optional(),
  relationshipType: z.enum(RELATIONSHIP_TYPES).nullable().optional(),
  zodiac: z.enum(ZODIAC_SIGNS).nullable().optional(),
  familyPlans: z.enum(FAMILY_PLANS).nullable().optional(),
  children: z.enum(CHILDREN).nullable().optional(),
  religion: z.enum(RELIGIONS).nullable().optional(),
  politics: z.enum(POLITICS).nullable().optional(),
  drinking: z.enum(DRINKING).nullable().optional(),
  smoking: z.enum(SMOKING).nullable().optional(),
  cannabis: z.enum(CANNABIS).nullable().optional(),
  workout: z.enum(WORKOUT).nullable().optional(),
  pets: z.array(z.enum(PETS)).max(5).nullable().optional(),
  interests: z
    .array(z.string().trim().min(1).max(40))
    .max(10)
    .nullable()
    .optional(),
});
export type ColumnProfileFields = z.infer<typeof columnProfileFieldsSchema>;

const noDetails = z.object({}).strict();

/** One schema per app; the build breaks if an app is missing or mistyped. */
export const PROVIDER_DETAILS_SCHEMAS = {
  TINDER: z
    .object({
      communicationStyle: z.enum(TINDER_COMMUNICATION_STYLES).optional(),
      loveLanguage: z.enum(TINDER_LOVE_LANGUAGES).optional(),
      socialMedia: z.enum(TINDER_SOCIAL_MEDIA).optional(),
      sleepingHabits: z.enum(TINDER_SLEEPING_HABITS).optional(),
      personalityType: z.string().trim().max(10).optional(),
    })
    .strict(),
  HINGE: z
    .object({
      ethnicities: z.array(z.string().trim().min(1).max(40)).max(5).optional(),
      drugs: z.enum(HINGE_DRUGS).optional(),
    })
    .strict(),
  BUMBLE: noDetails,
  GRINDR: noDetails,
  BADOO: noDetails,
  BOO: noDetails,
  OK_CUPID: noDetails,
  FEELD: noDetails,
  RAYA: z
    .object({
      instagram: z.string().trim().min(1).max(40).optional(),
      website: z.string().trim().min(1).max(120).optional(),
      profileSong: z.string().trim().min(1).max(120).optional(),
    })
    .strict(),
} satisfies { [P in DataProvider]: z.ZodType<ProviderDetailsMap[P]> };

/** Validates untrusted `providerDetails` against the column's own app. */
export function parseProviderDetails(
  provider: DataProvider,
  value: unknown,
): ProviderDetails {
  return PROVIDER_DETAILS_SCHEMAS[provider].parse(value);
}
