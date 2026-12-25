import { eq } from "drizzle-orm";

import { columnProfileFieldsSchema } from "@/lib/profile-compare/profile-fields.schemas";
import { db } from "@/server/db";
import { rayaProfileTable } from "@/server/db/schema";

export async function getRayaProfileSource(userId: string) {
  const profile = await db.query.rayaProfileTable.findFirst({
    where: eq(rayaProfileTable.userId, userId),
    columns: {
      ageAtUpload: true,
      residenceLocation: true,
      occupation: true,
      company: true,
    },
  });
  if (!profile) return null;
  // Analytics accepts longer labels than the editor. Keep the rest editable
  // when one label does not fit, without truncating a supplied detail.
  const { city, jobTitle, company } = columnProfileFieldsSchema.shape;
  const fields = {
    city: city.safeParse(profile.residenceLocation).data,
    jobTitle: jobTitle.safeParse(profile.occupation).data,
    company: company.safeParse(profile.company).data,
  };
  return {
    fields,
    age: profile.ageAtUpload,
    skippedFields: Object.entries(fields)
      .filter(([, value]) => value === undefined)
      .map(([key]) => key),
  };
}
