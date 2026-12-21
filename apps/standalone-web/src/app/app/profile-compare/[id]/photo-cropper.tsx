"use client";

import { useCallback, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  CENTERED_CROP,
  MAX_CROP_ZOOM,
  movedCrop,
  type PhotoCrop,
} from "@/lib/photo-crop";

interface PhotoCropperProps {
  url: string;
  /** Null when the photo is not cropped: it fills the frame from its middle. */
  crop: PhotoCrop | null;
  onChange: (crop: PhotoCrop | null) => void;
  /** The app's name, for the help line. */
  appName?: string;
}

/** How far an arrow key moves the photo, in px of the frame. */
const KEY_STEP = 8;

const KEY_MOVES: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -KEY_STEP, y: 0 },
  ArrowRight: { x: KEY_STEP, y: 0 },
  ArrowUp: { x: 0, y: -KEY_STEP },
  ArrowDown: { x: 0, y: KEY_STEP },
};

const THIRDS = [
  "left-1/3 inset-y-0 w-px",
  "left-2/3 inset-y-0 w-px",
  "top-1/3 inset-x-0 h-px",
  "top-2/3 inset-x-0 h-px",
];

/**
 * Crops a photo to the shape the app's profile card shows: drag it in the
 * frame, or zoom in. Ported from the Wander ads cropper (Adam's prototype).
 */
export function PhotoCropper({
  url,
  crop,
  onChange,
  appName,
}: PhotoCropperProps) {
  const imageRef = useRef<HTMLImageElement>(null);
  const pointRef = useRef<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const shown = crop ?? CENTERED_CROP;

  const moveBy = useCallback(
    (by: { x: number; y: number }) => {
      const image = imageRef.current;
      if (!image?.naturalWidth) return;
      onChange(
        movedCrop(
          shown,
          by,
          { width: image.naturalWidth, height: image.naturalHeight },
          { width: image.offsetWidth, height: image.offsetHeight },
        ),
      );
    },
    [onChange, shown],
  );

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointRef.current = { x: event.clientX, y: event.clientY };
    setIsDragging(true);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const from = pointRef.current;
    if (!from) return;
    pointRef.current = { x: event.clientX, y: event.clientY };
    moveBy({ x: event.clientX - from.x, y: event.clientY - from.y });
  };

  const handlePointerEnd = () => {
    pointRef.current = null;
    setIsDragging(false);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const by = KEY_MOVES[event.key];
    if (!by) return;
    event.preventDefault();
    moveBy(by);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">Crop</span>
        <Button
          variant="outline"
          size="sm"
          disabled={!crop}
          onClick={() => onChange(null)}
        >
          Reset
        </Button>
      </div>
      <div
        role="group"
        aria-label="Photo crop. Drag, or use the arrow keys, to move the photo."
        tabIndex={0}
        // On a phone the dialog is a sheet that swipes closed; dragging the
        // photo must move the crop, not the sheet.
        data-base-ui-swipe-ignore
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onKeyDown={handleKeyDown}
        className={`bg-muted focus-visible:outline-ring relative aspect-[2/3] w-56 touch-none self-center overflow-hidden rounded-2xl select-none focus-visible:outline-2 focus-visible:outline-offset-2 sm:w-64 ${
          isDragging ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        {/* A plain img: the cropper reads its natural size to move the crop. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={imageRef}
          src={url}
          alt=""
          draggable={false}
          className="pointer-events-none size-full object-cover"
          style={{
            objectPosition: `${shown.x}% ${shown.y}%`,
            transform: `scale(${shown.zoom})`,
            transformOrigin: `${shown.x}% ${shown.y}%`,
          }}
        />
        {THIRDS.map((line) => (
          <span
            key={line}
            aria-hidden
            className={`pointer-events-none absolute bg-white/60 transition-opacity ${line} ${
              isDragging ? "opacity-100" : "opacity-0"
            }`}
          />
        ))}
      </div>
      <label
        data-base-ui-swipe-ignore
        className="flex items-center gap-3 text-sm"
      >
        Zoom
        <input
          type="range"
          min={1}
          max={MAX_CROP_ZOOM}
          step={0.05}
          value={shown.zoom}
          aria-valuetext={`${Math.round(shown.zoom * 100)}%`}
          onChange={(event) =>
            onChange({ ...shown, zoom: Number(event.target.value) })
          }
          className="accent-primary min-w-0 flex-1 cursor-pointer"
        />
        <span className="text-muted-foreground w-11 text-right tabular-nums">
          {Math.round(shown.zoom * 100)}%
        </span>
      </label>
      <p className="text-muted-foreground text-xs">
        Drag the photo to move it.{" "}
        {appName ? `Only ${appName} changes.` : "Only this app changes."}
      </p>
    </div>
  );
}
