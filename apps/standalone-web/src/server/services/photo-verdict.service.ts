import { and, eq, inArray, isNull, or } from "drizzle-orm";

import type { PhotoCrop } from "@/lib/photo-crop";
import { DomainError } from "@/server/domains/error";
import { db } from "../db";
import {
  comparisonColumnContentTable,
  comparisonColumnTable,
  comparisonPhotoVerdictTable,
  profileComparisonFeedbackTable,
  profileComparisonTable,
  type PhotoVerdictRating,
  type PhotoVerdictSuggestion,
} from "../db/schema";

// Friends rate the library photo, not the slot it sits in, so a photo used in
// three versions is rated once and keeps that rating everywhere.

async function publicComparisonByShareKey(shareKey: string) {
  const comparison = await db.query.profileComparisonTable.findFirst({
    where: and(
      eq(profileComparisonTable.shareKey, shareKey),
      eq(profileComparisonTable.isPublic, true),
    ),
    columns: { id: true },
  });
  if (!comparison) {
    throw new DomainError({
      code: "NOT_FOUND",
      message: "Comparison not found or not public",
    });
  }
  return comparison;
}

/** The viewer's own verdicts on a shared comparison. */
export async function getMyVerdicts(shareKey: string, authorId: string) {
  const comparison = await publicComparisonByShareKey(shareKey);
  return db.query.comparisonPhotoVerdictTable.findMany({
    where: and(
      eq(comparisonPhotoVerdictTable.comparisonId, comparison.id),
      eq(comparisonPhotoVerdictTable.authorId, authorId),
    ),
  });
}

/**
 * Set a friend's verdict on one photo. Only the fields passed change; `null`
 * clears one. The photo must appear in one of the comparison's versions.
 */
export async function setVerdict(data: {
  shareKey: string;
  attachmentId: string;
  authorId: string;
  rating?: PhotoVerdictRating | null;
  suggestion?: PhotoVerdictSuggestion | null;
  crop?: PhotoCrop | null;
  position?: number | null;
}) {
  const comparison = await publicComparisonByShareKey(data.shareKey);
  const [slot] = await db
    .select({ id: comparisonColumnContentTable.id })
    .from(comparisonColumnContentTable)
    .innerJoin(
      comparisonColumnTable,
      eq(comparisonColumnTable.id, comparisonColumnContentTable.columnId),
    )
    .where(
      and(
        eq(comparisonColumnTable.comparisonId, comparison.id),
        eq(comparisonColumnContentTable.attachmentId, data.attachmentId),
      ),
    )
    .limit(1);
  if (!slot) {
    throw new DomainError({
      code: "NOT_FOUND",
      message: "That photo is not in this comparison",
    });
  }

  const patch = {
    ...(data.rating !== undefined && { rating: data.rating }),
    ...(data.suggestion !== undefined && { suggestion: data.suggestion }),
    ...(data.crop !== undefined && { crop: data.crop }),
    ...(data.position !== undefined && { position: data.position }),
  };
  // Changing the suggestion drops the details of the old one.
  if (data.suggestion !== undefined) {
    if (data.suggestion !== "crop" && data.crop === undefined)
      patch.crop = null;
    if (data.suggestion !== "move" && data.position === undefined)
      patch.position = null;
  }

  const [verdict] = await db
    .insert(comparisonPhotoVerdictTable)
    .values({
      comparisonId: comparison.id,
      attachmentId: data.attachmentId,
      authorId: data.authorId,
      ...patch,
    })
    .onConflictDoUpdate({
      target: [
        comparisonPhotoVerdictTable.comparisonId,
        comparisonPhotoVerdictTable.attachmentId,
        comparisonPhotoVerdictTable.authorId,
      ],
      set: { ...patch, updatedAt: new Date() },
    })
    .returning();
  return verdict!;
}

/**
 * The owner's view: every photo in the comparison with friends' ratings,
 * suggested changes and comments, best first.
 */
