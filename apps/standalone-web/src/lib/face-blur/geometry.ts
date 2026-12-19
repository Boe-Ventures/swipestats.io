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
  /** Detector confidence, when known. Higher-scoring boxes win in `distinctFaces`. */
  score?: number;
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

function overlapOfSmaller(a: FaceBox, b: FaceBox) {
  const intersectionWidth = Math.max(
    0,
    Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x),
  );
  const intersectionHeight = Math.max(
    0,
    Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y),
  );
  const smaller = Math.min(a.width * a.height, b.width * b.height);
  return smaller > 0 ? (intersectionWidth * intersectionHeight) / smaller : 0;
}

/**
 * One box per face. The detectors and tiles often find the same face twice
 * with boxes of different sizes; blurring both makes a lopsided patch. Boxes
 * are taken best score first, and a box is dropped when it overlaps a kept one
 * (IoU above 0.35) or mostly sits inside it, or it inside the box.
 */
export function distinctFaces<T extends FaceBox>(faces: T[]) {
  const byScore = faces
    .map((face, index) => ({ face, index }))
    .sort(
      (a, b) => (b.face.score ?? 0) - (a.face.score ?? 0) || a.index - b.index,
    )
    .map(({ face }) => face);
  return byScore.reduce<T[]>((result, face) => {
    if (
      result.some(
        (kept) =>
          intersectionOverUnion(kept, face) > 0.35 ||
          overlapOfSmaller(kept, face) > 0.5,
      )
    ) {
      return result;
    }
    result.push(face);
    return result;
  }, []);
}

const TILE_GRID = 5;
// Neighbouring tiles overlap by about a third, so a face on a seam is whole in one.
const TILE_SHARE = 1.28 / TILE_GRID;
const MIN_TILED_SIDE = 320;

/**
 * A 5x5 grid of overlapping tiles, each about a quarter of the image, so small
 * faces are big enough to detect. Photos at Tinder size (640x800) are tiled
 * too: their group shots have the smallest faces. Run only the full-range
 * model on tiles; the short-range model fires on hands, watches and sky there.
 */
export function imageDetectionTiles(
  width: number,
  height: number,
): PixelRegion[] {
  if (width < MIN_TILED_SIDE || height < MIN_TILED_SIDE) return [];

  const tileWidth = Math.ceil(width * TILE_SHARE);
  const tileHeight = Math.ceil(height * TILE_SHARE);
  const offsets = (travel: number) =>
    Array.from({ length: TILE_GRID }, (_, index) =>
      Math.round((travel * index) / (TILE_GRID - 1)),
    );

  return offsets(height - tileHeight).flatMap((top) =>
    offsets(width - tileWidth).map((left) => ({
      left,
      top,
      width: tileWidth,
      height: tileHeight,
    })),
  );
}
