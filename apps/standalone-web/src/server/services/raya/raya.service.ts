import { differenceInDays, differenceInYears, max, min } from "date-fns";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import { mapHingeGender } from "@/lib/utils/gender";
import { createSHA256Hash } from "@/lib/utils/hash";
import { DomainError } from "@/server/domains/error";
import { withTransaction, db } from "@/server/db";
import {
  matchTable,
  mediaTable,
  messageTable,
  originalAnonymizedFileTable,
  rayaProfileTable,
  rayaUsageTable,
  type MatchInsert,
  type MediaInsert,
  type MessageInsert,
  type RayaProfile,
  type RayaProfileInsert,
  type RayaUsageInsert,
} from "@/server/db/schema";
import { createId } from "@/server/db/utils";
import { fetchBlobJson } from "@/server/services/blob.service";
import {
  applyPhotoChoiceInTx,
  blurredCopyFields,
  deleteBlurredCopies,
  deleteMediaRowsInTx,
  photosOf,
  planMediaReconciliation,
} from "@/server/services/profile/blurred-photo.service";

const rayaUsageSchema = z.object({
  date: z.iso.date(),
  likes: z.number().int().nonnegative(),
  passes: z.number().int().nonnegative(),
  matches: z.number().int().nonnegative(),
  messagesSent: z.number().int().nonnegative(),
  likeTimes: z.array(z.number().int()).max(10_000).optional(),
});

const anonymizedRayaDataSchema = z.object({
  User: z.object({
    birth_date: z.string().refine((date) => !Number.isNaN(Date.parse(date))),
    gender: z.string().min(1).max(100),
    occupation: z.string().max(500).optional(),
    residence_location: z.string().max(500).optional(),
    company: z.string().max(500).optional(),
    status: z.string().max(100).optional(),
    instagram_connected: z.boolean(),
    website_connected: z.boolean(),
    photos: z
      .array(z.object({ url: z.url(), blurredUrl: z.url().optional() }))
      .max(20),
  }),
  Usage: z.array(rayaUsageSchema).min(1).max(5000),
  Messages: z
    .array(
      z.object({
        sent_at: z.string().refine((date) => !Number.isNaN(Date.parse(date))),
        content: z.string().min(1).max(20_000),
      }),
    )
    .max(200_000)
    .default([]),
  Summary: z.object({
    likes: z.number().int().nonnegative(),
    passes: z.number().int().nonnegative(),
    matches: z.number().int().nonnegative(),
    messagesSent: z.number().int().nonnegative(),
    firstActivityAt: z.iso.date(),
    lastActivityAt: z.iso.date(),
  }),
});

type AnonymizedRayaData = z.infer<typeof anonymizedRayaDataSchema>;

function summarizeUsage(json: AnonymizedRayaData) {
  const totals = json.Usage.reduce(
    (total, day) => ({
      likes: total.likes + day.likes,
      passes: total.passes + day.passes,
      matches: total.matches + day.matches,
      messagesSent: total.messagesSent + day.messagesSent,
    }),
    { likes: 0, passes: 0, matches: 0, messagesSent: 0 },
  );
  const [firstDate, ...laterDates] = json.Usage.map((day) => day.date).sort();
  // The schema requires at least one usage day.
  if (firstDate === undefined) throw new Error("Raya export has no usage days");

  return {
    ...totals,
    firstActivityAt: firstDate,
    lastActivityAt: laterDates.at(-1) ?? firstDate,
  };
}

function buildProfileInsert(
  json: AnonymizedRayaData,
  activityRange: { firstActivityAt: string; lastActivityAt: string },
  rayaId: string,
  userId: string,
): Omit<RayaProfileInsert, "createdAt" | "updatedAt"> {
  const firstDayOnApp = new Date(activityRange.firstActivityAt);
  const lastDayOnApp = new Date(activityRange.lastActivityAt);
  const birthDate = new Date(json.User.birth_date);

  return {
    rayaId,
    userId,
    birthDate,
    ageAtUpload: differenceInYears(new Date(), birthDate),
    gender: mapHingeGender(json.User.gender.toLowerCase()),
    genderStr: json.User.gender,
    occupation: json.User.occupation ?? null,
    company: json.User.company ?? null,
    residenceLocation: json.User.residence_location ?? null,
    status: json.User.status ?? null,
    instagramConnected: json.User.instagram_connected,
    websiteConnected: json.User.website_connected,
    firstDayOnApp,
    lastDayOnApp,
    daysInProfilePeriod: differenceInDays(lastDayOnApp, firstDayOnApp) + 1,
  };
}

