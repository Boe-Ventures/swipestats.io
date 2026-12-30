"use client";

import { extraFieldNames } from "@/lib/upload/saved-extras";
import { useRef, useState } from "react";

import { useAnalytics } from "@/contexts/AnalyticsProvider";
import type { SwipestatsProfilePayload } from "@/lib/interfaces/TinderDataJSON";
import { extractTinderData } from "@/lib/upload/extract-tinder-data";
import { linkPhotoFiles } from "@/lib/upload/tinder-photo-files";
import { findUniqueTinderDataJsonPath } from "@/lib/upload/tinder-zip";
import { isGenderDataUnknown } from "@/lib/utils/gender";

import {
  describeFiles,
  isZip,
  openExport,
  type ExportFile,
} from "../../_components/exportFiles";
import { useExportSwitch } from "../../_components/exportSwitch";
import type { PickedFile } from "../../_components/FileRow";

export type ReadPhase = "idle" | "opening" | "cleaning" | "done" | "error";

export interface ReadError {
  title: string;
  hint: string;
  /** The original message, shown small for support. */
  detail: string;
}

export interface ReadResult {
  payload: SwipestatsProfilePayload;
  /** The export's own photo files, by file name, for blurring in the browser. */
  photoFiles: ReadonlyMap<string, File>;
  /** Photos the export only names, and whose files weren't added. */
  missingPhotos: number;
}

/** Photo files in a Tinder export (your_photos/), by file name. */
async function readPhotoFiles(entries: ExportFile[]) {
  const files = new Map<string, File>();
  for (const entry of entries) {
    const name = entry.path.split("/").pop() ?? "";
    if (!/(^|\/)your_photos\//.test(entry.path)) continue;
    if (!/\.(jpe?g|png|webp)$/i.test(name)) continue;
    files.set(
      name,
      new File([await entry.blob()], name, {
        type: /\.png$/i.test(name) ? "image/png" : "image/jpeg",
      }),
    );
  }
  return files;
}

const EXPORT_HINT =
  "Choose the whole myData.zip from Tinder's email. You don't need to unzip it.";

function describeError(message: string): ReadError {
  if (message.includes("Could not find data.json")) {
    return {
      title: "There is no data.json in this",
      hint: EXPORT_HINT,
      detail: message,
    };
  }
  if (message.includes("multiple data.json")) {
    return {
      title: "This has more than one data.json",
      hint: "Choose the original myData.zip from Tinder's email, unchanged.",
      detail: message,
    };
  }
  if (message.includes("validation failed")) {
    return {
      title: "This isn't a Tinder export",
      hint: `It doesn't match the data Tinder sends. ${EXPORT_HINT}`,
      detail: message.replace("Tinder data validation failed: ", ""),
    };
  }
  if (/JSON|Unexpected token|Unexpected end/.test(message)) {
    return {
      title: "This file can't be read",
      hint: EXPORT_HINT,
      detail: message,
    };
  }
  if (message.toLowerCase().includes("zip")) {
    return {
      title: "This zip can't be opened",
      hint: "Download it again from Tinder's email, then choose it here.",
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
 * Reads a Tinder export in the browser and returns the cleaned payload. The
 * phases drive the step-by-step progress on the page.
 */
export function useTinderFileReader(onRead: (result: ReadResult) => void) {
  const { trackEvent } = useAnalytics();
  const [phase, setPhase] = useState<ReadPhase>("idle");
  const [file, setFile] = useState<PickedFile | null>(null);
  const [error, setError] = useState<ReadError | null>(null);
  const busy = useRef(false);

  const read = async (inputs: File[]) => {
    if (busy.current || inputs.length === 0) return;
    busy.current = true;
    const chosen = describeFiles(inputs);
    setFile(chosen);
    setError(null);
    setPhase("opening");

    const zipped = inputs.some(isZip);
    const fileType = zipped ? ".zip" : ".json";
    trackEvent("upload_file_processing_started", {
      provider: "tinder",
      fileSize: chosen.size,
      fileType,
    });

    try {
      const entries = await openExport(inputs);
      const paths = entries.map(({ path }) => path);
      if (belongsElsewhere(paths, inputs)) return;
      // A single JSON file can have any name.
      const path =
        !zipped && paths.length === 1
          ? paths[0]
          : findUniqueTinderDataJsonPath(paths);
      const entry = entries.find((candidate) => candidate.path === path);
      if (!entry) throw new Error("Could not find data.json");
      const jsonContent = await entry.text();
      const photoFiles = await readPhotoFiles(entries);

      setPhase("cleaning");
      const payload = await extractTinderData(jsonContent);

      const json = payload.anonymizedTinderJson;
      const { photos, missing } = linkPhotoFiles(json.Photos, photoFiles);
      json.Photos = photos;
      const photoCount = Array.isArray(json.Photos) ? json.Photos.length : 0;
      trackEvent("upload_preview_loaded", {
        provider: "tinder",
        tinderId: payload.tinderId,
        // JavaScript string length counts UTF-16 code units, not uploaded bytes.
        fileSizeMB: new Blob([jsonContent]).size / 1024 / 1024,
        matchCount: json.Messages.length,
        messageCount: json.Messages.reduce((n, m) => n + m.messages.length, 0),
        photoCount,
        hasPhotos: photoCount > 0,
        hasPhotosConsent: true, // Default true at preview stage
        usageDays: Object.keys(json.Usage.app_opens).length,
        hasWork: !!json.User.jobs?.[0],
        hasWorkConsent: true, // Default true at preview stage
        hasUnknownGender: isGenderDataUnknown(json.User.gender),
        unreadFields: extraFieldNames(json),
      });

      setPhase("done");
      onRead({ payload, photoFiles, missingPhotos: missing });
    } catch (err) {
      console.error("Error processing Tinder file:", err);
      const message =
        err instanceof Error ? err.message : "Failed to process Tinder data";
      if (message.includes("validation failed")) {
        trackEvent("upload_validation_failed", {
          provider: "tinder",
          missingFields: [],
          errorMessage: message.slice(0, 200),
        });
      } else {
        trackEvent("upload_file_read_failed", {
          provider: "tinder",
          fileSize: chosen.size,
          fileType,
          errorType: message.includes("JSON")
            ? "json_parse"
            : zipped
              ? "zip_extraction"
              : "file_read",
          errorMessage: message.slice(0, 200),
        });
      }
      setError(describeError(message));
      setPhase("error");
    } finally {
      busy.current = false;
    }
  };

  const belongsElsewhere = useExportSwitch(
    "tinder",
    (files) => void read(files),
  );

  const reset = () => {
    setPhase("idle");
    setFile(null);
    setError(null);
  };

  return { phase, file, error, read, reset };
}
