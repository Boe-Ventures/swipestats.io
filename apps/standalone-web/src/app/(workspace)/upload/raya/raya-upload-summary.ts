import type {
  RayaArchiveFiles,
  SwipestatsRayaProfilePayload,
} from "@/lib/interfaces/RayaDataJSON";

export const nf = new Intl.NumberFormat("en-US");

export const plural = (n: number, word: string) =>
  `${nf.format(n)} ${word}${n === 1 ? "" : "s"}`;

/** The files `extractRayaData` needs. Everything else in the zip is ignored. */
export const REQUIRED_RAYA_FILES = [
  "user.json",
  "matches.json",
  "messages.json",
  "social_likes_dislikes.json",
] as const;

function baseName(path: string) {
  return path.split("/").pop()?.toLowerCase() ?? "";
}

export function missingRayaFiles(paths: string[]): string[] {
  const names = new Set(paths.map(baseName));
  return REQUIRED_RAYA_FILES.filter((file) => !names.has(file));
}

/** What the cleaned export holds, counted for the page. */
export interface RayaUploadSummary {
  days: number;
  likes: number;
  passes: number;
  matches: number;
  messagesSent: number;
  photos: number;
  /** Occupation and company, when present. */
  workFields: number;
  firstDay: Date;
  lastDay: Date;
}

/** Raya dates are "YYYY-MM-DD"; read them as local days, not UTC midnight. */
export function rayaDay(date: string): Date {
  const [y, m, d] = date.slice(0, 10).split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

export function summarizeRayaPayload(
  payload: SwipestatsRayaProfilePayload,
): RayaUploadSummary {
  const { User, Usage, Summary } = payload.anonymizedRayaJson;
  return {
    days: Usage.length,
    likes: Summary.likes,
    passes: Summary.passes,
    matches: Summary.matches,
    messagesSent: Summary.messagesSent,
    photos: User.photos.length,
    workFields: (User.occupation ? 1 : 0) + (User.company ? 1 : 0),
    firstDay: rayaDay(Summary.firstActivityAt),
    lastDay: rayaDay(Summary.lastActivityAt),
  };
}

/**
 * Counts of what the extractor leaves behind, read from the raw files the
 * browser already opened. Null when the file is not in the zip.
 */
export interface RayaLeftBehind {
  messageTexts: number | null;
  contacts: number | null;
  locations: number | null;
}

function countRecords(files: RayaArchiveFiles, name: string): number | null {
  const entry = Object.entries(files).find(([path]) => baseName(path) === name);
  if (!entry) return null;
  try {
    const value: unknown = JSON.parse(entry[1]);
    return Array.isArray(value) ? value.length : null;
  } catch {
    return null;
  }
}

export function countLeftBehind(files: RayaArchiveFiles): RayaLeftBehind {
  const current = countRecords(files, "current_locations.json");
  const checkIns = countRecords(files, "location_check_ins.json");
  return {
    messageTexts: countRecords(files, "messages.json"),
    contacts: countRecords(files, "contacts.json"),
    locations:
      current === null && checkIns === null
        ? null
        : (current ?? 0) + (checkIns ?? 0),
  };
}

export interface RayaConsent {
  photos: boolean;
  work: boolean;
  terms: boolean;
}

/** The JSON that is uploaded: consent applied, broken photos dropped. */
export function filterRayaPayload(
  payload: SwipestatsRayaProfilePayload,
  consent: RayaConsent,
  broken: ReadonlySet<string>,
) {
  const json = payload.anonymizedRayaJson;
  return {
    ...json,
    User: {
      ...json.User,
      photos: consent.photos
        ? json.User.photos.filter((url) => !broken.has(url))
        : [],
      occupation: consent.work ? json.User.occupation : undefined,
      company: consent.work ? json.User.company : undefined,
    },
  };
}
