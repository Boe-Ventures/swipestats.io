"use client";

import { Dialog } from "@/components/ui/dialog";
import { PhotoDropZone } from "../_components/photo-drop-zone";
import { PhotoLibrary } from "../_components/photo-library";
import { useGalleryUpload } from "../_hooks/useGalleryUpload";

interface PhotoLibraryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Profiles built here are added to this comparison. */
  comparisonId: string;
}

/** The whole photo library, opened from a comparison. */
export function PhotoLibraryDialog({
  open,
  onOpenChange,
  comparisonId,
}: PhotoLibraryDialogProps) {
  const { uploadFiles, isUploading } = useGalleryUpload();
  return (
    <Dialog
      title="Photo library"
      description="Shared across all your comparisons."
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
    >
      <PhotoLibrary
        comparisonId={comparisonId}
        onBuilt={() => onOpenChange(false)}
        header={(count) => (
          <p className="text-muted-foreground text-sm">
            {count} {count === 1 ? "photo" : "photos"}
          </p>
        )}
        empty={
          <PhotoDropZone
            title="Drop photos here"
            hint="JPG, PNG or WebP · originals look best"
            slots={9}
            busy={isUploading}
            className="py-14"
            onFiles={(files) => void uploadFiles(files)}
          />
        }
      />
    </Dialog>
  );
}