/**
 * A later upload adds to the saved history. The newest export describes the
 * person, as on Tinder and Hinge.
 */
function addToSavedProfile(
  saved: RayaProfile,
  incoming: ReturnType<typeof buildProfileInsert>,
  consentWork: boolean,
): ReturnType<typeof buildProfileInsert> {
  const newest = incoming.lastDayOnApp < saved.lastDayOnApp ? saved : incoming;
  const firstDayOnApp = min([saved.firstDayOnApp, incoming.firstDayOnApp]);
  const lastDayOnApp = max([saved.lastDayOnApp, incoming.lastDayOnApp]);
  return {
    ...newest,
    userId: incoming.userId,
    company: consentWork ? newest.company : null,
    firstDayOnApp,
    lastDayOnApp,
    daysInProfilePeriod: differenceInDays(lastDayOnApp, firstDayOnApp) + 1,
  };
}

function buildMediaInserts(
  photos: AnonymizedRayaData["User"]["photos"],
  rayaProfileId: string,
  userId: string,
): MediaInsert[] {
  return photos.map((photo, position) => ({
    id: createId("media"),
    type: "photo",
    url: photo.url,
    position,
    rayaProfileId,
    ...blurredCopyFields(photo, userId),
  }));
}

function buildUsageInserts(
  json: AnonymizedRayaData,
  rayaId: string,
): RayaUsageInsert[] {
  return json.Usage.map((day) => {
    const totalSwipes = day.likes + day.passes;
    return {
      dateStamp: new Date(day.date),
      dateStampRaw: day.date,
      rayaProfileId: rayaId,
      swipeLikes: day.likes,
      swipePasses: day.passes,
      swipesCombined: totalSwipes,
      matches: day.matches,
      messagesSent: day.messagesSent,
      matchRate: day.likes > 0 ? day.matches / day.likes : 0,
      likeRate: totalSwipes > 0 ? day.likes / totalSwipes : 0,
      likeTimes: day.likeTimes ?? null,
    };
  });
}

/** One `match` row for each day, because Raya leaves out who a message went to. */
async function buildMessageDays(json: AnonymizedRayaData, rayaId: string) {
  const days = new Map<string, AnonymizedRayaData["Messages"]>();
  for (const message of json.Messages) {
    const date = message.sent_at.slice(0, 10);
    days.set(date, [...(days.get(date) ?? []), message]);
  }
  return Promise.all(
    [...days]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(async ([date, unsorted], order) => {
        const sent = [...unsorted].sort((a, b) =>
          a.sent_at.localeCompare(b.sent_at),
        );
        // The same day has the same ID in every file.
        const hash = await createSHA256Hash(
          JSON.stringify(["raya-message-day", rayaId, date]),
        );
        const matchId = `match_${hash}`;
        const messages = sent.map(
          ({ sent_at, content }, index): MessageInsert => ({
            id: createId("msg"),
            matchId,
            rayaProfileId: rayaId,
            to: 0,
            sentDate: new Date(sent_at),
            sentDateRaw: sent_at,
            contentRaw: content,
            content,
            charCount: content.length,
            messageType: "TEXT",
            sender: "user",
            senderSource: "export",
            order: index,
          }),
        );
        const match: MatchInsert = {
          id: matchId,
          rayaProfileId: rayaId,
          order,
          totalMessageCount: messages.length,
          textCount: messages.length,
          gifCount: 0,
          gestureCount: 0,
          otherMessageTypeCount: 0,
          initialMessageAt: messages[0]?.sentDate,
          lastMessageAt: messages.at(-1)?.sentDate,
        };
        return { match, messages };
      }),
  );
}

export async function getRayaProfileForUser(
  userId: string,
): Promise<RayaProfile | null> {
  return (
    (await db.query.rayaProfileTable.findFirst({
      where: eq(rayaProfileTable.userId, userId),
    })) ?? null
  );
}

const isSameDay = (a: Date, b: Date) =>
  a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10);

