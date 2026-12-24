/**
 * Keeps our own private copy of the original photos an uploader included.
 * The export holds only the dating app's links, and those expire.
 */
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import sharp from "sharp";

import { env } from "@/env";
import { db } from "@/server/db";
import { mediaTable } from "@/server/db/schema";
import {
  deleteBlob,
  isTrustedVercelBlobUrl,
  uploadPrivateBlob,
} from "@/server/services/blob.service";
import { errorText, type UploadJob } from "@/server/services/upload-jobs/run";
import {
  downloadImage,
  isFetchablePhotoUrl,
  isUnavailableSourceReason,
} from "@/server/services/swipe-rank/image-anonymization.service";

/** Bounds what one crafted export can cost. */
const MAX_PHOTOS_PER_PROFILE = 100;
const FORMATS = ["jpeg", "png", "webp", "gif", "avif", "heif"];

async function storeOriginal(photo: { id: string; url: string }) {
  let source: Buffer;
  try {
    source = await downloadImage(photo.url);
  } catch (error) {
    // An expired link is final. The blurred copy is then all there is.
    if (isUnavailableSourceReason(errorText(error))) return false;
    throw error;
  }
  const { format } = await sharp(source).metadata();
  if (!FORMATS.includes(format)) return false;
  const file = await uploadPrivateBlob(
    `originals/${photo.id}.${format}`,
    source,
    `image/${format}`,
  );
  const saved = await db
    .update(mediaTable)
    .set({ privateOriginalUrl: file.url })
    .where(
      and(
        eq(mediaTable.id, photo.id),
        eq(mediaTable.url, photo.url),
        isNull(mediaTable.privateOriginalUrl),
      ),
    )
    .returning({ id: mediaTable.id });
  // The photo was withdrawn or stored elsewhere in the meantime.
  if (saved.length === 0) await deleteBlob(file.url);
  return saved.length > 0;
}

/** An upload without originals has no provider links, so none are fetched. */
export async function storeOriginals(job: UploadJob, lastStart: number) {
  const errors: string[] = [];
  let progressed = false;
  if (!env.BLOB_PRIVATE_READ_WRITE_TOKEN) {
    return { finished: true, progressed, errors };
  }
  const photos = await db
    .select({ id: mediaTable.id, url: mediaTable.url })
    .from(mediaTable)
    .where(
      and(
        job.tinderProfileId
          ? eq(mediaTable.tinderProfileId, job.tinderProfileId)
          : eq(mediaTable.hingeProfileId, job.hingeProfileId!),
        inArray(mediaTable.type, ["image", "photo"]),
        isNull(mediaTable.privateOriginalUrl),
      ),
    )
    .orderBy(asc(mediaTable.id))
    .limit(MAX_PHOTOS_PER_PROFILE);
  for (const photo of photos) {
    if (isTrustedVercelBlobUrl(photo.url) || !isFetchablePhotoUrl(photo.url)) {
      continue;
    }
    if (Date.now() > lastStart) return { finished: false, progressed, errors };
    try {
      if (await storeOriginal(photo)) progressed = true;
    } catch (error) {
      errors.push(errorText(error));
    }
  }
  return { finished: true, progressed, errors };
}
