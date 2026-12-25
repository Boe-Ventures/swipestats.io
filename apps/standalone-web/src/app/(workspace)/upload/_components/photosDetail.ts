import type { PhotoChoice } from "@/lib/interfaces/PhotoChoice";

import type { useBlurredPhotos } from "./useBlurredPhotos";

export type PhotoBlur = Pick<
  ReturnType<typeof useBlurredPhotos>,
  "photos" | "blurring" | "done" | "total"
>;

/** Who gets to see the photos, and whether with faces. */
export function photosDetail(blur: PhotoBlur, choice: PhotoChoice) {
  if (blur.blurring > 0) {
    return `Blurring faces, ${blur.done} of ${blur.total}`;
  }
  if (!choice.blurred) return "Not shown to others";
  return choice.originals
    ? "Only you see faces, unless you share them"
    : "Faces blurred, for you too";
}
