import { eq } from "drizzle-orm";

import { getSession } from "@/server/better-auth/server";
import { db } from "@/server/db";
import { mediaTable } from "@/server/db/schema";
import { readPrivateBlob } from "@/server/services/blob.service";

/** Streams a stored original photo to the owner of its profile. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await getSession();
  const photo = session?.user.id
    ? await db.query.mediaTable.findFirst({
        where: eq(mediaTable.id, id),
        columns: { privateOriginalUrl: true },
        with: {
          tinderProfile: { columns: { userId: true } },
          hingeProfile: { columns: { userId: true } },
          rayaProfile: { columns: { userId: true } },
        },
      })
    : undefined;
  const ownerId =
    photo?.tinderProfile?.userId ??
    photo?.hingeProfile?.userId ??
    photo?.rayaProfile?.userId;
  // The same answer for "not yours" and "does not exist".
  if (!photo?.privateOriginalUrl || ownerId !== session?.user.id) {
    return new Response("Not found", { status: 404 });
  }
  const file = await readPrivateBlob(photo.privateOriginalUrl);
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(file.stream, {
    headers: {
      "Content-Type": file.contentType,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
