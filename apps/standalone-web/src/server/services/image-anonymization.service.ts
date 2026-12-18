import type { MediaPipeFaceDetectorTfjs } from "@tensorflow-models/face-detection/dist/tfjs/detector";
import sharp from "sharp";

import type { FaceBox } from "@/lib/face-blur/geometry";
import {
  distinctFaces,
  faceBlurPlan,
  imageDetectionTiles,
  normalizedFaceBox,
  softPatchMaskSvg,
} from "@/lib/face-blur/geometry";

const MAX_INPUT_BYTES = 20_000_000;
const MAX_INPUT_PIXELS = 40_000_000;
const MAX_OUTPUT_DIMENSION = 2048;
const MAX_FACES = 20;

export type ImageFaceBox = FaceBox;

export interface ImageAnonymizationResult {
  buffer: Buffer;
  contentType: "image/jpeg";
  width: number;
  height: number;
  sourceBytes: number;
  outputBytes: number;
  faces: ImageFaceBox[];
}

export type DetectImageFaces = (
  rgb: Uint8Array,
  width: number,
  height: number,
) => Promise<ImageFaceBox[]>;

interface ImageAnonymizationOptions {
  detectFaces?: DetectImageFaces;
  maxDimension?: number;
}

let detectorPromise:
  | Map<"short" | "full", Promise<MediaPipeFaceDetectorTfjs>>
  | undefined;

async function faceDetector(modelType: "short" | "full") {
  detectorPromise ??= new Map();
  let promise = detectorPromise.get(modelType);
  if (!promise) {
    promise = (async () => {
      const tf = await import("@tensorflow/tfjs-core");
      await import("@tensorflow/tfjs-backend-cpu");
      // The tfjs detector itself, for `detectFaces`, which keeps the score.
      const { load } =
        await import("@tensorflow-models/face-detection/dist/tfjs/detector");

      await tf.setBackend("cpu");
      await tf.ready();

      return load({ runtime: "tfjs", modelType, maxFaces: MAX_FACES });
    })();
    detectorPromise.set(modelType, promise);
  }

  return promise;
}

async function detectImageFacesWithModel(
  rgb: Uint8Array,
  width: number,
  height: number,
  modelType: "short" | "full",
): Promise<ImageFaceBox[]> {
  const tf = await import("@tensorflow/tfjs-core");
  const detector = await faceDetector(modelType);
  const input = tf.tensor3d(rgb, [height, width, 3], "int32");

  try {
    const detections = await detector.detectFaces(input, false);

    return detections.flatMap(({ locationData, score }) => {
      const box = locationData.relativeBoundingBox;
      if (!box) return [];
      return {
        x: box.xMin * width,
        y: box.yMin * height,
        width: box.width * width,
        height: box.height * height,
        score: score?.[0],
      };
    });
  } finally {
    input.dispose();
  }
}

function mapRotatedFace(
  face: ImageFaceBox,
  angle: 90 | 180 | 270,
  originalWidth: number,
  originalHeight: number,
): ImageFaceBox {
  if (angle === 90) {
    return {
      x: face.y,
      y: originalHeight - face.x - face.width,
      width: face.height,
      height: face.width,
      score: face.score,
    };
  }
  if (angle === 180) {
    return {
      x: originalWidth - face.x - face.width,
      y: originalHeight - face.y - face.height,
      width: face.width,
      height: face.height,
      score: face.score,
    };
  }
  return {
    x: originalWidth - face.y - face.height,
    y: face.x,
    width: face.height,
    height: face.width,
    score: face.score,
  };
}

async function rotatedRgb(
  rgb: Uint8Array,
  width: number,
  height: number,
  angle: 90 | 180 | 270,
) {
  return sharp(rgb, { raw: { width, height, channels: 3 } })
    .rotate(angle)
    .raw()
    .toBuffer({ resolveWithObject: true });
}

async function tiledFaces(
  rgb: Uint8Array,
  width: number,
  height: number,
): Promise<ImageFaceBox[]> {
  const tiles = imageDetectionTiles(width, height);
  if (tiles.length === 0) return [];

  const image = sharp(rgb, { raw: { width, height, channels: 3 } });
  const faces: ImageFaceBox[] = [];

  for (const { left, top, width: tileWidth, height: tileHeight } of tiles) {
    const tile = await image
      .clone()
      .extract({ left, top, width: tileWidth, height: tileHeight })
      .raw()
      .toBuffer();
    // Full range only: see `imageDetectionTiles`.
    const tileFaces = await detectImageFacesWithModel(
      tile,
      tileWidth,
      tileHeight,
      "full",
    );
    faces.push(
      ...tileFaces.map((face) => ({
        ...face,
        x: face.x + left,
        y: face.y + top,
      })),
    );
  }

  return faces;
}

