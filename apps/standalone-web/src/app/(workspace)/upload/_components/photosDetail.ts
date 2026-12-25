import type { PhotoChoice } from "@/lib/interfaces/PhotoChoice";

import type { useBlurredPhotos } from "./useBlurredPhotos";

export type PhotoBlur = Pick<
  ReturnType<typeof useBlurredPhotos>,
  "photos" | "blurring" | "done" | "total"
>;

/**
 * Who gets to see the photos, and whether with faces. Sharing is showing the
 * originals in Profile Compare.
 */
export function photosDetail(
  blur: PhotoBlur,
  choice: PhotoChoice,
  { canShare }: { canShare: boolean },
) {
  if (blur.blurring > 0) {
    return `Blurring faces, ${blur.done} of ${blur.total}`;
  }
  if (!choice.originals) return "Faces blurred, for you too";
  if (canShare) return "Only you see faces, unless you share them";
  return choice.blurred
    ? "Only you see faces, others see them blurred"
    : "Not shown to others";
}
