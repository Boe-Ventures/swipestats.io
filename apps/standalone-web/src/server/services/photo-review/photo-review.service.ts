/**
 * The photo work after an upload: keeps the originals, then checks the blurred
 * copies. Upload handlers start it with `after()`, once the profile is saved.
 *
 * The uploader saw each copy before sending it, so it is approved unless Jev
 * is set up and flags it. Claude checks the flagged ones. When their browser
 * could not blur a photo we blur it here, and Claude checks that copy, because
 * nobody has seen it. Until a copy is approved only its owner can see the
 * photo. Nothing retries: a photo that fails here stays private until the next
 * upload.
 */
import { and, asc, eq, isNull } from "drizzle-orm";

import { env } from "@/env";
import { db } from "@/server/db";
import { mediaTable } from "@/server/db/schema";
import {
  BROWSER_BLUR_MODEL,
  photosOf,
  type PhotoProvider,
} from "@/server/services/profile/blurred-photo.service";
import { anonymizeImageBuffer } from "@/server/services/image-anonymization.service";
import {
  downloadImage,
  downloadPhoto,
  reviewAndSaveImages,
} from "@/server/services/swipe-rank/image-anonymization.service";
import { photoNeedsReview } from "./screen-photo";
import { storeOriginal } from "./store-originals";

/** Bounds what one crafted export can cost. */
const MAX_PHOTOS_PER_PROFILE = 100;

async function reviewCopy(mediaId: string, storedUrl: string) {
  if (env.TYPESAFE_API_KEY) {
    const buffer = await downloadImage(storedUrl);
    if (await photoNeedsReview(buffer, env.TYPESAFE_API_KEY)) {
      await reviewAndSaveImages(
        [{ mediaId, buffer, faceCount: null, storedUrl }],
        "photos/reviewed",
      );
      return;
    }
  }
  await db
    .update(mediaTable)
    .set({ swipeRankImageReviewStatus: "APPROVED" })
    .where(
      and(
        eq(mediaTable.id, mediaId),
        eq(mediaTable.swipeRankAnonymizedUrl, storedUrl),
        // The owner can stop sharing while this runs.
        isNull(mediaTable.swipeRankImageReviewStatus),
      ),
    );
}

async function blurOriginal(mediaId: string) {
  // Read again: the original was only just stored, and sharing can have ended.
  const photo = await db.query.mediaTable.findFirst({
    where: and(
      eq(mediaTable.id, mediaId),
      isNull(mediaTable.swipeRankImageReviewStatus),
      isNull(mediaTable.swipeRankAnonymizedUrl),
    ),
    columns: { url: true, privateOriginalUrl: true },
  });
  if (!photo?.privateOriginalUrl) return;
  const { buffer, faces } = await anonymizeImageBuffer(
    await downloadPhoto(photo),
  );
  await reviewAndSaveImages(
    [{ mediaId, buffer, faceCount: faces.length }],
    "photos/reviewed",
  );
}

export async function processUploadedPhotos(
  provider: PhotoProvider,
  profileId: string,
) {
  const photos = await db
    .select({
      id: mediaTable.id,
      type: mediaTable.type,
      url: mediaTable.url,
      privateOriginalUrl: mediaTable.privateOriginalUrl,
      copyUrl: mediaTable.swipeRankAnonymizedUrl,
      model: mediaTable.swipeRankAnonymizationModel,
      status: mediaTable.swipeRankImageReviewStatus,
    })
    .from(mediaTable)
    .where(photosOf(provider, profileId))
    .orderBy(asc(mediaTable.id))
    .limit(MAX_PHOTOS_PER_PROFILE);
  const attempt = async (work: Promise<unknown>) => {
    try {
      await work;
    } catch (error) {
      console.error("[photo-review] photo failed", error);
    }
  };
  // Originals first, because the dating app's links expire.
  for (const photo of photos) {
    if (!photo.privateOriginalUrl) await attempt(storeOriginal(photo));
  }
  for (const photo of photos) {
    if (
      photo.copyUrl &&
      photo.status === null &&
      photo.model === BROWSER_BLUR_MODEL
    ) {
      await attempt(reviewCopy(photo.id, photo.copyUrl));
    }
  }
  // Last, because blurring here is slow.
  for (const photo of photos) {
    if (!photo.copyUrl && photo.status === null && photo.type !== "video") {
      await attempt(blurOriginal(photo.id));
    }
  }
}
