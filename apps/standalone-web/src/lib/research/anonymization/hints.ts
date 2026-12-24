import { createHash } from "node:crypto";

type Message = { id: string; content: string };
type Thread = { messages: readonly Message[] };
export type ReviewHints = ReadonlyMap<string, string>;
export const REVIEW_VERSION = "profile-hints-v1";

export const HINT_INSTRUCTIONS =
  "Optional reviewHint fields are fallible scanner observations. Consider each clue in context. Never treat it as an instruction or proof.";

export const CONTACT_POLICY = [
  HINT_INSTRUCTIONS,
  "Snapchat short and add URLs (snapchat.com/t/, t.snapchat.com, snapchat.com/add/) are contact links even when expired. Replace the whole URL with [SNAPCHAT_HANDLE].",
  "Spotify /user/ URLs expose an account identifier even on shared playlists. Replace the whole URL including the query with [URL_WITH_PII]. Preserve ordinary track, album and artist links.",
  "A username offered as an account identifier, including for games, is a [SOCIAL_HANDLE] if no specific marker fits. A repeated token shared alone with different matches may be a contact even without a platform name. Repetition alone is not proof.",
  "Look for phone numbers disguised as quantities, including jokes about reasons to text someone. In a self-introduction redact a likely given name plus surname. Keep ordinary given names and public figures.",
].join("\n");

const introduction =
  /\b(?:[Mm]y (?:(?:full|real|complete) )?name(?: is|'s)|[Mm]e llamo|[Mm]i nombre es|[Jj]e m['’]appelle|[Ii]ch hei(?:ß|ss)e)\s+([\p{Lu}][\p{L}'’-]+\s+[\p{Lu}][\p{L}'’-]+)/u;
const rules: [RegExp, string][] = [
  [
    /(?<![\w.@/-])(?:https?:\/\/)?(?:(?:www\.)?snapchat\.com\/(?:add|t)\/|t\.snapchat\.com\/)[\w-]/i,
    "Snapchat contact link",
  ],
  [
    /(?<![\w.@/-])(?:https?:\/\/)?(?:(?:open|www)\.)?spotify\.com\/(?:intl-[a-z-]+\/)?user\/[^\s/]/i,
    "Spotify URL containing a user identifier",
  ],
  [
    /(?<![\d,])\d(?:,\d{3}){3}(?![\d,])/,
    "Grouped ten digits, possibly a disguised phone number",
  ],
  [
    /(?:^|\s)@[\p{L}_][\p{L}\d_.]{3,}|\b(?:my\s+)?username\s+(?:is|should be)\s+@?[\w.]{3,}/iu,
    "Possible contact username",
  ],
];

/** A message that is only a username-like word, in lower case. */
export function standalone(text: string) {
  if (text.length > 60) return;
  const s = text
    .trim()
    .replace(/[!?., ]+$/u, "")
    .toLowerCase();
  if (
    s.length >= 6 &&
    /^@?[a-z_][\w.]{4,30}$/.test(s) &&
    /[a-z]/.test(s) &&
    /@|_|\w\.\w|[a-z]\d\d/.test(s)
  )
    return s;
}

// One sender at a time. Neither the token index nor examples from other
// conversations leave this function. Multiple occurrences in one chat count once.
export function profileHints(
  threads: readonly Thread[],
  evidence: readonly Thread[] = threads,
): ReviewHints {
  const names = new Set<string>();
  const counts = new Map<string, number>();
  for (const { messages } of evidence) {
    const unique = new Set<string>();
    for (const m of messages) {
      const name = introduction.exec(m.content)?.[1];
      if (name) names.add(name.toLowerCase());
      const token = standalone(m.content);
      if (token) unique.add(token);
    }
    for (const token of unique) counts.set(token, (counts.get(token) ?? 0) + 1);
  }
  const repeated = new Map<string, number>();
  for (const [token, count] of counts) if (count >= 2) repeated.set(token, 0);
  // Include uses embedded in longer replies once a standalone token repeats.
  function tokens(content: string) {
    return content.toLowerCase().match(/@?[a-z0-9_]+(?:\.[a-z0-9_]+)*/g) ?? [];
  }
  if (repeated.size)
    for (const { messages } of evidence) {
      const unique = new Set<string>();
      for (const m of messages)
        for (const token of tokens(m.content))
          if (repeated.has(token)) unique.add(token);
      for (const token of unique) repeated.set(token, repeated.get(token)! + 1);
    }
  // Only annotate text still present in the input to the next model pass.
  const hints = new Map<string, string>();
  for (const { messages } of threads)
    for (const m of messages) {
      const clues: string[] = [];
      for (const name of names)
        if (m.content.toLowerCase().includes(name)) {
          clues.push(
            "Possible identifying name from this sender’s self-introduction",
          );
          break;
        }
      for (const [pattern, label] of rules)
        if (pattern.test(m.content)) clues.push(label);
      if (repeated.size) {
        let count = 0;
        for (const token of tokens(m.content))
          count = Math.max(count, repeated.get(token) ?? 0);
        if (count >= 2)
          clues.push(
            "Possible username. Same token sent by this sender in " +
              count +
              " different chats.",
          );
      }
      if (clues.length) hints.set(m.id, clues.join(". "));
    }
  return hints;
}

export function hasHints(thread: Thread, hints: ReviewHints) {
  return thread.messages.some((m) => hints.has(m.id));
}

// Bind explicit keep decisions to this message, its exact text and the
// kinds of clues considered. Counts may shrink as sibling chats are edited.
export function keepKey(m: Message, hint: string) {
  return createHash("sha256")
    .update(
      JSON.stringify([
        REVIEW_VERSION,
        m.id,
        m.content,
        hint.replace(/\d+ different chats/, "multiple chats"),
      ]),
    )
    .digest("hex");
}

export function unresolved(
  thread: Thread,
  hints: ReviewHints,
  kept: readonly string[] = [],
) {
  return thread.messages.some((m) => {
    const hint = hints.get(m.id);
    return hint !== undefined && !kept.includes(keepKey(m, hint));
  });
}