export async function detectImageFaces(
  rgb: Uint8Array,
  width: number,
  height: number,
): Promise<ImageFaceBox[]> {
  const primaryFaces = distinctFaces([
    ...(await detectImageFacesWithModel(rgb, width, height, "full")),
    ...(await detectImageFacesWithModel(rgb, width, height, "short")),
    ...(await tiledFaces(rgb, width, height)),
  ]);
  if (primaryFaces.length > 0) return primaryFaces;

  const rotatedFaces: ImageFaceBox[] = [];
  for (const angle of [90, 180, 270] as const) {
    const rotated = await rotatedRgb(rgb, width, height, angle);
    const faces = [
      ...(await detectImageFacesWithModel(
        rotated.data,
        rotated.info.width,
        rotated.info.height,
        "full",
      )),
      ...(await detectImageFacesWithModel(
        rotated.data,
        rotated.info.width,
        rotated.info.height,
        "short",
      )),
    ];
    rotatedFaces.push(
      ...faces.map((face) => mapRotatedFace(face, angle, width, height)),
    );
    if (rotatedFaces.length > 0) break;
  }

  return distinctFaces(rotatedFaces);
}

export async function anonymizeImageBuffer(
  input: Uint8Array,
  options: ImageAnonymizationOptions = {},
): Promise<ImageAnonymizationResult> {
  if (input.byteLength === 0 || input.byteLength > MAX_INPUT_BYTES) {
    throw new Error(
      `Image must contain between 1 and ${MAX_INPUT_BYTES} bytes.`,
    );
  }

  const maxDimension = options.maxDimension ?? MAX_OUTPUT_DIMENSION;
  if (
    !Number.isInteger(maxDimension) ||
    maxDimension < 256 ||
    maxDimension > 4096
  ) {
    throw new Error("maxDimension must be an integer between 256 and 4096.");
  }

  const normalized = await sharp(input, {
    failOn: "warning",
    limitInputPixels: MAX_INPUT_PIXELS,
  })
    .rotate()
    .resize({
      width: maxDimension,
      height: maxDimension,
      fit: "inside",
      withoutEnlargement: true,
    })
    .removeAlpha()
    .toColourspace("srgb")
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = normalized.info;
  if (channels !== 3) {
    throw new Error(
      `Expected normalized RGB image, received ${channels} channels.`,
    );
  }

  const detectFaces = options.detectFaces ?? detectImageFaces;
  const faces = (await detectFaces(normalized.data, width, height)).map(
    (face) => normalizedFaceBox(face, width, height),
  );
  const baseImage = sharp(normalized.data, {
    raw: { width, height, channels },
  });

  const overlays = await Promise.all(
    faces.map(async (face) => {
      // A soft, rounded patch instead of a hard rectangle. The geometry is
      // shared with the browser blur in `@/lib/face-blur/geometry`.
      const { region, patch, sigma, feather } = faceBlurPlan(
        face,
        width,
        height,
      );
      const blurred = await baseImage
        .clone()
        .extract(patch)
        .blur(sigma)
        .raw()
        .toBuffer({ resolveWithObject: true });
      const mask = await sharp(
        Buffer.from(
          softPatchMaskSvg(
            patch.width,
            patch.height,
            region.left - patch.left,
            region.top - patch.top,
            region.width,
            region.height,
            feather,
          ),
        ),
      )
        .resize(patch.width, patch.height)
        .extractChannel(0)
        .raw()
        .toBuffer();
      // Sharp applies removeAlpha at the end of a pipeline, so join the mask
      // onto the 3-channel patch directly.
      const input = await sharp(blurred.data, { raw: blurred.info })
        .joinChannel(mask, {
          raw: { width: patch.width, height: patch.height, channels: 1 },
        })
        .png()
        .toBuffer();

      return { input, left: patch.left, top: patch.top };
    }),
  );

  const buffer = await baseImage
    .clone()
    .composite(overlays)
    .jpeg({ quality: 88, chromaSubsampling: "4:4:4" })
    .toBuffer();

  return {
    buffer,
    contentType: "image/jpeg",
    width,
    height,
    sourceBytes: input.byteLength,
    outputBytes: buffer.byteLength,
    faces,
  };
}
