import assert from "node:assert/strict";
import { expect, mock } from "bun:test";
// A failed private read must never be retried as an unauthenticated download.
const settings: { BLOB_PRIVATE_READ_WRITE_TOKEN?: string } = {};
await mock.module("@/env", () => ({ env: settings }));
const unexpected = () => {
  throw new Error("Unexpected storage call");
};
await mock.module("@vercel/blob", () => ({
  copy: unexpected,
  del: unexpected,
  head: unexpected,
  list: unexpected,
  put: unexpected,
  get: async (url: string, options: unknown) => {
    expect(options).toEqual({
      access: "private",
      token: "fixture-private",
      useCache: false,
    });
    if (url.endsWith("missing.json")) return null;
    return {
      statusCode: 200,
      stream: new Response("private").body,
      blob: { size: 7 },
    };
  },
}));
let publicReads = 0;
const originalFetch = globalThis.fetch;
globalThis.fetch = (async (_url: string, options: RequestInit) => {
  publicReads++;
  expect(options.redirect).toBe("error");
  return new Response("legacy-byte-content");
}) as typeof fetch;
try {
  const { readResearchBlob } =
    await import("@/server/services/research-storage");
  const file = await readResearchBlob(
    "https://store.public.blob.vercel-storage.com/datasets/old.jsonl.gz",
  );
  expect(await new Response(file.stream).text()).toBe("legacy-byte-content");
  const privateUrl =
    "https://store.private.blob.vercel-storage.com/datasets/current.jsonl.gz";
  await assert.rejects(readResearchBlob(privateUrl), /not configured/);
  settings.BLOB_PRIVATE_READ_WRITE_TOKEN = "fixture-private";
  const copy = await readResearchBlob(privateUrl);
  expect(copy.blob.size).toBe(7);
  expect(await new Response(copy.stream).text()).toBe("private");
  await assert.rejects(
    readResearchBlob(privateUrl.replace("current.jsonl.gz", "missing.json")),
    /unavailable/,
  );
  for (const url of [
    "http://store.public.blob.vercel-storage.com/datasets/x",
    "https://example.com/datasets/x",
    "https://store.public.blob.vercel-storage.com/other/x",
    "https://store.private.blob.vercel-storage.com/originals/x",
  ]) {
    let rejected = false;
    try {
      await readResearchBlob(url);
    } catch (error) {
      rejected = true;
      expect((error as Error).message).toBe("Unsupported research storage URL");
    }
    expect(rejected).toBe(true);
  }
  expect(publicReads).toBe(1);
  console.log("Storage checks passed");
} finally {
  globalThis.fetch = originalFetch;
}
