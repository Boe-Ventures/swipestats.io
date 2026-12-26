"use client";

import { useRef, useState, type ReactNode } from "react";
import { EyeOff, Sparkles, Trash2, Upload, Wand2, X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";

import { DeleteAlert } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useUpgrade } from "@/contexts/UpgradeContext";
import { useDomain } from "@/domain/react";
import { useSubscription } from "@/hooks/useSubscription";
import { readPhotoAnalysis } from "@/lib/photo-analysis";
import { useGalleryUpload } from "../_hooks/useGalleryUpload";
import { usePhotoActions, type GalleryPhoto } from "../_hooks/usePhotoActions";
import { getProviderConfig } from "../[id]/provider-config";
import { PhotoGalleryCard } from "../photos/photo-gallery-card";
import { BuildProfileDialog } from "./build-profile-dialog";

const isImage = (photo: GalleryPhoto) => photo.mimeType.startsWith("image/");
const isAnalyzed = (photo: GalleryPhoto) => !!readPhotoAnalysis(photo.metadata);

type Filter = "all" | "unanalyzed" | "unused";

interface PhotoLibraryProps {
  header: (count: number) => ReactNode;
  empty: ReactNode;
  /** Build into this comparison. Without it, building asks where to. */
  comparisonId?: string;
  onBuilt?: () => void;
}

/**
 * Every photo you uploaded. Tap photos to pick them, then analyze, blur,
 * delete or build a profile from all of them at once.
 */
