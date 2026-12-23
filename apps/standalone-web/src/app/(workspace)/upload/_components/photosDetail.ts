import type { useBlurredPhotos } from "./useBlurredPhotos";

export type PhotoBlur = Pick<
  ReturnType<typeof useBlurredPhotos>,
  "photos" | "blurring" | "done" | "total"
>;

/**
 * Who gets to see faces. `sharing` is "private" for apps whose photos are
 * never shown to anyone else.
 */
export function photosDetail(
  blur: PhotoBlur,
  sharing: "originals" | "blurredOnly" | "private" = "originals",
) {
  if (blur.blurring > 0) {
    return `Blurring faces, ${blur.done} of ${blur.total}`;
  }
  switch (sharing) {
    case "originals":
      return "Only you see faces, others see them blurred";
    case "blurredOnly":
      return "Faces blurred, for you too";
    case "private":
      return "Only you see them";
  }
}
