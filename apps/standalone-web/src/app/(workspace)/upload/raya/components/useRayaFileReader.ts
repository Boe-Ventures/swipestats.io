"use client";

import { useRef, useState } from "react";

import type {
  RayaArchiveFiles,
  SwipestatsRayaProfilePayload,
} from "@/lib/interfaces/RayaDataJSON";
import { extractRayaData } from "@/lib/upload/extract-raya-data";

import { describeFiles, openExport } from "../../_components/exportFiles";
import { useExportSwitch } from "../../_components/exportSwitch";
import type { PickedFile } from "../../_components/FileRow";
import { missingRayaFiles } from "../raya-upload-summary";

export type ReadPhase = "idle" | "opening" | "cleaning" | "done" | "error";

export interface ReadError {
  title: string;
  hint: string;
  /** The original message, shown small for support. */
  detail: string;
}

export interface ReadResult {
  payload: SwipestatsRayaProfilePayload;
}

const EXPORT_HINT =
  "Raya sends a zip with a folder of JSON files, such as user.json and matches.json. Choose that zip, the unzipped folder, or all the files in it.";

class MissingFilesError extends Error {
  constructor(readonly missing: string[]) {
    super(`Missing required Raya files: ${missing.join(", ")}`);
  }
}

function describeError(error: unknown): ReadError {
  if (error instanceof MissingFilesError) {
    const all = error.missing.length === 4;
    return {
      title: all
        ? "This isn't a Raya export"
        : `This is missing ${error.missing.join(", ")}`,
      hint: all
        ? `None of the files Raya exports are in it. ${EXPORT_HINT}`
        : "Choose the zip from Raya's email, or all the files in it at once.",
      detail: error.message,
    };
  }
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes("no activity")) {
    return {
      title: "This export has no activity in it",
      hint: "There are no likes, passes, matches or sent messages to show. Ask Raya for a new export if you used the app.",
      detail: message,
    };
  }
  if (
    /Could not parse|must contain an array|invalid|Invalid|missing/.test(
      message,
    )
  ) {
    return {
      title: "Part of this export can't be read",
      hint: `A file in it isn't in the format Raya uses. ${EXPORT_HINT}`,
      detail: message,
    };
  }
  if (message.toLowerCase().includes("zip")) {
    return {
      title: "This zip can't be opened",
      hint: "Download it again from Raya's email, then choose it here.",
      detail: message,
    };
  }
  return {
    title: "This file can't be read",
    hint: EXPORT_HINT,
    detail: message,
  };
}

/**
 * Reads a Raya export in the browser and returns the cleaned payload. The
 * phases drive the step-by-step progress on the page.
 */
export function useRayaFileReader(onRead: (result: ReadResult) => void) {
  const [phase, setPhase] = useState<ReadPhase>("idle");
  const [file, setFile] = useState<PickedFile | null>(null);
  const [error, setError] = useState<ReadError | null>(null);
  const busy = useRef(false);

  const read = async (inputs: File[]) => {
    if (busy.current || inputs.length === 0) return;
    busy.current = true;
    setFile(describeFiles(inputs));
    setError(null);
    setPhase("opening");
    try {
      const entries = await openExport(inputs);
      const paths = entries.map(({ path }) => path);
      if (belongsElsewhere(paths, inputs)) return;
      const missing = missingRayaFiles(paths);
      if (missing.length > 0) throw new MissingFilesError(missing);

      const files: RayaArchiveFiles = {};
      for (const { path, text } of entries) {
        if (path.toLowerCase().endsWith(".json")) files[path] = await text();
      }

      setPhase("cleaning");
      const payload = await extractRayaData(files);

      setPhase("done");
      onRead({ payload });
    } catch (err) {
      console.error("Error processing Raya file:", err);
      setError(describeError(err));
      setPhase("error");
    } finally {
      busy.current = false;
    }
  };

  const belongsElsewhere = useExportSwitch("raya", (files) => void read(files));

  const reset = () => {
    setPhase("idle");
    setFile(null);
    setError(null);
  };

  return { phase, file, error, read, reset };
}
