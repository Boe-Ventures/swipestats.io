import { and, asc, eq, isNotNull, sql } from "drizzle-orm";

import { isKnownHingeAccount } from "@/lib/hinge/account-period";
import { deriveTinderProfileIdFromExport } from "@/lib/upload/tinder-profile-id";
import { parseAnonymizedHingeBlob } from "@/lib/upload/hinge-runtime-schema";
import { db, type TransactionClient } from "@/server/db";
import {
  aiOutputTable,
  hingeProfileTable,
  mediaTable,
  messageTable,
  originalAnonymizedFileTable,
  purchaseTable,
  rayaProfileTable,
  tinderProfileTable,
  userTable,
} from "@/server/db/schema";
import { DomainError } from "@/server/domains/error";
import { fetchBlobJson } from "./blob.service";
import { additiveUpdateHingeProfile } from "./hinge/hinge-additive.service";
import { additiveUpdateProfile } from "./profile/additive.service";
import { deleteMediaRowsInTx, photosOf } from "./profile/blurred-photo.service";
import { parseAnonymizedTinderData } from "./profile/validation.service";
import { saveRayaProfile } from "./raya/raya.service";
import { purgeTinderSwipeRankProfilesInTx } from "./swipe-rank/lifecycle.service";

const APPS = {
  tinder: {
    name: "Tinder",
    provider: "TINDER",
    table: tinderProfileTable,
    id: tinderProfileTable.tinderId,
  },
  hinge: {
    name: "Hinge",
    provider: "HINGE",
    table: hingeProfileTable,
    id: hingeProfileTable.hingeId,
  },
  raya: {
    name: "Raya",
    provider: "RAYA",
    table: rayaProfileTable,
    id: rayaProfileTable.rayaId,
  },
} as const;

type App = keyof typeof APPS;
const APP_KEYS = ["tinder", "hinge", "raya"] as const;

export type AddedGuestProfile = { app: App; from: string; to: string };

async function profileOf(app: App, userId: string) {
  const { table, id } = APPS[app];
  const [profile] = await db
    .select({ id, birthDate: table.birthDate })
    .from(table)
    .where(eq(table.userId, userId))
    .limit(1);
  return profile;
}

/** Hinge exports only an age, so its birth year can be off by one. */
async function isSamePerson(
  app: App,
  guest: { id: string; birthDate: Date },
  saved: { id: string; birthDate: Date },
) {
  if (app !== "hinge") {
    return (
      guest.birthDate.toISOString().slice(0, 10) ===
      saved.birthDate.toISOString().slice(0, 10)
    );
  }
  const [guestAccount, savedAccount] = await Promise.all(
    [guest.id, saved.id].map((id) =>
      db.query.hingeProfileTable.findFirst({
        where: eq(hingeProfileTable.hingeId, id),
        columns: { createDate: true, firstAccountCreateDate: true },
      }),
    ),
  );
  if (
    guestAccount &&
    savedAccount &&
    isKnownHingeAccount(savedAccount, guestAccount.createDate)
  ) {
    return true;
  }
  return (
    Math.abs(
      guest.birthDate.getUTCFullYear() - saved.birthDate.getUTCFullYear(),
    ) <= 1
  );
}

/**
 * A person has one profile per app. When a guest signs in to an account that
 * already has the app, the guest's files are added to that profile, as if they
 * were uploaded there. Adding a file twice changes nothing, so a sign-in that
 * fails later can be tried again.
 */
