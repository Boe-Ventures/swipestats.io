import type {
  AnonymizedTinderPhoto,
  SwipestatsProfilePayload,
} from "@/lib/interfaces/TinderDataJSON";
import { getTinderObservedUsageRange } from "@/lib/profile.utils";
import { isGenderDataUnknown } from "@/lib/utils/gender";

export const nf = new Intl.NumberFormat("en-US");

export const plural = (n: number, word: string) =>
  `${nf.format(n)} ${word}${n === 1 ? "" : "s"}`;

/** What the cleaned export holds, counted for the page. */
export interface TinderUploadSummary {
  days: number;
  appOpens: number;
  swipes: number;
  matches: number;
  messagesSent: number;
  /** Messages the matches wrote. 0 in older exports, which leave them out. */
  matchMessages: number;
  conversations: number;
  photos: number;
  /** "Title at Company" of the job the profile shows, if any. */
  job: string | null;
  firstDay: Date;
  lastDay: Date;
}

function sum(map: Record<string, unknown> | undefined): number {
  if (!map) return 0;
  let total = 0;
  for (const value of Object.values(map)) {
    const n = Number(value);
    if (Number.isFinite(n)) total += n;
  }
  return total;
}

export function photoList(
  photos: string[] | AnonymizedTinderPhoto[],
): { url: string; alt?: string }[] {
  if (!Array.isArray(photos)) return [];
  return photos.map((photo) =>
    typeof photo === "string"
      ? { url: photo }
      : { url: photo.url, alt: photo.prompt_text ?? undefined },
  );
}

type TinderJob = NonNullable<
  SwipestatsProfilePayload["anonymizedTinderJson"]["User"]["jobs"]
>[number];

function jobLabel(job: TinderJob | undefined): string | null {
  return (
    [job?.title?.name, job?.company?.name].filter(Boolean).join(" at ") || null
  );
}

export function summarizeTinderPayload(
  payload: SwipestatsProfilePayload,
): TinderUploadSummary {
  const json = payload.anonymizedTinderJson;
  const usage = json.Usage;
  const range = getTinderObservedUsageRange(usage);
  const messages = json.Messages.flatMap((m) => m.messages);
  // Two-sided payloads mark each message with its sender; older ones hold
  // only the uploader's messages.
  const matchMessages = messages.filter(
    (m) => "sender" in m && m.sender === "match",
  ).length;
  return {
    days: Object.keys(usage.app_opens).length,
    appOpens: sum(usage.app_opens),
    swipes: sum(usage.swipes_likes) + sum(usage.swipes_passes),
    matches: sum(usage.matches),
    messagesSent: messages.length - matchMessages,
    matchMessages,
    conversations: json.Messages.filter((m) => m.messages.length > 0).length,
    photos: photoList(json.Photos).length,
    job: jobLabel(json.User.jobs?.[0]),
    firstDay: range.firstDayOnApp,
    lastDay: range.lastDayOnApp,
  };
}

/** Tinder exports gender as unknown, so the page asks for it. */
export function needsGenderAnswer(payload: SwipestatsProfilePayload): boolean {
  const user = payload.anonymizedTinderJson.User;
  return (
    isGenderDataUnknown(user.gender) ||
    isGenderDataUnknown(user.interested_in) ||
    isGenderDataUnknown(user.gender_filter)
  );
}

export type GenderAnswer = {
  gender: "M" | "F" | "Other" | null;
  /** "More" means everyone, as Tinder stores it. */
  seeking: "M" | "F" | "More" | null;
};

export function applyGenderAnswer(
  payload: SwipestatsProfilePayload,
  answer: GenderAnswer,
): SwipestatsProfilePayload {
  if (!answer.gender || !answer.seeking) return payload;
  return {
    ...payload,
    anonymizedTinderJson: {
      ...payload.anonymizedTinderJson,
      User: {
        ...payload.anonymizedTinderJson.User,
        gender: answer.gender,
        gender_filter: answer.seeking,
        interested_in: answer.seeking,
      },
    },
  };
}

/** Old exports list photos as bare URL strings. */
function isLegacyPhotoList(
  photos: string[] | AnonymizedTinderPhoto[],
): photos is string[] {
  return photos.every((photo) => typeof photo === "string");
}

/** Drops photos that failed to load, as the old preview did. */
export function withoutBrokenPhotos(
  payload: SwipestatsProfilePayload,
  broken: ReadonlySet<string>,
): SwipestatsProfilePayload {
  if (broken.size === 0) return payload;
  const photos = payload.anonymizedTinderJson.Photos;
  const kept = !Array.isArray(photos)
    ? []
    : isLegacyPhotoList(photos)
      ? photos.filter((url) => !broken.has(url))
      : photos.filter((p) => !broken.has(p.url));
  return {
    ...payload,
    anonymizedTinderJson: { ...payload.anonymizedTinderJson, Photos: kept },
  };
}
