/**
 * The sharp photo as an admin opens it: our private copy when we have one, or
 * else the dating app's link. Null when the export only gave a file name.
 * Keep in step with `adminPhotosSql` in swipe-rank/admin-photos.ts.
 */
export function adminPhotoUrl(media: {
  id: string;
  url: string;
  privateOriginalUrl: string | null;
}): string | null {
  if (media.privateOriginalUrl) return `/api/media/${media.id}/original`;
  return /^https?:\/\//.test(media.url) ? media.url : null;
}
