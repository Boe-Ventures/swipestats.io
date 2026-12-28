"use client";

import Image from "next/image";
import { X } from "lucide-react";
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
  horizontalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import { cn } from "@/components/ui/lib/utils";

interface Photo {
  id: string;
  url: string;
  originalFilename: string;
}

interface SelectedPhotosGridProps {
  selectedPhotos: string[];
  photos: Photo[];
  onReorder: (newOrder: string[]) => void;
  onRemove: (photoId: string) => void;
  maxSlots?: number;
}

const slotClass =
  "relative aspect-square overflow-hidden rounded-[12px] sm:aspect-[7/5]";

function SortablePhoto({
  photo,
  index,
  onRemove,
}: {
  photo: Photo;
  index: number;
  onRemove: (id: string) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: photo.id });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        slotClass,
        "group bg-muted cursor-grab touch-none active:cursor-grabbing",
        isDragging && "ring-primary z-10 opacity-80 ring-2",
      )}
      {...attributes}
      {...listeners}
    >
      <Image
        src={photo.url}
        alt={photo.originalFilename}
        fill
        sizes="(max-width: 640px) 16vw, 160px"
        className="object-cover"
      />

      <span className="bg-background text-foreground absolute top-1.5 left-1.5 flex size-5 items-center justify-center rounded-full text-[11px] font-bold shadow-sm">
        {index + 1}
      </span>

      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onRemove(photo.id);
        }}
        className="absolute top-1.5 right-1.5 hidden size-5 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100 sm:flex"
        aria-label={`Remove photo ${index + 1}`}
      >
        <X className="size-3" />
      </button>
    </div>
  );
}

/** The friend's picks in order, one slot per photo; drag to reorder. */
export function SelectedPhotosGrid({
  selectedPhotos,
  photos,
  onReorder,
  onRemove,
  maxSlots = 6,
}: SelectedPhotosGridProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const selectedPhotoObjects = selectedPhotos
    .map((id) => photos.find((p) => p.id === id))
    .filter((p): p is Photo => p !== undefined);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = selectedPhotos.findIndex((id) => id === active.id);
      const newIndex = selectedPhotos.findIndex((id) => id === over.id);
      onReorder(arrayMove(selectedPhotos, oldIndex, newIndex));
    }
  };

  const emptySlots = Math.max(0, maxSlots - selectedPhotos.length);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
        <SortableContext
          items={selectedPhotos}
          strategy={horizontalListSortingStrategy}
        >
          {selectedPhotoObjects.map((photo, index) => (
            <SortablePhoto
              key={photo.id}
              photo={photo}
              index={index}
              onRemove={onRemove}
            />
          ))}
        </SortableContext>

        {Array.from({ length: emptySlots }).map((_, i) => (
          <div
            key={`empty-${i}`}
            aria-hidden
            className={cn(slotClass, "border-border border border-dashed")}
          />
        ))}
      </div>
    </DndContext>
  );
}
