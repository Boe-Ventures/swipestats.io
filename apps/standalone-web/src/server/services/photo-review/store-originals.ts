import { and, eq, isNull } from "drizzle-orm";
import sharp from "sharp";

import { env } from "@/env";
import { db } from "@/server/db";
import { mediaTable } from "@/server/db/schema";
import {
  deleteBlob,
  isTrustedVercelBlobUrl,
  uploadPrivateBlob,
} from "@/server/services/blob.service";
import {
  downloadImage,
  isFetchablePhotoUrl,
} from "@/server/services/swipe-rank/image-anonymization.service";

const FORMATS = ["jpeg", "png", "webp", "gif", "avif", "heif"];

/** The `ftyp` box also starts AVIF and HEIF photos, so those names are out. */
const isVideo = (file: Buffer) =>
  /^ftyp(?!avif|avis|hei|hev|mif1|msf1)/.test(
    file.subarray(4, 12).toString("latin1"),
  );

interface Original {
  id: string;
  url: string;
}

/**
 * Keeps our own private copy of an original photo or video the uploader
 * included. The export holds only the dating app's link, and those expire. An
 * upload without originals has no such links, so nothing is fetched.
 */
export async function storeOriginal(photo: Original) {
  if (
    !env.BLOB_PRIVATE_READ_WRITE_TOKEN ||
    isTrustedVercelBlobUrl(photo.url) ||
    !isFetchablePhotoUrl(photo.url)
  ) {
    return false;
  }
  return saveOriginal(photo, await downloadImage(photo.url));
}

/** Stores the file itself. False when it is no photo or video we can keep. */
export async function saveOriginal(photo: Original, source: Buffer) {
  // Tinder gives a still image for some of its videos, so look at the file.
  const video = isVideo(source);
  const format = video ? "mp4" : (await sharp(source).metadata()).format;
  if (!video && !FORMATS.includes(format)) return false;
  const file = await uploadPrivateBlob(
    `originals/${photo.id}.${format}`,
    source,
    `${video ? "video" : "image"}/${format}`,
  );
  const saved = await db
    .update(mediaTable)
    .set({ privateOriginalUrl: file.url })
    .where(
      and(eq(mediaTable.id, photo.id), isNull(mediaTable.privateOriginalUrl)),
    )
    .returning({ id: mediaTable.id });
  // The photo was withdrawn in the meantime.
  if (saved.length === 0) await deleteBlob(file.url);
  return saved.length > 0;
}
