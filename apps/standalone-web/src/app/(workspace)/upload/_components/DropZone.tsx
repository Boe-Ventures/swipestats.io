"use client";

import { CircleAlert, Upload } from "lucide-react";
import type { ReactNode } from "react";
import { useDropzone, type Accept } from "react-dropzone";

import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/lib/utils";

export function DropZone({
  label,
  title,
  hint,
  button,
  accept,
  multiple = false,
  onFiles,
}: {
  /** Names the file input for screen readers. */
  label: string;
  title: string;
  hint?: string;
  button: string;
  accept: Accept;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
}) {
  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    // Rejected files go to the reader too, so a wrong file gets a clear error.
    onDrop: (accepted, rejected) => {
      const files = [...accepted, ...rejected.map((r) => r.file)];
      if (files.length > 0) onFiles(multiple ? files : files.slice(0, 1));
    },
    accept,
    multiple,
    noClick: true,
  });
  return (
    <div
      {...getRootProps()}
      className={cn(
        "border-primary/40 bg-primary/3 flex flex-1 flex-col items-center justify-center gap-4 rounded-[18px] border-2 border-dashed p-5 text-center transition-colors @4xl/main:min-h-[260px]",
        isDragActive && "border-primary bg-primary/10",
      )}
    >
      <input {...getInputProps()} aria-label={label} />
      {/* Phones have nothing to drag, so there it is only the button. */}
      <div className="hidden @4xl/main:block">
        <p className="text-foreground text-xl leading-7 font-bold tracking-[-0.02em] text-balance">
          {isDragActive ? "Drop it here" : title}
        </p>
        {hint && <p className="text-muted-foreground mt-1 text-sm">{hint}</p>}
      </div>
      <Button size="lg" onClick={open}>
        <Upload />
        {button}
      </Button>
    </div>
  );
}

/** Why the chosen file can't be used, above the drop zone. */
export function ReadErrorNotice({
  title,
  hint,
  detail,
}: {
  title: string;
  hint: string;
  detail?: ReactNode;
}) {
  return (
    <div
      role="alert"
      className="flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-[21px] dark:border-red-900 dark:bg-red-950/40"
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0 text-red-600" />
      <div className="min-w-0">
        <p className="text-foreground font-semibold">{title}</p>
        <p className="text-muted-foreground">{hint}</p>
        {detail && (
          <p className="text-muted-foreground mt-2 font-mono text-[11.5px] break-words">
            {detail}
          </p>
        )}
      </div>
    </div>
  );
}
