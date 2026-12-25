import { includesPhotos, type PhotoChoice } from "@/lib/interfaces/PhotoChoice";
import type { SwipestatsRayaProfilePayload } from "@/lib/interfaces/RayaDataJSON";
import { mapHingeGender } from "@/lib/utils/gender";

import type { GenderAnswer } from "../_components/GenderQuestion";

export const nf = new Intl.NumberFormat("en-US");

export const plural = (n: number, word: string, many = `${word}s`) =>
  `${nf.format(n)} ${n === 1 ? word : many}`;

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
  matches: number;
  messagesSent: number;
  photos: number;
  jobTitle: string | null;
  company: string | null;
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
    matches: Summary.matches,
    messagesSent: Summary.messagesSent,
    photos: User.photos.length,
    jobTitle: User.occupation ?? null,
    company: User.company ?? null,
    firstDay: rayaDay(Summary.firstActivityAt),
    lastDay: rayaDay(Summary.lastActivityAt),
  };
}

export interface RayaConsent extends PhotoChoice {
  /** The employer's name. The job title is always included. */
  work: boolean;
  terms: boolean;
}

export const DEFAULT_RAYA_CONSENT: RayaConsent = {
  blurred: true,
  originals: true,
  work: true,
  terms: false,
};

/** The JSON to upload: consent applied, dead photo links dropped. */
export function filterRayaPayload(
  payload: SwipestatsRayaProfilePayload,
  consent: RayaConsent,
  deadPhotos: ReadonlySet<string>,
): SwipestatsRayaProfilePayload["anonymizedRayaJson"] {
  const json = payload.anonymizedRayaJson;
  return {
    ...json,
    User: {
      ...json.User,
      photos: includesPhotos(consent)
        ? json.User.photos.filter(({ url }) => !deadPhotos.has(url))
        : [],
      company: consent.work ? json.User.company : undefined,
    },
  };
}

export const needsGenderAnswer = (payload: SwipestatsRayaProfilePayload) =>
  mapHingeGender(payload.anonymizedRayaJson.User.gender) === "UNKNOWN";

const RAYA_GENDER = { M: "male", F: "female", Other: "other" } as const;

export function applyGenderAnswer(
  payload: SwipestatsRayaProfilePayload,
  answer: GenderAnswer,
): SwipestatsRayaProfilePayload {
  if (!answer.gender) return payload;
  const json = payload.anonymizedRayaJson;
  return {
    ...payload,
    anonymizedRayaJson: {
      ...json,
      User: { ...json.User, gender: RAYA_GENDER[answer.gender] },
    },
  };
}