/** Raya exports no account ID, so the exact birth date shows whose file it is. */
export async function saveRayaProfile(data: {
  blobUrl: string;
  userId: string;
  consentPhotos?: boolean;
  consentBlurred?: boolean;
  consentWork?: boolean;
  startOver?: boolean;
}): Promise<{
  profile: RayaProfile;
  created: boolean;
  metrics: {
    usageDays: number;
    likes: number;
    passes: number;
    matches: number;
    messagesSent: number;
  };
}> {
  const rawJson = await fetchBlobJson(data.blobUrl);
  const json = anonymizedRayaDataSchema.parse(rawJson);
  const summary = summarizeUsage(json);
  const saved = await getRayaProfileForUser(data.userId);
  const rayaId =
    saved?.rayaId ??
    (await createSHA256Hash(JSON.stringify(["raya-profile:v2", data.userId])));
  const usageInput = buildUsageInserts(json, rayaId);
  const messageDays = await buildMessageDays(json, rayaId);
  const incoming = buildProfileInsert(json, summary, rayaId, data.userId);
  const addTo = data.startOver ? null : saved;
  if (addTo && !isSameDay(addTo.birthDate, incoming.birthDate)) {
    throw new DomainError({
      code: "BAD_REQUEST",
      message:
        "This export has a different birth date from your saved Raya profile, so it can't be added to it.",
    });
  }
  const profileInput = addTo
    ? addToSavedProfile(addTo, incoming, data.consentWork ?? true)
    : incoming;

  const olderFile =
    !!addTo && new Date(summary.lastActivityAt) < addTo.lastDayOnApp;

  const orphanedCopies: string[] = [];
  const profile = await withTransaction(async (tx) => {
    await tx.insert(originalAnonymizedFileTable).values({
      id: createId("oaf"),
      dataProvider: "RAYA",
      swipestatsVersion: "SWIPESTATS_4",
      file: null,
      blobUrl: data.blobUrl,
      userId: data.userId,
    });

    // Days in the newest file replace the saved ones. Other saved days stay.
    if (!olderFile) {
      await tx.delete(rayaUsageTable).where(
        and(
          eq(rayaUsageTable.rayaProfileId, rayaId),
          data.startOver
            ? undefined
            : inArray(
                rayaUsageTable.dateStampRaw,
                usageInput.map((day) => day.dateStampRaw),
              ),
        ),
      );
      const replacedDays = data.startOver
        ? undefined
        : messageDays.map(({ match }) => match.id);
      // Messages restrict deleting their day, so they go first.
      await tx
        .delete(messageTable)
        .where(
          and(
            eq(messageTable.rayaProfileId, rayaId),
            replacedDays && inArray(messageTable.matchId, replacedDays),
          ),
        );
      await tx
        .delete(matchTable)
        .where(
          and(
            eq(matchTable.rayaProfileId, rayaId),
            replacedDays && inArray(matchTable.id, replacedDays),
          ),
        );
    }

    const [savedProfile] = await tx
      .insert(rayaProfileTable)
      .values(profileInput)
      .onConflictDoUpdate({
        target: rayaProfileTable.rayaId,
        set: {
          ...profileInput,
          updatedAt: new Date(),
        },
      })
      .returning();

    if (!savedProfile) throw new Error("Failed to save Raya profile");

    if (usageInput.length > 0) {
      await tx.insert(rayaUsageTable).values(usageInput).onConflictDoNothing();
    }
    for (let i = 0; i < messageDays.length; i += 500) {
      const batch = messageDays.slice(i, i + 500);
      const inserted = await tx
        .insert(matchTable)
        .values(batch.map(({ match }) => match))
        .onConflictDoNothing()
        .returning({ id: matchTable.id });
      const newDays = new Set(inserted.map(({ id }) => id));
      const messages = batch.flatMap((day) =>
        newDays.has(day.match.id) ? day.messages : [],
      );
      for (let j = 0; j < messages.length; j += 1000) {
        await tx.insert(messageTable).values(messages.slice(j, j + 1000));
      }
    }

    const photos = photosOf("raya", rayaId);
    if (data.startOver) await deleteMediaRowsInTx(tx, photos, orphanedCopies);
    const savedPhotos = await tx.query.mediaTable.findMany({
      where: photos,
      columns: { url: true },
    });
    const mediaPlan = planMediaReconciliation(
      savedPhotos.map((photo) => photo.url),
      buildMediaInserts(json.User.photos, rayaId, data.userId),
      data.consentPhotos ?? true,
    );
    if (mediaPlan.removeExisting) {
      await deleteMediaRowsInTx(tx, photos, orphanedCopies);
    }
    if (mediaPlan.rowsToInsert.length > 0) {
      await tx.insert(mediaTable).values(mediaPlan.rowsToInsert);
    }
    await applyPhotoChoiceInTx(
      tx,
      "raya",
      rayaId,
      data.consentBlurred,
      orphanedCopies,
      mediaPlan.uploaded,
      olderFile,
    );

    return savedProfile;
  });
  await deleteBlurredCopies(orphanedCopies);

  return {
    profile,
    created: !saved,
    metrics: {
      usageDays: usageInput.length,
      likes: summary.likes,
      passes: summary.passes,
      matches: summary.matches,
      messagesSent: summary.messagesSent,
    },
  };
}
