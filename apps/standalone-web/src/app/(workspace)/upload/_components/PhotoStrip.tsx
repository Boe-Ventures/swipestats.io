"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/lib/utils";
import { Spinner } from "@/components/ui/spinner";

import type { BlurredPhoto } from "./useBlurredPhotos";

export interface UploadPhoto {
  url: string;
  alt?: string;
}

/**
 * The export's photos with faces blurred, the way other people see them. Each
 * one shows as it is, only in this browser, until its blurred copy is ready.
 * One row, four wide or three on a phone. The last one carries the count of the
 * rest and opens them all.
 */
export function PhotoStrip({
  photos,
  onBroken,
  blurred,
}: {
  photos: UploadPhoto[];
  onBroken: (url: string) => void;
  /**
   * Face blurring by photo URL. Photos not in it have no file to blur. Null
   * shows the originals, for an upload that sends no blurred copies.
   */
  blurred: ReadonlyMap<string, BlurredPhoto> | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const total = photos.length;
  if (total === 0) return null;
  const shown = expanded ? photos : photos.slice(0, 4);

  const more = (count: number, className: string) => (
    <button
      type="button"
      onClick={() => setExpanded(true)}
      aria-label={`Show all ${total} photos`}
      className={cn(
        "absolute inset-0 place-items-center bg-black/55 text-lg font-bold text-white transition hover:bg-black/65",
        className,
      )}
    >
      +{count}
    </button>
  );

  return (
    <div className="@container">
      <div className="grid grid-cols-3 gap-2 @md:grid-cols-4">
        {shown.map((photo, i) => {
          const copy = blurred?.get(photo.url);
          const blurring = copy?.status === "blurring";
          return (
            <div
              key={photo.url}
              className={cn(
                "relative aspect-[6/7] overflow-hidden rounded-[14px]",
                !expanded && i === 3 && "hidden @md:block",
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={copy?.previewUrl ?? photo.url}
                alt={
                  photo.alt ||
                  (blurred && !blurring
                    ? `Photo ${i + 1}, face blurred`
                    : `Photo ${i + 1}`)
                }
                className={cn(
                  "size-full object-cover",
                  blurred &&
                    !blurring &&
                    !copy?.previewUrl &&
                    "scale-110 blur-md",
                )}
                onError={() => onBroken(photo.url)}
              />
              {blurring && (
                <div className="absolute inset-0 grid place-items-center bg-black/25 text-white">
                  <Spinner
                    aria-label="Blurring faces"
                    className={cn(
                      "size-6",
                      // The count of the rest takes its place.
                      !expanded && i === 2 && total > 3 && "hidden @md:block",
                      !expanded && i === 3 && total > 4 && "hidden",
                    )}
                  />
                </div>
              )}
              {!expanded &&
                i === 2 &&
                total > 3 &&
                more(total - 2, "grid @md:hidden")}
              {!expanded &&
                i === 3 &&
                total > 4 &&
                more(total - 3, "hidden @md:grid")}
            </div>
          );
        })}
      </div>
      {expanded && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setExpanded(false)}
          className="text-muted-foreground mt-2 w-full"
        >
          Show less
          <ChevronDown className="size-3.5 rotate-180" />
        </Button>
      )}
    </div>
  );
}
