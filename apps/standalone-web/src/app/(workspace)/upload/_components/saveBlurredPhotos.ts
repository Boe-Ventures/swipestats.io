"use client";

import { domainClient } from "@/domain/react";
import type { SwipestatsProfilePayload } from "@/lib/interfaces/TinderDataJSON";

/** A face-blurred copy made in this browser for one photo of the payload. */
export interface BlurredUpload {
  /** The photo's provider URL, as in the uploaded payload. */
  url: string;
  file: File;
  faceCount: number;
}

async function toBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/**
 * Sends each blurred copy after the profile is saved. A photo that fails
 * keeps only its original link, so it never blocks opening the insights.
 */
export async function saveBlurredPhotos(
  provider: "tinder" | "hinge",
  profileId: string,
  photos: readonly BlurredUpload[],
) {
  for (const photo of photos) {
    try {
      await domainClient.profile.saveBlurredPhoto({
        provider,
        profileId,
        url: photo.url,
        jpegBase64: await toBase64(photo.file),
        faceCount: photo.faceCount,
      });
    } catch (error) {
      console.error("Saving a blurred photo failed", error);
    }
  }
}

/**
 * For an upload without the originals: stores the blurred copies first and
 * returns the photo list pointing at them. Photos that could not be blurred
 * are left out.
 */
export async function storeBlurredPhotos(
  photos: SwipestatsProfilePayload["anonymizedTinderJson"]["Photos"],
  copies: readonly BlurredUpload[],
  stored: Map<File, string>,
) {
  const kept = [];
  for (const photo of photos) {
    const original = typeof photo === "string" ? { url: photo } : photo;
    const copy = copies.find((c) => c.url === original.url);
    if (!copy) continue;
    const url =
      stored.get(copy.file) ??
      (
        await domainClient.profile.storeBlurredPhoto({
          jpegBase64: await toBase64(copy.file),
        })
      ).url;
    stored.set(copy.file, url);
    kept.push({ ...original, url });
  }
  return kept;
}
