import { eq, sql, type SQL } from "drizzle-orm";
import { db, type TransactionClient } from "@/server/db";
import {
  userTable,
  type Gender,
  type HingeProfile,
  type TinderProfile,
  type User,
} from "@/server/db/schema";

/** The user columns Profile Compare and uploads share. */
export const identityColumns = {
  displayName: true,
  birthDate: true,
  reportedAge: true,
  ageReportedAt: true,
  gender: true,
  nationality: true,
  heightCm: true,
  hometown: true,
  city: true,
  country: true,
  region: true,
} as const;

export type UserIdentity = Pick<User, keyof typeof identityColumns>;

const YEAR_MS = 365.2425 * 24 * 60 * 60 * 1000;

/** A reported age grows from the day it was reported; else the birth date. */
export function ageOf(
  user: Pick<UserIdentity, "birthDate" | "reportedAge" | "ageReportedAt">,
  now = new Date(),
): number | null {
  if (user.reportedAge !== null) {
    const since = user.ageReportedAt
      ? Math.floor((now.getTime() - user.ageReportedAt.getTime()) / YEAR_MS)
      : 0;
    return user.reportedAge + Math.max(0, since);
  }
  if (!user.birthDate) return null;
  const b = user.birthDate;
  const had =
    now.getUTCMonth() > b.getUTCMonth() ||
    (now.getUTCMonth() === b.getUTCMonth() &&
      now.getUTCDate() >= b.getUTCDate());
  return now.getUTCFullYear() - b.getUTCFullYear() - (had ? 0 : 1);
}

/**
 * Who a comparison shows: the user record, else the comparison's old copy.
 * A public share shows the name and age only, never where the user lives.
 */
export function withIdentity<
  T extends {
    profileName: string | null;
    age: number | null;
    city: string | null;
    country: string | null;
    hometown: string | null;
    nationality: string | null;
    heightCm: number | null;
    user: UserIdentity | null;
  },
>(
  { user, ...comparison }: T,
  view: "owner" | "public" = "owner",
): Omit<T, "user"> {
  if (!user) return comparison;
  const named = {
    ...comparison,
    profileName: user.displayName ?? comparison.profileName,
    age: ageOf(user) ?? comparison.age,
  };
  if (view === "public") return named;
  return {
    ...named,
    city: user.city ?? comparison.city,
    country: user.country ?? comparison.country,
    hometown: user.hometown ?? comparison.hometown,
    nationality: user.nationality ?? comparison.nationality,
    heightCm: user.heightCm ?? comparison.heightCm,
  };
}

/** The user's own edit. An age is stored as reported today. */
export async function setUserIdentity(
  userId: string,
  edit: { displayName?: string | null; age?: number | null },
) {
  const set: Partial<UserIdentity> = {};
  if (edit.displayName !== undefined) set.displayName = edit.displayName;
  if (edit.age !== undefined) {
    set.reportedAge = edit.age;
    set.ageReportedAt = edit.age === null ? null : new Date();
  }
  if (Object.keys(set).length === 0) return;
  await db.update(userTable).set(set).where(eq(userTable.id, userId));
}

type Fill = {
  birthDate?: Date | null;
  gender?: Gender | null;
  heightCm?: number | null;
  hometown?: string | null;
  city?: string | null;
  country?: string | null;
  region?: string | null;
};

/** An upload's facts, written only where the user record is still empty. */
export async function fillUserIdentity(
  client: TransactionClient | typeof db,
  userId: string | null,
  fill: Fill,
) {
  if (!userId) return;
  // coalesce keeps whatever the user record already holds.
  const set: Partial<Record<keyof Fill, SQL>> = {};
  const keep = (key: keyof Fill, value: unknown, cast = "") => {
    if (value === null || value === undefined) return;
    set[key] = sql`coalesce(${userTable[key]}, ${value}${sql.raw(cast)})`;
  };
  keep("birthDate", fill.birthDate?.toISOString().slice(0, 10), "::date");
  keep("gender", fill.gender === "UNKNOWN" ? null : fill.gender, '::"Gender"');
  keep("heightCm", fill.heightCm);
  keep("hometown", fill.hometown);
  keep("city", fill.city);
  keep("country", fill.country);
  keep("region", fill.region);
  if (Object.keys(set).length === 0) return;
  await client.update(userTable).set(set).where(eq(userTable.id, userId));
}

export function identityFromTinder(profile: TinderProfile): Fill {
  return {
    birthDate: profile.birthDate,
    gender: profile.gender,
    city: profile.city,
    country: profile.country,
    region: profile.region,
  };
}

export function identityFromHinge(profile: HingeProfile): Fill {
  return {
    birthDate: profile.birthDate,
    gender: profile.gender,
    heightCm: profile.heightCentimeters || null,
    hometown: profile.hometowns?.[0] ?? null,
    country: profile.country,
  };
}
