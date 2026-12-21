"use client";

import { CircleAlert, CloudUpload } from "lucide-react";
import { useDropzone } from "react-dropzone";

import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/lib/utils";

import { Notice } from "../../_components/Notice";
import { HingeFileRow } from "./HingeFileRow";
import { Tick, UploadStep } from "../../_components/UploadStep";
import { nf, type HingeUploadSummary } from "../hinge-upload-summary";
import type { HingeExportFormat } from "../hinge-upload-summary";
import {
  missingFiles,
  type ReadError,
  type ReadFile,
  type ReadPhase,
} from "./useHingeFileReader";

const ACCEPT = {
  "application/zip": [".zip"],
  "text/csv": [".csv"],
  "application/json": [".json"],
};

function cleaningText(format: HingeExportFormat | null) {
  if (format === "csv") {
    return "Removing your name, contact details, exact location and the text of your messages";
  }
  if (format === "json") {
    return "Removing your name, contact details, device IDs and exact location";
  }
  return "Removing your name, contact details and exact location";
}

export function HingeFileStep({
  phase,
  file,
  error,
  format,
  names,
  summary,
  checking,
  onFiles,
  onChange,
}: {
  phase: ReadPhase;
  file: ReadFile | null;
  error: ReadError | null;
  format: HingeExportFormat | null;
  /** Export files read so far, like user.csv. */
  names: string[];
  summary: HingeUploadSummary | null;
  /** The export is read and the page is looking up the saved profile. */
  checking: boolean;
  onFiles: (files: File[]) => void;
  onChange: () => void;
}) {
  const reading = phase === "opening" || phase === "cleaning" || checking;
  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    // Rejected files go to the reader too, so a wrong file gets a clear error.
    onDrop: (accepted, rejected) => {
      const files = [...accepted, ...rejected.map((r) => r.file)];
      if (files.length > 0) onFiles(files);
    },
    accept: ACCEPT,
    multiple: true,
    noClick: true,
    disabled: reading,
  });

  if (summary && !checking) {
    return (
      <UploadStep
        n={2}
        state="done"
        title={
          <span className="flex flex-col">
            Choose the export
            <span className="text-muted-foreground text-sm font-normal">
              {file?.name} · {nf.format(summary.days)} days
            </span>
          </span>
        }
        aside={
          <Button variant="link" size="sm" className="px-0" onClick={onChange}>
            Change file
          </Button>
        }
      />
    );
  }

  if (reading && file) {
    return (
      <UploadStep n={2} state="active" title="Choose the export">
        <div className="flex flex-col gap-3.5">
          <HingeFileRow file={file} state="reading" />
          <ul className="flex flex-col gap-2.5">
            <Tick state={phase === "opening" ? "run" : "ok"}>
              {phase === "opening"
                ? "Opening the export and finding your Hinge files"
                : `Found ${names.length} Hinge file${names.length === 1 ? "" : "s"}`}
            </Tick>
            <Tick
              state={
                phase === "opening"
                  ? "wait"
                  : phase === "cleaning"
                    ? "run"
                    : "ok"
              }
            >
              {cleaningText(format)}
            </Tick>
            <Tick state={checking ? "run" : "wait"}>
              Checking whether this Hinge account is already on SwipeStats
            </Tick>
          </ul>
        </div>
      </UploadStep>
    );
  }

  const incomplete = phase === "incomplete" && !!format;
  const hasFiles = names.length > 0;

  return (
    <UploadStep
      n={2}
      state="active"
      title="Choose the export"
      aside={
        hasFiles ? (
          <Button variant="link" size="sm" className="px-0" onClick={onChange}>
            Start over
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-3">
        {phase === "error" && file && error && (
          <>
            <HingeFileRow file={file} state="error" />
            <div
              role="alert"
              className="flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-[21px] dark:border-red-900 dark:bg-red-950/40"
            >
              <CircleAlert className="mt-0.5 size-4 shrink-0 text-red-600" />
              <div className="min-w-0">
                <p className="text-foreground font-semibold">{error.title}</p>
                <p className="text-muted-foreground">{error.hint}</p>
                {error.detail && (
                  <p className="text-muted-foreground mt-2 font-mono text-[11.5px] break-words">
                    {error.detail}
                  </p>
                )}
              </div>
            </div>
          </>
        )}
        {hasFiles && (
          <ul className="grid gap-2 sm:grid-cols-2">
            {names.map((name) => (
              <Tick key={name} state="ok">
                <span className="font-mono text-[13px]">{name}</span>
              </Tick>
            ))}
          </ul>
        )}
        {incomplete && (
          <Notice tone="soft" title="Add the rest of the export">
            <p className="text-muted-foreground">
              Still needed: {missingFiles(format, names).join(", ")}. Or choose
              the whole zip instead.
            </p>
          </Notice>
        )}
        <div
          {...getRootProps()}
          className={cn(
            "flex flex-col items-start gap-4 rounded-[14px] border-[1.5px] border-dashed bg-gray-50 p-5 transition-colors @md:flex-row @md:items-center @md:p-6 dark:bg-transparent",
            isDragActive && "border-primary bg-primary/5",
          )}
        >
          <input {...getInputProps()} aria-label="Hinge export files" />
          <span className="text-primary grid size-12 shrink-0 place-items-center rounded-xl border bg-white dark:bg-transparent">
            <CloudUpload className="size-5.5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold">
              {isDragActive
                ? "Drop it here"
                : incomplete
                  ? "Drop the missing files here"
                  : "Drop the zip from Hinge's email here"}
            </p>
            <p className="text-muted-foreground text-sm">
              Or the CSV files inside it. Older JSON exports work too. It all
              stays in this browser until step 3.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={open}>
            {incomplete
              ? "Add files"
              : phase === "error"
                ? "Choose another file"
                : "Choose file"}
          </Button>
        </div>
      </div>
    </UploadStep>
  );
}
