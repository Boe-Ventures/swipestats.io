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
  /** Solid coverage over the detected face, even at clipped corners. */
  core: PixelRegion;
  /** Gaussian standard deviation of the feather. */
  stdDeviation: number;
}

export interface FaceBlurPlan {
  /** The detected face plus the soft margins around it. */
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

/** Render the same rounded fade and solid face coverage as the browser. */
export function softPatchMaskSvg(
  { width, height }: PixelRegion,
  shape: SoftPatchMaskShape,
) {
  const { core } = shape;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <defs><filter id="f" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${shape.stdDeviation}"/></filter></defs>
    <rect width="100%" height="100%" fill="black"/>
    <rect x="${shape.x}" y="${shape.y}" width="${shape.width}" height="${shape.height}" rx="${shape.radius}" fill="white" filter="url(#f)"/>
    <rect x="${core.left}" y="${core.top}" width="${core.width}" height="${core.height}" fill="white"/>
  </svg>`;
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
  const left = Math.floor(face.x);
  const top = Math.floor(face.y);
  const mask: SoftPatchMaskShape = {
    x: region.left - patch.left - feather / 2,
    y: region.top - patch.top - feather / 2,
    width: region.width + feather,
    height: region.height + feather,
    radius: Math.min(region.width, region.height) * 0.3,
    stdDeviation: feather / 3,
    // Round outwards so a fractional detection never leaves a partial pixel.
    core: {
      left: left - patch.left,
      top: top - patch.top,
      width: Math.ceil(face.x + face.width) - left,
      height: Math.ceil(face.y + face.height) - top,
    },
  };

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
 *
 * Returned smallest first, the order to blur them in: a bigger face has a
 * stronger blur, and a weaker patch drawn over it would show it more clearly.
 */
export function distinctFaces<T extends FaceBox>(faces: T[]) {
  const byScore = faces
    .map((face, index) => ({ face, index }))
    .sort(
      (a, b) => (b.face.score ?? 0) - (a.face.score ?? 0) || a.index - b.index,
    )
    .map(({ face }) => face);
  const distinct = byScore.reduce<T[]>((result, face) => {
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
  return distinct.sort((a, b) => a.width - b.width);
}

const MIN_TILED_SIDE = 320;

function tileGrid(
  width: number,
  height: number,
  grid: number,
  share: number,
): PixelRegion[] {
  if (width < MIN_TILED_SIDE || height < MIN_TILED_SIDE) return [];

  const tileWidth = Math.ceil(width * share);
  const tileHeight = Math.ceil(height * share);
  const offsets = (travel: number) =>
    Array.from({ length: grid }, (_, index) =>
      Math.round((travel * index) / (grid - 1)),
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

/**
 * A 5x5 grid of overlapping tiles, each about a quarter of the image, so small
 * faces are big enough to detect. Photos at Tinder size (640x800) are tiled
 * too: their group shots have the smallest faces. Run only the full-range
 * model on tiles; the short-range model fires on hands, watches and sky there.
 */
export function imageDetectionTiles(width: number, height: number) {
  // Neighbours overlap by about a third, so a face on a seam is whole in one.
  return tileGrid(width, height, 5, 0.256);
}

/**
 * Four tiles, each two thirds of the width and height. They catch side-on,
 * cut-off and tilted faces that the whole image scores too low.
 */
export function largeDetectionTiles(width: number, height: number) {
  return tileGrid(width, height, 2, 0.66);
}
