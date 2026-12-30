import type {
  AnonymizedTinderPhoto,
  TinderPhotoData,
} from "@/lib/interfaces/TinderDataJSON";

const isWebLink = (url: string) => /^https?:\/\//.test(url);

/** A photo that is only in the export, linked to its file in this browser. */
export const isPhotoFileLink = (url: string) => url.startsWith("blob:");

/**
 * Some Tinder exports list photos by file name, such as `10.jpeg`, instead of
 * a link. Each of those gets a link to its own file from the export, so the
 * page can show, blur and store it. Without the file there is no photo.
 */
export function linkPhotoFiles(
  photos: readonly (string | TinderPhotoData)[],
  files: ReadonlyMap<string, File>,
) {
  let missing = 0;
  const linked = photos.flatMap((item): AnonymizedTinderPhoto[] => {
    const photo = typeof item === "string" ? { url: item } : item;
    if (isWebLink(photo.url)) return [photo];
    const file = files.get(photo.url.split("/").pop() ?? "");
    if (!file) {
      missing += 1;
      return [];
    }
    return [{ ...photo, url: URL.createObjectURL(file) }];
  });
  return { photos: linked, missing };
}
