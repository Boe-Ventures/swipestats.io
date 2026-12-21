"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import {
  Plus,
  Trash2,
  Layers,
  List,
  GripVertical,
  Pencil,
  MoreVertical,
  CheckCircle2,
  Circle,
  Flame,
  Copy,
  ArrowLeft,
  ArrowRight,
  Download,
  Images,
  FileJson,
  ChevronDown,
  Sparkles,
} from "lucide-react";
import { useAskSwipeStats } from "@/components/assistant/InsightsChatShell";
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

import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DeleteAlert } from "@/components/ui/alert-dialog";
import { cn } from "@/components/ui/lib/utils";

import { useDomain } from "@/domain/react";
import type { RouterOutputs } from "@/domain/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AddContentDialog } from "./add-content-dialog";
import { EditContentDialog } from "./edit-content-dialog";
import { RoastProfileDialog } from "./roast-profile-dialog";
import {
  getProviderConfig,
  maxPhotosFor,
  type DisplayMode,
} from "./provider-config";
import { ProviderIconChip } from "./provider-icon-chip";
import { PhoneFlow, PhoneStack } from "./phone-preview";
import { ProfileDetailsSection } from "./profile-details";
import { isPromptSource } from "@/lib/prompt-bank";
import { downloadFromUrl } from "../_lib/download";
import { cropStyle } from "@/lib/photo-crop";

// Local-only developer tools (bulk downloads / export). On Vercel both preview
// and production run a production build, so this is true only under `next dev`.
const isDev = process.env.NODE_ENV === "development";

type ComparisonColumn =
  RouterOutputs["profileCompare"]["get"]["columns"][number];

interface ComparisonColumnProps {
  column: ComparisonColumn;
  comparisonId: string;
  profileName?: string;
  age?: number;
  heightCm?: number;
  city?: string;
  canMoveLeft?: boolean;
  canMoveRight?: boolean;
  onMove?: (direction: "left" | "right") => void;
  /** Edit fills the slots; Preview shows the column as a match sees it. */
  mode?: "edit" | "preview";
  /** Profiles in the comparison, for "Save to all N". */
  profileCount: number;
  /** Whose profiles these are, e.g. "Kristian, 34". */
  owner?: string;
  /** Other columns with photos, offered when this one has none. */
  copyFrom?: { id: string; name: string; attachmentIds: string[] }[];
  /** Interests from the owner's Tinder upload, shown in the Tinder preview. */
  interests?: string[];
}

/** Beyond this many photos the grid folds, and its last cell shows the rest. */
const COLLAPSED_PHOTOS = 9;
const MAX_PROMPTS = 3;

// Sortable Content Component (photos and prompts)
interface SortableContentProps {
  content: ComparisonColumn["content"][number];
  index: number;
  onDelete: (contentId: string) => void;
  onEdit: (content: ComparisonColumn["content"][number]) => void;
  isDeleting: boolean;
}

