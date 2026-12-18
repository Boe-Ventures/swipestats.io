/**
 * Blurs faces in a photo in the browser, before it is uploaded, so the
 * unblurred image does not reach our servers. Mirrors the server anonymizer
 * (`@/server/services/image-anonymization.service`): same MediaPipe detectors,
 * same tiling, same blur geometry from `./geometry`, and a JPEG re-encode that
 * drops all metadata.
 *
 * Import this module with `await import(...)` so TensorFlow.js and the
 * detector stay out of the main bundle. Model weights load on first use from
 * the same source the server uses (the package default, tfhub.dev, which
 * redirects to Kaggle's Google Cloud Storage bucket).
 */

import type { MediaPipeFaceDetectorTfjs as Detector } from "@tensorflow-models/face-detection/dist/tfjs/detector";

import type { FaceBlurPlan, FaceBox, SoftPatchMaskShape } from "./geometry";
import {
  distinctFaces,
  faceBlurPlan,
  imageDetectionTiles,
  normalizedFaceBox,
} from "./geometry";

const MAX_DIMENSION = 2048;
const MAX_FACES = 20;
const JPEG_QUALITY = 0.88;
// The first photo also downloads the model and compiles WebGL shaders.
const DEFAULT_TIMEOUT_MS = 30_000;

export interface BrowserFaceBlurResult {
  /** A metadata-free JPEG with every detected face blurred. */
  file: File;
  faceCount: number;
  width: number;
  height: number;
}

interface BrowserFaceBlurOptions {
  /** Time allowed for this photo once its turn comes. */
  timeoutMs?: number;
}

interface Detectors {
  short: Detector;
  full: Detector;
}

let detectorsPromise: Promise<Detectors> | undefined;

function loadDetectors() {
  detectorsPromise ??= (async () => {
    const tf = await import("@tensorflow/tfjs-core");
    await import("@tensorflow/tfjs-backend-webgl");
    await import("@tensorflow/tfjs-backend-cpu");
    const usingWebgl = await tf.setBackend("webgl").catch(() => false);
    if (!usingWebgl && !(await tf.setBackend("cpu"))) {
      throw new Error("No TensorFlow.js backend is available");
    }
    await tf.ready();

    // The tfjs runtime only. The package entry also imports the MediaPipe
    // runtime, which needs `@mediapipe/face_detection` and CDN wasm.
    const { load } =
      await import("@tensorflow-models/face-detection/dist/tfjs/detector");
    const [short, full] = await Promise.all([
      load({ runtime: "tfjs", modelType: "short", maxFaces: MAX_FACES }),
      load({ runtime: "tfjs", modelType: "full", maxFaces: MAX_FACES }),
    ]);
    return { short, full };
  })();
  // Let a later photo retry after a network or backend failure.
  detectorsPromise.catch(() => {
    detectorsPromise = undefined;
  });
  return detectorsPromise;
}

function createCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function context2d(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D is not available");
  return context;
}

async function detectWith(
  detector: Detector,
  input: HTMLCanvasElement,
): Promise<FaceBox[]> {
  // `detectFaces` keeps the confidence score that `estimateFaces` drops.
  const detections = await detector.detectFaces(input, false);
  return detections.flatMap(({ locationData, score }) => {
    const box = locationData.relativeBoundingBox;
    if (!box) return [];
    return {
      x: box.xMin * input.width,
      y: box.yMin * input.height,
      width: box.width * input.width,
      height: box.height * input.height,
      score: score?.[0],
    };
  });
}

/**
 * Both models on the whole image, then the full-range model on overlapping
 * tiles. The short-range model is left off the tiles: zoomed in, it fires on
 * hands, watches, clothing and sky, and every face it finds there the
 * full-range model finds too.
 */
async function detectFaces(detectors: Detectors, image: HTMLCanvasElement) {
  const faces = [
    ...(await detectWith(detectors.full, image)),
    ...(await detectWith(detectors.short, image)),
  ];

  for (const tile of imageDetectionTiles(image.width, image.height)) {
    const tileCanvas = createCanvas(tile.width, tile.height);
    context2d(tileCanvas).drawImage(
      image,
      tile.left,
      tile.top,
      tile.width,
      tile.height,
      0,
      0,
      tile.width,
      tile.height,
    );
    const tileFaces = await detectWith(detectors.full, tileCanvas);
    faces.push(
      ...tileFaces.map((face) => ({
        ...face,
        x: face.x + tile.left,
        y: face.y + tile.top,
      })),
    );
  }

  return distinctFaces(faces);
}

/**
 * Copies a region of `source` that may reach past its edges, repeating the
 * edge pixels outside it. Sharp blurs with the same edge handling, and it
 * stops transparent pixels from bleeding into a blur at the image border.
 */
function edgeClampedRegion(
  source: HTMLCanvasElement,
  sx: number,
  sy: number,
  width: number,
  height: number,
) {
  const canvas = createCanvas(width, height);
  const context = context2d(canvas);
  context.imageSmoothingEnabled = false;

  const x0 = Math.max(0, sx);
  const y0 = Math.max(0, sy);
  const x1 = Math.min(source.width, sx + width);
  const y1 = Math.min(source.height, sy + height);
  const innerWidth = x1 - x0;
  const innerHeight = y1 - y0;
  const left = x0 - sx;
  const top = y0 - sy;
  const right = width - left - innerWidth;
  const bottom = height - top - innerHeight;

  context.drawImage(
    source,
    x0,
    y0,
    innerWidth,
    innerHeight,
    left,
    top,
    innerWidth,
    innerHeight,
  );
  if (left > 0) {
    context.drawImage(
      source,
      x0,
      y0,
      1,
      innerHeight,
      0,
      top,
      left,
      innerHeight,
    );
  }
  if (right > 0) {
    context.drawImage(
      source,
      x1 - 1,
      y0,
      1,
      innerHeight,
      width - right,
      top,
      right,
      innerHeight,
    );
  }
  if (top > 0) {
    context.drawImage(canvas, 0, top, width, 1, 0, 0, width, top);
  }
  if (bottom > 0) {
    context.drawImage(
      canvas,
      0,
      height - bottom - 1,
      width,
      1,
      0,
      height - bottom,
      width,
      bottom,
    );
  }

  return canvas;
}

