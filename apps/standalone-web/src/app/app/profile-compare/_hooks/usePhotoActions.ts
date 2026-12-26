"use client";

import { aiErrorMessage } from "@/lib/ai/limit-error";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { toast } from "@/components/ui/toast";
import { useDomain, type RouterOutputs } from "@/domain/react";
import { useGalleryUpload } from "./useGalleryUpload";

export type GalleryPhoto = RouterOutputs["blob"]["getUserUploads"][number];

// Clear of the selection bar at the bottom of the library.
const onTop = { position: "top-center" } as const;

const count = (n: number) => `${n} ${n === 1 ? "photo" : "photos"}`;

/** The photo's bytes. Hosts that refuse a direct read go through our own image route. */
async function readPhoto(photo: GalleryPhoto): Promise<File> {
  const load = async (url: string) => {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error(`Photo fetch failed: ${response.status}`);
    return response.blob();
  };
  const blob = await load(photo.url).catch(() =>
    load(`/_next/image?url=${encodeURIComponent(photo.url)}&w=2048&q=75`),
  );
  return new File([blob], photo.originalFilename, { type: blob.type });
}

/** Analyze, blur and delete for any number of gallery photos. */
export function usePhotoActions() {
  const domain = useDomain();
  const queryClient = useQueryClient();
  const { uploadFiles } = useGalleryUpload();
  // What is happening to each photo right now, shown on its card.
  const [busy, setBusy] = useState<ReadonlyMap<string, string>>(new Map());

  const analyzeOne = useMutation(
    domain.photoAnalysis.analyze.mutationOptions(),
  );
  const deleteOne = useMutation(domain.blob.deleteAttachment.mutationOptions());

  const refresh = () =>
    queryClient.invalidateQueries(
      domain.blob.getUserUploads.queryOptions({ input: { limit: 100 } }),
    );

  /** Runs `work` over the photos, a few at a time. Returns how many failed. */
  const run = async (
    photos: readonly GalleryPhoto[],
    label: string,
    atOnce: number,
    work: (photo: GalleryPhoto) => Promise<void>,
  ) => {
    setBusy(
      (prev) =>
        new Map([...prev, ...photos.map((p) => [p.id, label] as const)]),
    );
    const queue = [...photos];
    let failed = 0;
    const worker = async () => {
      for (let photo = queue.shift(); photo; photo = queue.shift()) {
        const { id } = photo;
        try {
          await work(photo);
        } catch (error) {
          console.error(`${label} failed for one photo`, error);
          failed++;
        }
        setBusy((prev) => {
          const next = new Map(prev);
          next.delete(id);
          return next;
        });
      }
    };
    await Promise.all(Array.from({ length: atOnce }, worker));
    return failed;
  };

  // Five at once: enough to be quick without a burst of vision calls.
  const analyze = async (photos: readonly GalleryPhoto[], steer?: string) => {
    let lastError: unknown;
    const failed = await run(photos, "Analyzing…", 5, async (photo) => {
      try {
        await analyzeOne.mutateAsync({ attachmentId: photo.id, steer });
      } catch (error) {
        lastError = error;
        throw error;
      }
      void refresh();
    });
    if (failed)
      toast.error(
        aiErrorMessage(lastError, `${count(failed)} couldn't be analyzed`),
        onTop,
      );
  };

  /**
   * Saves a face-blurred copy of each photo, made in this browser. The
   * originals stay. Returns the ids to carry on with, in the same order: the
   * copy where there is one, the original where no face was found.
   */
  const blur = async (photos: readonly GalleryPhoto[]) => {
    const copies = new Map<string, string>();
    let faceless = 0;
    const failed = await run(photos, "Blurring…", 1, async (photo) => {
      // Loaded on demand: the face detector stays out of the bundle.
      const { blurFacesInBrowser } =
        await import("@/lib/face-blur/blur-faces-in-browser");
      const { file, faceCount } = await blurFacesInBrowser(
        await readPhoto(photo),
      );
      if (faceCount === 0) {
        faceless++;
        return;
      }
      const name = file.name.replace(/\.jpg$/, "-blurred.jpg");
      const [copy] = await uploadFiles(
        [new File([file], name, { type: file.type })],
        { successToast: false },
      );
      if (!copy) throw new Error("Upload failed");
      copies.set(photo.id, copy.id);
    });
    await refresh();
    if (copies.size)
      toast.success(
        `${copies.size} blurred ${copies.size === 1 ? "copy" : "copies"} added`,
        onTop,
      );
    if (faceless) toast.info(`No face found in ${count(faceless)}`, onTop);
    if (failed) toast.error(`${count(failed)} couldn't be blurred`, onTop);
    return photos.map((photo) => copies.get(photo.id) ?? photo.id);
  };

  const remove = async (photos: readonly GalleryPhoto[]) => {
    const failed = await run(photos, "Deleting…", 5, async (photo) => {
      await deleteOne.mutateAsync({ id: photo.id });
    });
    await Promise.all([
      refresh(),
      // Deleted photos also leave the profiles they were in.
      queryClient.invalidateQueries({
        queryKey: domain.profileCompare.key(),
      }),
    ]);
    if (failed) toast.error(`${count(failed)} couldn't be deleted`, onTop);
    else toast.success(`${count(photos.length)} deleted`, onTop);
  };

  return { busy, analyze, blur, remove };
}