function SortableContent({
  content,
  index,
  onDelete,
  onEdit,
  isDeleting,
}: SortableContentProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: content.id });

  // The tile is both the drag handle and the click-to-edit target. The
  // PointerSensor's distance constraint keeps a plain click from starting a
  // drag, but after a real drag the browser still fires a click on drop  -
  // remember the drag so that click doesn't open the edit dialog.
  const wasDragged = useRef(false);
  useEffect(() => {
    if (isDragging) wasDragged.current = true;
  }, [isDragging]);

  const handleClick = () => {
    if (wasDragged.current) {
      wasDragged.current = false;
      return;
    }
    onEdit(content);
  };

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  // Corner action cluster (edit + delete) and a drag affordance hint. The
  // whole tile already drags and clicks-to-edit; these exist so both actions
  // are *visible*, not just possible. pointer-down must not bubble into the
  // tile's drag listeners, and click must not bubble into click-to-edit.
  const cornerButtonClass =
    "text-foreground grid h-7 w-7 place-items-center rounded-full bg-white/90 opacity-0 shadow-sm backdrop-blur transition group-hover:opacity-100 hover:bg-white focus-visible:opacity-100 disabled:pointer-events-none dark:bg-card/90 dark:hover:bg-card";

  const actionButtons = (
    <div className="absolute top-2 right-2 z-[2] flex gap-1.5">
      <button
        type="button"
        aria-label="Edit"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onEdit(content);
        }}
        className={cornerButtonClass}
      >
        <Pencil className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        aria-label="Remove from profile"
        disabled={isDeleting}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onDelete(content.id);
        }}
        className={cn(
          cornerButtonClass,
          "hover:text-red-600 dark:hover:text-red-400",
        )}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );

  // Purely visual "you can drag this" hint - the tile itself is the handle.
  // Bottom corner, so it never crowds the edit and remove buttons on top.
  const dragHint = (
    <span className="dark:bg-card/90 pointer-events-none absolute bottom-2 left-2 z-[2] grid h-7 w-7 place-items-center rounded-full bg-white/90 opacity-0 shadow-sm backdrop-blur transition group-hover:opacity-100">
      <GripVertical className="text-foreground h-3.5 w-3.5" />
    </span>
  );

  // Render photo content
  if (content.type === "photo" && content.attachment) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        {...attributes}
        {...listeners}
        onClick={handleClick}
        className="group relative aspect-[4/5] cursor-pointer touch-none overflow-hidden rounded-md active:cursor-grabbing"
      >
        <Image
          src={content.attachment.url}
          alt={content.caption || `Photo ${index + 1}`}
          fill
          className="rounded-md object-cover"
          style={cropStyle(content.crop)}
        />
        {content.caption && (
          <div className="absolute right-0 bottom-0 left-0 bg-black/70 p-2 text-xs text-white">
            {content.caption}
          </div>
        )}
        {/* Subtle hover affordance - the photo stays visible while reordering */}
        <div className="pointer-events-none absolute inset-0 rounded-md transition group-hover:bg-black/10 group-hover:ring-2 group-hover:ring-black/10 group-hover:ring-inset" />
        <span className="pointer-events-none absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full bg-black/60 font-mono text-[10px] font-medium text-white transition group-hover:opacity-0">
          {index + 1}
        </span>
        {dragHint}
        {actionButtons}
      </div>
    );
  }

  // Render prompt content
  if (content.type === "prompt") {
    return (
      <div
        ref={setNodeRef}
        style={style}
        {...attributes}
        {...listeners}
        onClick={handleClick}
        className="group bg-card hover:border-foreground/20 relative flex aspect-square cursor-pointer touch-none flex-col overflow-hidden rounded-md border p-3 transition active:cursor-grabbing"
      >
        <p className="text-muted-foreground line-clamp-2 shrink-0 text-[11px] leading-snug font-medium">
          {content.prompt}
        </p>
        <div className="relative mt-1 min-h-0 flex-1 overflow-hidden">
          <p className="text-xs leading-snug">{content.answer}</p>
          {/* Fade the bottom so long answers truncate gracefully instead of
              being sliced mid-line by the square's overflow clip. */}
          <div className="from-card pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t to-transparent" />
        </div>
        {dragHint}
        {actionButtons}
      </div>
    );
  }

  return null;
}

