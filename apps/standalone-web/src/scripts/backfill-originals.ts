/**
 * Saves private copies of the originals we only have as a dating app's link,
 * before those links die. Safe to stop and run again: saved photos are skipped.
 *
 *   bun src/scripts/backfill-originals.ts --limit 300            (checks links)
 *   bun src/scripts/backfill-originals.ts --limit 100 --write
 *   bun src/scripts/backfill-originals.ts --from-dir ~/photos --write
 *
 * Dead links come up again in every run. --after <id> continues behind the last
 * photo of an earlier run, which is printed at the end.
 *
 * --from-dir uploads photos saved earlier, listed in that folder's
 * manifest.jsonl, instead of opening links. Dead links are only counted, not
 * marked, because a temporary block gives the same answer as a removed photo.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { and, asc, gt, inArray, isNull, like, notLike } from "drizzle-orm";
import { z } from "zod";

import { env } from "@/env";
import { db } from "@/server/db";
import { mediaTable } from "@/server/db/schema";
import {
  saveOriginal,
  storeOriginal,
} from "@/server/services/photo-review/store-originals";
import {
  isFetchablePhotoUrl,
  isUnavailableSourceReason,
} from "@/server/services/swipe-rank/image-anonymization.service";

const WORKERS = 12;
/** More than half the links work, so this many in a row means we are blocked. */
const MAX_DEAD_IN_A_ROW = 100;

const { values } = parseArgs({
  options: {
    write: { type: "boolean", default: false },
    limit: { type: "string", default: "100" },
    after: { type: "string", default: "" },
    "from-dir": { type: "string" },
  },
});
const limit = Number(values.limit);
if (!Number.isInteger(limit) || limit < 1) throw new Error("Invalid --limit");
if (values.write && !env.BLOB_PRIVATE_READ_WRITE_TOKEN) {
  throw new Error("The private Blob store is not configured.");
}

const dir = values["from-dir"];
const manifestLine = z.object({ id: z.string(), file: z.string().optional() });
const files = new Map<string, string>();
if (dir) {
  const manifest = await readFile(join(dir, "manifest.jsonl"), "utf8");
  for (const line of manifest.split("\n").filter(Boolean)) {
    const { id, file } = manifestLine.parse(JSON.parse(line));
    if (file) files.set(id, join(dir, file));
  }
}

const unsaved = await db
  .select({ id: mediaTable.id, type: mediaTable.type, url: mediaTable.url })
  .from(mediaTable)
  .where(
    and(
      gt(mediaTable.id, values.after),
      inArray(mediaTable.type, ["photo", "image", "video"]),
      isNull(mediaTable.privateOriginalUrl),
      like(mediaTable.url, "https://%"),
      notLike(mediaTable.url, "%.blob.vercel-storage.com/%"),
    ),
  )
  .orderBy(asc(mediaTable.id));
const photos = unsaved
  .filter((photo) => (dir ? files.has(photo.id) : true))
  .slice(0, limit);
console.log(`${photos.length} photos to do`);

const counts = { saved: 0, live: 0, dead: 0, skipped: 0, failed: 0 };
let deadInARow = 0;

async function handle(photo: (typeof photos)[number]) {
  const file = files.get(photo.id);
  if (!file && !isFetchablePhotoUrl(photo.url)) {
    counts.skipped += 1;
    return;
  }
  try {
    if (values.write) {
      const saved = file
        ? await saveOriginal(photo, await readFile(file))
        : await storeOriginal(photo);
      counts[saved ? "saved" : "skipped"] += 1;
    } else {
      if (!file) {
        const response = await fetch(photo.url, {
          method: "HEAD",
          redirect: "manual",
          signal: AbortSignal.timeout(15_000),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
      }
      counts.live += 1;
    }
    deadInARow = 0;
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    if (isUnavailableSourceReason(reason)) {
      counts.dead += 1;
      deadInARow += 1;
    } else {
      counts.failed += 1;
      console.error(photo.id, reason);
    }
  }
}

let next = 0;
await Promise.all(
  Array.from({ length: WORKERS }, async () => {
    while (next < photos.length && deadInARow < MAX_DEAD_IN_A_ROW) {
      const photo = photos[next++]!;
      await handle(photo);
      if (next % 500 === 0) console.log(next, counts);
    }
  }),
);
if (deadInARow >= MAX_DEAD_IN_A_ROW) {
  console.error("Stopped: too many dead links in a row, we may be blocked.");
}
const last = photos[next - 1];
if (last) console.log(`Continue with --after ${last.id}`);
console.log(values.write ? "Done" : "Check only, nothing written", counts);
process.exit(0);
