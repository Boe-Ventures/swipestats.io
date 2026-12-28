"use client";

import { LoaderCircle, X } from "lucide-react";

import { cn } from "@/components/ui/lib/utils";

export interface PickedFile {
  name: string;
  size: number;
  /** How many files were chosen at once, when more than one can be. */
  count?: number;
}

function fileSize(bytes: number) {
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function badge(file: PickedFile) {
  if (file.count && file.count > 1) return "FILES";
  return /\.(\w{1,4})$/.exec(file.name)?.[1]?.toUpperCase() ?? "FILE";
}

export function FileRow({
  file,
  state,
}: {
  file: PickedFile;
  state: "reading" | "error";
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-xl border bg-white px-3.5 py-3 dark:bg-transparent",
        state === "error" && "border-red-200 bg-red-50/60 dark:border-red-900",
      )}
    >
      <span className="text-muted-foreground grid size-9 shrink-0 place-items-center rounded-lg border bg-gray-50 font-mono text-[10px] font-semibold dark:bg-transparent">
        {badge(file)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{file.name}</p>
        <p className="text-muted-foreground font-mono text-xs">
          {fileSize(file.size)}
        </p>
      </div>
      {state === "reading" ? (
        <LoaderCircle className="text-primary size-4.5 animate-spin" />
      ) : (
        <X className="size-4.5 text-red-600" />
      )}
    </div>
  );
}
