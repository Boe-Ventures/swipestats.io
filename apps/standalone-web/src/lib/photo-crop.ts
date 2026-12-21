import { z } from "zod";

// How a profile photo is cropped to the shape an app shows it in: the point of
// the photo that is held, and how far it is zoomed in. The photo file is never
// changed; the crop is applied wherever the photo is drawn. After the Wander
// ads cropper (Adam's prototype).

/**
 * `x` and `y` are percentages, as in CSS object-position: 0 shows the photo's
 * left or top edge, 100 its right or bottom. `zoom` is 1 when the photo just
 * fills the frame.
 */
export const photoCropSchema = z.object({
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  zoom: z.number().min(1).max(2.5),
});

export type PhotoCrop = z.infer<typeof photoCropSchema>;

type Size = { width: number; height: number };

/** A photo nobody has cropped: filling the frame, from its middle. */
export const CENTERED_CROP: PhotoCrop = { x: 50, y: 50, zoom: 1 };

export const MAX_CROP_ZOOM = 2.5;

/** The shape of a profile's main photo card, width over height. */
export const PROFILE_PHOTO_ASPECT = 2 / 3;

/**
 * The style for an `object-cover` image that shows the crop. The image's box
 * must clip (`overflow-hidden`) for the zoom to stay inside it.
 */
export function cropStyle(
  crop: PhotoCrop | null | undefined,
): React.CSSProperties | undefined {
  if (!crop) return undefined;
  const origin = `${crop.x}% ${crop.y}%`;
  return {
    objectPosition: origin,
    transform: crop.zoom === 1 ? undefined : `scale(${crop.zoom})`,
    transformOrigin: origin,
  };
}

/** Where the photo is drawn so the crop fills the frame. */
export function cropRect(photo: Size, frame: Size, crop: PhotoCrop) {
  const scale =
    Math.max(frame.width / photo.width, frame.height / photo.height) *
    crop.zoom;
  const width = photo.width * scale;
  const height = photo.height * scale;

  return {
    left: ((frame.width - width) * crop.x) / 100,
    top: ((frame.height - height) * crop.y) / 100,
    width,
    height,
  };
}

/**
 * The crop after the photo is dragged by `by` px in a frame of this size. A
 * side with nothing hidden stays put.
 */
export function movedCrop(
  crop: PhotoCrop,
  by: { x: number; y: number },
  photo: Size,
  frame: Size,
): PhotoCrop {
  const rect = cropRect(photo, frame, crop);
  const move = (value: number, distance: number, hidden: number) =>
    hidden < 1
      ? value
      : Math.min(100, Math.max(0, value - (distance / hidden) * 100));

  return {
    ...crop,
    x: move(crop.x, by.x, rect.width - frame.width),
    y: move(crop.y, by.y, rect.height - frame.height),
  };
}

/** True when the crop shows the photo as it is uncropped. */
export function isCenteredCrop(crop: PhotoCrop): boolean {
  return crop.zoom === 1 && crop.x === 50 && crop.y === 50;
}

const round = (value: number, places: number) =>
  Math.round(value * 10 ** places) / 10 ** places;

/**
 * A crop from loose numbers, e.g. the roast model's suggestion: clamped into
 * range, or null when it is missing or would show the photo uncropped.
 */
export function normalizeCrop(
  raw: { x: number; y: number; zoom: number } | null | undefined,
): PhotoCrop | null {
  if (!raw) return null;
  const values = [raw.x, raw.y, raw.zoom];
  if (!values.every(Number.isFinite)) return null;
  const crop: PhotoCrop = {
    x: round(Math.min(100, Math.max(0, raw.x)), 1),
    y: round(Math.min(100, Math.max(0, raw.y)), 1),
    zoom: round(Math.min(MAX_CROP_ZOOM, Math.max(1, raw.zoom)), 2),
  };
  return isCenteredCrop(crop) ? null : crop;
}
