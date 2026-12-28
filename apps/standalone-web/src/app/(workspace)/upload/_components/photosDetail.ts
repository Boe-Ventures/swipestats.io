import { includesPhotos, type PhotoChoice } from "@/lib/interfaces/PhotoChoice";

import type { useBlurredPhotos } from "./useBlurredPhotos";

export type PhotoBlur = Pick<
  ReturnType<typeof useBlurredPhotos>,
  "photos" | "blurring" | "done" | "total"
>;

/**
 * Who gets to see the photos, and whether with faces. Sharing is showing the
 * originals in Profile Compare.
 */
export function photosDetail(blur: PhotoBlur, choice: PhotoChoice) {
  if (blur.blurring > 0) {
    return `Blurring faces, ${blur.done} of ${blur.total}`;
  }
  if (!choice.originals) return "Faces blurred, for you too";
  return "Only you see faces, unless you share them";
}

/** The photos that go up. Without originals, only those with a blurred copy. */
export function photosToSend<T extends { url: string }>(
  photos: T[],
  blur: PhotoBlur,
  choice: PhotoChoice,
) {
  if (!includesPhotos(choice)) return [];
  return photos.filter(
    ({ url }) =>
      choice.originals ||
      !["failed", undefined].includes(blur.photos.get(url)?.status),
  );
}

/** Why the photos can't go up yet, or null. */
export function photosBlockedReason(
  blur: PhotoBlur,
  choice: PhotoChoice,
  hasPhotos: boolean,
) {
  if (blur.blurring > 0) {
    return `Blurring faces, ${blur.done} of ${blur.total}.`;
  }
  if (choice.blurred && !choice.originals && hasPhotos && blur.done === 0) {
    return "None of your photos could be blurred. Turn on originals, or turn both off.";
  }
  return null;
}
