"use client";

import { useRef, useState } from "react";
import JSZip from "jszip";

import type {
  RayaArchiveFiles,
  SwipestatsRayaProfilePayload,
} from "@/lib/interfaces/RayaDataJSON";
import { extractRayaData } from "@/lib/upload/extract-raya-data";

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
  "Raya sends a zip with a folder of JSON files, such as user.json and matches.json. Choose that zip, unchanged.";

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
        : `This zip is missing ${error.missing.join(", ")}`,
      hint: all
        ? `None of the files Raya exports are in it. ${EXPORT_HINT}`
        : "Choose the original zip from Raya's email. Don't unzip and zip it again.",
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
      hint: `A file in the zip isn't in the format Raya uses. ${EXPORT_HINT}`,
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

  const read = async (input: File) => {
    if (busy.current) return;
    busy.current = true;
    setFile({ name: input.name, size: input.size });
    setError(null);
    setPhase("opening");
    try {
      const zip = await JSZip.loadAsync(input);

      const paths = Object.keys(zip.files).filter(
        (name) => !zip.files[name]?.dir,
      );
      if (belongsElsewhere(paths, [input])) return;
      const missing = missingRayaFiles(paths);
      if (missing.length > 0) throw new MissingFilesError(missing);

      const files: RayaArchiveFiles = {};
      for (const path of paths) {
        const entry = zip.files[path];
        if (entry && path.toLowerCase().endsWith(".json")) {
          files[path] = await entry.async("text");
        }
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

  const belongsElsewhere = useExportSwitch(
    "raya",
    ([first]) => first && void read(first),
  );

  const reset = () => {
    setPhase("idle");
    setFile(null);
    setError(null);
  };

  return { phase, file, error, read, reset };
}
