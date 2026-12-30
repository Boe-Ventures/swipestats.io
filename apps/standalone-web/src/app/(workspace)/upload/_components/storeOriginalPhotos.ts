"use client";

import { domainClient } from "@/domain/react";
import { isPhotoFileLink } from "@/lib/upload/tinder-photo-files";

import { toBase64 } from "./storeBlurredPhotos";

/** Our server takes requests up to 4.5 MB, and base64 adds a third. */
const MAX_BYTES = 3_000_000;
const MAX_DIMENSION = 2048;

async function smallEnough(photo: Blob): Promise<Blob> {
  if (photo.size <= MAX_BYTES) return photo;
  const image = await createImageBitmap(photo);
  const scale = Math.min(
    1,
    MAX_DIMENSION / Math.max(image.width, image.height),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("Resizing a photo failed")),
      "image/jpeg",
      0.88,
    );
  });
}

/**
 * Stores the originals that are only in the export, before the profile is
 * saved, and returns the photo list pointing at them. A photo with the app's
 * own link stays as it is: the server keeps its copy later. One that can't be
 * stored is left out.
 */
export async function storeOriginalPhotos<T extends { url: string }>(
  photos: readonly T[],
  /** Files an earlier attempt stored, so trying again sends the same data. */
  stored: Map<string, string>,
) {
  const kept: T[] = [];
  for (const photo of photos) {
    if (!isPhotoFileLink(photo.url)) {
      kept.push(photo);
      continue;
    }
    try {
      let url = stored.get(photo.url);
      if (!url) {
        const file = await (await fetch(photo.url)).blob();
        ({ url } = await domainClient.profile.storeOriginalPhoto({
          imageBase64: await toBase64(await smallEnough(file)),
        }));
        stored.set(photo.url, url);
      }
      kept.push({ ...photo, url });
    } catch (error) {
      console.error("Storing an original photo failed", error);
    }
  }
  return kept;
}
