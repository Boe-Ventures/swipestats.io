"use client";

import { useState } from "react";
import Image from "next/image";
import {
  Check,
  EyeOff,
  Image as ImageIcon,
  MoreHorizontal,
  Pencil,
  Sparkles,
  Trash2,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { cn } from "@/components/ui/lib/utils";
import { Spinner } from "@/components/ui/spinner";
import {
  PHOTO_TAG_LABELS,
  photoVerdict,
  readPhotoAnalysis,
} from "@/lib/photo-analysis";
import type { GalleryPhoto } from "../_hooks/usePhotoActions";

interface PhotoGalleryCardProps {
  photo: GalleryPhoto;
  /** The apps whose profiles hold this photo, e.g. "Tinder · Hinge". */
  usedIn?: string;
  /** What is happening to it now, e.g. "Analyzing…". */
  busy?: string;
  /** Its place in the selection, from 1. */
  position?: number;
  onToggle: () => void;
  onAnalyze: (steer?: string) => void;
  onBlur: () => void;
  onDelete: () => void;
}

export function PhotoGalleryCard({
  photo,
  usedIn,
  busy,
  position,
  onToggle,
  onAnalyze,
  onBlur,
  onDelete,
}: PhotoGalleryCardProps) {
  const [steer, setSteer] = useState<string | null>(null);
  const isImage = photo.mimeType.startsWith("image/");
  const analysis = readPhotoAnalysis(photo.metadata);
  const name = analysis?.name ?? photo.originalFilename;
  const verdict = photoVerdict(analysis?.score);
  const selected = position !== undefined;

  return (
    <article
      className={cn(
        "bg-card group relative flex flex-col overflow-hidden rounded-[18px] border transition-shadow",
        selected && "border-primary ring-primary ring-2",
      )}
    >
      <button
        type="button"
        aria-pressed={selected}
        aria-label={`Select ${name}`}
        onClick={onToggle}
        className="bg-muted focus-visible:ring-ring relative block aspect-[4/5] w-full cursor-pointer overflow-hidden outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
      >
        {isImage ? (
          <Image
            src={photo.url}
            alt=""
            fill
            sizes="(min-width: 640px) 280px, 50vw"
            className="object-cover"
          />
        ) : photo.mimeType.startsWith("video/") ? (
          <video src={photo.url} className="size-full object-cover" />
        ) : (
          <ImageIcon className="text-muted-foreground absolute inset-0 m-auto size-10" />
        )}
        <span
          className={cn(
            "absolute top-3 left-3 grid size-7 place-items-center rounded-full border-2 border-white text-xs font-bold shadow-sm transition",
            selected
              ? "bg-primary text-primary-foreground"
              : "bg-black/25 text-transparent group-hover:text-white",
          )}
        >
          {position ?? <Check className="size-3.5" />}
        </span>
        {busy && (
          <span className="absolute inset-0 grid place-items-center bg-black/45">
            <span className="flex items-center gap-2 rounded-full bg-black/70 px-3 py-1.5 text-xs font-medium text-white">
              <Spinner className="size-3.5" />
              {busy}
            </span>
          </span>
        )}
      </button>

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              size="icon-sm"
              variant="ghost"
              disabled={!!busy}
              aria-label={`Actions for ${name}`}
              className="absolute top-2.5 right-2.5 rounded-full bg-black/35 text-white hover:bg-black/60 hover:text-white dark:hover:bg-black/60 dark:hover:text-white"
            >
              <MoreHorizontal />
            </Button>
          }
        />
        <DropdownMenuContent align="end">
          {isImage && (
            <>
              <DropdownMenuItem
                onClick={() => (analysis ? setSteer("") : onAnalyze())}
              >
                {analysis ? <Pencil /> : <Sparkles />}
                {analysis ? "Correct the description" : "Analyze"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onBlur}>
                <EyeOff />
                Blur faces
              </DropdownMenuItem>
            </>
          )}
          <DropdownMenuItem variant="destructive" onClick={onDelete}>
            <Trash2 />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <div className="flex flex-1 flex-col gap-1.5 p-3.5 sm:p-4">
        <h3 className="line-clamp-1 text-sm font-semibold">{name}</h3>
        {analysis ? (
          <>
            {verdict && (
              <p className="flex items-center gap-1.5 text-[13px] leading-5 font-medium">
                <Sparkles
                  aria-hidden
                  className="text-primary size-3.5 flex-none"
                />
                <span>
                  <span className="text-muted-foreground">AI verdict:</span>{" "}
                  {verdict}
                </span>
              </p>
            )}
            <p className="text-muted-foreground line-clamp-2 text-[13px] leading-5">
              {analysis.description}
            </p>
            <div className="flex flex-wrap gap-1 max-sm:hidden">
              {analysis.tags.slice(0, 4).map((tag) => (
                <Badge
                  key={tag}
                  variant="secondary"
                  className="text-[11px] font-normal"
                >
                  {PHOTO_TAG_LABELS[tag]}
                </Badge>
              ))}
            </div>
          </>
        ) : (
          isImage && (
            <p className="text-muted-foreground text-[13px]">
              Not analyzed yet
            </p>
          )
        )}
        {steer !== null && (
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              onAnalyze(steer.trim() || undefined);
              setSteer(null);
            }}
          >
            <Input
              autoFocus
              value={steer}
              onChange={(event) => setSteer(event.target.value)}
              onKeyDown={(event) => event.key === "Escape" && setSteer(null)}
              aria-label="What should change?"
              placeholder="That's a kayak"
              className="h-8 min-w-0 text-xs"
            />
            <Button type="submit" size="sm">
              Redo
            </Button>
          </form>
        )}
        {usedIn && (
          <p className="text-muted-foreground mt-auto pt-1 font-mono text-[11px]">
            In {usedIn}
          </p>
        )}
      </div>
    </article>
  );
}
