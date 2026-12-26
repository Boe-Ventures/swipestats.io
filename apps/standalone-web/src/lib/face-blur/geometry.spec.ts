import { describe, expect, test } from "bun:test";

import sharp from "sharp";
import { distinctFaces, faceBlurPlan, softPatchMaskSvg } from "./geometry";

// The server (Sharp) and the browser (canvas) both blur `patch` and mask it
// with `mask`. A face is only hidden if the opaque part of the mask covers the
// whole detected face, including faces cut off by the image edge.
describe("faceBlurPlan", () => {
  test.each([
    {
      name: "centered face",
      face: { x: 400, y: 300, width: 200, height: 240 },
    },
    {
      name: "face at the corner",
      face: { x: 0, y: 0, width: 120, height: 150 },
    },
    {
      name: "fractional face at the opposite corner",
      face: { x: 913.2, y: 629.4, width: 110.8, height: 138.6 },
    },
    { name: "tiny face", face: { x: 900, y: 700, width: 12, height: 14 } },
  ])("$name stays covered and inside the image", async ({ face }) => {
    const width = 1024;
    const height = 768;
    const { region, patch, mask, sigma } = faceBlurPlan(face, width, height);

    expect(region.left).toBeLessThanOrEqual(face.x);
    expect(region.top).toBeLessThanOrEqual(face.y);
    expect(region.left + region.width).toBeGreaterThanOrEqual(
      Math.min(width, face.x + face.width),
    );
    expect(region.top + region.height).toBeGreaterThanOrEqual(
      Math.min(height, face.y + face.height),
    );

    expect(patch.left).toBeGreaterThanOrEqual(0);
    expect(patch.top).toBeGreaterThanOrEqual(0);
    expect(patch.left + patch.width).toBeLessThanOrEqual(width);
    expect(patch.top + patch.height).toBeLessThanOrEqual(height);

    // Bounds alone miss the translucent pixels introduced by feathering.
    const alpha = await sharp(Buffer.from(softPatchMaskSvg(patch, mask)))
      .extractChannel(0)
      .raw()
      .toBuffer();
    for (let y = Math.floor(face.y); y < Math.ceil(face.y + face.height); y++) {
      const row = (y - patch.top) * patch.width - patch.left;
      const pixels = alpha.subarray(
        row + Math.floor(face.x),
        row + Math.ceil(face.x + face.width),
      );
      expect(pixels.every((value) => value === 255)).toBe(true);
    }
    expect(sigma).toBeGreaterThanOrEqual(18);
  });
});

test("the strongest blur is drawn last", () => {
  const small = { x: 0, y: 0, width: 20, height: 20, score: 0.9 };
  const large = { x: 15, y: 0, width: 100, height: 100, score: 0.6 };
  expect(distinctFaces([large, small])).toEqual([small, large]);
});
