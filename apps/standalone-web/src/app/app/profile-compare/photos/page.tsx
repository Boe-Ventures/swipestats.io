"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { Upload, Sparkles, Wand2 } from "lucide-react";

import { Button, ButtonLink } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  DialogRoot,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";

import { useDomain } from "@/domain/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { useGalleryUpload } from "../_hooks/useGalleryUpload";
import { useSubscription } from "@/hooks/useSubscription";
import { useUpgrade } from "@/contexts/UpgradeContext";
import { readPhotoAnalysis } from "@/lib/photo-analysis";
import { PhotoGalleryCard } from "./photo-gallery-card";
import { PhotoDropZone } from "../_components/photo-drop-zone";
import {
  TinderPhotosRow,
  useTinderPhotos,
} from "../_components/tinder-photos-row";
import {
  COMPOSE_PROVIDERS,
  composeProviderLabel,
  type ComposeProvider,
} from "../compose-providers";
import { Spinner } from "@/components/ui/spinner";

export default function PhotoGalleryPage() {
  const domain = useDomain();
  const queryClient = useQueryClient();
  const { uploadFiles, isUploading } = useGalleryUpload();
  const tinder = useTinderPhotos();
  const comparisons = useQuery(domain.profileCompare.list.queryOptions());
  const hasNoProfile = comparisons.data?.length === 0;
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
  const { effectiveTier } = useSubscription();
  const { openUpgradeModal } = useUpgrade();
  const isPaid = effectiveTier === "PLUS" || effectiveTier === "ELITE";
  const router = useRouter();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [photoToDelete, setPhotoToDelete] = useState<string | null>(null);
  // Attachment ids currently being analyzed by the "Analyze all" pool - each
  // card reflects its own status from this set.
  const [analyzingIds, setAnalyzingIds] = useState<Set<string>>(new Set());
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: photos, isLoading } = useQuery(
    domain.blob.getUserUploads.queryOptions({
      input: {
        limit: 100,
      },
    }),
  );

  const analyzeMutation = useMutation(
    domain.photoAnalysis.analyze.mutationOptions(),
  );

  // How many images still need analysis - drives the "Analyze N photos" button.
  const unanalyzedCount = (photos ?? []).filter(
    (p) => p.mimeType.startsWith("image/") && !readPhotoAnalysis(p.metadata),
  ).length;

  // "Analyze all" runs a small worker pool rather than firing every card at
  // once, so we never burst 100 concurrent vision calls (rate limits / cost).
  // Cards show their status via `analyzingIds`; the gallery refreshes per photo
  // so tags reveal as each completes.
  const handleAnalyzeAll = async () => {
    if (!isPaid) {
      openUpgradeModal({ feature: "aiRoast" });
      return;
    }
    const targets = (photos ?? []).filter(
      (p) => p.mimeType.startsWith("image/") && !readPhotoAnalysis(p.metadata),
    );
    if (targets.length === 0) return;

    toast.info(
      `Analyzing ${targets.length} ${targets.length === 1 ? "photo" : "photos"}…`,
    );
    setAnalyzingIds(new Set(targets.map((t) => t.id)));

    const queue = [...targets];
    const CONCURRENCY = 5;
    let failed = 0;

    const worker = async () => {
      while (queue.length > 0) {
        const target = queue.shift();
        if (!target) break;
        try {
          await analyzeMutation.mutateAsync({ attachmentId: target.id });
        } catch {
          failed++;
        } finally {
          setAnalyzingIds((prev) => {
            const next = new Set(prev);
            next.delete(target.id);
            return next;
          });
        }
        // Reveal each photo's tags as soon as it finishes.
        void queryClient.invalidateQueries(
          domain.blob.getUserUploads.queryOptions({ input: { limit: 100 } }),
        );
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker),
    );

    if (failed > 0) {
      toast.error(
        `${failed} ${failed === 1 ? "photo" : "photos"} couldn't be analyzed`,
      );
    }
  };

  // How many images are analyzed - the composer needs tagged photos to work
  // from, so the "Build a profile" CTA only shows once there's something to use.
  const analyzedCount = (photos ?? []).filter(
    (p) => p.mimeType.startsWith("image/") && readPhotoAnalysis(p.metadata),
  ).length;

  const composeMutation = useMutation(
    domain.profileCompose.compose.mutationOptions({
      onSuccess: (res) => {
        toast.success(
          `Built a ${composeProviderLabel(res.provider)} profile draft`,
        );
        router.push(`/app/profile-compare/${res.comparisonId}`);
      },
      onError: (error) =>
        toast.error(error.message || "Couldn't compose a profile"),
    }),
  );

  const handleCompose = (provider: ComposeProvider) => {
    if (!isPaid) {
      openUpgradeModal({ feature: "aiRoast" });
      return;
    }
    composeMutation.mutate({ provider });
  };

  const deleteAttachmentMutation = useMutation(
    domain.blob.deleteAttachment.mutationOptions({
      onSuccess: () => {
        toast.success("Photo deleted");
        void queryClient.invalidateQueries(
          domain.blob.getUserUploads.queryOptions({ input: { limit: 100 } }),
        );
        setDeleteDialogOpen(false);
        setPhotoToDelete(null);
      },
      onError: (error) => {
        toast.error(error.message || "Failed to delete photo");
      },
    }),
  );

  const handleFileInputChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const files = Array.from(e.target.files || []);
    // Reset input so the same files can be selected again, even on failure.
    e.target.value = "";
    if (files.length === 0) return;

    await uploadFiles(files);
  };

  const handleDelete = () => {
    if (photoToDelete) {
      deleteAttachmentMutation.mutate({ id: photoToDelete });
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-full" />
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="aspect-square" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <p className="text-muted-foreground font-mono text-[11px] font-medium tracking-[0.08em] uppercase">
            Photos · {photos?.length ?? 0}
          </p>
          <h1 className="mt-3 text-[34px] leading-[40px] font-bold tracking-[-0.03em]">
            {photos?.length ? "Your photos" : "Add your photos"}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasNoProfile && !!photos?.length && (
            <ButtonLink href="/app/profile-compare">Make a profile</ButtonLink>
          )}
          {analyzedCount > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="outline"
                    disabled={composeMutation.isPending}
                  >
                    {composeMutation.isPending ? (
                      <Spinner className="mr-2 h-4 w-4" />
                    ) : (
                      <Wand2 className="mr-2 h-4 w-4" />
                    )}
                    {composeMutation.isPending
                      ? "Building…"
                      : "Build a profile"}
                  </Button>
                }
              />
              <DropdownMenuContent align="end">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>
                    Compose a profile with AI
                  </DropdownMenuLabel>
                  {COMPOSE_PROVIDERS.map((app) => (
                    <DropdownMenuItem
                      key={app.key}
                      onClick={() => handleCompose(app.key)}
                    >
                      {app.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {unanalyzedCount > 0 && (
            <Button
              variant="outline"
              onClick={() => void handleAnalyzeAll()}
              disabled={analyzingIds.size > 0}
            >
              {analyzingIds.size > 0 ? (
                <Spinner className="mr-2 h-4 w-4" />
              ) : (
                <Sparkles className="mr-2 h-4 w-4" />
              )}
              Analyze {unanalyzedCount}{" "}
              {unanalyzedCount === 1 ? "photo" : "photos"}
            </Button>
          )}
          {!!photos?.length && (
            <Button
              variant={hasNoProfile ? "outline" : "default"}
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
            >
              {isUploading ? (
                <Spinner className="mr-2 h-4 w-4" />
              ) : (
                <Upload className="mr-2 h-4 w-4" />
              )}
              {isUploading ? "Uploading..." : "Upload Photos"}
            </Button>
          )}
        </div>
      </div>

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        onChange={handleFileInputChange}
        accept="image/jpeg,image/png,image/webp,image/gif"
        multiple
        className="hidden"
      />

      {/* Photo Grid */}
      {!photos || photos.length === 0 ? (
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
                onUse={() =>
                  importTinder.mutate({ tinderId: tinder.tinderId! })
                }
              />
            ) : (
              <div className="space-y-3 py-5">
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold">
                    Upload your dating data
                  </p>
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
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {photos.map((photo) => (
            <PhotoGalleryCard
              key={photo.id}
              photo={photo}
              isPaid={isPaid}
              isBulkAnalyzing={analyzingIds.has(photo.id)}
              onRequireUpgrade={() => openUpgradeModal({ feature: "aiRoast" })}
              onDelete={(id) => {
                setPhotoToDelete(id);
                setDeleteDialogOpen(true);
              }}
            />
          ))}
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <DialogRoot open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Photo?</DialogTitle>
            <DialogDescription>
              This will permanently delete this photo. If it&apos;s used in any
              comparisons, it will be removed from them.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={deleteAttachmentMutation.isPending}
            >
              {deleteAttachmentMutation.isPending ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </DialogRoot>
    </div>
  );
}
