"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { ArrowRight, Crop, Pencil, Plus, Upload, X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  rectSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { SimpleDialog } from "@/components/ui/dialog";
import { cn } from "@/components/ui/lib/utils";
import { useDomain } from "@/domain/react";
import { cropStyle, type PhotoCrop } from "@/lib/photo-crop";
import { MAX_PROFILE_PHOTOS } from "@/lib/profile-compare/profile-fields";
import { useGalleryUpload } from "../_hooks/useGalleryUpload";
import { PhotoCropper } from "./photo-cropper";
import { Spinner } from "@/components/ui/spinner";

/** One photo in the draft: a roasted photo, or one added from the library. */
export interface DraftPhoto {
  attachmentId: string;
  url: string;
  crop?: PhotoCrop | null;
  /** Where the cropper opens when the photo has no crop yet. */
  suggestedCrop?: PhotoCrop | null;
  /** The roasted photo's content id, so a click opens its verdict. */
  contentId?: string;
}

/** What a new version is made from: the exact lineup, plus the words. */
export interface VersionDraft {
  photos: Array<{ attachmentId: string; crop: PhotoCrop | null }>;
  includeBio: boolean;
  includePrompts: boolean;
}

/**
 * The end of the photo lineup: make the next version from the suggested
 * order in one click, or open a third row to edit it first (drag, remove,
 * add, crop). Nothing is saved until "Make {nextName}".
 */
