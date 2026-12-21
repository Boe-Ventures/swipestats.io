import { summarizeHingeCsvActivity } from "@/lib/hinge/csv-activity";
import { parseHingeStringArray } from "@/lib/hinge/json-string-array";
import { tryParseHingeTimestampToDate } from "@/lib/hinge/timestamp";
import type { SwipestatsHingeProfilePayload } from "@/lib/interfaces/HingeDataJSON";

export const nf = new Intl.NumberFormat("en-US");

export const plural = (n: number, word: string, many = `${word}s`) =>
  `${nf.format(n)} ${n === 1 ? word : many}`;

export type HingeExportFormat = "csv" | "json";

/** What the cleaned export holds, counted for the page. */
export interface HingeUploadSummary {
  format: HingeExportFormat;
  /** Days with any activity, as UTC dates (yyyy-mm-dd), sorted. */
  dayKeys: string[];
  days: number;
  firstDay: Date;
  lastDay: Date;
  likes: number;
  /** CSV only: JSON exports don't tell roses apart from likes. */
  roses: number;
  /** CSV only. */
  skips: number;
  removed: number;
  /** JSON only: CSV exports have no match event. */
  matches: number | null;
  conversations: number;
  messagesSent: number;
  /** CSV only, and only as counts and lengths. */
  messagesReceived: number;
  voiceNotesSent: number;
  likeComments: number;
  /** JSON only. */
  weMet: number;
  photos: number;
  videos: number;
  prompts: number;
  hasJobTitle: boolean;
  workplaces: number;
  /** CSV only: subscription periods, as dates. */
  subscriptions: number;
}

const dayKey = (date: Date) => date.toISOString().slice(0, 10);

function addDay(days: Set<string>, timestamp: string | undefined) {
  if (!timestamp) return;
  const date = tryParseHingeTimestampToDate(timestamp);
  if (date) days.add(dayKey(date));
}

function dayRange(keys: string[], fallbackFirst: string, fallbackLast: string) {
  const first = keys[0];
  const last = keys[keys.length - 1];
  return {
    firstDay: first
      ? new Date(`${first}T00:00:00Z`)
      : (tryParseHingeTimestampToDate(fallbackFirst) ?? new Date()),
    lastDay: last
      ? new Date(`${last}T00:00:00Z`)
      : (tryParseHingeTimestampToDate(fallbackLast) ?? new Date()),
  };
}

export function summarizeHingePayload(
  payload: SwipestatsHingeProfilePayload,
): HingeUploadSummary {
  const json = payload.anonymizedHingeJson;
  const { account, profile } = json.User;
  const media = json.Media ?? [];
  const shared = {
    photos: media.filter((m) => m.type === "photo").length,
    videos: media.filter((m) => m.type === "video").length,
    prompts: json.Prompts?.length ?? 0,
    hasJobTitle: !!profile.job_title,
    workplaces: profile.workplaces
      ? (parseHingeStringArray(profile.workplaces)?.length ?? 1)
      : 0,
  };

  if (json.CsvActivity) {
    const csv = summarizeHingeCsvActivity(json.CsvActivity);
    const dayKeys = csv.daily.map((d) => d.date);
    return {
      format: "csv",
      dayKeys,
      days: dayKeys.length,
      ...dayRange(dayKeys, account.signup_time, account.last_seen),
      likes: csv.counts.LIKE,
      roses: csv.counts.ROSE,
      skips: csv.counts.SKIP,
      removed: csv.counts.BLOCK,
      matches: null,
      conversations: csv.conversations,
      messagesSent: csv.counts.MESSAGE_SENT,
      messagesReceived: csv.counts.MESSAGE_RECEIVED,
      voiceNotesSent: csv.counts.VOICE_NOTE_SENT,
      likeComments: csv.likesWithComments,
      weMet: 0,
      subscriptions: json.CsvActivity.subscriptions?.length ?? 0,
      ...shared,
    };
  }

  const days = new Set<string>();
  let likes = 0;
  let likeComments = 0;
  let matches = 0;
  let conversations = 0;
  let messagesSent = 0;
  let voiceNotesSent = 0;
  let removed = 0;
  let weMet = 0;
  for (const thread of json.Matches) {
    for (const like of thread.like ?? []) {
      likes += 1;
      addDay(days, like.timestamp);
      if (like.like.some((reaction) => !!reaction.comment)) likeComments += 1;
    }
    if (thread.match?.length) matches += 1;
    for (const match of thread.match ?? []) addDay(days, match.timestamp);
    if (thread.chats?.length) conversations += 1;
    for (const chat of thread.chats ?? []) {
      messagesSent += 1;
      addDay(days, chat.timestamp);
    }
    for (const note of thread.voice_notes ?? []) {
      voiceNotesSent += 1;
      addDay(days, note.timestamp);
    }
    if (thread.block?.length) removed += 1;
    for (const block of thread.block ?? []) addDay(days, block.timestamp);
    for (const met of thread.we_met ?? []) {
      weMet += 1;
      addDay(days, met.timestamp);
    }
  }
  const dayKeys = [...days].sort();
  return {
    format: "json",
    dayKeys,
    days: dayKeys.length,
    ...dayRange(dayKeys, account.signup_time, account.last_seen),
    likes,
    roses: 0,
    skips: 0,
    removed,
    matches,
    conversations,
    messagesSent,
    messagesReceived: 0,
    voiceNotesSent,
    likeComments,
    weMet,
    subscriptions: 0,
    ...shared,
  };
}

/** One line for the phone layout, where the panel sits below the card. */
export function shortSummary(summary: HingeUploadSummary): string {
  const middle =
    summary.matches === null
      ? plural(summary.likes, "like")
      : plural(summary.matches, "match", "matches");
  return `${plural(summary.days, "day")}, ${middle}, ${nf.format(summary.messagesSent)} messages sent`;
}

/** Photos for the blurred strip, newest first as the old preview showed. */
export function photoList(
  payload: SwipestatsHingeProfilePayload,
): { url: string; alt?: string }[] {
  return (payload.anonymizedHingeJson.Media ?? [])
    .filter((m) => m.type === "photo")
    .reverse()
    .map((m) => ({ url: m.url, alt: m.prompt ?? undefined }));
}

/** Drops photos that failed to load, as the old preview did. */
export function withoutBrokenPhotos(
  payload: SwipestatsHingeProfilePayload,
  broken: ReadonlySet<string>,
): SwipestatsHingeProfilePayload {
  if (broken.size === 0) return payload;
  return {
    ...payload,
    anonymizedHingeJson: {
      ...payload.anonymizedHingeJson,
      Media: (payload.anonymizedHingeJson.Media ?? []).filter(
        (m) => !broken.has(m.url),
      ),
    },
  };
}

/** Days in the file that the saved history doesn't have yet. */
export function countNewDays(fileDays: string[], savedDays: string[]): number {
  const saved = new Set(savedDays);
  return fileDays.filter((day) => !saved.has(day)).length;
}
