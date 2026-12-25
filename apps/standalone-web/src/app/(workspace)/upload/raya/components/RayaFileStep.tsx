"use client";

import { Button } from "@/components/ui/button";

import { DropZone, ReadErrorNotice } from "../../_components/DropZone";
import { FileRow, type PickedFile } from "../../_components/FileRow";
import { FileCard } from "../../_components/FileCard";
import { Tick } from "../../_components/Tick";
import type { ReadError, ReadPhase } from "./useRayaFileReader";

const ACCEPT = {
  "application/zip": [".zip"],
  "application/x-zip-compressed": [".zip"],
};

export function RayaFileStep({
  phase,
  file,
  error,
  checking,
  onRetryCheck,
  onFile,
}: {
  phase: ReadPhase;
  file: PickedFile | null;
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
      <FileCard app="raya" title="Reading your file">
        <div className="flex flex-col gap-3.5">
          <FileRow file={file} state="reading" />
          <ul className="flex flex-col gap-2.5">
            <Tick state={phase === "opening" ? "run" : "ok"}>
              {phase === "opening"
                ? "Opening the zip and finding the files SwipeStats reads"
                : "Found your profile, matches, messages and likes"}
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
              Removing your name, email, contacts and locations
            </Tick>
            <Tick state={checking && !onRetryCheck ? "run" : "wait"}>
              Checking whether this Raya account is already on SwipeStats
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
    <FileCard app="raya">
      <div className="flex flex-1 flex-col gap-3">
        {phase === "error" && file && error && (
          <>
            <FileRow file={file} state="error" />
            <ReadErrorNotice {...error} />
          </>
        )}
        <DropZone
          label="Raya export file"
          title="Drop the Raya zip"
          hint="With user, matches, messages and social_likes_dislikes.json"
          button={phase === "error" ? "Choose another file" : "Choose file"}
          accept={ACCEPT}
          onFiles={([picked]) => picked && onFile(picked)}
        />
      </div>
    </FileCard>
  );
}
