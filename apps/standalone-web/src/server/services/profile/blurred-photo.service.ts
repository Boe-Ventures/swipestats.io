/**
 * The face-blurred copies of profile photos. The uploader's browser makes them
 * (`@/lib/face-blur/blur-faces-in-browser`) and stores each one here before the
 * profile is saved, so the upload carries their URLs.
 *
 * Other people see a copy once `photo-review.service` approves it. Until then
 * `swipeRankImageReviewStatus` stays null and only the owner sees the photo.
 */

import { createHash } from "node:crypto";

import { and, eq, inArray, isNotNull, isNull, or, type SQL } from "drizzle-orm";
import sharp from "sharp";

import { db, type TransactionClient } from "@/server/db";
import { mediaTable, type MediaInsert } from "@/server/db/schema";
import { DomainError } from "@/server/domains/error";
import {
  deleteBlob,
  isPrivateBlobUrl,
  isTrustedVercelBlobUrl,
  listPrivateBlobUrls,
  uploadBlob,
  uploadPrivateBlob,
} from "@/server/services/blob.service";

export const BROWSER_BLUR_MODEL = "browser-mediapipe";
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_DIMENSION = 2048;

export type PhotoProvider = "tinder" | "hinge" | "raya";

export function photosOf(provider: PhotoProvider, profileId: string) {
  const column = {
    tinder: mediaTable.tinderProfileId,
    hinge: mediaTable.hingeProfileId,
    raya: mediaTable.rayaProfileId,
  }[provider];
  return eq(column, profileId);
}

const BLURRED_ONLY_PATH = "tinder-photos/blurred-only/";

/**
 * True for a photo saved without its original: the stored file is the blurred
 * copy itself. With `userId`, only for files that user uploaded.
 */
export function isBlurredOnlyUrl(url: string, userId = "") {
  return (
    isTrustedVercelBlobUrl(url) &&
    new URL(url).pathname.startsWith(
      `/${BLURRED_ONLY_PATH}${userId ? `${userId}/` : ""}`,
    )
  );
}

/** The copy an uploaded photo came with, if it is this user's own file. */
export function blurredCopyFields(
  photo: { url: string; blurredUrl?: string },
  userId: string,
) {
  const url = photo.blurredUrl ?? photo.url;
  return isBlurredOnlyUrl(url, userId)
    ? {
        swipeRankAnonymizedUrl: url,
        swipeRankAnonymizedAt: new Date(),
        swipeRankAnonymizationModel: BROWSER_BLUR_MODEL,
      }
    : {};
}

const OWN_ORIGINAL_PATH = "originals/uploads/";

/**
 * The original of a photo the export only had as a file, stored below. Only
 * this user's own files count, so an upload can't point at someone else's.
 */
export function uploadedOriginalFields(
  url: string,
  userId: string,
): { privateOriginalUrl?: string } {
  return isPrivateBlobUrl(url) &&
    new URL(url).pathname.startsWith(`/${OWN_ORIGINAL_PATH}${userId}/`)
    ? { privateOriginalUrl: url }
    : {};
}

export function planMediaReconciliation(
  existingUrls: Iterable<string>,
  incoming: MediaInsert[],
  consentPhotos: boolean,
): {
  removeExisting: boolean;
  rowsToInsert: MediaInsert[];
  /** Every photo in the upload, in its order. */
  uploaded: MediaInsert[];
  hasPhotosAfter: boolean;
} {
  if (!consentPhotos) {
    return {
      removeExisting: true,
      rowsToInsert: [],
      uploaded: [],
      hasPhotosAfter: false,
    };
  }

  const knownUrls = new Set(existingUrls);
  // Blurred-only photos and originals never mix: leaving the originals out
  // removes the saved ones, and adding them back replaces the blurred files.
  const blurredOnly = incoming.some((photo) => isBlurredOnlyUrl(photo.url));
  const removeExisting =
    blurredOnly ||
    (incoming.length > 0 &&
      [...knownUrls].some((url) => isBlurredOnlyUrl(url)));
  if (removeExisting) knownUrls.clear();
  const rowsToInsert: MediaInsert[] = [];
  for (const photo of incoming) {
    if (knownUrls.has(photo.url)) continue;
    rowsToInsert.push(photo);
    knownUrls.add(photo.url);
  }
  return {
    removeExisting,
    rowsToInsert,
    uploaded: incoming,
    hasPhotosAfter: knownUrls.size > 0,
  };
}

/** Re-encodes so only plain JPEG pixels are stored, with no metadata. */
async function cleanJpeg(imageBase64: string): Promise<Buffer> {
  const source = Buffer.from(imageBase64, "base64");
  if (source.byteLength === 0 || source.byteLength > MAX_IMAGE_BYTES) {
    throw new DomainError({ code: "BAD_REQUEST", message: "Invalid image" });
  }
  try {
    return await sharp(source)
      .rotate()
      .resize(MAX_DIMENSION, MAX_DIMENSION, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 88 })
      .toBuffer();
  } catch {
    throw new DomainError({ code: "BAD_REQUEST", message: "Invalid image" });
  }
}

export async function storeBlurredPhoto(userId: string, jpeg: string) {
  const blob = await uploadBlob(
    `${BLURRED_ONLY_PATH}${userId}/photo.jpg`,
    await cleanJpeg(jpeg),
    { access: "public", addRandomSuffix: true, contentType: "image/jpeg" },
  );
  return { url: blob.url };
}

