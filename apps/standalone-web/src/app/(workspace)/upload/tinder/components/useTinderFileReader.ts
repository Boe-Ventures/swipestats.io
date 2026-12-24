"use client";

import { extraFieldNames } from "@/lib/upload/saved-extras";
import { useRef, useState } from "react";
import JSZip from "jszip";

import { useAnalytics } from "@/contexts/AnalyticsProvider";
import type { SwipestatsProfilePayload } from "@/lib/interfaces/TinderDataJSON";
import { extractTinderData } from "@/lib/upload/extract-tinder-data";
import { findUniqueTinderDataJsonPath } from "@/lib/upload/tinder-zip";
import { isGenderDataUnknown } from "@/lib/utils/gender";

import { useExportSwitch } from "../../_components/exportSwitch";

export type ReadPhase = "idle" | "opening" | "cleaning" | "done" | "error";

export interface ReadFile {
  name: string;
  size: number;
}

export interface ReadError {
  title: string;
  hint: string;
  /** The original message, shown small for support. */
  detail: string;
}

export interface ReadResult {
  payload: SwipestatsProfilePayload;
  /** The zip's own photo files, by file name, for blurring in the browser. */
  photoFiles: ReadonlyMap<string, File>;
}

/** Photo files in a Tinder zip (your_photos/), by file name. */
async function readPhotoFiles(zip: JSZip): Promise<Map<string, File>> {
  const files = new Map<string, File>();
  for (const entry of Object.values(zip.files)) {
    if (entry.dir) continue;
    const name = entry.name.split("/").pop() ?? "";
    if (!/(^|\/)your_photos\//.test(entry.name)) continue;
    if (!/\.(jpe?g|png|webp)$/i.test(name)) continue;
    const blob = await entry.async("blob");
    files.set(
      name,
      new File([blob], name, {
        type: /\.png$/i.test(name) ? "image/png" : "image/jpeg",
      }),
    );
  }
  return files;
}

const EXPORT_HINT =
  "Tinder's export is a zip called myData.zip, with a data.json inside. Choose that zip, or the data.json in it.";

function describeError(message: string): ReadError {
  if (message.includes("Could not find data.json")) {
    return {
      title: "This zip has no data.json in it",
      hint: EXPORT_HINT,
      detail: message,
    };
  }
  if (message.includes("multiple data.json")) {
    return {
      title: "This zip has more than one data.json",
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

function isZip(file: File) {
  return (
    file.type === "application/zip" ||
    file.type === "application/x-zip-compressed" ||
    file.name.toLowerCase().endsWith(".zip")
  );
}

/**
 * Reads a Tinder export in the browser and returns the cleaned payload. The
 * phases drive the step-by-step progress on the page.
 */
export function useTinderFileReader(onRead: (result: ReadResult) => void) {
  const { trackEvent } = useAnalytics();
  const [phase, setPhase] = useState<ReadPhase>("idle");
  const [file, setFile] = useState<ReadFile | null>(null);
  const [error, setError] = useState<ReadError | null>(null);
  const busy = useRef(false);

  const read = async (input: File) => {
    if (busy.current) return;
    busy.current = true;
    setFile({ name: input.name, size: input.size });
    setError(null);
    setPhase("opening");

    const fileType = isZip(input) ? ".zip" : ".json";
    trackEvent("upload_file_processing_started", {
      provider: "tinder",
      fileSize: input.size,
      fileType,
    });

    try {
      let jsonContent: string;
      let photoFiles = new Map<string, File>();
      if (isZip(input)) {
        try {
          const zip = await new JSZip().loadAsync(input);
          if (belongsElsewhere(Object.keys(zip.files), [input])) return;
          let path: string;
          try {
            path = findUniqueTinderDataJsonPath(Object.keys(zip.files));
          } catch (selectionError) {
            trackEvent("upload_file_read_failed", {
              provider: "tinder",
              fileSize: input.size,
              fileType: ".zip",
              errorType: "zip_extraction",
              errorMessage:
                selectionError instanceof Error
                  ? selectionError.message
                  : "Could not select data.json in ZIP archive",
              filesInZip: Object.keys(zip.files).length,
            });
            throw selectionError;
          }
          const entry = zip.file(path);
          if (!entry)
            throw new Error("Could not read data.json from ZIP archive");
          jsonContent = await entry.async("text");
          photoFiles = await readPhotoFiles(zip);
        } catch (zipError) {
          trackEvent("upload_file_read_failed", {
            provider: "tinder",
            fileSize: input.size,
            fileType: ".zip",
            errorType: "zip_extraction",
            errorMessage:
              zipError instanceof Error
                ? zipError.message.slice(0, 200)
                : "ZIP extraction failed",
          });
          throw zipError;
        }
      } else {
        if (belongsElsewhere([input.name], [input])) return;
        jsonContent = await input.text();
      }

      setPhase("cleaning");
      const payload = await extractTinderData(jsonContent);

      const json = payload.anonymizedTinderJson;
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
      onRead({ payload, photoFiles });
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
      } else if (!isZip(input)) {
        trackEvent("upload_file_read_failed", {
          provider: "tinder",
          fileSize: input.size,
          fileType,
          errorType: message.includes("JSON") ? "json_parse" : "file_read",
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
    ([first]) => first && void read(first),
  );

  const reset = () => {
    setPhase("idle");
    setFile(null);
    setError(null);
  };

  return { phase, file, error, read, reset };
}
