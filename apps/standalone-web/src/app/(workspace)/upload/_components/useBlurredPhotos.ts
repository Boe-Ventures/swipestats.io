"use client";

import { useEffect, useState } from "react";

export interface BlurredPhoto {
  status: "blurring" | "done" | "failed";
  /** Object URL of the blurred copy, for the page's preview. */
  previewUrl?: string;
  file?: File;
}

/**
 * A photo from the export, keyed by the URL the payload holds for it: the
 * export's own file, or a link to fetch when the export has only links.
 */
export interface PhotoSource {
  key: string;
  file: File | string;
}

async function loadPhoto(file: File | string): Promise<File> {
  if (typeof file !== "string") return file;
  let response: Response;
  try {
    response = await fetch(file, { cache: "no-store" });
  } catch {
    // The page's <img> may have cached a copy without CORS headers, at the
    // CDN or here; a distinct URL fetches a fresh one that has them.
    const fresh = new URL(file);
    fresh.searchParams.set("cors", "1");
    response = await fetch(fresh, { cache: "no-store" });
  }
  if (!response.ok) throw new Error(`Photo fetch failed: ${response.status}`);
  const blob = await response.blob();
  return new File([blob], "photo", { type: blob.type || "image/jpeg" });
}

/** Loaded on demand: TensorFlow.js and the detector stay out of the bundle. */
const loadFaceBlur = () => import("@/lib/face-blur/blur-faces-in-browser");

const OFF = {
  photos: new Map<string, BlurredPhoto>(),
  uploads: [],
  blurring: 0,
  done: 0,
  failed: 0,
  total: 0,
};

/**
 * Face-blurs the export's own photo files in this browser, one at a time.
 * The blurred copies are what leave the browser as the shareable version.
 * Turned off, it reports nothing but keeps its copies for turning it on again.
 */
export function useBlurredPhotos(sources: PhotoSource[], enabled = true) {
  const [results, setPhotos] = useState<ReadonlyMap<string, BlurredPhoto>>(
    new Map(),
  );
  // A source counts as blurring from its first render, before the effect runs.
  const photos: ReadonlyMap<string, BlurredPhoto> = new Map(
    sources.map((s) => [s.key, results.get(s.key) ?? { status: "blurring" }]),
  );
  const signature = sources.map((s) => s.key).join("|");

  // Fetch the models while the visitor picks a file. A failure here is tried
  // again, and reported, with the first photo.
  useEffect(() => {
    loadFaceBlur()
      .then(({ loadDetectors }) => loadDetectors())
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (sources.length === 0) {
      setPhotos(new Map());
      return;
    }
    let cancelled = false;
    const previews: string[] = [];
    setPhotos(
      new Map(sources.map((s) => [s.key, { status: "blurring" as const }])),
    );
    const set = (key: string, photo: BlurredPhoto) => {
      if (cancelled) return;
      setPhotos((prev) => new Map(prev).set(key, photo));
    };

    void (async () => {
      for (const [i, source] of sources.entries()) {
        if (cancelled) return;
        try {
          const { blurFacesInBrowser } = await loadFaceBlur();
          const result = await blurFacesInBrowser(await loadPhoto(source.file));
          const previewUrl = URL.createObjectURL(result.file);
          previews.push(previewUrl);
          set(source.key, {
            status: "done",
            previewUrl,
            file: result.file,
          });
        } catch (error) {
          console.error("Face blur failed for one photo", error);
          set(source.key, { status: "failed" });
          // The detector hangs here, so the other photos would wait as long.
          if (error instanceof Error && error.name === "TimeoutError") {
            for (const rest of sources.slice(i + 1))
              set(rest.key, { status: "failed" });
            return;
          }
        }
      }
    })();

    return () => {
      cancelled = true;
      for (const url of previews) URL.revokeObjectURL(url);
    };
    // `signature` stands in for `sources`, which is rebuilt every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  if (!enabled) return OFF;
  const values = [...photos.values()];
  return {
    photos,
    /** The finished copies, ready for `storeBlurredPhotos`. */
    uploads: [...photos].flatMap(([url, photo]) =>
      photo.file ? [{ url, file: photo.file }] : [],
    ),
    blurring: values.filter((p) => p.status === "blurring").length,
    done: values.filter((p) => p.status === "done").length,
    failed: values.filter((p) => p.status === "failed").length,
    total: sources.length,
  };
}
