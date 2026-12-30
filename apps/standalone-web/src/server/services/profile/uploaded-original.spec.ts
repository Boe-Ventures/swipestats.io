import { expect, test } from "bun:test";

import { transformTinderPhotosToMedia } from "./profile.service";

const store = "https://store.private.blob.vercel-storage.com";
const row = (url: string) =>
  transformTinderPhotosToMedia([{ url }], "tinder-1", "user-1")[0];

// The owner of a row can open its private original, so a crafted upload must
// not be able to claim another person's file.
test("an upload can only claim originals the uploader stored", () => {
  const own = `${store}/originals/uploads/user-1/a.jpg`;
  expect(row(own)?.privateOriginalUrl).toBe(own);
  for (const url of [
    `${store}/originals/uploads/user-2/a.jpg`,
    `${store}/originals/uploads/user-1/../user-2/a.jpg`,
    `${store}/originals/media_1.jpeg`,
    "https://evil.test/originals/uploads/user-1/a.jpg",
  ]) {
    expect(row(url)?.privateOriginalUrl).toBeUndefined();
    if (url.startsWith(store)) expect(row(url)).toBeUndefined();
  }
});

test("a bare file name is not saved as a photo", () => {
  expect(row("10.jpeg")).toBeUndefined();
});