export function PhotoLibrary({
  header,
  empty,
  comparisonId,
  onBuilt,
}: PhotoLibraryProps) {
  const domain = useDomain();
  const { uploadFiles, isUploading } = useGalleryUpload();
  const { busy, analyze, blur, remove } = usePhotoActions();
  const { effectiveTier } = useSubscription();
  const { openUpgradeModal } = useUpgrade();
  const isPaid = effectiveTier === "PLUS" || effectiveTier === "ELITE";

  const fileInput = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<Filter>("all");
  // In the order they were picked, which is the order a profile uses.
  const [pickedIds, setPickedIds] = useState<readonly string[]>([]);
  const [building, setBuilding] = useState(false);
  const [deleting, setDeleting] = useState<readonly GalleryPhoto[]>([]);

  const { data, isLoading } = useQuery(
    domain.blob.getUserUploads.queryOptions({ input: { limit: 100 } }),
  );
  const uses = useQuery(domain.profileCompare.photoUses.queryOptions());

  const photos = data ?? [];
  const usedIn = new Map<string, Set<string>>();
  for (const use of uses.data ?? []) {
    const apps = usedIn.get(use.attachmentId) ?? new Set();
    usedIn.set(
      use.attachmentId,
      apps.add(getProviderConfig(use.dataProvider).name),
    );
  }

  const lists: Record<Filter, GalleryPhoto[]> = {
    all: photos,
    unanalyzed: photos.filter((p) => isImage(p) && !isAnalyzed(p)),
    unused: uses.data ? photos.filter((p) => !usedIn.has(p.id)) : [],
  };
  const tabs = [
    { key: "all" as const, label: "All" },
    { key: "unanalyzed" as const, label: "Not analyzed" },
    { key: "unused" as const, label: "Unused" },
  ].filter(
    ({ key }) => key === "all" || key === filter || lists[key].length > 0,
  );
  const shown = lists[filter];

  const picked = pickedIds.flatMap(
    (id) => photos.find((p) => p.id === id) ?? [],
  );
  const pickedImages = picked.filter(isImage);
  const working = busy.size > 0;
  // A mixed pick only analyzes what is missing; otherwise it runs again.
  const missing = pickedImages.filter((p) => !isAnalyzed(p));
  const toAnalyze = missing.length ? missing : pickedImages;
  const allShownPicked =
    shown.length > 0 && shown.every((p) => pickedIds.includes(p.id));

  const startAnalyze = (targets: readonly GalleryPhoto[], steer?: string) => {
    if (!isPaid) openUpgradeModal({ feature: "aiRoast" });
    else void analyze(targets, steer);
  };
  const deletingUsed = deleting.filter((p) => usedIn.has(p.id)).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        {header(photos.length)}
        {photos.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setPickedIds([]);
                setBuilding(true);
              }}
              disabled={working || !photos.some(isImage)}
            >
              <Wand2 />
              Build with AI
            </Button>
            <Button
              onClick={() => fileInput.current?.click()}
              loading={isUploading}
            >
              {!isUploading && <Upload />}
              {isUploading ? "Uploading…" : "Upload photos"}
            </Button>
          </div>
        )}
      </div>

      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        multiple
        className="hidden"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          // Lets the same files be chosen again, even after a failure.
          event.target.value = "";
          if (files.length) void uploadFiles(files);
        }}
      />

      {isLoading ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,minmax(220px,1fr))] sm:gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="aspect-[4/5] rounded-[18px]" />
          ))}
        </div>
      ) : photos.length === 0 ? (
        empty
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="group"
              aria-label="Show"
              className="flex flex-wrap gap-1.5"
            >
              {tabs.map(({ key, label }) => (
                <Button
                  key={key}
                  size="sm"
                  variant="soft"
                  aria-pressed={filter === key}
                  onClick={() => setFilter(key)}
                >
                  {label}
                  <span className="font-mono text-[11px] opacity-70">
                    {lists[key].length}
                  </span>
                </Button>
              ))}
            </div>
            {shown.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  setPickedIds(allShownPicked ? [] : shown.map((p) => p.id))
                }
              >
                {allShownPicked ? "Clear" : "Select all"}
              </Button>
            )}
          </div>

          {shown.length === 0 && (
            <p className="text-muted-foreground py-10 text-center text-sm">
              No photos left here.
            </p>
          )}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,minmax(220px,1fr))] sm:gap-4">
            {shown.map((photo) => {
              const index = pickedIds.indexOf(photo.id);
              const apps = usedIn.get(photo.id);
              return (
                <PhotoGalleryCard
                  key={photo.id}
                  photo={photo}
                  usedIn={apps && [...apps].join(" · ")}
                  busy={busy.get(photo.id)}
                  position={index === -1 ? undefined : index + 1}
                  onToggle={() =>
                    setPickedIds((ids) =>
                      ids.includes(photo.id)
                        ? ids.filter((id) => id !== photo.id)
                        : [...ids, photo.id],
                    )
                  }
                  onAnalyze={(steer) => startAnalyze([photo], steer)}
                  onBlur={() => void blur([photo])}
                  onDelete={() => setDeleting([photo])}
                />
              );
            })}
          </div>

          {picked.length > 0 && (
            <div
              role="toolbar"
              aria-label="Actions for the photos you picked"
              className="bg-popover sticky bottom-4 z-20 mx-auto flex w-fit max-w-full items-center gap-1 rounded-2xl border p-1.5 shadow-xl"
            >
              <Button
                variant="ghost"
                onClick={() => setPickedIds([])}
                aria-label={`Clear ${picked.length} picked`}
                className="px-2.5 tabular-nums"
              >
                <X />
                {picked.length}
                <span className="max-sm:hidden">picked</span>
              </Button>
              {pickedImages.length > 0 && (
                <>
                  <Button
                    variant="ghost"
                    disabled={working}
                    aria-label={`Analyze ${toAnalyze.length}`}
                    onClick={() => startAnalyze(toAnalyze)}
                    className="max-sm:px-2.5"
                  >
                    <Sparkles />
                    <span className="max-sm:hidden">
                      {missing.length ? "Analyze" : "Analyze again"}
                      {toAnalyze.length < picked.length &&
                        ` ${toAnalyze.length}`}
                    </span>
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={working}
                    aria-label="Blur faces"
                    onClick={() => void blur(pickedImages).then(setPickedIds)}
                    className="max-sm:px-2.5"
                  >
                    <EyeOff />
                    <span className="max-sm:hidden">Blur faces</span>
                  </Button>
                </>
              )}
              <Button
                variant="ghost"
                disabled={working}
                aria-label="Delete"
                onClick={() => setDeleting(picked)}
                className="text-destructive hover:text-destructive px-2.5"
              >
                <Trash2 />
              </Button>
              {pickedImages.length > 0 && (
                <Button
                  disabled={working}
                  onClick={() => setBuilding(true)}
                  aria-label="Build a profile"
                  className="ml-1"
                >
                  <Wand2 />
                  Build<span className="-ml-1 max-sm:hidden">a profile</span>
                </Button>
              )}
            </div>
          )}
        </>
      )}

      {building && (
        <BuildProfileDialog
          photos={picked.length ? pickedImages : photos.filter(isImage)}
          picked={picked.length > 0}
          comparisonId={comparisonId}
          onClose={() => setBuilding(false)}
          onAnalyze={analyze}
          onBuilt={() => {
            setBuilding(false);
            setPickedIds([]);
            onBuilt?.();
          }}
        />
      )}

      <DeleteAlert
        open={deleting.length > 0}
        onOpenChange={(open) => !open && setDeleting([])}
        onConfirm={() => {
          const ids = new Set(deleting.map((p) => p.id));
          setPickedIds((prev) => prev.filter((id) => !ids.has(id)));
          void remove(deleting);
          setDeleting([]);
        }}
        title={
          deleting.length === 1
            ? "Delete this photo?"
            : `Delete ${deleting.length} photos?`
        }
        description={
          deletingUsed
            ? `This can't be undone. ${deletingUsed === 1 ? "One is" : `${deletingUsed} are`} in a profile and will be removed from it.`
            : "This can't be undone."
        }
      />
    </div>
  );
}
