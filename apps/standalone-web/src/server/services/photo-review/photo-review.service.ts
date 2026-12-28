/**
 * The photo work after an upload: keeps the originals, then checks the blurred
 * copies. Upload handlers start it with `after()`, once the profile is saved.
 *
 * The uploader saw each copy before sending it, so it is approved unless Jev
 * is set up and flags it. Claude checks the flagged ones. Until a copy is
 * approved only its owner can see the photo. Nothing retries: a photo that
 * fails here stays private until the next upload.
 */
import { and, asc, eq, inArray, isNull } from "drizzle-orm";

import { env } from "@/env";
import { db } from "@/server/db";
import { mediaTable } from "@/server/db/schema";
import {
  BROWSER_BLUR_MODEL,
  photosOf,
  type PhotoProvider,
} from "@/server/services/profile/blurred-photo.service";
import {
  downloadImage,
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

export async function processUploadedPhotos(
  provider: PhotoProvider,
  profileId: string,
) {
  const photos = await db
    .select({
      id: mediaTable.id,
      url: mediaTable.url,
      privateOriginalUrl: mediaTable.privateOriginalUrl,
      copyUrl: mediaTable.swipeRankAnonymizedUrl,
      model: mediaTable.swipeRankAnonymizationModel,
      status: mediaTable.swipeRankImageReviewStatus,
    })
    .from(mediaTable)
    .where(
      and(
        photosOf(provider, profileId),
        inArray(mediaTable.type, ["image", "photo"]),
      ),
    )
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
}
