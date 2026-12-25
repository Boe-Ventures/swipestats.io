"use client";

import { extraFieldNames } from "@/lib/upload/saved-extras";
import { useRef, useState } from "react";
import JSZip from "jszip";

import { useAnalytics } from "@/contexts/AnalyticsProvider";
import { HINGE_CSV_ACTIVITY_TABLES } from "@/lib/hinge/csv-activity";
import type { SwipestatsHingeProfilePayload } from "@/lib/interfaces/HingeDataJSON";
import { extractHingeData } from "@/lib/upload/extract-hinge-data";
import {
  extractHingeCsvData,
  getHingeCsvTable,
  type HingeCsvFiles,
} from "@/lib/upload/hinge-csv";
import {
  buildHingeExtractionInput,
  getHingeExportFileKey,
  validateHingeExportFile,
  type HingeExportFileContents,
} from "@/lib/upload/hinge-guided-upload";

import { useExportSwitch } from "../../_components/exportSwitch";
import type { HingeExportFormat } from "../hinge-upload-summary";

export type ReadPhase =
  | "idle"
  | "opening"
  | "cleaning"
  /** Some files are read, but the export isn't complete yet. */
  | "incomplete"
  | "done"
  | "error";

export interface ReadFile {
  name: string;
  size: number;
  /** How many files were chosen at once. */
  count: number;
}

export interface ReadError {
  title: string;
  hint: string;
  /** Our own message, shown small for support. Never holds export values. */
  detail?: string;
}

const MAX_FILE_BYTES = 32 * 1024 * 1024;

const EXPORT_HINT =
  "Hinge's export is a zip with folders like user and chat_message inside. Choose that zip, or the CSV files in it.";

/** Errors we throw here, so the page can name them without export values. */
class ReadProblem extends Error {
  constructor(
    readonly kind:
      | "no_files"
      | "duplicate"
      | "too_large"
      | "mixed"
      | "zip"
      | "extract",
    message: string,
  ) {
    super(message);
  }
}

function describeError(err: unknown): ReadError {
  if (err instanceof ReadProblem) {
    switch (err.kind) {
      case "no_files":
        return { title: "This isn't a Hinge export", hint: EXPORT_HINT };
      case "duplicate":
        return {
          title: "This has more than one copy of a Hinge file",
          hint: "Choose one Hinge export at a time, unchanged.",
        };
      case "too_large":
        return {
          title: "A file in this export is too large",
          hint: "Choose the original zip from Hinge's email.",
        };
      case "mixed":
        return {
          title: "CSV and JSON files can't be combined",
          hint: "Start over and choose the files from one export.",
        };
      case "zip":
        return {
          title: "This zip can't be opened",
          hint: "Download it again from Hinge's email, then choose it here.",
        };
      case "extract":
        return {
          title: "This export can't be read",
          hint: "Use the original zip. Older exports need user.json and matches.json from the same download.",
        };
    }
  }
  const message = err instanceof Error ? err.message : "";
  // The CSV reader names the table, never a cell value.
  const detail = /\b[a-z_]+\.(csv|json)\b/.test(message) ? message : undefined;
  if (/predates|more than one account/.test(message)) {
    return {
      title: "These files come from more than one Hinge account",
      hint: "Choose the files from one export only.",
      detail,
    };
  }
  return {
    title: "This export can't be read",
    hint: `It doesn't match the data Hinge sends. ${EXPORT_HINT}`,
    detail,
  };
}

function isZip(file: File) {
  return (
    file.type === "application/zip" ||
    file.type === "application/x-zip-compressed" ||
    file.name.toLowerCase().endsWith(".zip")
  );
}

function fileTypeOf(files: File[]) {
  if (files.some(isZip)) return ".zip";
  if (files.some((f) => f.name.toLowerCase().endsWith(".csv"))) return ".csv";
  return ".json";
}

/** What a partial set still needs before it can be read. */
export function missingFiles(
  format: HingeExportFormat,
  names: string[],
): string[] {
  if (format === "json") {
    return ["user.json", "matches.json"].filter((n) => !names.includes(n));
  }
  const missing: string[] = [];
  if (!names.includes("user.csv")) missing.push("user.csv");
  if (!HINGE_CSV_ACTIVITY_TABLES.some((t) => names.includes(`${t}.csv`))) {
    missing.push("chat_message.csv or a match_ file");
  }
  return missing;
}

