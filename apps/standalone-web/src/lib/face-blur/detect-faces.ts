/**
 * Which detector runs where, shared by the browser blur and the server
 * anonymizer so the two cannot drift apart. Each side supplies only how to run
 * a MediaPipe model on its own pixels.
 */

import type { FaceBox, PixelRegion } from "./geometry";
import {
  distinctFaces,
  imageDetectionTiles,
  largeDetectionTiles,
} from "./geometry";

export type FaceModel = "short" | "full";

/** Runs one model on the whole image, or on one region of it. Boxes are in that input's pixels. */
export type RunFaceModel = (
  model: FaceModel,
  region?: PixelRegion,
) => Promise<FaceBox[]>;

/** The part of a MediaPipe `detectFaces` result we read. */
interface Detection {
  score?: number[];
  locationData: {
    relativeBoundingBox?: {
      xMin: number;
      yMin: number;
      width: number;
      height: number;
    };
  };
}

// Real faces on tiles score 0.8 and up; weaker tile hits are mostly hands,
// signs and patterns. Measured on 60 user photos: extra blurs 30 -> 4, no
// face lost.
const MIN_TILE_SCORE = 0.7;

/**
 * MediaPipe boxes in pixels. Uses `detectFaces` rather than `estimateFaces`,
 * which drops the score.
 */
export function facesFromDetections(
  detections: Detection[],
  width: number,
  height: number,
): FaceBox[] {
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
}

/**
 * Both models on the whole image, then the full-range model on overlapping
 * tiles so small faces are big enough to see, and on four large ones. The short-range model stays off
 * the tiles: zoomed in, it fires on hands, watches, clothing and sky, and
 * every face it finds there the full-range model finds too.
 */
export async function detectFaces(
  width: number,
  height: number,
  run: RunFaceModel,
): Promise<FaceBox[]> {
  const faces = [...(await run("full")), ...(await run("short"))];

  for (const tile of imageDetectionTiles(width, height)) {
    for (const face of await run("full", tile)) {
      if ((face.score ?? 0) < MIN_TILE_SCORE) continue;
      faces.push({ ...face, x: face.x + tile.left, y: face.y + tile.top });
    }
  }

  // No minimum score here: large tiles rarely fire on anything but a face.
  for (const tile of largeDetectionTiles(width, height)) {
    for (const face of await run("full", tile)) {
      faces.push({ ...face, x: face.x + tile.left, y: face.y + tile.top });
    }
  }

  return distinctFaces(faces);
}
