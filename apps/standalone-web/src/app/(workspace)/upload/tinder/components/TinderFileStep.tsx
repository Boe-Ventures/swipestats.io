"use client";

import { CircleAlert, CloudUpload } from "lucide-react";
import { useDropzone } from "react-dropzone";

import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/lib/utils";

import { nf, type TinderUploadSummary } from "../tinder-upload-summary";
import { Tick, UploadStep } from "../../_components/UploadStep";
import type { ReadError, ReadFile, ReadPhase } from "./useTinderFileReader";

const ACCEPT = {
  "application/json": [".json"],
  "application/zip": [".zip"],
};

import { FileRow } from "../../_components/FileRow";

export function TinderFileStep({
  phase,
  file,
  error,
  summary,
  checking,
  onFile,
  onChange,
}: {
  phase: ReadPhase;
  file: ReadFile | null;
  error: ReadError | null;
  summary: TinderUploadSummary | null;
  /** The file is read and the page is looking up the saved profile. */
  checking: boolean;
  onFile: (file: File) => void;
  onChange: () => void;
}) {
  const reading = phase === "opening" || phase === "cleaning" || checking;
  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop: (files) => files[0] && onFile(files[0]),
    accept: ACCEPT,
    maxFiles: 1,
    multiple: false,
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
            Choose the zip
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

  return (
    <UploadStep n={2} state="active" title="Choose the zip">
      {reading && file ? (
        <div className="flex flex-col gap-3.5">
          <FileRow file={file} state="reading" />
          <ul className="flex flex-col gap-2.5">
            <Tick state={phase === "opening" ? "run" : "ok"}>
              {phase === "opening"
                ? "Opening the file and finding data.json"
                : "Found data.json"}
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
              Removing your name, email, phone and the messages from your
              matches
            </Tick>
            <Tick state={checking ? "run" : "wait"}>
              Checking whether this Tinder account is already on SwipeStats
            </Tick>
          </ul>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {phase === "error" && file && error && (
            <>
              <FileRow file={file} state="error" />
              <div
                role="alert"
                className="flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-[21px] dark:border-red-900 dark:bg-red-950/40"
              >
                <CircleAlert className="mt-0.5 size-4 shrink-0 text-red-600" />
                <div className="min-w-0">
                  <p className="text-foreground font-semibold">{error.title}</p>
                  <p className="text-muted-foreground">{error.hint}</p>
                  <p className="text-muted-foreground mt-2 font-mono text-[11.5px] break-words">
                    {error.detail}
                  </p>
                </div>
              </div>
            </>
          )}
          <div
            {...getRootProps()}
            className={cn(
              "flex flex-col items-start gap-4 rounded-[14px] border-[1.5px] border-dashed bg-gray-50 p-5 transition-colors @md:flex-row @md:items-center @md:p-6 dark:bg-transparent",
              isDragActive && "border-primary bg-primary/5",
            )}
          >
            <input {...getInputProps()} aria-label="Tinder export file" />
            <span className="text-primary grid size-12 shrink-0 place-items-center rounded-xl border bg-white dark:bg-transparent">
              <CloudUpload className="size-5.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold">
                {isDragActive
                  ? "Drop it here"
                  : "Drop the zip from Tinder's email here"}
              </p>
              <p className="text-muted-foreground text-sm">
                Or the data.json inside it. It stays in this browser until step
                3.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={open}>
              {phase === "error" ? "Choose another file" : "Choose file"}
            </Button>
          </div>
        </div>
      )}
    </UploadStep>
  );
}