export function VersionMaker({
  name,
  nextName,
  existing,
  initial,
  others,
  bioLabel,
  promptCount,
  saving,
  onSave,
  onSelect,
}: {
  /** The roasted profile, e.g. "Tinder". */
  name: string;
  /** What the copy will be called, e.g. "Tinder v2". */
  nextName: string;
  /** The newest version already made from this profile, if any. */
  existing?: { name: string; onOpen: () => void };
  initial: DraftPhoto[];
  /** Today's photos, offered first when adding (cut ones too). */
  others: DraftPhoto[];
  /** The picked bio rewrite's label, when the roast has one. */
  bioLabel?: string;
  promptCount: number;
  saving: boolean;
  onSave: (draft: VersionDraft) => void;
  onSelect: (contentId: string) => void;
}) {
  const [photos, setPhotos] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [again, setAgain] = useState(false);
  const [includeBio, setIncludeBio] = useState(true);
  const [includePrompts, setIncludePrompts] = useState(true);
  const [adding, setAdding] = useState(false);
  const [cropping, setCropping] = useState<DraftPhoto | null>(null);
  const [draftCrop, setDraftCrop] = useState<PhotoCrop | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    setPhotos((list) =>
      arrayMove(
        list,
        list.findIndex((p) => p.attachmentId === active.id),
        list.findIndex((p) => p.attachmentId === over.id),
      ),
    );
  };

  const isInitial =
    photos.length === initial.length &&
    photos.every(
      (p, i) =>
        p.attachmentId === initial[i]?.attachmentId &&
        p.crop === initial[i]?.crop,
    );
  const full = photos.length >= MAX_PROFILE_PHOTOS;
  const taken = new Set(photos.map((p) => p.attachmentId));

  if (existing && !again) {
    return (
      <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm">
          <span className="font-semibold">{existing.name}</span>{" "}
          <span className="text-muted-foreground">is made from this roast</span>
        </p>
        <div className="flex shrink-0 gap-2">
          <Button variant="ghost" onClick={() => setAgain(true)}>
            Make another
          </Button>
          <Button onClick={existing.onOpen}>
            Open {existing.name}
            <ArrowRight className="size-4" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {editing && (
        <div className="space-y-2 border-t pt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-semibold">
              Your {nextName}{" "}
              <span className="text-muted-foreground font-normal">
                · {photos.length} {photos.length === 1 ? "photo" : "photos"} ·
                drag to reorder
              </span>
            </p>
            {!isInitial && (
              <Button
                variant="ghost"
                size="xs"
                onClick={() => setPhotos(initial)}
              >
                Reset to suggested
              </Button>
            )}
          </div>

          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={onDragEnd}
          >
            <SortableContext
              items={photos.map((p) => p.attachmentId)}
              strategy={rectSortingStrategy}
            >
              <div className="grid grid-cols-5 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(84px,1fr))] sm:gap-2.5">
                {photos.map((p, i) => (
                  <DraftTile
                    key={p.attachmentId}
                    photo={p}
                    slot={i + 1}
                    onOpen={
                      p.contentId ? () => onSelect(p.contentId!) : undefined
                    }
                    onCrop={() => {
                      setDraftCrop(p.crop ?? p.suggestedCrop ?? null);
                      setCropping(p);
                    }}
                    onRemove={() =>
                      setPhotos((list) =>
                        list.filter((x) => x.attachmentId !== p.attachmentId),
                      )
                    }
                  />
                ))}
                {!full && (
                  <button
                    type="button"
                    onClick={() => setAdding(true)}
                    className="text-muted-foreground hover:text-foreground hover:border-foreground/40 flex aspect-[2/3] w-full flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed text-[11px] font-medium transition-colors"
                  >
                    <Plus className="size-4" />
                    Add
                  </button>
                )}
              </div>
            </SortableContext>
          </DndContext>
        </div>
      )}

      <div className="flex flex-col gap-3 border-t pt-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {!editing && (
            <span>
              Suggested order
              {initial.length < others.length && (
                <span className="text-muted-foreground"> without the cuts</span>
              )}
            </span>
          )}
          {bioLabel && (
            <label className="flex items-center gap-2">
              <Checkbox
                checked={includeBio}
                onCheckedChange={(v) => setIncludeBio(v)}
              />
              {bioLabel} bio
            </label>
          )}
          {promptCount > 0 && (
            <label className="flex items-center gap-2">
              <Checkbox
                checked={includePrompts}
                onCheckedChange={(v) => setIncludePrompts(v)}
              />
              {promptCount} prompt {promptCount === 1 ? "rewrite" : "rewrites"}
            </label>
          )}
          <span className="text-muted-foreground">{name} stays as it is</span>
        </div>
        <div className="flex shrink-0 gap-2">
          {editing ? (
            <Button
              variant="ghost"
              onClick={() => {
                setEditing(false);
                setPhotos(initial);
              }}
            >
              Use suggested
            </Button>
          ) : (
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Pencil className="size-4" />
              Edit photos first
            </Button>
          )}
          <Button
            disabled={saving || photos.length === 0}
            onClick={() =>
              onSave({
                photos: photos.map((p) => ({
                  attachmentId: p.attachmentId,
                  crop: p.crop ?? null,
                })),
                includeBio: Boolean(bioLabel) && includeBio,
                includePrompts: promptCount > 0 && includePrompts,
              })
            }
          >
            {saving && <Spinner className="size-4" />}
            Make {nextName}
          </Button>
        </div>
      </div>

      <AddPhotoDialog
        open={adding}
        onOpenChange={setAdding}
        others={others.filter((p) => !taken.has(p.attachmentId))}
        taken={taken}
        onAdd={(p) => {
          setPhotos((list) =>
            list.length >= MAX_PROFILE_PHOTOS ? list : [...list, p],
          );
          setAdding(false);
        }}
      />

      {cropping && (
        <SimpleDialog
          title="Crop photo"
          description={`How ${nextName} shows this photo`}
          open
          onOpenChange={(open) => !open && setCropping(null)}
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCropping(null)}>
                Cancel
              </Button>
              <Button
                onClick={() => {
                  setPhotos((list) =>
                    list.map((x) =>
                      x.attachmentId === cropping.attachmentId
                        ? { ...x, crop: draftCrop }
                        : x,
                    ),
                  );
                  setCropping(null);
                }}
              >
                Use this crop
              </Button>
            </div>
          }
        >
          <PhotoCropper
            url={cropping.url}
            crop={draftCrop}
            onChange={setDraftCrop}
            appName={nextName}
          />
        </SimpleDialog>
      )}
    </div>
  );
}

