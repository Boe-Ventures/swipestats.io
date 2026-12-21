"use client";

import {
  CENTERED_CROP,
  cropRect,
  PROFILE_PHOTO_ASPECT,
  type PhotoCrop,
} from "@/lib/photo-crop";

const OUTPUT_WIDTH = 1080;

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The photo could not be loaded"));
    image.src = url;
  });
}

/**
 * Draws the photo as the crop shows it, at 1080 by 1620, and saves it as a
 * JPEG, ready to upload to the app. Drawn in this browser; nothing is sent.
 */
export async function downloadCroppedPhoto(
  url: string,
  crop: PhotoCrop | null,
  fileName: string,
): Promise<void> {
  const image = await loadImage(url);
  const frame = {
    width: OUTPUT_WIDTH,
    height: Math.round(OUTPUT_WIDTH / PROFILE_PHOTO_ASPECT),
  };
  const canvas = document.createElement("canvas");
  canvas.width = frame.width;
  canvas.height = frame.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot draw the photo");

  const rect = cropRect(
    { width: image.naturalWidth, height: image.naturalHeight },
    frame,
    crop ?? CENTERED_CROP,
  );
  context.drawImage(image, rect.left, rect.top, rect.width, rect.height);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.92),
  );
  if (!blob) throw new Error("The photo could not be saved");

  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(link.href);
}
