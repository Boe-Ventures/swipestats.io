"use client";

import { Button } from "@/components/ui/button";

import { DropZone, ReadErrorNotice } from "../../_components/DropZone";
import { FileRow } from "../../_components/FileRow";
import { FileCard } from "../../_components/FileCard";
import { Tick } from "../../_components/Tick";
import type { ReadError, ReadFile, ReadPhase } from "./useTinderFileReader";

const ACCEPT = {
  "application/json": [".json"],
  "application/zip": [".zip"],
};

export function TinderFileStep({
  phase,
  file,
  error,
  checking,
  onRetryCheck,
  onFile,
}: {
  phase: ReadPhase;
  file: ReadFile | null;
  error: ReadError | null;
  /** The file is read and the page is looking up the saved profile. */
  checking: boolean;
  /** Set when that lookup failed. */
  onRetryCheck?: () => void;
  onFile: (file: File) => void;
}) {
  const reading = phase === "opening" || phase === "cleaning" || checking;

  if (reading && file) {
    return (
      <FileCard app="tinder" title="Reading your file">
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
              Removing your name, email, phone and exact location
            </Tick>
            <Tick state={checking && !onRetryCheck ? "run" : "wait"}>
              Checking whether this Tinder account is already on SwipeStats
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

  return (
    <FileCard app="tinder">
      <div className="flex flex-1 flex-col gap-3">
        {phase === "error" && file && error && (
          <>
            <FileRow file={file} state="error" />
            <ReadErrorNotice {...error} />
          </>
        )}
        <DropZone
          label="Tinder export file"
          title="Drop the Tinder zip"
          hint="Or the data.json inside it"
          button={phase === "error" ? "Choose another file" : "Choose file"}
          accept={ACCEPT}
          onFiles={([picked]) => picked && onFile(picked)}
        />
      </div>
    </FileCard>
  );
}
