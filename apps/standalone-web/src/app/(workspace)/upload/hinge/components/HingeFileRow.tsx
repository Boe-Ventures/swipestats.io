"use client";

import { LoaderCircle, X } from "lucide-react";

import { cn } from "@/components/ui/lib/utils";

import type { ReadFile } from "./useHingeFileReader";

function fileSize(bytes: number) {
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** The shared FileRow knows zip and JSON; Hinge also takes CSV and several files. */
function badge(file: ReadFile) {
  if (file.count > 1) return "FILES";
  const ext = file.name.split(".").pop()?.toUpperCase() ?? "";
  return ext && ext.length <= 4 && ext !== file.name.toUpperCase()
    ? ext
    : "FILE";
}

export function HingeFileRow({
  file,
  state,
}: {
  file: ReadFile;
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
