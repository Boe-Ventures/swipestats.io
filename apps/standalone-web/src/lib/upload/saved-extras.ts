import { z } from "zod";

import { isRecord } from "@/lib/utils/guards";

/**
 * Export fields we do not read yet, kept under `extra` next to the fields we
 * do, so a saved file can be imported again when we learn to use them.
 *
 * Personal fields are left out by name, and contact details inside kept text
 * are masked, because nobody has looked at these fields yet.
 */
export const extraSchema = z.record(z.string(), z.unknown()).optional();

const PERSONAL_KEY = new RegExp(
  [
    // Identity, contact details and sign-in data
    "(^|_)(id|ids|uuid|name|handle|from|ip|user|sender|recipient)$",
    "e_?mail|phone|user_?name|full_?name|first_?name|last_?name|birth",
    "auth|token|secret|password|receipt|transaction|advertis|idfa|fbid",
    "facebook|instagram|spotify|social|user_?agent|network|carrier",
    "contact|web_?site",
    // Places
    "(^|_)(pos|position|lat|lon|lng|city|state|country|region|zip)(_|$)",
    "check_?in|venue|(^|_)places?(_|$)",
    "address|location|latitude|longitude|coord|postal|zip_?code",
    // Shared only when the uploader chooses to on the upload page
    "photo|image|video|selfie|media|url|filename",
    "job|work|school|college|company|employ|student",
    // About other people
    "share_?my_?date|report_?content",
  ].join("|"),
);

function isPersonalKey(key: string): boolean {
  const snakeCase = key
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[\s-]+/g, "_")
    .toLowerCase();
  return PERSONAL_KEY.test(snakeCase);
}

const CONTACT_DETAILS = [
  /https?:\/\/\S+|www\.\S+/gi,
  /[^\s@]+@[^\s@]+\.[^\s@]+/g,
  /(?<!\S)@[\w.]{2,}/g,
  /\b\d{1,3}(?:\.\d{1,3}){3}\b/g,
];
const PHONE_NUMBER = /\+?\d(?:[\s().-]*\d){7,}/g;
const DATE_VALUE = /^\d{4}-\d{2}-\d{2}(?:$|[ T])/;

export function maskText(text: string): string {
  let masked = text;
  for (const pattern of CONTACT_DETAILS)
    masked = masked.replace(pattern, "[removed]");
  return DATE_VALUE.test(masked)
    ? masked
    : masked.replace(PHONE_NUMBER, "[removed]");
}

/** Returns undefined when nothing is left worth saving. */
function cleanValue(value: unknown): unknown {
  if (typeof value === "string") return maskText(value) || undefined;
  if (Array.isArray(value)) {
    const kept = value
      .map(cleanValue)
      .filter((item) => item !== undefined && item !== null);
    return kept.length > 0 ? kept : undefined;
  }
  if (isRecord(value)) {
    const kept = Object.entries(value).flatMap(([key, item]) => {
      if (isPersonalKey(key) || maskText(key) !== key) return [];
      const cleaned = cleanValue(item);
      return cleaned === undefined || cleaned === null ? [] : [[key, cleaned]];
    });
    return kept.length > 0 ? Object.fromEntries(kept) : undefined;
  }
  return value;
}

/**
 * Copy fields that `raw` has and `saved` lacks into `extra`, at every level.
 * `saved` is the parsed upload contract, so it decides what counts as known.
 */
export function withExtras<T>(raw: unknown, saved: T): T {
  // Sole cast: addExtras copies `saved` and only ever adds `extra` keys.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return addExtras(raw, saved) as T;
}

function addExtras(raw: unknown, saved: unknown): unknown {
  if (Array.isArray(raw) && Array.isArray(saved)) {
    // Items only line up when none were dropped on the way.
    if (raw.length !== saved.length) return saved;
    return saved.map((item, index) => addExtras(raw[index], item));
  }
  if (!isRecord(raw) || !isRecord(saved)) return saved;

  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(saved)) {
    // Only this function may write `extra`; an export's own is unread too.
    if (key !== "extra") result[key] = addExtras(raw[key], value);
  }
  const extra = cleanValue(
    Object.fromEntries(
      Object.entries(raw).filter(
        ([key]) => key === "extra" || saved[key] === undefined,
      ),
    ),
  );
  if (extra !== undefined) result.extra = extra;
  return result;
}

/** Names such as `User.prompts`, for spotting new export fields. No values. */
export function extraFieldNames(saved: unknown): string[] {
  const names = new Set<string>();
  const visit = (value: unknown, path: string) => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item, path);
      return;
    }
    if (!isRecord(value)) return;
    for (const [key, item] of Object.entries(value)) {
      if (key === "extra" && isRecord(item)) {
        for (const name of Object.keys(item))
          if (/^[A-Za-z]\w{0,60}$/.test(name)) names.add(`${path}${name}`);
      } else visit(item, `${path}${key}.`);
    }
  };
  visit(saved, "");
  return [...names].sort().slice(0, 100);
}
