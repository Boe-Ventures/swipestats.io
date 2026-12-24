// Run in its own process. Real queue SQL against PostgreSQL; only the
// network, Blob storage, face model and Claude are replaced.
import "../setup";
import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { mock } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { eq, isNotNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import sharp from "sharp";
import * as schema from "@/server/db/schema";

process.env.ANTHROPIC_API_KEY = "test";
process.env.TYPESAFE_API_KEY = "test";
process.env.BLOB_PRIVATE_READ_WRITE_TOKEN = "test";
const pg = await PGlite.create();
const db = drizzle(pg, { schema, casing: "snake_case" });
await mock.module("@/server/db", () => ({
  db,
  withTransaction: db.transaction.bind(db),
}));
const deleted: string[] = [];
let uploads = 0;
let duringUpload: () => Promise<unknown> = () => Promise.resolve();
const blob = await import("@/server/services/blob.service");
await mock.module("@/server/services/blob.service", () => ({
  ...blob,
  uploadBlob: async (path: string) => {
    await duringUpload();
    return {
      url: `https://x.public.blob.vercel-storage.com/${path}?${++uploads}`,
    };
  },
  uploadPrivateBlob: (path: string) =>
    Promise.resolve({
      url: `https://x.private.blob.vercel-storage.com/${path}?${++uploads}`,
    }),
  readPrivateBlob: (url: string) =>
    Promise.resolve({
      stream: new Response(url).body,
      contentType: "image/jpeg",
    }),
  deleteBlob: (url: string) => {
    deleted.push(url);
    return Promise.resolve();
  },
}));
await mock.module("@/server/services/image-anonymization.service", () => ({
  anonymizeImageBuffer: (buffer: Buffer) => {
    serverBlurs += 1;
    return Promise.resolve({ buffer, faces: [] });
  },
}));
let serverBlurs = 0;
let unsafe = false;
let modelDown = false;
let claudeCalls = 0;
let duringReview: () => Promise<unknown> = () => Promise.resolve();
await mock.module("@/lib/ai/generate-structured", () => ({
  generateStructured: async (input: {
    messages: { content: { type: string; text?: string }[] }[];
  }) => {
    if (modelDown) throw new Error("model down");
    claudeCalls += 1;
    await duringReview();
    const numbers = input.messages[0]!.content.flatMap((part) => {
      const number = /^Image (\d+):$/.exec(part.text ?? "")?.[1];
      return number ? [Number(number)] : [];
    });
    return {
      verdict: unsafe ? "NEEDS_REVIEW" : "PASS",
      summary: "ok",
      images: numbers.map((imageNumber) => ({
        imageNumber,
        safe: !unsafe,
        issues: [],
        note: "",
      })),
    };
  },
}));
const jpeg = await sharp({
  create: { width: 8, height: 8, channels: 3, background: "red" },
})
  .jpeg()
  .toBuffer();
const fetched: string[] = [];
let status = 200;
let jevScore = 0;
let jevDown = false;
let jevCalls = 0;
globalThis.fetch = Object.assign(
  (url: string | URL | Request) => {
    if (url === "https://api.typesafe.ai/v1/systemone") {
      jevCalls += 1;
      return Promise.resolve(
        jevDown
          ? new Response(null, { status: 503 })
          : Response.json({ answers: { identifiable: { noul: jevScore } } }),
      );
    }
    fetched.push(url instanceof Request ? url.url : url.toString());
    return Promise.resolve(new Response(new Uint8Array(jpeg), { status }));
  },
  { preconnect: () => undefined },
);

for (const file of (await readdir("drizzle"))
  .filter((name) => name.endsWith(".sql"))
  .sort((a, b) => a.localeCompare(b)))
  await pg.exec(await Bun.file(`drizzle/${file}`).text());
// Only this feature's columns matter, so skip the parents' required fields.
await pg.exec("SET session_replication_role = replica");

const { queueUploadJob } = await import("@/server/services/upload-jobs/queue");
const { processPhotoReviews } =
  await import("@/server/services/photo-review/photo-review.service");
const { isFetchablePhotoUrl } =
  await import("@/server/services/swipe-rank/image-anonymization.service");

const media = schema.mediaTable;
const jobs = schema.uploadJobTable;
const run = () => processPhotoReviews({ budgetMs: 600_000 });
const add = (
  id: string,
  owner: { tinderProfileId: string } | { hingeProfileId: string },
  values: Partial<typeof media.$inferInsert> = {},
) =>
  db.insert(media).values({
    id,
    type: "photo",
    url: `https://images-ssl.gotinder.com/${id}.jpg`,
    ...owner,
    ...values,
  });
const photo = async (id: string) =>
  (await db.select().from(media).where(eq(media.id, id)))[0]!;
const queue = (provider: "tinder" | "hinge", id: string) =>
  queueUploadJob(
    // PGlite runs the same queries as Neon; only the driver type differs.
    db as unknown as Parameters<typeof queueUploadJob>[0],
    "PHOTOS",
    provider,
    id,
  );
const settleDown = () =>
  db
    .update(jobs)
    .set({ queuedAt: sql`now() - interval '1 hour'` })
    .where(isNotNull(jobs.id));
const job = async (id: string) =>
  (await db.select().from(jobs)).find(
    (row) => row.tinderProfileId === id || row.hingeProfileId === id,
  )!;

// The server must not fetch an address that an uploaded file made up.
for (const url of [
  "http://images-ssl.gotinder.com/a.jpg",
  "https://169.254.169.254/latest",
  "https://gotinder.com.evil.test/a.jpg",
  "https://images-ssl.gotinder.com@evil.test/a.jpg",
  "https://images-ssl.gotinder.com:8443/a.jpg",
])
  assert.equal(isFetchablePhotoUrl(url), false, url);
assert.equal(isFetchablePhotoUrl("https://media.hingenexus.com/a.jpg"), true);

// Both providers, more photos than one step, and a stale browser copy.
for (let i = 0; i < 10; i++) await add(`t${i}`, { tinderProfileId: "T" });
await db
  .update(media)
  .set({ swipeRankAnonymizedUrl: "https://x.blob.vercel-storage.com/b.jpg" })
  .where(eq(media.id, "t0"));
await add("evil", { tinderProfileId: "T" }, { url: "https://evil.test/x" });
await add("h0", { hingeProfileId: "H" });
await queue("tinder", "T");
await queue("hinge", "H");
assert.equal((await run()).done, 0, "waits for the browser's copies");
await settleDown();
assert.equal((await run()).done, 2);
assert.equal((await photo("t9")).swipeRankImageReviewStatus, "APPROVED");
assert.equal((await photo("h0")).swipeRankImageReviewStatus, "APPROVED");
assert.equal(
  (await photo("evil")).swipeRankImageReviewStatus,
  "SOURCE_UNAVAILABLE",
);
assert.ok(!fetched.some((url) => url.includes("evil")));
assert.ok(fetched.includes("https://x.blob.vercel-storage.com/b.jpg"));
assert.deepEqual(deleted, ["https://x.blob.vercel-storage.com/b.jpg"]);
// Public file names must not carry the provider's profile ID.
assert.match(
  (await photo("h0")).swipeRankAnonymizedUrl!,
  /\/photos\/reviewed\/h0\.jpg/,
);

// Duplicate rows share a browser copy, which must outlive the first review step.
const shared = "https://x.blob.vercel-storage.com/shared.jpg";
for (const id of ["dup0", "dup1", "dup2", "dup3"])
  await add(id, { tinderProfileId: "T" }, { swipeRankAnonymizedUrl: shared });
const deletedAt: number[] = [];
duringReview = () => {
  deletedAt.push(deleted.filter((url) => url === shared).length);
  return Promise.resolve();
};
await queue("tinder", "T");
await settleDown();
await run();
duringReview = () => Promise.resolve();
assert.deepEqual(deletedAt, [0, 0]);
assert.equal(deleted.filter((url) => url === shared).length, 1);

// A photo that fails the check has no public copy.
unsafe = true;
await add("bad", { tinderProfileId: "T" });
await queue("tinder", "T");
await settleDown();
await run();
assert.equal((await photo("bad")).swipeRankImageReviewStatus, "NEEDS_REVIEW");
assert.equal((await photo("bad")).swipeRankAnonymizedUrl, null);
unsafe = false;

// A newer copy that lands mid-review wins, and its profile is queued again.
await add("race", { tinderProfileId: "T" });
await queue("tinder", "T");
await settleDown();
duringReview = async () => {
  await db
    .update(media)
    .set({ swipeRankAnonymizedUrl: "https://x.blob.vercel-storage.com/n.jpg" })
    .where(eq(media.id, "race"));
  await queue("tinder", "T");
};
await run();
duringReview = () => Promise.resolve();
assert.equal((await photo("race")).swipeRankImageReviewStatus, null);
assert.equal((await job("T")).status, "PENDING");
await settleDown();
await run();
assert.equal((await photo("race")).swipeRankImageReviewStatus, "APPROVED");

// Three failed attempts stop the retries; the photo stays private.
modelDown = true;
await add("stuck", { hingeProfileId: "H" });
await queue("hinge", "H");
for (let attempt = 0; attempt < 3; attempt++) {
  await settleDown();
  await run();
}
assert.equal((await job("H")).status, "FAILED");
assert.equal((await photo("stuck")).swipeRankImageReviewStatus, null);

// A job whose function died is taken over once its claim is old.
modelDown = false;
await db
  .update(jobs)
  .set({
    status: "RUNNING",
    attempts: 1,
    claimedAt: sql`now() - interval '1 hour'`,
  })
  .where(isNotNull(jobs.id));
await run();
assert.equal((await job("H")).status, "DONE");

// An expired provider link is final, not an error.
status = 403;
await add("gone", { hingeProfileId: "H" });
await queue("hinge", "H");
await settleDown();
await run();
assert.equal(
  (await photo("gone")).swipeRankImageReviewStatus,
  "SOURCE_UNAVAILABLE",
);

// Photos the uploader saw blurred: Claude is called only when Jev flags one.
status = 200;
const seen = {
  swipeRankAnonymizedUrl: "https://x.blob.vercel-storage.com/seen.jpg",
  swipeRankAnonymizationModel: "browser-mediapipe",
  swipeRankAnonymizedFaceCount: 2,
};
const reviewSeen = async (id: string) => {
  await add(id, { tinderProfileId: "S" }, seen);
  await queue("tinder", "S");
  await settleDown();
  const before = { claudeCalls, jevCalls };
  await run();
  return {
    status: (await photo(id)).swipeRankImageReviewStatus,
    claude: claudeCalls - before.claudeCalls,
    jev: jevCalls - before.jevCalls,
  };
};
const blursBefore = serverBlurs;
assert.deepEqual(await reviewSeen("clear"), {
  status: "APPROVED",
  claude: 0,
  jev: 1,
});
assert.equal(serverBlurs, blursBefore, "others see what the uploader saw");
assert.equal((await photo("clear")).swipeRankAnonymizedFaceCount, 2);
jevScore = 0.6;
unsafe = true;
assert.deepEqual(await reviewSeen("flagged"), {
  status: "NEEDS_REVIEW",
  claude: 1,
  jev: 1,
});
// A failed screen is retried, not skipped.
jevDown = true;
assert.deepEqual(await reviewSeen("unscreened"), {
  status: null,
  claude: 0,
  jev: 1,
});

jevDown = false;
unsafe = false;
jevScore = 0;

// Originals are copied from the link into the private store, for the owner only.
const { applyPhotoChoiceInTx, deleteMediaRowsInTx } =
  await import("@/server/services/profile/blurred-photo.service");
type Tx = Parameters<typeof applyPhotoChoiceInTx>[0];
const tx = db as unknown as Tx;
await add("o1", { tinderProfileId: "O" });
await add(
  "o2",
  { tinderProfileId: "O" },
  { url: "https://x.public.blob.vercel-storage.com/tinder-photos/b.jpg" },
);
await applyPhotoChoiceInTx(tx, "tinder", "O", true, []);
await settleDown();
await run();
const original = (await photo("o1")).privateOriginalUrl;
assert.match(original!, /\.private\..*\/originals\/o1\.jpeg/);
assert.equal((await photo("o1")).swipeRankImageReviewStatus, "APPROVED");
assert.equal((await photo("o2")).privateOriginalUrl, null, "no original sent");

// Switching to originals only withdraws every shared copy and makes no new one.
const shareable = (await photo("o1")).swipeRankAnonymizedUrl;
const orphans: string[] = [];
await applyPhotoChoiceInTx(tx, "tinder", "O", false, orphans);
await settleDown();
const claudeBefore = claudeCalls;
await run();
assert.ok(orphans.includes(shareable!));
assert.equal((await photo("o1")).swipeRankImageReviewStatus, "OWNER_ONLY");
assert.equal((await photo("o1")).swipeRankAnonymizedUrl, null);
assert.equal((await photo("o1")).privateOriginalUrl, original);
assert.equal(claudeCalls, claudeBefore);
await applyPhotoChoiceInTx(tx, "tinder", "O", undefined, []);
assert.equal(
  (await photo("o1")).swipeRankImageReviewStatus,
  "OWNER_ONLY",
  "a later file without photos changes nothing",
);

// Only the profile's owner can open the original.
await pg.exec(`
  UPDATE pg_attribute SET attnotnull = false
    WHERE attrelid = 'tinder_profile'::regclass AND attnum > 0;
  INSERT INTO tinder_profile (tinder_id, user_id) VALUES ('O', 'owner');
`);

// Choosing originals only while a blurred copy uploads still wins.
const { saveBrowserBlurredPhoto } =
  await import("@/server/services/profile/blurred-photo.service");
await applyPhotoChoiceInTx(tx, "tinder", "O", true, []);
duringUpload = () => applyPhotoChoiceInTx(tx, "tinder", "O", false, []);
const lateCopy = await saveBrowserBlurredPhoto({
  userId: "owner",
  provider: "tinder",
  profileId: "O",
  url: (await photo("o1")).url,
  jpegBase64: jpeg.toString("base64"),
  faceCount: 1,
});
duringUpload = () => Promise.resolve();
assert.equal(lateCopy.saved, false);
assert.equal((await photo("o1")).swipeRankImageReviewStatus, "OWNER_ONLY");
assert.equal((await photo("o1")).swipeRankAnonymizedUrl, null);
assert.match(deleted.at(-1)!, /tinder-photos\/blurred\/O\/o1\.jpg/);

let viewer: string | null = null;
await mock.module("@/server/better-auth/server", () => ({
  getSession: () => Promise.resolve(viewer ? { user: { id: viewer } } : null),
}));
const { GET } = await import("@/app/api/media/[id]/original/route");
const open = (id: string) =>
  GET(new Request("https://swipestats.test"), {
    params: Promise.resolve({ id }),
  });
for (const other of [null, "visitor"]) {
  viewer = other;
  assert.equal((await open("o1")).status, 404);
}
viewer = "owner";
assert.equal((await open("o1")).status, 200);
assert.equal((await open("o2")).status, 404, "no original stored");

// Removing the photo removes the stored original too.
const removed: string[] = [];
await deleteMediaRowsInTx(tx, eq(media.id, "o1"), removed);
assert.ok(removed.includes(original!));

await pg.close();
console.log("photo review ok");
