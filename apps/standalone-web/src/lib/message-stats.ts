import type { MatchOutcome } from "@/server/db/schema";

/** One chat. In Raya, one day of messages, because its file has no chats. */
export type Chat = {
  id: string;
  /** The number people see, as in chat #81. */
  number: number;
  outcome: MatchOutcome | null;
  /** The AI found plans to meet, or a move to another app. */
  plans: boolean;
  /** Epoch seconds, oldest first. */
  sentAt: number[];
  receivedAt: number[];
  /** The owner's first message, when they wrote first. */
  opener: { length: number; question: boolean } | null;
};

/** The owner says they met this match. */
export const hasMet = ({ outcome }: Pick<Chat, "outcome">) =>
  outcome === "MET" || outcome === "DATED";

/** The AI found plans, and the owner has not said how it went. */
export const maybeMet = ({ outcome, plans }: Pick<Chat, "outcome" | "plans">) =>
  plans && !outcome;

/** A lasting chat: five messages from the owner, or two separate days. */
export function isSustainedConversation(chat: {
  messageCount: number;
  activeDays: number;
}) {
  return chat.messageCount >= 5 || chat.activeDays >= 2;
}

/** Days with a message from either side, in the viewer's time zone. */
export function activeDays(chat: Chat) {
  return new Set(
    [...chat.sentAt, ...chat.receivedAt].map((at) =>
      new Date(at * 1000).toDateString(),
    ),
  ).size;
}

function isLongerChat(chat: Chat) {
  const days = new Set(
    chat.sentAt.map((at) => new Date(at * 1000).toDateString()),
  ).size;
  return isSustainedConversation({
    messageCount: chat.sentAt.length,
    activeDays: days,
  });
}

export const lastMessageAt = (chat: Chat) =>
  Math.max(chat.sentAt.at(-1) ?? 0, chat.receivedAt.at(-1) ?? 0);

const LENGTHS = [
  { label: "1 message", from: 1 },
  { label: "2 to 4 messages", from: 2 },
  { label: "5 to 9 messages", from: 5 },
  { label: "10 to 19 messages", from: 10 },
  { label: "20 to 49 messages", from: 20 },
  { label: "50+ messages", from: 50 },
];

/** How many chats got one message from the owner, two to four, and so on. */
export function chatLengths(chats: Chat[]) {
  return LENGTHS.map(({ label, from }, index) => {
    const next = LENGTHS[index + 1]?.from ?? Infinity;
    return {
      label,
      count: chats.filter(
        ({ sentAt }) => sentAt.length >= from && sentAt.length < next,
      ).length,
    };
  });
}

/** Sent messages by year, or by month for a history of up to two years. */
export function messagesOverTime(sentAt: number[]) {
  const months = sentAt.map((at) => {
    const date = new Date(at * 1000);
    return date.getFullYear() * 12 + date.getMonth();
  });
  const first = months.reduce((a, b) => Math.min(a, b), Infinity);
  const last = months.reduce((a, b) => Math.max(a, b), -Infinity);
  const unit = last - first < 24 ? ("month" as const) : ("year" as const);
  const size = unit === "month" ? 1 : 12;
  const counts = new Map<number, number>();
  for (const month of months) {
    const key = Math.floor(month / size);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const start = Math.floor(first / size);
  const length = months.length ? Math.floor(last / size) - start + 1 : 0;
  const bars = Array.from({ length }, (_, index) => {
    const key = start + index;
    return {
      date: new Date(Math.floor((key * size) / 12), (key * size) % 12),
      count: counts.get(key) ?? 0,
    };
  });
  return { unit, bars };
}

/** Too few openers to say anything about that kind. */
const MIN_OPENERS = 10;

/**
 * Which openers led to longer chats. A comparison is left out unless its best
 * and worst kind differ by more than chance would explain (about 90% sure).
 */
export function openerComparisons(chats: Chat[]) {
  const openers = chats.flatMap((chat) =>
    chat.opener ? [{ ...chat.opener, longer: isLongerChat(chat) }] : [],
  );
  const kind = (
    label: string,
    test: (o: (typeof openers)[number]) => boolean,
  ) => {
    const used = openers.filter(test);
    const longer = used.filter((o) => o.longer).length;
    return { label, used: used.length, longer, rate: longer / used.length };
  };
  return [
    [
      kind("No question", (o) => !o.question),
      kind("Asks a question", (o) => o.question),
    ],
    [
      kind("Under 20 characters", (o) => o.length < 20),
      kind("20 to 49 characters", (o) => o.length >= 20 && o.length < 50),
      kind("50 to 99 characters", (o) => o.length >= 50 && o.length < 100),
      kind("Over 99 characters", (o) => o.length >= 100),
    ],
  ].flatMap((kinds) => {
    const known = kinds.filter((k) => k.used >= MIN_OPENERS);
    if (known.length < 2) return [];
    const byRate = [...known].sort((a, b) => b.rate - a.rate);
    const best = byRate[0]!;
    const worst = byRate.at(-1)!;
    const pooled = (best.longer + worst.longer) / (best.used + worst.used);
    const chance = Math.sqrt(
      pooled * (1 - pooled) * (1 / best.used + 1 / worst.used),
    );
    return best.rate - worst.rate > 1.64 * chance
      ? [known.map((k) => ({ ...k, best: k === best }))]
      : [];
  });
}
