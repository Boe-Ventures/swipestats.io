import { swipestatsTierEnum, type userTable } from "@/server/db/schema";

/**
 * Columns of `user` that SwipeStats adds on top of Better Auth's core user.
 * The Drizzle row is the source of truth; `userAdditionalFields` tells Better
 * Auth about them, and `UserFieldsMatchSchema` in `config.ts` fails to compile
 * if the two drift apart.
 */
export type UserExtension = Pick<
  typeof userTable.$inferSelect,
  | "swipestatsTier"
  | "subscriptionProviderId"
  | "subscriptionCurrentPeriodEnd"
  | "isLifetime"
  | "city"
  | "country"
  | "analyticsConsent"
>;

/** The subset of Better Auth's field config we use; keeps `type` literal. */
type AdditionalField = {
  type: "string" | "boolean" | "date" | "json" | string[];
  required: boolean;
  defaultValue?: string | boolean;
  input: false;
};

/**
 * Better Auth `user.additionalFields`. Every field is `input: false`: clients
 * must not write them through `/update-user` or sign-up. Subscription fields
 * change only through billing webhooks, location through `userRouter`, consent
 * through `consentRouter`.
 */
export const userAdditionalFields = {
  swipestatsTier: {
    type: [...swipestatsTierEnum.enumValues],
    required: false,
    defaultValue: "FREE",
    input: false,
  },
  subscriptionProviderId: { type: "string", required: false, input: false },
  subscriptionCurrentPeriodEnd: {
    type: "date",
    required: false,
    input: false,
  },
  isLifetime: {
    type: "boolean",
    required: false,
    defaultValue: false,
    input: false,
  },
  city: { type: "string", required: false, input: false },
  country: { type: "string", required: false, input: false },
  // Better Auth types "json" fields as Record<string, any>; read it through
  // `readConsent()`, which parses it with the consent zod schema.
  analyticsConsent: { type: "json", required: false, input: false },
} satisfies Record<keyof UserExtension, AdditionalField>;

type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

/**
 * True for every field whose Better Auth session type matches the Drizzle
 * column type (ignoring null/undefined, which Better Auth widens). JSON fields
 * are excluded because Better Auth cannot type them.
 */
export type FieldsMatch<SessionUser> = {
  [K in Exclude<
    keyof UserExtension,
    "analyticsConsent"
  >]: K extends keyof SessionUser
    ? Same<NonNullable<SessionUser[K]>, NonNullable<UserExtension[K]>>
    : false;
};