/**
 * Keeps an original that is only in the export, privately. The path comes from
 * the photo itself, so uploading it again gives the same URL and no second row.
 */
export async function storeOriginalPhoto(userId: string, imageBase64: string) {
  const hash = createHash("sha256").update(imageBase64).digest("hex");
  const blob = await uploadPrivateBlob(
    `${OWN_ORIGINAL_PATH}${userId}/${hash}.jpg`,
    await cleanJpeg(imageBase64),
    "image/jpeg",
    { fixedPath: true },
  );
  return { url: blob.url };
}

/** Also finds originals whose upload never finished, so no row has them. */
export function listUploadedOriginals(userId: string) {
  return listPrivateBlobUrls(`${OWN_ORIGINAL_PATH}${userId}/`);
}

/**
 * Applies whether others may see blurred copies to all of a profile's photos,
 * and their order on the profile. Call it after the photo rows are written.
 * Undefined means the uploader was not asked, so earlier choices stand. A later
 * upload passes its photos in `uploaded`, so rows that were already there get
 * their new place, and the new copy if they have none. Copies that are not used
 * go into `orphans`, as below.
 */
export async function applyPhotoChoiceInTx(
  tx: TransactionClient,
  provider: PhotoProvider,
  profileId: string,
  shareBlurred: boolean | undefined,
  orphans: string[],
  uploaded: MediaInsert[] = [],
  /** The file is older than the saved profile, so its order doesn't apply. */
  keepOrder = false,
) {
  const profile = photosOf(provider, profileId);
  if (uploaded.length > 0 && !keepOrder) {
    // Photos that are no longer on the profile go last.
    await tx.update(mediaTable).set({ position: null }).where(profile);
    for (const { url, position } of uploaded) {
      await tx
        .update(mediaTable)
        .set({ position })
        .where(and(profile, eq(mediaTable.url, url)));
    }
  }
  if (shareBlurred) {
    await tx
      .update(mediaTable)
      .set({ swipeRankImageReviewStatus: null })
      .where(
        and(profile, eq(mediaTable.swipeRankImageReviewStatus, "OWNER_ONLY")),
      );
    for (const photo of uploaded) {
      if (!photo.swipeRankAnonymizedUrl) continue;
      await tx
        .update(mediaTable)
        .set({
          swipeRankAnonymizedUrl: photo.swipeRankAnonymizedUrl,
          swipeRankAnonymizedAt: photo.swipeRankAnonymizedAt,
          swipeRankAnonymizationModel: photo.swipeRankAnonymizationModel,
          swipeRankImageReviewStatus: null,
          swipeRankImageReviewNote: null,
        })
        .where(
          and(
            profile,
            eq(mediaTable.url, photo.url),
            isNull(mediaTable.swipeRankAnonymizedUrl),
          ),
        );
      orphans.push(photo.swipeRankAnonymizedUrl);
    }
  } else if (shareBlurred === false) {
    const copies = await tx
      .select({ url: mediaTable.swipeRankAnonymizedUrl })
      .from(mediaTable)
      .where(and(profile, isNotNull(mediaTable.swipeRankAnonymizedUrl)));
    orphans.push(...copies.flatMap(({ url }) => (url ? [url] : [])));
    await tx
      .update(mediaTable)
      .set({
        swipeRankAnonymizedUrl: null,
        swipeRankAnonymizedAt: null,
        swipeRankAnonymizationModel: null,
        swipeRankAnonymizedFaceCount: null,
        swipeRankImageReviewStatus: "OWNER_ONLY",
        swipeRankImageReviewNote: null,
      })
      .where(profile);
  }
}

/**
 * Deletes media rows and collects their stored files into `orphans`.
 * Pass `orphans` to `deleteBlurredCopies` once the transaction has committed,
 * so a withdrawn or replaced photo leaves no copy behind.
 */
export async function deleteMediaRowsInTx(
  tx: TransactionClient,
  where: SQL,
  orphans: string[],
): Promise<number> {
  const removed = await tx.delete(mediaTable).where(where).returning({
    url: mediaTable.url,
    blurredUrl: mediaTable.swipeRankAnonymizedUrl,
    originalUrl: mediaTable.privateOriginalUrl,
  });
  for (const row of removed) {
    if (row.originalUrl) orphans.push(row.originalUrl);
    if (row.blurredUrl) orphans.push(row.blurredUrl);
    // A copy that failed review is only the photo itself.
    if (isBlurredOnlyUrl(row.url) && row.url !== row.blurredUrl) {
      orphans.push(row.url);
    }
  }
  return removed.length;
}

/** Duplicate rows of a photo share one file, so it stays until the last goes. */
export async function deleteBlurredCopies(urls: readonly string[]) {
  const unique = [...new Set(urls)];
  if (unique.length === 0) return;
  const rows = await db
    .select({
      url: mediaTable.url,
      blurredUrl: mediaTable.swipeRankAnonymizedUrl,
    })
    .from(mediaTable)
    .where(
      or(
        inArray(mediaTable.url, unique),
        inArray(mediaTable.swipeRankAnonymizedUrl, unique),
      ),
    );
  const used = new Set(rows.flatMap((row) => [row.url, row.blurredUrl]));
  for (const url of unique) {
    if (used.has(url)) continue;
    await deleteBlob(url).catch(() => undefined);
  }
}
