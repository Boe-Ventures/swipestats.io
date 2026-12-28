"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { getHingeCsvTable } from "@/lib/upload/hinge-csv";

import {
  missingRayaFiles,
  REQUIRED_RAYA_FILES,
} from "../raya/raya-upload-summary";
import { APP_NAMES } from "./apps";

type ExportApp = "tinder" | "hinge" | "raya";

/** Which app an export comes from, by the names of the files in it. */
export function appOfExport(paths: string[]): ExportApp | null {
  const names = new Set(
    paths.map((path) => path.split(/[\\/]/).pop()?.toLowerCase() ?? ""),
  );
  if (missingRayaFiles(paths).length === 0) return "raya";
  if (names.has("data.json")) return "tinder";
  if (paths.some((path) => getHingeCsvTable(path))) return "hinge";
  // Hinge and Raya both have user.json and matches.json: a Raya export with a
  // file missing must not pass for Hinge.
  const rayaOnly = REQUIRED_RAYA_FILES.some(
    (file) =>
      file !== "user.json" && file !== "matches.json" && names.has(file),
  );
  return !rayaOnly && names.has("user.json") && names.has("matches.json")
    ? "hinge"
    : null;
}

// The files on their way from one app's page to another's. They can't go in
// the URL, and nothing should keep them after the page that needs them.
let handOff: { app: ExportApp; files: File[] } | null = null;

/**
 * Lets a reader pass another app's export on to that app's page, which reads
 * it as soon as it opens.
 */
export function useExportSwitch(app: ExportApp, read: (files: File[]) => void) {
  const router = useRouter();
  const latestRead = useRef(read);
  useEffect(() => {
    latestRead.current = read;
  });
  useEffect(() => {
    const files = handOff?.app === app ? handOff.files : null;
    handOff = null;
    if (files) latestRead.current(files);
  }, [app]);

  /** True when the files belong to another app and its page is opening. */
  return (paths: string[], files: File[]): boolean => {
    const other = appOfExport(paths);
    if (!other || other === app) return false;
    handOff = { app: other, files };
    toast(`This is your ${APP_NAMES[other]} export, so we switched apps.`);
    router.push(`/upload/${other}`);
    return true;
  };
}
