import { and, eq, inArray, isNull } from "drizzle-orm";
import { rayaPhotoUrl, rayaPhotoUrls } from "@/lib/profile-compare/raya-photos";

import { columnProfileFieldsSchema } from "@/lib/profile-compare/profile-fields.schemas";
import { db, withTransaction } from "@/server/db";
import { attachmentTable, rayaProfileTable } from "@/server/db/schema";
import { DomainError } from "@/server/domains/error";

export async function getRayaProfileSource(userId: string) {
  const profile = await db.query.rayaProfileTable.findFirst({
    where: eq(rayaProfileTable.userId, userId),
    columns: {
      ageAtUpload: true,
      residenceLocation: true,
      occupation: true,
      company: true,
      photoUrls: true,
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
  const photoUrls = profile.photoUrls.filter(
    (url) => rayaPhotoUrl.safeParse(url).success,
  );
  return {
    fields,
    age: profile.ageAtUpload,
    skippedFields: Object.entries(fields)
      .filter(([, value]) => value === undefined)
      .map(([key]) => key),
    photoUrls,
    skippedPhotos: profile.photoUrls.length - photoUrls.length,
  };
}

// Shared by the gallery primitive and the website. A global URL conflict is
// only reusable if the existing live gallery row belongs to this account.
export async function registerRayaPhotos(userId: string, urls: string[]) {
  const unique = [...new Set(rayaPhotoUrls.parse(urls))];
  return withTransaction(async (tx) => {
    await tx
      .insert(attachmentTable)
      .values(
        unique.map((url, index) => ({
          uploadedBy: userId,
          resourceType: "user_photo" as const,
          resourceId: "gallery",
          filename: "raya-" + (index + 1) + ".jpg",
          originalFilename: "raya-" + (index + 1) + ".jpg",
          mimeType: "image/jpeg",
          size: 0,
          url,
          metadata: { source: "raya" },
        })),
      )
      .onConflictDoNothing({ target: attachmentTable.url });
    const rows = await tx.query.attachmentTable.findMany({
      where: and(
        eq(attachmentTable.uploadedBy, userId),
        eq(attachmentTable.resourceType, "user_photo"),
        isNull(attachmentTable.deletedAt),
        inArray(attachmentTable.url, unique),
      ),
      columns: { id: true, url: true },
    });
    const byUrl = new Map(rows.map((row) => [row.url, row.id]));
    return unique.map((url) => {
      const attachmentId = byUrl.get(url);
      if (!attachmentId)
        throw new DomainError({
          code: "CONFLICT",
          message: "Could not add this photo to your gallery.",
        });
      return { attachmentId, url };
    });
  });
}