/** A profile photo in the zip's user_media folder: [, name, extension]. */
const PHOTO_FILE = /(?:^|\/)user_media\/([^/]+)\.(jpe?g|png|webp)$/i;

/**
 * Reads a Hinge export in the browser: the zip, its CSV files, or the older
 * JSON files. Files can come in more than one drop; the payload is built once
 * the export is complete. Phases drive the step-by-step progress.
 */
export function useHingeFileReader(
  onRead: (payload: SwipestatsHingeProfilePayload) => void,
) {
  const { trackEvent } = useAnalytics();
  const [phase, setPhase] = useState<ReadPhase>("idle");
  const [file, setFile] = useState<ReadFile | null>(null);
  const [error, setError] = useState<ReadError | null>(null);
  const [format, setFormat] = useState<HingeExportFormat | null>(null);
  const [csvFiles, setCsvFiles] = useState<HingeCsvFiles>({});
  const [jsonFiles, setJsonFiles] = useState<HingeExportFileContents>({});
  // The zip's own profile photos, by file name without extension.
  const [photoFiles, setPhotoFiles] = useState<ReadonlyMap<string, File>>(
    new Map(),
  );
  const busy = useRef(false);

  const names =
    format === "json"
      ? Object.keys(jsonFiles).map((key) => `${key}.json`)
      : Object.keys(csvFiles).map((key) => `${key}.csv`);

  const read = async (files: File[]) => {
    if (busy.current || files.length === 0) return;
    busy.current = true;
    const totalSize = files.reduce((n, f) => n + f.size, 0);
    const fileType = fileTypeOf(files);
    setFile(
      files.length === 1 && files[0]
        ? { name: files[0].name, size: files[0].size, count: 1 }
        : {
            name: `${files.length} files`,
            size: totalSize,
            count: files.length,
          },
    );
    setError(null);
    setPhase("opening");
    trackEvent("upload_file_processing_started", {
      provider: "hinge",
      fileSize: totalSize,
      fileType,
    });

    // Later drops add to or replace files from earlier ones.
    const nextCsv = { ...csvFiles };
    const nextJson = { ...jsonFiles };
    const nextPhotos = new Map(photoFiles);
    try {
      const claimed = new Set<string>();
      const stage = async (path: string, read: () => Promise<string>) => {
        const csvKey = getHingeCsvTable(path);
        const jsonKey = getHingeExportFileKey(path);
        if (!csvKey && !jsonKey) return;
        const name = csvKey ? `${csvKey}.csv` : `${jsonKey}.json`;
        if (claimed.has(name)) {
          throw new ReadProblem(
            "duplicate",
            "More than one copy of an export table was found.",
          );
        }
        claimed.add(name);
        const content = await read();
        if (content.length > MAX_FILE_BYTES) {
          throw new ReadProblem("too_large", `${name} is too large.`);
        }
        if (csvKey) nextCsv[csvKey] = content;
        else if (jsonKey) {
          const validation = validateHingeExportFile(jsonKey, content);
          if (!validation.ok) throw new Error(validation.message);
          nextJson[jsonKey] = content;
        }
      };
      for (const input of files) {
        if (isZip(input)) {
          let zip: JSZip;
          try {
            zip = await JSZip.loadAsync(input);
          } catch (zipError) {
            trackEvent("upload_file_read_failed", {
              provider: "hinge",
              fileSize: input.size,
              fileType: ".zip",
              errorType: "zip_extraction",
              errorMessage:
                zipError instanceof Error
                  ? zipError.message.slice(0, 200)
                  : "ZIP extraction failed",
            });
            throw new ReadProblem("zip", "The zip could not be opened.");
          }
          if (belongsElsewhere(Object.keys(zip.files), files)) return;
          for (const [path, entry] of Object.entries(zip.files)) {
            if (entry.dir) continue;
            const photo = PHOTO_FILE.exec(path);
            if (photo?.[1] && photo[2]) {
              const blob = await entry.async("blob");
              nextPhotos.set(
                photo[1],
                new File([blob], `${photo[1]}.${photo[2]}`, {
                  type: photo[2] === "png" ? "image/png" : "image/jpeg",
                }),
              );
              continue;
            }
            await stage(path, () => entry.async("text"));
          }
        } else {
          if (input.size > MAX_FILE_BYTES) {
            throw new ReadProblem("too_large", "A file is too large.");
          }
          if (belongsElsewhere([input.name], [input])) return;
          await stage(input.name, () => input.text());
        }
      }
      if (claimed.size === 0) {
        throw new ReadProblem("no_files", "No Hinge data files were found.");
      }
      const hasCsv = Object.keys(nextCsv).length > 0;
      if (hasCsv && Object.keys(nextJson).length > 0) {
        throw new ReadProblem("mixed", "CSV and JSON files were combined.");
      }
      const nextFormat: HingeExportFormat = hasCsv ? "csv" : "json";
      setFormat(nextFormat);
      setCsvFiles(nextCsv);
      setJsonFiles(nextJson);
      setPhotoFiles(nextPhotos);

      const complete = hasCsv
        ? !!nextCsv.user &&
          HINGE_CSV_ACTIVITY_TABLES.some((t) => nextCsv[t] !== undefined)
        : !!nextJson.user && !!nextJson.matches;
      if (!complete) {
        setPhase("incomplete");
        return;
      }

      setPhase("cleaning");
      let payload: SwipestatsHingeProfilePayload;
      let fileSize: number;
      if (hasCsv) {
        payload = await extractHingeCsvData(nextCsv);
        fileSize = Object.values(nextCsv).reduce((n, s) => n + s.length, 0);
      } else {
        const { jsonStrings, filePresence } =
          buildHingeExtractionInput(nextJson);
        try {
          payload = await extractHingeData(jsonStrings, filePresence);
        } catch {
          trackEvent("upload_validation_failed", {
            provider: "hinge",
            missingFields: [],
            errorMessage: "Hinge data json is invalid",
          });
          throw new ReadProblem("extract", "The JSON export is invalid.");
        }
        fileSize = jsonStrings.reduce((n, s) => n + s.length, 0);
      }

      const json = payload.anonymizedHingeJson;
      const photoCount = json.Media?.length ?? 0;
      const csvEvents = json.CsvActivity?.events ?? [];
      trackEvent("upload_preview_loaded", {
        provider: "hinge",
        hingeId: payload.hingeId,
        fileSizeMB: fileSize / 1024 / 1024,
        matchCount: json.Matches.length,
        messageCount: json.CsvActivity
          ? csvEvents.filter((e) => e.kind === "MESSAGE_SENT").length
          : json.Matches.reduce((n, m) => n + (m.chats?.length ?? 0), 0),
        photoCount,
        hasPhotos: photoCount > 0,
        hasPhotosConsent: true, // Default true at preview stage
        promptCount: json.Prompts?.length ?? 0,
        unreadFields: extraFieldNames(json),
      });

      setPhase("done");
      onRead(payload);
    } catch (err) {
      const described = describeError(err);
      // Never send parse details or cell values from a personal export.
      const safeMessage = described.detail ?? described.title;
      // A broken zip and an invalid JSON export are tracked where they happen.
      const tracked =
        err instanceof ReadProblem &&
        (err.kind === "zip" || err.kind === "extract");
      if (!tracked) {
        trackEvent("upload_file_read_failed", {
          provider: "hinge",
          fileSize: totalSize,
          fileType,
          errorType: safeMessage.includes("JSON")
            ? "json_parse"
            : fileType === ".zip"
              ? "zip_extraction"
              : "file_read",
          errorMessage: safeMessage.slice(0, 200),
        });
      }
      setError(described);
      setPhase("error");
    } finally {
      busy.current = false;
    }
  };

  const belongsElsewhere = useExportSwitch(
    "hinge",
    (files) => void read(files),
  );

  const reset = () => {
    setPhase("idle");
    setFile(null);
    setError(null);
    setFormat(null);
    setCsvFiles({});
    setJsonFiles({});
    setPhotoFiles(new Map());
  };

  return { phase, file, error, format, names, photoFiles, read, reset };
}
