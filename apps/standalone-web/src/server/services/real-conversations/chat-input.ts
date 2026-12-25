import type { MessageSender } from "@/server/db/schema";

/**
 * Turns the stored messages of one chat into the cleaned payload the AI sees.
 *
 * Privacy contract (guarded by real-conversations.spec.ts), for the messages
 * of both people alike:
 * - no match, profile or message ids, dates, photos or media URLs;
 * - emails, phone numbers, links, social handles and names in greetings become
 *   typed placeholders, so a contact swap still shows without its value.
 */

export type ChatMessage = {
  sender: MessageSender;
  content: string;
  messageType: string;
  sentDate: Date;
  order: number;
};

export type Chat = {
  matchId: string;
  messages: ChatMessage[];
  /** Whether the file has any message from a match, in this chat or another. */
  fileHasBothSides: boolean;
  /** Hinge's "did you meet?" answer; null when there is none. */
  met: string | null;
};

const MAX_MESSAGE_CHARS = 280;
/** Whether both took part shows early, and this keeps long chats cheap. */
const MAX_MESSAGES = 30;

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
export function redactMessage(content: string): string {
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

function messageText(message: ChatMessage): string {
  switch (message.messageType) {
    case "TEXT":
      return redactMessage(message.content) || "[EMPTY]";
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
        ? redactMessage(message.content)
        : "[OTHER]";
  }
}

/** Human-scale gap since the previous message. */
function formatGap(milliseconds: number | null): string {
  if (milliseconds === null) return "start";
  const minutes = Math.max(0, Math.round(milliseconds / 60_000));
  if (minutes < 60) return `+${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `+${hours}h`;
  return `+${Math.round(hours / 24)}d`;
}

const SENDER_LABEL = {
  user: "uploader",
  match: "match",
  unknown: "unknown",
} as const;

/** What the AI sees of one chat. */
export function buildChatInput(chat: Chat) {
  const messages = [...chat.messages]
    .sort(
      (a, b) =>
        a.sentDate.getTime() - b.sentDate.getTime() || a.order - b.order,
    )
    .slice(0, MAX_MESSAGES);
  return {
    repliesFromMatch: chat.fileHasBothSides
      ? chat.messages.filter((message) => message.sender === "match").length
      : "not in this file",
    ...(chat.met ? { met: chat.met } : {}),
    messages: messages.map((message, index) => {
      const previous = messages[index - 1];
      return {
        from: SENDER_LABEL[message.sender],
        gap: formatGap(
          previous
            ? message.sentDate.getTime() - previous.sentDate.getTime()
            : null,
        ),
        text: messageText(message),
      };
    }),
  };
}
export type ChatInput = ReturnType<typeof buildChatInput>;
