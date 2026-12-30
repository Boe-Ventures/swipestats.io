import { eq } from "drizzle-orm";

import { evaluateAdminAccess } from "@/server/admin-access";
import { getSession } from "@/server/better-auth/server";
import { db } from "@/server/db";
import { mediaTable } from "@/server/db/schema";
import { readPrivateBlob } from "@/server/services/blob.service";
import { isFetchablePhotoUrl } from "@/server/services/swipe-rank/image-anonymization.service";

/** Streams a stored original photo to the owner of its profile and to admins. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await getSession();
  const photo = session?.user.id
    ? await db.query.mediaTable.findFirst({
        where: eq(mediaTable.id, id),
        columns: { privateOriginalUrl: true, url: true },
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
  const mayView =
    ownerId === session?.user.id ||
    evaluateAdminAccess({ identity: session?.user }).isAuthorized;
  if (!photo?.privateOriginalUrl || !mayView) {
    return new Response("Not found", { status: 404 });
  }
  const file = await readPrivateBlob(photo.privateOriginalUrl).catch(
    () => null,
  );
  if (!file) {
    // Local and preview can't read the private store. The app's link may work.
    return photo.url !== photo.privateOriginalUrl &&
      isFetchablePhotoUrl(photo.url)
      ? Response.redirect(photo.url)
      : new Response("Not found", { status: 404 });
  }
  return new Response(file.stream, {
    headers: {
      "Content-Type": file.contentType,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
