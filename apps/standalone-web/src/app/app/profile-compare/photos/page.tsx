"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { ButtonLink } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useDomain } from "@/domain/react";
import { PhotoDropZone } from "../_components/photo-drop-zone";
import { PhotoLibrary } from "../_components/photo-library";
import { getProviderConfig } from "../[id]/provider-config";
import {
  UploadPhotosRow,
  useUploadPhotos,
} from "../_components/upload-photos-row";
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
  const uploads = useUploadPhotos();
  const importPhotos = useMutation(
    domain.profileCompare.importUploadPhotosToLibrary.mutationOptions({
      onSuccess: ({ photoCount }) => {
        toast.success(
          `Imported ${photoCount} ${photoCount === 1 ? "photo" : "photos"}`,
        );
        void queryClient.invalidateQueries(
          domain.blob.getUserUploads.queryOptions({ input: { limit: 100 } }),
        );
      },
      onError: (error) =>
        toast.error(error.message || "Couldn't import your photos"),
    }),
  );
  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(300px,2fr)]">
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
        {uploads.map(({ app, urls }) => (
          <UploadPhotosRow
            key={app}
            className="border-t-0 py-5"
            appName={getProviderConfig(app).name}
            urls={urls}
            actionLabel="Import them"
            busy={importPhotos.isPending}
            onUse={() => importPhotos.mutate({ app })}
          />
        ))}
        {uploads.length === 0 && (
          <div className="space-y-3 py-5">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold">
                Upload your Tinder or Hinge data
              </p>
              <p className="text-muted-foreground text-[13px] leading-5">
                Your profile photos come with it.
              </p>
            </div>
            <ButtonLink href="/upload" variant="outline" size="sm">
              Add your data
            </ButtonLink>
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
