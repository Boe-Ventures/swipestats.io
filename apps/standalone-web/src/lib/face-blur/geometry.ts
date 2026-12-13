/**
 * Face blur geometry shared by the server anonymizer (Sharp) and the browser
 * blur that runs before upload (canvas). Both sides import these functions so
 * they blur the same region with the same strength and feathering.
 */

export interface FaceBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PixelRegion {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The feathered rounded rectangle used as the alpha mask of a blur patch. */
export interface SoftPatchMaskShape {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  /** Gaussian standard deviation of the feather. */
  stdDeviation: number;
}

export interface FaceBlurPlan {
  /** The face box plus margins: everything in it must end up blurred. */
  region: PixelRegion;
  /** The region grown by the feather: the area that is blurred and masked. */
  patch: PixelRegion;
  /** Gaussian blur standard deviation in pixels. */
  sigma: number;
  feather: number;
  /** Mask shape in patch coordinates. */
  mask: SoftPatchMaskShape;
}

/** Clamp a detected face box to the image so it is at least 1x1 pixel. */
export function normalizedFaceBox(
  face: FaceBox,
  imageWidth: number,
  imageHeight: number,
): FaceBox {
  const x = Math.max(0, Math.min(imageWidth - 1, face.x));
  const y = Math.max(0, Math.min(imageHeight - 1, face.y));
  const width = Math.max(1, Math.min(imageWidth - x, face.width));
  const height = Math.max(1, Math.min(imageHeight - y, face.height));

  return { x, y, width, height };
}

/** The face box with 40% horizontal and 50% vertical margins, on whole pixels. */
export function expandedFaceBox(
  face: FaceBox,
  imageWidth: number,
  imageHeight: number,
): PixelRegion {
  const horizontalMargin = face.width * 0.4;
  const verticalMargin = face.height * 0.5;
  const left = Math.max(0, Math.floor(face.x - horizontalMargin));
  const top = Math.max(0, Math.floor(face.y - verticalMargin));
  const right = Math.min(
    imageWidth,
    Math.ceil(face.x + face.width + horizontalMargin),
  );
  const bottom = Math.min(
    imageHeight,
    Math.ceil(face.y + face.height + verticalMargin),
  );

  return {
    left,
    top,
    width: Math.max(1, right - left),
    height: Math.max(1, bottom - top),
  };
}

export function growBox(
  box: PixelRegion,
  by: number,
  imageWidth: number,
  imageHeight: number,
): PixelRegion {
  const left = Math.max(0, box.left - by);
  const top = Math.max(0, box.top - by);
  const right = Math.min(imageWidth, box.left + box.width + by);
  const bottom = Math.min(imageHeight, box.top + box.height + by);
  return { left, top, width: right - left, height: bottom - top };
}

export function faceBlurSigma(region: PixelRegion) {
  return Math.max(
    18,
    Math.min(100, Math.min(region.width, region.height) * 0.22),
  );
}

export function faceBlurFeather(region: PixelRegion) {
  return Math.max(8, Math.round(Math.min(region.width, region.height) * 0.18));
}

/**
 * The opaque shape is the box grown by half the feather, so the whole box
 * stays covered; the feather only fades out beyond it.
 */
export function softPatchMaskShape(
  x: number,
  y: number,
  boxWidth: number,
  boxHeight: number,
  feather: number,
): SoftPatchMaskShape {
  const grow = feather / 2;
  return {
    x: x - grow,
    y: y - grow,
    width: boxWidth + grow * 2,
    height: boxHeight + grow * 2,
    radius: Math.min(boxWidth, boxHeight) * 0.3,
    stdDeviation: feather / 3,
  };
}

/**
 * White rounded rectangle on black, feathered with a Gaussian blur. Used as
 * the alpha channel of a blurred face patch on the server.
 */
export function softPatchMaskSvg(
  width: number,
  height: number,
  x: number,
  y: number,
  boxWidth: number,
  boxHeight: number,
  feather: number,
) {
  const shape = softPatchMaskShape(x, y, boxWidth, boxHeight, feather);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs><filter id="f" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${shape.stdDeviation}"/></filter></defs><rect width="100%" height="100%" fill="black"/><rect x="${shape.x}" y="${shape.y}" width="${shape.width}" height="${shape.height}" rx="${shape.radius}" fill="white" filter="url(#f)"/></svg>`;
}

/** Everything needed to blur one (already normalized) face. */
export function faceBlurPlan(
  face: FaceBox,
  imageWidth: number,
  imageHeight: number,
): FaceBlurPlan {
  const region = expandedFaceBox(face, imageWidth, imageHeight);
  const sigma = faceBlurSigma(region);
  const feather = faceBlurFeather(region);
  const patch = growBox(region, feather, imageWidth, imageHeight);
  const mask = softPatchMaskShape(
    region.left - patch.left,
    region.top - patch.top,
    region.width,
    region.height,
    feather,
  );

  return { region, patch, sigma, feather, mask };
}

function intersectionOverUnion(a: FaceBox, b: FaceBox) {
  const intersectionWidth = Math.max(
    0,
    Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x),
  );
  const intersectionHeight = Math.max(
    0,
    Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y),
  );
  const intersection = intersectionWidth * intersectionHeight;
  const union = a.width * a.height + b.width * b.height - intersection;
  return union > 0 ? intersection / union : 0;
}

/** Drop detections that mostly overlap an earlier one. */
export function distinctFaces(faces: FaceBox[]) {
  return faces.reduce<FaceBox[]>((result, face) => {
    if (
      result.some((candidate) => intersectionOverUnion(candidate, face) > 0.35)
    ) {
      return result;
    }
    result.push(face);
    return result;
  }, []);
}

/** A 4x4 grid of overlapping tiles so small faces are big enough to detect. */
export function imageDetectionTiles(
  width: number,
  height: number,
): PixelRegion[] {
  if (width < 768 || height < 768) return [];

  const tileWidth = Math.ceil(width * 0.32);
  const tileHeight = Math.ceil(height * 0.32);
  const horizontalTravel = width - tileWidth;
  const verticalTravel = height - tileHeight;
  const leftOffsets = [
    0,
    Math.round(horizontalTravel / 3),
    Math.round((horizontalTravel * 2) / 3),
    horizontalTravel,
  ];
  const topOffsets = [
    0,
    Math.round(verticalTravel / 3),
    Math.round((verticalTravel * 2) / 3),
    verticalTravel,
  ];

  return topOffsets.flatMap((top) =>
    leftOffsets.map((left) => ({
      left,
      top,
      width: tileWidth,
      height: tileHeight,
    })),
  );
}
