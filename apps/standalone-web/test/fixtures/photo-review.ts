// Run in its own process. Real SQL against PostgreSQL; only the network,
// Blob storage, Jev and Claude are replaced.
import "../setup";
import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { mock } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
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
const blob = await import("@/server/services/blob.service");
await mock.module("@/server/services/blob.service", () => ({
  ...blob,
  uploadBlob: (path: string) =>
    Promise.resolve({
      url: `https://x.public.blob.vercel-storage.com/${path}?${++uploads}`,
    }),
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
let unsafe = false;
let claudeCalls = 0;
let duringReview: () => Promise<unknown> = () => Promise.resolve();
await mock.module("@/lib/ai/generate-structured", () => ({
  generateStructured: async (input: {
    messages: { content: { type: string; text?: string }[] }[];
  }) => {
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
    return Promise.resolve(new Response(new Uint8Array(jpeg)));
  },
  { preconnect: () => undefined },
);

for (const file of (await readdir("drizzle"))
  .filter((name) => name.endsWith(".sql"))
  .sort((a, b) => a.localeCompare(b)))
  await pg.exec(await Bun.file(`drizzle/${file}`).text());
// Only this feature's columns matter, so skip the parents' required fields.
await pg.exec("SET session_replication_role = replica");

const { processUploadedPhotos } =
  await import("@/server/services/photo-review/photo-review.service");
const { isFetchablePhotoUrl } =
  await import("@/server/services/swipe-rank/image-anonymization.service");
const {
  applyPhotoChoiceInTx,
  blurredCopyFields,
  deleteBlurredCopies,
  deleteMediaRowsInTx,
  planMediaReconciliation,
  storeBlurredPhoto,
} = await import("@/server/services/profile/blurred-photo.service");
const { transformTinderPhotosToMedia } =
  await import("@/server/services/profile/profile.service");

// PGlite runs the same queries as Neon; only the driver type differs.
const tx = db as unknown as Parameters<typeof applyPhotoChoiceInTx>[0];
const media = schema.mediaTable;
const rows = () =>
  db
    .select()
    .from(media)
    .where(eq(media.tinderProfileId, "O"))
    .orderBy(media.url);
const link = (name: string) => `https://images-ssl.gotinder.com/${name}.jpg`;
const stored = async () =>
  (await storeBlurredPhoto("owner", jpeg.toString("base64"))).url;
/** What a save does with an upload's photos, then the work after it. */
const upload = async (
  photos: { url: string; blurredUrl?: string }[],
  shareBlurred: boolean | undefined,
) => {
  const orphans: string[] = [];
  const plan = planMediaReconciliation(
    (await rows()).map((row) => row.url),
    transformTinderPhotosToMedia(photos, "O", "owner"),
    true,
  );
  if (plan.removeExisting)
    await deleteMediaRowsInTx(tx, eq(media.tinderProfileId, "O"), orphans);
  if (plan.rowsToInsert.length > 0)
    await db.insert(media).values(plan.rowsToInsert);
  await applyPhotoChoiceInTx(
    tx,
    "tinder",
    "O",
    shareBlurred,
    orphans,
    plan.savedPhotos,
  );
  await deleteBlurredCopies(orphans);
  await processUploadedPhotos("tinder", "O");
  return rows();
};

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

// Only a file this user stored themselves counts as their blurred copy.
for (const blurredUrl of [
  "https://evil.test/x.jpg",
  "https://x.public.blob.vercel-storage.com/tinder-photos/blurred-only/other/p.jpg",
])
  assert.deepEqual(
    blurredCopyFields({ url: link("a"), blurredUrl }, "owner"),
    {},
  );

// Blurred and originals: others get the copy, the original is kept privately.
// A photo without a copy, and one from an unknown host, stay with their owner.
const copyA = await stored();
const firstUpload = await upload(
  [
    { url: link("a"), blurredUrl: copyA },
    { url: link("b") },
    { url: "https://zz.test/evil.jpg" },
  ],
  true,
);
let [a, b] = firstUpload;
assert.equal(a!.swipeRankAnonymizedUrl, copyA);
assert.equal(a!.swipeRankImageReviewStatus, "APPROVED");
assert.match(a!.privateOriginalUrl!, /\.private\..*\/originals\/.*\.jpeg/);
assert.equal(b!.swipeRankImageReviewStatus, null);
assert.equal(b!.swipeRankAnonymizedUrl, null);
assert.ok(b!.privateOriginalUrl);
assert.equal(firstUpload[2]!.privateOriginalUrl, null);
assert.ok(!fetched.some((url) => url.includes("evil")));
assert.equal(claudeCalls, 0, "Claude sees only what Jev flags");
assert.equal(jevCalls, 1);

// The next upload fills in a missing copy and keeps an approved one.
const [spareA, copyB] = [await stored(), await stored()];
[a, b] = await upload(
  [
    { url: link("a"), blurredUrl: spareA },
    { url: link("b"), blurredUrl: copyB },
  ],
  true,
);
assert.equal(a!.swipeRankAnonymizedUrl, copyA);
assert.equal(b!.swipeRankAnonymizedUrl, copyB);
assert.equal(b!.swipeRankImageReviewStatus, "APPROVED");
assert.deepEqual(deleted, [spareA], "the unused copy goes, the others stay");

// Originals only withdraws every shared copy, also from the store.
[a, b] = await upload([{ url: link("a") }, { url: link("b") }], false);
for (const photo of [a!, b!]) {
  assert.equal(photo.swipeRankImageReviewStatus, "OWNER_ONLY");
  assert.equal(photo.swipeRankAnonymizedUrl, null);
  assert.ok(photo.privateOriginalUrl);
}
assert.ok(deleted.includes(copyA) && deleted.includes(copyB));
[a] = await upload([], undefined);
assert.equal(
  a!.swipeRankImageReviewStatus,
  "OWNER_ONLY",
  "a later file without photos changes nothing",
);

// A photo that Jev flags and Claude rejects gets no shared copy.
const copyC = await stored();
jevScore = 0.6;
unsafe = true;
[a] = await upload([{ url: link("a"), blurredUrl: copyC }], true);
assert.equal(a!.swipeRankImageReviewStatus, "NEEDS_REVIEW");
assert.equal(a!.swipeRankAnonymizedUrl, null);
assert.equal(claudeCalls, 1);
assert.ok(deleted.includes(copyC));

// If Claude finds nothing wrong, the stored copy is the one that is shared.
unsafe = false;
const copyD = await stored();
const uploadsBefore = uploads;
[a] = await upload([{ url: link("a"), blurredUrl: copyD }], true);
assert.equal(a!.swipeRankImageReviewStatus, "APPROVED");
assert.equal(a!.swipeRankAnonymizedUrl, copyD);
assert.equal(uploads, uploadsBefore);
jevScore = 0;

// A choice made while the check runs still wins.
const copyE = await stored();
duringReview = () => applyPhotoChoiceInTx(tx, "tinder", "O", false, []);
jevScore = 0.6;
[, b] = await upload([{ url: link("b"), blurredUrl: copyE }], true);
assert.equal(b!.swipeRankImageReviewStatus, "OWNER_ONLY");
assert.equal(b!.swipeRankAnonymizedUrl, null);
duringReview = () => Promise.resolve();
jevScore = 0;

// When the check is down the photo stays private.
jevDown = true;
[, b] = await upload([{ url: link("b"), blurredUrl: await stored() }], true);
assert.equal(b!.swipeRankImageReviewStatus, null);
jevDown = false;

// Only the profile's owner can open the original.
await pg.exec(`
  UPDATE pg_attribute SET attnotnull = false
    WHERE attrelid = 'tinder_profile'::regclass AND attnum > 0;
  INSERT INTO tinder_profile (tinder_id, user_id) VALUES ('O', 'owner');
`);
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
  assert.equal((await open(b!.id)).status, 404);
}
viewer = "owner";
assert.equal((await open(b!.id)).status, 200);

// Blurred only removes the originals, and fetches no dating app link.
const original = b!.privateOriginalUrl!;
const copyF = await stored();
fetched.length = 0;
const only = await upload([{ url: copyF }], true);
assert.equal(only.length, 1);
assert.equal(only[0]!.url, copyF);
assert.equal(only[0]!.swipeRankImageReviewStatus, "APPROVED");
assert.equal(only[0]!.privateOriginalUrl, null);
assert.ok(deleted.includes(original));
assert.deepEqual(fetched, [copyF]);
assert.equal((await open(only[0]!.id)).status, 404, "no original stored");

// No photos at all removes everything.
const none = planMediaReconciliation([copyF], [], false);
assert.equal(none.removeExisting, true);
await deleteMediaRowsInTx(tx, eq(media.tinderProfileId, "O"), deleted);
assert.ok(deleted.includes(copyF));

await pg.close();
console.log("photo review ok");
