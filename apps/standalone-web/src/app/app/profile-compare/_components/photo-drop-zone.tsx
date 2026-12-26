"use client";

import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/lib/utils";
import { Spinner } from "@/components/ui/spinner";

const ACCEPT = "image/jpeg,image/png,image/webp,image/gif";

/**
 * The one place photos come in from the user's own device: drag them on, or
 * pick them. Used by the empty Profile Compare and Photos pages.
 */
export function PhotoDropZone({
  title,
  hint,
  slots = 6,
  busy = false,
  onFiles,
  className,
}: {
  title: string;
  hint: string;
  slots?: number;
  busy?: boolean;
  onFiles: (files: File[]) => void;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const take = (list: FileList | null) => {
    const files = Array.from(list ?? []).filter((f) =>
      f.type.startsWith("image/"),
    );
    if (files.length > 0 && !busy) onFiles(files);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files);
      }}
      className={cn(
        "bg-background flex flex-col items-center gap-3 rounded-2xl border-[1.5px] border-dashed px-5 py-9 text-center transition-colors",
        over && "border-primary bg-primary/5",
        className,
      )}
    >
      <div className="flex max-w-full gap-1.5" aria-hidden>
        {Array.from({ length: slots }, (_, i) => (
          <span key={i} className="bg-muted aspect-[4/5] w-10 rounded-md" />
        ))}
      </div>
      <p className="text-[17px] leading-6 font-bold">{title}</p>
      <p className="text-muted-foreground font-mono text-xs">{hint}</p>
      <Button onClick={() => inputRef.current?.click()} disabled={busy}>
        {busy && <Spinner className="size-4" />}
        {busy ? "Uploading…" : "Choose photos"}
      </Button>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        multiple
        className="hidden"
        onChange={(e) => {
          take(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
