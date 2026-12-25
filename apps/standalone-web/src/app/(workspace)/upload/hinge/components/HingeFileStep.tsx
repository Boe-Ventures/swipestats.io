"use client";

import { Button } from "@/components/ui/button";

import { DropZone, ReadErrorNotice } from "../../_components/DropZone";
import { Notice } from "../../_components/Notice";
import { HingeFileRow } from "./HingeFileRow";
import { FileCard } from "../../_components/FileCard";
import { Tick } from "../../_components/Tick";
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
    return "Removing your name, contact details and exact location";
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
  checking,
  onRetryCheck,
  onFiles,
  onChange,
}: {
  phase: ReadPhase;
  file: ReadFile | null;
  error: ReadError | null;
  format: HingeExportFormat | null;
  /** Export files read so far, like user.csv. */
  names: string[];
  /** The export is read and the page is looking up the saved profile. */
  checking: boolean;
  /** Set when that lookup failed. */
  onRetryCheck?: () => void;
  onFiles: (files: File[]) => void;
  onChange: () => void;
}) {
  const reading = phase === "opening" || phase === "cleaning" || checking;

  if (reading && file) {
    return (
      <FileCard app="hinge" title="Reading your file">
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
            <Tick state={checking && !onRetryCheck ? "run" : "wait"}>
              Checking whether this Hinge account is already on SwipeStats
            </Tick>
          </ul>
          {onRetryCheck && (
            <>
              <ReadErrorNotice
                title="We couldn't reach SwipeStats"
                hint="Your file is fine. Check your connection and try again."
              />
              <Button size="lg" onClick={onRetryCheck}>
                Try again
              </Button>
            </>
          )}
        </div>
      </FileCard>
    );
  }

  const incomplete = phase === "incomplete" && !!format;
  const hasFiles = names.length > 0;

  return (
    <FileCard
      app="hinge"
      aside={
        hasFiles ? (
          <Button variant="link" size="sm" className="px-0" onClick={onChange}>
            Start over
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-1 flex-col gap-3">
        {phase === "error" && file && error && (
          <>
            <HingeFileRow file={file} state="error" />
            <ReadErrorNotice {...error} />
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
        <DropZone
          label="Hinge export files"
          title={incomplete ? "Drop the missing files" : "Drop the Hinge zip"}
          hint={incomplete ? undefined : "Or the CSV or JSON files inside it"}
          button={
            incomplete
              ? "Add files"
              : phase === "error"
                ? "Choose another file"
                : "Choose file"
          }
          accept={ACCEPT}
          multiple
          onFiles={onFiles}
        />
      </div>
    </FileCard>
  );
}