export async function addGuestUploads(
  guestId: string,
  userId: string,
): Promise<AddedGuestProfile[]> {
  const guestUser = await db.query.userTable.findFirst({
    where: eq(userTable.id, guestId),
    columns: { isAnonymous: true },
  });
  if (!guestUser?.isAnonymous) return [];

  const both = (
    await Promise.all(
      APP_KEYS.map(async (app) => ({
        app,
        guest: await profileOf(app, guestId),
        saved: await profileOf(app, userId),
      })),
    )
  ).flatMap(({ app, guest, saved }) =>
    guest && saved ? [{ app, guest, saved }] : [],
  );

  for (const { app, guest, saved } of both) {
    if (await isSamePerson(app, guest, saved)) continue;
    const { name } = APPS[app];
    throw new DomainError({
      code: "CONFLICT",
      message: `The ${name} file you just uploaded looks like someone else's, because its age doesn't match your saved ${name} profile. Upload your own file with "Start over", then sign in.`,
    });
  }

  for (const { app, guest, saved } of both) {
    const guestFiles = and(
      eq(originalAnonymizedFileTable.userId, guestId),
      eq(originalAnonymizedFileTable.dataProvider, APPS[app].provider),
      isNotNull(originalAnonymizedFileTable.blobUrl),
    );
    const files = await db.query.originalAnonymizedFileTable.findMany({
      where: guestFiles,
      orderBy: asc(originalAnonymizedFileTable.createdAt),
    });
    if (files.length === 0) {
      throw new Error(`The guest's ${app} profile has no saved file.`);
    }
    // The guest chose to keep the blurred copies to themselves.
    const [hidden] = await db
      .select({ id: mediaTable.id })
      .from(mediaTable)
      .where(
        and(
          photosOf(app, guest.id),
          eq(mediaTable.swipeRankImageReviewStatus, "OWNER_ONLY"),
        ),
      )
      .limit(1);

    for (const file of files) {
      const blobUrl = file.blobUrl!;
      const upload = {
        blobUrl,
        userId,
        consentBlurred: hidden ? false : undefined,
      };
      if (app === "hinge") {
        const verifiedJson = parseAnonymizedHingeBlob(
          await fetchBlobJson(blobUrl),
        );
        // The Hinge import reads only files of the person themself.
        await db
          .update(originalAnonymizedFileTable)
          .set({ userId })
          .where(eq(originalAnonymizedFileTable.id, file.id));
        await additiveUpdateHingeProfile({
          ...upload,
          hingeId: saved.id,
          verifiedJson,
        });
        continue;
      }
      if (app === "tinder") {
        const verifiedTinderJson = parseAnonymizedTinderData(
          await fetchBlobJson(blobUrl),
        );
        await additiveUpdateProfile({
          ...upload,
          tinderId: saved.id,
          verifiedTinderId:
            await deriveTinderProfileIdFromExport(verifiedTinderJson),
          verifiedTinderJson,
        });
      } else {
        await saveRayaProfile(upload);
      }
      // The import saved its own record of the file.
      await db
        .delete(originalAnonymizedFileTable)
        .where(eq(originalAnonymizedFileTable.id, file.id));
    }
  }
  return both.map(({ app, guest, saved }) => ({
    app,
    from: guest.id,
    to: saved.id,
  }));
}

/** Removes a guest profile whose files were added to the person's own. */
export async function removeAddedGuestProfileInTx(
  tx: TransactionClient,
  { app, from, to }: AddedGuestProfile,
  orphanedCopies: string[],
) {
  if (app !== "raya") {
    const output =
      app === "tinder"
        ? aiOutputTable.tinderProfileId
        : aiOutputTable.hingeProfileId;
    // Keep a roast the guest made, unless the profile already has one.
    await tx
      .update(aiOutputTable)
      .set(app === "tinder" ? { tinderProfileId: to } : { hingeProfileId: to })
      .where(
        and(
          eq(output, from),
          sql`NOT EXISTS (
            SELECT 1 FROM ai_output saved
            WHERE saved.${sql.identifier(app === "tinder" ? "tinder_profile_id" : "hinge_profile_id")} = ${to}
              AND saved.kind = ${aiOutputTable.kind}
              AND saved.scope = ${aiOutputTable.scope}
          )`,
        ),
      );
  }
  // Messages restrict deleting their match, so they go first.
  await tx.delete(messageTable).where(
    eq(
      {
        tinder: messageTable.tinderProfileId,
        hinge: messageTable.hingeProfileId,
        raya: messageTable.rayaProfileId,
      }[app],
      from,
    ),
  );
  if (app === "tinder") {
    await tx
      .update(purchaseTable)
      .set({ tinderProfileId: to })
      .where(eq(purchaseTable.tinderProfileId, from));
    await purgeTinderSwipeRankProfilesInTx(tx, [from]);
  }
  await deleteMediaRowsInTx(tx, photosOf(app, from), orphanedCopies);
  await tx.delete(APPS[app].table).where(eq(APPS[app].id, from));
}