function DraftTile({
  photo,
  slot,
  onOpen,
  onCrop,
  onRemove,
}: {
  photo: DraftPhoto;
  slot: number;
  onOpen?: () => void;
  onCrop: () => void;
  onRemove: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: photo.attachmentId });

  // After a drag the browser still fires a click on drop: ignore that one.
  const dragged = useRef(false);
  if (isDragging) dragged.current = true;

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      className={cn("group relative min-w-0", isDragging && "z-10 opacity-60")}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Photo ${slot}, drag to move`}
        onClick={() => {
          if (dragged.current) {
            dragged.current = false;
            return;
          }
          onOpen?.();
        }}
        className="bg-muted relative block aspect-[2/3] w-full cursor-grab touch-none overflow-hidden rounded-lg active:cursor-grabbing"
      >
        <Image
          src={photo.url}
          alt={`Photo ${slot}`}
          fill
          sizes="120px"
          className="object-cover"
          style={cropStyle(photo.crop ?? null)}
        />
        <span className="absolute top-1.5 left-1.5 rounded-md bg-black/55 px-1.5 font-mono text-[11px] leading-[18px] font-semibold text-white">
          {slot}
        </span>
      </button>
      <button
        type="button"
        aria-label={`Remove photo ${slot}`}
        onClick={onRemove}
        className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-black/60 text-white opacity-100 transition-opacity hover:bg-black/80 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
      >
        <X className="size-3.5" />
      </button>
      <button
        type="button"
        aria-label={`Crop photo ${slot}`}
        onClick={onCrop}
        className="absolute right-1 bottom-1 grid size-6 place-items-center rounded-full bg-black/60 text-white opacity-100 transition-opacity hover:bg-black/80 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
      >
        <Crop className="size-3.5" />
      </button>
    </div>
  );
}

/** Pick a photo for the draft: today's photos first, then the library. */
function AddPhotoDialog({
  open,
  onOpenChange,
  others,
  taken,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  others: DraftPhoto[];
  taken: Set<string>;
  onAdd: (photo: DraftPhoto) => void;
}) {
  const domain = useDomain();
  const { uploadFiles, isUploading } = useGalleryUpload();
  const fileRef = useRef<HTMLInputElement>(null);
  const { data: uploads, isLoading } = useQuery({
    ...domain.blob.getUserUploads.queryOptions({ input: { limit: 100 } }),
    enabled: open,
  });

  const shown = new Set(others.map((p) => p.attachmentId));
  const library = (uploads ?? []).filter(
    (u) =>
      u.mimeType.startsWith("image/") && !taken.has(u.id) && !shown.has(u.id),
  );

  return (
    <SimpleDialog
      title="Add a photo"
      description="From this profile or your photo library"
      open={open}
      onOpenChange={onOpenChange}
      footer={
        <div className="flex justify-between gap-2">
          <Button
            variant="outline"
            disabled={isUploading}
            onClick={() => fileRef.current?.click()}
          >
            {isUploading ? (
              <Spinner className="size-4" />
            ) : (
              <Upload className="size-4" />
            )}
            Upload
          </Button>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
        </div>
      }
    >
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length === 0) return;
          void uploadFiles(files, { successToast: false }).then((rows) => {
            const first = rows[0];
            if (first) onAdd({ attachmentId: first.id, url: first.url });
          });
        }}
      />
      <div className="max-h-[60vh] space-y-4 overflow-y-auto py-2">
        {others.length > 0 && (
          <PickGrid label="This profile" photos={others} onPick={onAdd} />
        )}
        {isLoading ? (
          <p className="text-muted-foreground text-sm">Loading your library…</p>
        ) : (
          library.length > 0 && (
            <PickGrid
              label="Your library"
              photos={library.map((u) => ({ attachmentId: u.id, url: u.url }))}
              onPick={onAdd}
            />
          )
        )}
        {!isLoading && others.length === 0 && library.length === 0 && (
          <p className="text-muted-foreground text-sm">
            Every photo is already in your v2. Upload a new one.
          </p>
        )}
      </div>
    </SimpleDialog>
  );
}

function PickGrid({
  label,
  photos,
  onPick,
}: {
  label: string;
  photos: DraftPhoto[];
  onPick: (photo: DraftPhoto) => void;
}) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{label}</p>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
        {photos.map((p) => (
          <button
            key={p.attachmentId}
            type="button"
            onClick={() => onPick(p)}
            className="bg-muted hover:ring-foreground relative aspect-[2/3] overflow-hidden rounded-lg ring-offset-2 transition hover:ring-2"
          >
            <Image
              src={p.url}
              alt=""
              fill
              sizes="100px"
              className="object-cover"
              style={cropStyle(p.crop ?? null)}
            />
          </button>
        ))}
      </div>
    </div>
  );
}