export function ComparisonColumn({
  column,
  comparisonId,
  profileName,
  age,
  heightCm,
  city,
  canMoveLeft = false,
  canMoveRight = false,
  onMove,
  mode = "edit",
  copyFrom,
  interests,
  profileCount,
  owner,
}: ComparisonColumnProps) {
  const [bio, setBio] = useState(column.bio || "");
  const [title, setTitle] = useState(column.title || "");
  const [addContentDialogOpen, setAddContentDialogOpen] = useState(false);
  const [addContentType, setAddContentType] = useState<"image" | "prompt">(
    "image",
  );
  const [roastDialogOpen, setRoastDialogOpen] = useState(false);
  const [showAllPhotos, setShowAllPhotos] = useState(false);
  const [editContentDialogOpen, setEditContentDialogOpen] = useState(false);
  const [contentToEdit, setContentToEdit] = useState<
    ComparisonColumn["content"][number] | null
  >(null);
  // Which dev download (if any) is currently running, so the menu items can
  // disable while a zip/export is being prepared.
  const [devDownload, setDevDownload] = useState<
    null | "column" | "library" | "export" | "column-json"
  >(null);

  const isDone = !!column.completedAt;
  const providerConfig = getProviderConfig(column.dataProvider);
  const [displayMode, setDisplayMode] = useState<DisplayMode>(
    providerConfig.defaultDisplayMode,
  );

  // Local content order state for drag & drop
  const [localContentOrder, setLocalContentOrder] = useState<string[]>(
    column.content.map((c) => c.id),
  );

  // Sync local order when server data changes
  useEffect(() => {
    setLocalContentOrder(column.content.map((c) => c.id));
  }, [column.content]);

  // Check if order has changed
  const hasUnsavedOrder =
    JSON.stringify(localContentOrder) !==
    JSON.stringify(column.content.map((c) => c.id));

  // Sort content by local order
  const sortedContent = [...column.content].sort((a, b) => {
    const indexA = localContentOrder.indexOf(a.id);
    const indexB = localContentOrder.indexOf(b.id);
    return indexA - indexB;
  });

  const domain = useDomain();
  const queryClient = useQueryClient();

  // Drag & drop sensors. The whole tile is both the drag handle and the
  // click-to-edit target, so a drag only starts after 8px of movement - a
  // plain click stays a click.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const updateColumnMutation = useMutation(
    domain.profileCompare.updateColumn.mutationOptions({
      onSuccess: () => {
        toast.success("Column updated");
        void queryClient.invalidateQueries(
          domain.profileCompare.get.queryOptions({
            input: { id: comparisonId },
          }),
        );
      },
      onError: (error) => {
        toast.error(error.message || "Failed to update column");
      },
    }),
  );

  const deleteContentMutation = useMutation(
    domain.profileCompare.deleteContent.mutationOptions({
      onSuccess: () => {
        toast.success("Content removed");
        void queryClient.invalidateQueries(
          domain.profileCompare.get.queryOptions({
            input: { id: comparisonId },
          }),
        );
      },
      onError: (error) => {
        toast.error(error.message || "Failed to remove content");
      },
    }),
  );

  const [deleteColumnConfirmOpen, setDeleteColumnConfirmOpen] = useState(false);

  const removeColumnMutation = useMutation(
    domain.profileCompare.removeColumn.mutationOptions({
      onSuccess: () => {
        toast.success(`${providerConfig.name} column removed`);
        void queryClient.invalidateQueries(
          domain.profileCompare.get.queryOptions({
            input: { id: comparisonId },
          }),
        );
        setDeleteColumnConfirmOpen(false);
      },
      onError: (error) => {
        toast.error(error.message || "Failed to remove column");
      },
    }),
  );

  const duplicateColumnMutation = useMutation(
    domain.profileCompare.duplicateColumn.mutationOptions({
      onSuccess: () => {
        toast.success("Profile duplicated - tweak it and compare");
        void queryClient.invalidateQueries(
          domain.profileCompare.get.queryOptions({
            input: { id: comparisonId },
          }),
        );
      },
      onError: (error) => {
        toast.error(error.message || "Failed to duplicate profile");
      },
    }),
  );

  // Empty columns delete immediately; columns with content require confirmation.
  const handleDeleteColumn = () => {
    if (column.content.length === 0) {
      removeColumnMutation.mutate({ columnId: column.id });
    } else {
      setDeleteColumnConfirmOpen(true);
    }
  };

  const copyPhotosMutation = useMutation(
    domain.profileCompare.addPhotosToColumn.mutationOptions({
      onSuccess: () => {
        void queryClient.invalidateQueries(
          domain.profileCompare.get.queryOptions({
            input: { id: comparisonId },
          }),
        );
      },
      onError: (error) => {
        toast.error(error.message || "Couldn't copy the photos");
      },
    }),
  );
  const copySources = copyFrom ?? [];
  const copyPhotos = (source: { attachmentIds: string[] }) =>
    copyPhotosMutation.mutate({
      columnId: column.id,
      photos: source.attachmentIds
        .slice(0, maxPhotos)
        .map((attachmentId) => ({ attachmentId })),
    });

  const reorderContentMutation = useMutation(
    domain.profileCompare.reorderContent.mutationOptions({
      onSuccess: () => {
        toast.success("Content order saved");
        void queryClient.invalidateQueries(
          domain.profileCompare.get.queryOptions({
            input: { id: comparisonId },
          }),
        );
      },
      onError: (error) => {
        toast.error(error.message || "Failed to save content order");
      },
    }),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (!over || active.id === over.id) {
      return;
    }

    setLocalContentOrder((items) => {
      const oldIndex = items.indexOf(String(active.id));
      const newIndex = items.indexOf(String(over.id));
      return arrayMove(items, oldIndex, newIndex);
    });
  };

  const handleSaveOrder = () => {
    reorderContentMutation.mutate({
      columnId: column.id,
      contentOrders: localContentOrder.map((id, index) => ({
        id,
        order: index,
      })),
    });
  };

  // Discard the local reordering and snap back to the saved server order.
  const handleCancelOrder = () => {
    setLocalContentOrder(column.content.map((c) => c.id));
  };

  // Send "" through (rather than coercing to undefined) - the service treats
  // undefined as "leave unchanged", which would make these impossible to clear.
  const handleSaveBio = () => {
    updateColumnMutation.mutate({
      columnId: column.id,
      bio: bio.trim(),
    });
  };

  const handleSaveTitle = () => {
    updateColumnMutation.mutate({
      columnId: column.id,
      title: title.trim(),
    });
  };

  // Dev-only bulk downloads. Each hits a `/api/dev` endpoint that 404s outside
  // local dev, fetches the payload, and triggers a browser download.
  const handleDevDownload = async (
    kind: "column" | "library" | "export" | "column-json",
    url: string,
    fallbackName: string,
  ) => {
    setDevDownload(kind);
    toast.info("Preparing download…");
    try {
      await downloadFromUrl(url, fallbackName);
      toast.success("Download ready");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Download failed");
    } finally {
      setDevDownload(null);
    }
  };

  const displayBio = column.bio || "";
  const displayName = column.title || providerConfig.name;
  const chat = useAskSwipeStats();
  // Hinge has no bio; keep one that was set, say by an AI draft.
  const showBio = !providerConfig.noBio || Boolean(column.bio);

  const photos = sortedContent.filter((c) => c.type === "photo");
  const prompts = sortedContent.filter((c) => c.type === "prompt");
  const maxPhotos = maxPhotosFor(column.dataProvider);
  // Apps with fixed slots show them all; Raya grows one open slot at a time.
  const photoSlots =
    maxPhotos <= COLLAPSED_PHOTOS
      ? maxPhotos
      : Math.min(maxPhotos, Math.max(6, photos.length + 1));
  const foldsPhotos = photos.length > COLLAPSED_PHOTOS && !showAllPhotos;
  const visiblePhotos = foldsPhotos
    ? photos.slice(0, COLLAPSED_PHOTOS - 1)
    : photos;
  const foldCover = foldsPhotos ? photos[COLLAPSED_PHOTOS - 1] : undefined;
  const maxPrompts = isPromptSource(column.dataProvider) ? MAX_PROMPTS : 0;

  const openAddContent = (type: "image" | "prompt") => {
    setAddContentType(type);
    setAddContentDialogOpen(true);
  };

  const editContent = (content: ComparisonColumn["content"][number]) => {
    setContentToEdit(content);
    setEditContentDialogOpen(true);
  };

  // From the roast: move a photo to a slot among the photos, leaving the
  // prompts where they are.
  const movePhotoFromRoast = (contentId: string, slot: number) => {
    const ordered = [...column.content].sort((a, b) => a.order - b.order);
    const photoIds = ordered.filter((c) => c.type === "photo").map((c) => c.id);
    const from = photoIds.indexOf(contentId);
    if (from === -1) return;
    const moved = arrayMove(
      photoIds,
      from,
      Math.min(slot - 1, photoIds.length - 1),
    );
    let next = 0;
    const order = ordered.map((c) =>
      c.type === "photo" ? moved[next++]! : c.id,
    );
    setLocalContentOrder(order);
    reorderContentMutation.mutate(
      {
        columnId: column.id,
        contentOrders: order.map((id, index) => ({ id, order: index })),
      },
      {
        onSuccess: () =>
          void queryClient.invalidateQueries({
            queryKey: domain.roast.getProfileRoast.key(),
          }),
      },
    );
  };

  return (
    <Card
      className={cn(
        mode === "preview" && "gap-3 border-0 bg-transparent py-0 shadow-none",
      )}
    >
      <Tabs value={displayMode} onValueChange={(v) => setDisplayMode(v)}>
        <CardHeader className={cn(mode === "preview" && "px-0")}>
          {/* Identity on the left, view toggle + menu right-aligned - same
              layout as the share page header. */}
          <div className="flex min-w-0 items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <ProviderIconChip config={providerConfig} done={isDone} />
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-base font-semibold">
                  {displayName}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <TabsList
                className={cn("hidden h-8", mode === "preview" && "flex")}
              >
                <TabsTrigger value="stack" className="text-xs">
                  <Layers className="mr-1.5 h-3.5 w-3.5" />
                  Stack
                </TabsTrigger>
                <TabsTrigger value="flow" className="text-xs">
                  <List className="mr-1.5 h-3.5 w-3.5" />
                  Flow
                </TabsTrigger>
              </TabsList>
              {chat && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground hover:text-primary h-8 w-8"
                  aria-label={`Ask SwipeStats about ${displayName}`}
                  title="Ask SwipeStats"
                  onClick={() =>
                    chat.ask(
                      `Let's work on my ${displayName} profile. What would you change first?`,
                      { columnId: column.id },
                    )
                  }
                >
                  <Sparkles className="h-4 w-4" />
                </Button>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-muted-foreground h-8 w-8"
                    >
                      <MoreVertical className="h-4 w-4" />
                      <span className="sr-only">Column options</span>
                    </Button>
                  }
                />
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => openAddContent("image")}>
                    <Plus className="mr-2 h-4 w-4" />
                    Add content
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setRoastDialogOpen(true)}>
                    <Flame className="text-primary mr-2 h-4 w-4" />
                    Roast this profile
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() =>
                      duplicateColumnMutation.mutate({ columnId: column.id })
                    }
                    disabled={duplicateColumnMutation.isPending}
                  >
                    <Copy className="mr-2 h-4 w-4" />
                    Duplicate profile
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() =>
                      updateColumnMutation.mutate({
                        columnId: column.id,
                        completed: !isDone,
                      })
                    }
                  >
                    {isDone ? (
                      <>
                        <Circle className="mr-2 h-4 w-4" />
                        Mark as not done
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="mr-2 h-4 w-4" />
                        Mark as done
                      </>
                    )}
                  </DropdownMenuItem>
                  {onMove && (canMoveLeft || canMoveRight) && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={() => onMove("left")}
                        disabled={!canMoveLeft}
                      >
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Move left
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => onMove("right")}
                        disabled={!canMoveRight}
                      >
                        <ArrowRight className="mr-2 h-4 w-4" />
                        Move right
                      </DropdownMenuItem>
                    </>
                  )}
                  {isDev && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuGroup>
                        <DropdownMenuLabel className="text-muted-foreground text-xs font-normal">
                          Dev tools
                        </DropdownMenuLabel>
                        <DropdownMenuItem
                          disabled={devDownload !== null}
                          onClick={() =>
                            void handleDevDownload(
                              "column",
                              `/api/dev/profile-compare/column-photos/${column.id}`,
                              `${displayName}-photos.zip`,
                            )
                          }
                        >
                          <Download className="mr-2 h-4 w-4" />
                          Download column photos (.zip)
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={devDownload !== null}
                          onClick={() =>
                            void handleDevDownload(
                              "library",
                              `/api/dev/profile-compare/library`,
                              "swipestats-photo-library.zip",
                            )
                          }
                        >
                          <Images className="mr-2 h-4 w-4" />
                          Download my photo library (.zip)
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={devDownload !== null}
                          onClick={() =>
                            void handleDevDownload(
                              "column-json",
                              `/api/dev/profile-compare/export-column/${column.id}`,
                              `${displayName}-export.json`,
                            )
                          }
                        >
                          <FileJson className="mr-2 h-4 w-4" />
                          Export this column (.json)
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={devDownload !== null}
                          onClick={() =>
                            void handleDevDownload(
                              "export",
                              `/api/dev/profile-compare/export/${comparisonId}`,
                              "comparison-export.json",
                            )
                          }
                        >
                          <FileJson className="mr-2 h-4 w-4" />
                          Export whole comparison (.json)
                        </DropdownMenuItem>
                      </DropdownMenuGroup>
                    </>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={handleDeleteColumn}
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Delete column
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </CardHeader>

        <CardContent
          className={cn("space-y-4", mode === "preview" && "mt-3 px-0")}
        >
          {/* Preview nearly fills the card: -mx-4 against CardContent's px-6
              leaves a tiny 8px breathing margin (the share page is borderless
              and stays fully flush). Done-status now rides the provider chip in
              the header (a green ring) rather than a pill over the preview. */}
          {mode === "preview" && (
            <>
              <TabsContent value="stack" className="mt-0">
                <PhoneStack
                  column={column}
                  bio={displayBio}
                  profileName={profileName}
                  age={age}
                  heightCm={heightCm}
                  city={city}
                  interests={
                    column.dataProvider === "TINDER" ? interests : undefined
                  }
                  onAddPhotos={() => openAddContent("image")}
                />
              </TabsContent>
              <TabsContent value="flow" className="mt-0">
                <PhoneFlow
                  column={column}
                  profileName={profileName}
                  age={age}
                  heightCm={heightCm}
                  city={city}
                  onAddPhotos={() => openAddContent("image")}
                />
              </TabsContent>
            </>
          )}

          {mode === "edit" && (
            <>
              <div className="space-y-2">
                <Label className="text-muted-foreground font-mono text-[11px] tracking-[0.08em] uppercase">
                  Photos
                </Label>
                {photos.length > 0 ? (
                  <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={handleDragEnd}
                  >
                    <SortableContext
                      items={visiblePhotos.map((c) => c.id)}
                      strategy={rectSortingStrategy}
                    >
                      <div className="grid grid-cols-3 gap-2">
                        {visiblePhotos.map((content, index) => (
                          <SortableContent
                            key={content.id}
                            content={content}
                            index={index}
                            onDelete={(contentId) =>
                              deleteContentMutation.mutate({ contentId })
                            }
                            onEdit={editContent}
                            isDeleting={deleteContentMutation.isPending}
                          />
                        ))}
                        {foldCover && (
                          <button
                            type="button"
                            onClick={() => setShowAllPhotos(true)}
                            aria-label={`Show all ${photos.length} photos`}
                            className="group relative aspect-[4/5] overflow-hidden rounded-md"
                          >
                            {foldCover.attachment && (
                              <Image
                                src={foldCover.attachment.url}
                                alt=""
                                fill
                                className="object-cover"
                                style={cropStyle(foldCover.crop)}
                              />
                            )}
                            <span className="absolute inset-0 grid place-items-center bg-black/55 text-lg font-semibold text-white transition group-hover:bg-black/65">
                              +{photos.length - visiblePhotos.length}
                            </span>
                          </button>
                        )}
                        {Array.from({
                          length: foldsPhotos
                            ? 0
                            : Math.max(0, photoSlots - photos.length),
                        }).map((_, i) => (
                          <button
                            key={`slot-${i}`}
                            type="button"
                            onClick={() => openAddContent("image")}
                            aria-label="Add a photo"
                            className="border-muted-foreground/25 text-muted-foreground hover:border-muted-foreground/40 hover:text-foreground flex aspect-[4/5] items-center justify-center rounded-md border border-dashed transition-colors"
                          >
                            <Plus className="h-5 w-5" />
                          </button>
                        ))}
                      </div>
                    </SortableContext>
                    {showAllPhotos && photos.length > COLLAPSED_PHOTOS && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setShowAllPhotos(false)}
                        className="text-muted-foreground mt-2 w-full"
                      >
                        Show less
                        <ChevronDown className="size-3.5 rotate-180" />
                      </Button>
                    )}
                  </DndContext>
                ) : (
                  <div className="relative">
                    <div className="grid grid-cols-3 gap-2" aria-hidden="true">
                      {Array.from({ length: photoSlots }).map((_, i) => (
                        <span
                          key={i}
                          className="border-muted-foreground/25 aspect-[4/5] rounded-md border border-dashed"
                        />
                      ))}
                    </div>
                    <div className="absolute inset-0 flex items-center justify-center p-4">
                      <div className="flex w-full max-w-56 flex-col gap-2">
                        {copySources.length === 1 && copySources[0] && (
                          <Button
                            size="sm"
                            disabled={copyPhotosMutation.isPending}
                            onClick={() => copyPhotos(copySources[0]!)}
                          >
                            Copy {copySources[0].name}&apos;s photos
                          </Button>
                        )}
                        {copySources.length > 1 && (
                          <DropdownMenu>
                            <DropdownMenuTrigger
                              render={
                                <Button
                                  size="sm"
                                  disabled={copyPhotosMutation.isPending}
                                />
                              }
                            >
                              Copy photos from
                              <ChevronDown className="size-3.5" />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="center">
                              {copySources.map((source) => (
                                <DropdownMenuItem
                                  key={source.id}
                                  onClick={() => copyPhotos(source)}
                                >
                                  {source.name}
                                  <span className="text-muted-foreground ml-auto pl-4 font-mono text-xs">
                                    {source.attachmentIds.length}
                                  </span>
                                </DropdownMenuItem>
                              ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                        <Button
                          size="sm"
                          variant={
                            copySources.length > 0 ? "outline" : "default"
                          }
                          onClick={() => openAddContent("image")}
                        >
                          Add photos
                        </Button>
                        {copySources.length === 0 &&
                          column.dataProvider === "TINDER" && (
                            <ButtonLink
                              href="/upload/tinder"
                              size="sm"
                              variant="outline"
                            >
                              Upload Tinder data
                            </ButtonLink>
                          )}
                      </div>
                    </div>
                  </div>
                )}

                {hasUnsavedOrder && photos.length > 1 && (
                  <div className="flex gap-2">
                    <Button
                      onClick={handleSaveOrder}
                      disabled={reorderContentMutation.isPending}
                      size="sm"
                      className="flex-1"
                    >
                      {reorderContentMutation.isPending
                        ? "Saving..."
                        : "Save order"}
                    </Button>
                    <Button
                      onClick={handleCancelOrder}
                      disabled={reorderContentMutation.isPending}
                      size="sm"
                      variant="outline"
                    >
                      Cancel
                    </Button>
                  </div>
                )}
              </div>

              {showBio && (
                <div>
                  <Label
                    htmlFor={`bio-${column.id}`}
                    className="text-muted-foreground mb-2 block font-mono text-[11px] tracking-[0.08em] uppercase"
                  >
                    Bio
                  </Label>
                  <textarea
                    id={`bio-${column.id}`}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Add your bio"
                    className="border-input bg-background min-h-24 w-full rounded-xl border px-3.5 py-3 text-sm"
                  />
                  {bio !== (column.bio || "") && (
                    <Button
                      size="sm"
                      onClick={handleSaveBio}
                      disabled={updateColumnMutation.isPending}
                      className="mt-2"
                    >
                      {updateColumnMutation.isPending
                        ? "Saving..."
                        : "Save Bio"}
                    </Button>
                  )}
                </div>
              )}

              {maxPrompts > 0 && (
                <div className="space-y-2">
                  <Label className="text-muted-foreground font-mono text-[11px] tracking-[0.08em] uppercase">
                    Prompts
                  </Label>
                  {prompts.map((content) => (
                    <button
                      key={content.id}
                      type="button"
                      onClick={() => editContent(content)}
                      className="hover:border-foreground/20 flex w-full flex-col gap-1 rounded-xl border px-3.5 py-3 text-left transition-colors"
                    >
                      <span className="text-muted-foreground text-xs font-medium">
                        {content.prompt}
                      </span>
                      <span className="line-clamp-3 text-sm">
                        {content.answer}
                      </span>
                    </button>
                  ))}
                  {Array.from({
                    length: Math.max(0, maxPrompts - prompts.length),
                  }).map((_, i) => (
                    <button
                      key={`prompt-slot-${i}`}
                      type="button"
                      onClick={() => openAddContent("prompt")}
                      className="border-muted-foreground/25 text-muted-foreground hover:border-muted-foreground/40 flex w-full items-center justify-between gap-2 rounded-xl border border-dashed px-3.5 py-3 text-sm transition-colors"
                    >
                      Add a prompt
                      <span className="text-foreground font-semibold">
                        Pick one
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {/* Details sit last: they change least between profiles. */}
              <ProfileDetailsSection
                column={column}
                comparisonId={comparisonId}
                profileCount={profileCount}
                owner={owner}
              />

              {/* Column label (stored as `title` in the DB) - overrides the app
              name wherever this column is shown. Low priority, kept at the
              bottom. */}
              <div>
                <Label
                  htmlFor={`title-${column.id}`}
                  className="mb-2 block text-sm font-medium"
                >
                  Column label
                </Label>
                <div className="flex gap-2">
                  <input
                    id={`title-${column.id}`}
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={`e.g., "Playful bio" or "Variant B"`}
                    className="border-input bg-background flex-1 rounded-md border px-3 py-2 text-sm"
                  />
                  {title !== (column.title || "") && (
                    <Button
                      size="sm"
                      onClick={handleSaveTitle}
                      disabled={updateColumnMutation.isPending}
                    >
                      {updateColumnMutation.isPending ? "Saving..." : "Save"}
                    </Button>
                  )}
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Tabs>

      {/* Add Content Dialog */}
      <AddContentDialog
        open={addContentDialogOpen}
        onOpenChange={setAddContentDialogOpen}
        columnId={column.id}
        comparisonId={comparisonId}
        appName={column.dataProvider}
        initialType={addContentType}
        existingPrompts={column.content
          .filter((c) => c.type === "prompt")
          .map((c) => ({
            id: c.id,
            prompt: c.prompt ?? "",
            answer: c.answer ?? "",
          }))}
      />

      {/* Roast Dialog */}
      <RoastProfileDialog
        columnId={column.id}
        comparisonId={comparisonId}
        displayName={displayName}
        photoCount={
          column.content.filter((c) => c.type === "photo" && c.attachment)
            .length
        }
        promptCount={column.content.filter((c) => c.type === "prompt").length}
        hasBio={Boolean(column.bio)}
        onAddContent={() => {
          setRoastDialogOpen(false);
          openAddContent("image");
        }}
        onMovePhoto={movePhotoFromRoast}
        isMovingPhoto={reorderContentMutation.isPending}
        open={roastDialogOpen}
        onOpenChange={setRoastDialogOpen}
      />

      {/* Edit Content Dialog */}
      <EditContentDialog
        open={editContentDialogOpen}
        onOpenChange={setEditContentDialogOpen}
        content={contentToEdit}
        comparisonId={comparisonId}
        currentApp={
          isPromptSource(column.dataProvider) ? column.dataProvider : undefined
        }
        appName={providerConfig.name}
        onDelete={(contentId) => deleteContentMutation.mutate({ contentId })}
      />

      {/* Confirm deletion when the column still has content */}
      <DeleteAlert
        open={deleteColumnConfirmOpen}
        onOpenChange={setDeleteColumnConfirmOpen}
        onConfirm={() => removeColumnMutation.mutate({ columnId: column.id })}
        title={`Delete ${providerConfig.name} column?`}
        description={`This permanently removes this column and its ${column.content.length} ${
          column.content.length === 1 ? "item" : "items"
        }. This action cannot be undone.`}
        isLoading={removeColumnMutation.isPending}
      />
    </Card>
  );
}