function supportsCanvasFilter() {
  return typeof context2d(createCanvas(1, 1)).filter === "string";
}

function roundedRectPath(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + width, y, x + width, y + height, r);
  context.arcTo(x + width, y + height, x, y + height, r);
  context.arcTo(x, y + height, x, y, r);
  context.arcTo(x, y, x + width, y, r);
  context.closePath();
}

/**
 * The feathered rounded rectangle as an alpha mask. Drawn as a shadow, whose
 * blur is a Gaussian with sigma = shadowBlur / 2 in every browser, so it does
 * not depend on `context.filter`.
 */
function softPatchMask(
  width: number,
  height: number,
  shape: SoftPatchMaskShape,
) {
  const canvas = createCanvas(width, height);
  const context = context2d(canvas);
  const offset = width + shape.width + shape.stdDeviation * 6;
  context.shadowColor = "#fff";
  context.shadowBlur = shape.stdDeviation * 2;
  context.shadowOffsetX = offset;
  context.fillStyle = "#fff";
  roundedRectPath(
    context,
    shape.x - offset,
    shape.y,
    shape.width,
    shape.height,
    shape.radius,
  );
  context.fill();
  return canvas;
}

function blurFace(
  target: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  { patch, sigma, mask }: FaceBlurPlan,
  canvasFilter: boolean,
) {
  const pad = Math.ceil(sigma * 3);
  const padded = edgeClampedRegion(
    source,
    patch.left - pad,
    patch.top - pad,
    patch.width + pad * 2,
    patch.height + pad * 2,
  );
  const patchCanvas = createCanvas(patch.width, patch.height);
  const context = context2d(patchCanvas);

  if (canvasFilter) {
    // CSS blur(<length>) is a Gaussian with that standard deviation, the
    // same parameter Sharp's blur(sigma) takes.
    context.filter = `blur(${sigma}px)`;
    context.drawImage(padded, -pad, -pad);
    context.filter = "none";
  } else {
    // Older Safari has no canvas filter: shrink and scale back up instead,
    // which removes at least as much detail.
    const factor = Math.max(2, sigma / 2);
    const small = createCanvas(
      Math.max(1, Math.round(padded.width / factor)),
      Math.max(1, Math.round(padded.height / factor)),
    );
    const smallContext = context2d(small);
    smallContext.imageSmoothingQuality = "high";
    smallContext.drawImage(padded, 0, 0, small.width, small.height);
    context.imageSmoothingQuality = "high";
    context.drawImage(small, -pad, -pad, padded.width, padded.height);
  }

  context.globalCompositeOperation = "destination-in";
  context.drawImage(softPatchMask(patch.width, patch.height, mask), 0, 0);
  target.drawImage(patchCanvas, patch.left, patch.top);
}

function toJpeg(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("JPEG encoding failed")),
      "image/jpeg",
      JPEG_QUALITY,
    );
  });
}

function jpegName(filename: string) {
  const stem = filename.replace(/\.[^./\\]*$/, "") || "photo";
  return `${stem}.jpg`;
}

async function blurFacesNow(file: File): Promise<BrowserFaceBlurResult> {
  // Start loading the model while the image decodes.
  const detectors = loadDetectors();
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  const scale = Math.min(
    1,
    MAX_DIMENSION / Math.max(bitmap.width, bitmap.height),
  );
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const source = createCanvas(width, height);
  const sourceContext = context2d(source);
  // JPEG has no alpha: flatten transparency onto white.
  sourceContext.fillStyle = "#fff";
  sourceContext.fillRect(0, 0, width, height);
  sourceContext.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const faces = (await detectFaces(await detectors, source)).map((face) =>
    normalizedFaceBox(face, width, height),
  );

  const output = createCanvas(width, height);
  const outputContext = context2d(output);
  outputContext.drawImage(source, 0, 0);
  const canvasFilter = supportsCanvasFilter();
  for (const face of faces) {
    // Each patch is blurred from the untouched source, as on the server.
    blurFace(
      outputContext,
      source,
      faceBlurPlan(face, width, height),
      canvasFilter,
    );
  }

  const blob = await toJpeg(output);
  return {
    file: new File([blob], jpegName(file.name), {
      type: "image/jpeg",
      lastModified: Date.now(),
    }),
    faceCount: faces.length,
    width,
    height,
  };
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Face blur timed out after ${timeoutMs} ms`)),
      timeoutMs,
    );
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

// One photo at a time keeps memory and GPU use flat for multi-photo uploads.
let queue: Promise<unknown> = Promise.resolve();

/**
 * Returns a metadata-free JPEG of `file` with every detected face blurred.
 * Rejects when the browser cannot run the detector, the model fails to load,
 * or the photo takes longer than `timeoutMs` once its turn comes.
 */
export function blurFacesInBrowser(
  file: File,
  { timeoutMs = DEFAULT_TIMEOUT_MS }: BrowserFaceBlurOptions = {},
): Promise<BrowserFaceBlurResult> {
  const run = queue.then(() => withTimeout(blurFacesNow(file), timeoutMs));
  queue = run.catch(() => undefined);
  return run;
}
