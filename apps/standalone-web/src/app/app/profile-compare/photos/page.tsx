"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { ButtonLink } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useDomain } from "@/domain/react";
import { PhotoDropZone } from "../_components/photo-drop-zone";
import { PhotoLibrary } from "../_components/photo-library";
import {
  TinderPhotosRow,
  useTinderPhotos,
} from "../_components/tinder-photos-row";
import { useGalleryUpload } from "../_hooks/useGalleryUpload";

export default function PhotoGalleryPage() {
  return (
    <PhotoLibrary
      header={(count) => (
        <div>
          <p className="ss-label">Photos · {count}</p>
          <h1 className="mt-3 text-[34px] leading-[40px] font-bold tracking-[-0.03em]">
            {count ? "Your photos" : "Add your photos"}
          </h1>
        </div>
      )}
      empty={<EmptyLibrary />}
    />
  );
}

/** The ways to get your first photos in. */
function EmptyLibrary() {
  const domain = useDomain();
  const queryClient = useQueryClient();
  const { uploadFiles, isUploading } = useGalleryUpload();
  const tinder = useTinderPhotos();
  const importTinder = useMutation(
    domain.profileCompare.importTinderMediaToLibrary.mutationOptions({
      onSuccess: ({ photoCount }) => {
        toast.success(
          `Imported ${photoCount} ${photoCount === 1 ? "photo" : "photos"}`,
        );
        void queryClient.invalidateQueries(
          domain.blob.getUserUploads.queryOptions({ input: { limit: 100 } }),
        );
      },
      onError: (error) =>
        toast.error(error.message || "Couldn't import your Tinder photos"),
    }),
  );
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(300px,2fr)]">
      <div className="bg-card rounded-xl border p-6">
        <PhotoDropZone
          title="Drop photos here"
          hint="JPG, PNG or WebP · originals look best"
          slots={9}
          busy={isUploading}
          className="py-14"
          onFiles={(files) => void uploadFiles(files)}
        />
      </div>
      <div className="bg-card divide-y rounded-xl border px-6">
        <p className="text-muted-foreground py-5 font-mono text-[11px] font-medium tracking-[0.08em] uppercase">
          Other ways to get them
        </p>
        {tinder.tinderId ? (
          <TinderPhotosRow
            className="border-t-0 py-5"
            urls={tinder.urls}
            actionLabel="Import them"
            busy={importTinder.isPending}
            onUse={() => importTinder.mutate({ tinderId: tinder.tinderId! })}
          />
        ) : (
          <div className="space-y-3 py-5">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold">Upload your dating data</p>
              <p className="text-muted-foreground text-[13px] leading-5">
                Your profile photos come with it.
              </p>
            </div>
            <div className="flex gap-2">
              <ButtonLink href="/upload/tinder" variant="outline" size="sm">
                Tinder
              </ButtonLink>
              <ButtonLink href="/upload/hinge" variant="outline" size="sm">
                Hinge
              </ButtonLink>
            </div>
          </div>
        )}
        <div className="space-y-0.5 py-5">
          <p className="text-sm font-semibold">Screenshot your profile</p>
          <p className="text-muted-foreground text-[13px] leading-5">
            Open your profile in the app, screenshot each photo and drop the
            screenshots here.
          </p>
        </div>
        <div className="space-y-0.5 py-5">
          <p className="text-sm font-semibold">Ask your AI</p>
          <p className="text-muted-foreground text-[13px] leading-5">
            On a Mac, Claude or ChatGPT can open your profile through iPhone
            Mirroring and save each photo for you.
          </p>
        </div>
        <p className="text-muted-foreground py-4 text-xs">
          Not on Raya: it bans accounts for screenshots.
        </p>
      </div>
    </div>
  );
}
