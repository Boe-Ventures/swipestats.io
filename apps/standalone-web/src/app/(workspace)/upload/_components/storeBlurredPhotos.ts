"use client";

import { domainClient } from "@/domain/react";

/** A face-blurred copy made in this browser for one photo of the payload. */
export interface BlurredUpload {
  /** The photo's provider URL, as in the uploaded payload. */
  url: string;
  file: File;
}

export async function toBase64(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/**
 * Stores the blurred copies before the profile is saved, and returns the photo
 * list pointing at them. Without the originals, the copy takes the place of
 * the provider's link and a photo without a copy is left out.
 */
export async function storeBlurredPhotos<T extends { url: string }>(
  photos: readonly T[],
  copies: readonly BlurredUpload[],
  includeOriginals: boolean,
  /** Copies an earlier attempt stored, so trying again sends the same data. */
  stored: Map<File, string>,
) {
  const kept: (T & { blurredUrl?: string })[] = [];
  for (const photo of photos) {
    const copy = copies.find((c) => c.url === photo.url);
    let url = copy && stored.get(copy.file);
    if (copy && !url) {
      try {
        ({ url } = await domainClient.profile.storeBlurredPhoto({
          jpegBase64: await toBase64(copy.file),
        }));
        stored.set(copy.file, url);
      } catch (error) {
        console.error("Storing a blurred photo failed", error);
      }
    }
    if (includeOriginals)
      kept.push(url ? { ...photo, blurredUrl: url } : photo);
    else if (url) kept.push({ ...photo, url });
  }
  return kept;
}
