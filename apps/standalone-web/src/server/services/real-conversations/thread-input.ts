import { createHash } from "node:crypto";

import {
  REAL_CONVERSATION_VERSION,
  type MatchConversationEstimate,
} from "@/lib/real-conversations/contract";

/**
 * Pure helpers that turn stored outgoing messages into the minimal,
 * redacted payload the classifier may see.
 *
 * Privacy contract (guarded by real-conversations.spec.ts):
 * - only the uploader's own message text and relative timing leave the server;
 * - no match, profile or message identifiers, names, dates, photos or media
 *   URLs are included;
 * - emails, phone numbers, links, social handles and greeting names are
 *   replaced with typed placeholders, so a contact swap stays visible as a
 *   signal without exposing the value.
 */

export type ThreadMessage = {
  content: string;
  messageType: string;
  sentDate: Date;
  order: number;
};

export type ThreadSource = {
  matchId: string;
  /** The uploader's own messages. The match's text never gets this far. */
  messages: ThreadMessage[];
  /** Whether the match wrote back; null when the export cannot tell. */
  replied: boolean | null;
  /** Hinge `we_met.did_meet_subject`; null for Tinder. */
  weMetAnswer: string | null;
};

/** One thread as the model sees it. `id` is batch-local, never a match id. */
export type ModelThread = {
  id: string;
  /** Messages omitted from the middle of a long thread. */
  omitted: number;
  messages: { gap: string; text: string }[];
};

const MAX_MESSAGE_CHARS = 280;
const HEAD_MESSAGES = 14;
const TAIL_MESSAGES = 8;

/** Case-insensitive phrase, so the capitalized-name group stays case-sensitive. */
function anyCase(phrases: string[]): string {
  return phrases
    .map((phrase) =>
      [...phrase]
        .map((char) =>
          char.toLowerCase() === char.toUpperCase()
            ? char.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
            : `[${char.toLowerCase()}${char.toUpperCase()}]`,
        )
        .join(""),
    )
    .join("|");
}
const CAPITALIZED_NAME = "\\p{Lu}[\\p{L}'-]{1,20}(?!\\p{L})";
const GREETING_NAME = new RegExp(
  `\\b(${anyCase(["heya", "hey", "hiya", "hi", "hello", "hallo", "hei", "hej", "hola", "ciao", "salut", "morning", "evening", "yo", "dear"])})(\\s+)(?!(?:There|You|Again|Stranger)\\b)(${CAPITALIZED_NAME})`,
  "gu",
);
const SELF_NAME = new RegExp(
  `\\b(${anyCase(["my name is", "my name's", "call me", "jeg heter", "ich heiße", "je m'appelle", "me llamo"])})(\\s+)(${CAPITALIZED_NAME})`,
  "gu",
);
const CONTACT_HANDLE =
  /\b(insta(?:gram)?|ig|snap(?:chat)?|sc|telegram|whatsapp|discord|tiktok|twitter|facebook|fb|messenger)(\s*(?:is|er|:|=|-|på|at|on)?\s*)([a-z0-9_.]{3,30})\b/giu;

/** Replace obvious personal identifiers with typed placeholders. */
export function redactOutgoingMessage(content: string): string {
  return content
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[EMAIL]")
    .replace(/https?:\/\/\S+|www\.\S+/gi, "[URL]")
    .replace(/@[a-z0-9_.]{2,}/gi, "[SOCIAL_HANDLE]")
    .replace(/(?:\+?\d[\d ().-]{6,}\d)/g, "[PHONE_NUMBER]")
    .replace(CONTACT_HANDLE, (match, network: string, sep: string, handle) =>
      // Keep "snap is [SOCIAL_HANDLE]" but leave ordinary words that merely
      // follow a platform name ("insta tomorrow") when they are dictionary-ish.
      /[\d_.]/.test(String(handle)) || sep.trim() !== ""
        ? `${network}${sep}[SOCIAL_HANDLE]`
        : match,
    )
    .replace(GREETING_NAME, "$1$2[NAME]")
    .replace(SELF_NAME, "$1$2[NAME]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_MESSAGE_CHARS);
}

function messageText(message: ThreadMessage): string {
  switch (message.messageType) {
    case "TEXT":
      return redactOutgoingMessage(message.content) || "[EMPTY]";
    case "GIF":
      return "[GIF]";
    case "GESTURE":
      return "[GESTURE]";
    case "CONTACT_CARD":
      return "[CONTACT_CARD]";
    case "ACTIVITY":
      return "[ACTIVITY]";
    default:
      return message.content.trim()
        ? redactOutgoingMessage(message.content)
        : "[OTHER]";
  }
}

/** Human-scale gap since the previous outgoing message. */
export function formatGap(milliseconds: number | null): string {
  if (milliseconds === null) return "start";
  const minutes = Math.max(0, Math.round(milliseconds / 60_000));
  if (minutes < 60) return `+${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `+${hours}h`;
  return `+${Math.round(hours / 24)}d`;
}

function sortMessages(messages: ThreadMessage[]): ThreadMessage[] {
  return [...messages].sort(
    (a, b) => a.sentDate.getTime() - b.sentDate.getTime() || a.order - b.order,
  );
}

/** Build the redacted model payload for one thread (without its batch id). */
export function buildModelThread(
  messages: ThreadMessage[],
): Omit<ModelThread, "id"> {
  const ordered = sortMessages(messages);
  const withGaps = ordered.map((message, index) => {
    const previous = ordered[index - 1];
    return {
      gap: formatGap(
        previous
          ? message.sentDate.getTime() - previous.sentDate.getTime()
          : null,
      ),
      text: messageText(message),
    };
  });
  if (withGaps.length <= HEAD_MESSAGES + TAIL_MESSAGES) {
    return { omitted: 0, messages: withGaps };
  }
  return {
    omitted: withGaps.length - HEAD_MESSAGES - TAIL_MESSAGES,
    messages: [
      ...withGaps.slice(0, HEAD_MESSAGES),
      ...withGaps.slice(-TAIL_MESSAGES),
    ],
  };
}

/** Stable digest of exactly what the model would see for this thread. */
export function hashModelThread(thread: Omit<ModelThread, "id">): string {
  return createHash("sha256")
    .update(REAL_CONVERSATION_VERSION)
    .update(JSON.stringify(thread))
    .digest("hex")
    .slice(0, 32);
}

/**
 * Deterministic verdicts that need no model call. Returns null when the
 * thread needs the classifier.
 */
export function classifyThreadByRule(
  source: ThreadSource,
  inputHash: string,
  now: Date,
): MatchConversationEstimate | null {
  const base = {
    version: REAL_CONVERSATION_VERSION,
    model: null,
    inputHash,
    classifiedAt: now.toISOString(),
  };
  if (source.replied !== null) {
    return {
      ...base,
      method: "BOTH_SIDES",
      verdict: source.replied ? "TWO_WAY" : "ONE_WAY",
      confidence: 1,
      reason: source.replied
        ? "Both people wrote in this chat."
        : "The export has no reply in this chat.",
    };
  }
  if (source.weMetAnswer?.trim().toLowerCase() === "yes") {
    return {
      ...base,
      method: "PROVIDER_WE_MET",
      verdict: "TWO_WAY",
      confidence: 0.97,
      reason: "Hinge recorded that you met this match.",
    };
  }
  if (source.messages.length === 1) {
    return {
      ...base,
      method: "SINGLE_MESSAGE",
      verdict: "ONE_WAY",
      confidence: 0.85,
      reason: "One outgoing message with no follow-up.",
    };
  }
  return null;
}