export async function getVerdictSummary(comparisonId: string, userId: string) {
  const comparison = await db.query.profileComparisonTable.findFirst({
    where: and(
      eq(profileComparisonTable.id, comparisonId),
      eq(profileComparisonTable.userId, userId),
    ),
    with: {
      columns: {
        orderBy: (c, { asc }) => [asc(c.order)],
        with: {
          content: {
            orderBy: (c, { asc }) => [asc(c.order)],
            with: { attachment: true },
          },
        },
      },
    },
  });
  if (!comparison) {
    throw new DomainError({
      code: "NOT_FOUND",
      message: "Comparison not found",
    });
  }

  const contentIds = comparison.columns.flatMap((c) =>
    c.content.map((i) => i.id),
  );
  const columnIds = comparison.columns.map((c) => c.id);
  const targets = [
    eq(profileComparisonFeedbackTable.comparisonId, comparisonId),
    ...(contentIds.length > 0
      ? [inArray(profileComparisonFeedbackTable.contentId, contentIds)]
      : []),
    ...(columnIds.length > 0
      ? [inArray(profileComparisonFeedbackTable.columnId, columnIds)]
      : []),
  ];
  const [verdicts, feedback] = await Promise.all([
    db.query.comparisonPhotoVerdictTable.findMany({
      where: eq(comparisonPhotoVerdictTable.comparisonId, comparisonId),
    }),
    db.query.profileComparisonFeedbackTable.findMany({
      where: and(
        isNull(profileComparisonFeedbackTable.deletedAt),
        or(...targets),
      ),
      orderBy: (t, { desc }) => [desc(t.createdAt)],
      with: { author: { columns: { name: true } } },
    }),
  ]);
  const withBody = feedback.filter((c) => c.body?.trim());
  const toNote = (c: (typeof feedback)[number]) => ({
    id: c.id,
    body: c.body ?? "",
    author: c.author?.name ?? null,
    createdAt: c.createdAt,
    columnId: c.columnId,
  });

  const attachmentByContent = new Map<string, string>();
  const photos = new Map<
    string,
    {
      attachmentId: string;
      url: string;
      versions: string[];
    }
  >();
  for (const column of comparison.columns) {
    for (const item of column.content) {
      if (item.type !== "photo" || !item.attachmentId || !item.attachment)
        continue;
      attachmentByContent.set(item.id, item.attachmentId);
      const photo = photos.get(item.attachmentId) ?? {
        attachmentId: item.attachmentId,
        url: item.attachment.url,
        versions: [],
      };
      photo.versions.push(column.id);
      photos.set(item.attachmentId, photo);
    }
  }

  const friends = new Set(verdicts.map((v) => v.authorId));
  const ranked = [...photos.values()]
    .map((photo) => {
      const mine = verdicts.filter(
        (v) => v.attachmentId === photo.attachmentId,
      );
      const count = (r: number) => mine.filter((v) => v.rating === r).length;
      const love = count(2);
      const good = count(1);
      const notForMe = count(-1);
      const rated = love + good + notForMe;
      const suggested = (s: PhotoVerdictSuggestion) =>
        mine.filter((v) => v.suggestion === s);
      return {
        ...photo,
        love,
        good,
        notForMe,
        // Love counts double, a thumbs down takes one away.
        score: rated > 0 ? (2 * love + good - notForMe) / rated : null,
        keep: suggested("keep").length,
        cut: suggested("cut").length,
        crops: suggested("crop")
          .map((v) => v.crop)
          .filter((c): c is PhotoCrop => !!c),
        moves: suggested("move")
          .map((v) => v.position)
          .filter((p): p is number => p !== null),
        comments: withBody
          .filter(
            (c) =>
              c.contentId &&
              attachmentByContent.get(c.contentId) === photo.attachmentId,
          )
          .map(toNote),
      };
    })
    .sort((a, b) => (b.score ?? -9) - (a.score ?? -9) || b.love - a.love);

  return {
    friends: friends.size,
    photos: ranked,
    // Notes on a whole version or the whole comparison.
    notes: withBody.filter((c) => !c.contentId).map(toNote),
  };
}

export const PhotoVerdictService = {
  getMyVerdicts,
  setVerdict,
  getVerdictSummary,
};
