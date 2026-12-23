/**
 * "Real conversations" are matches where both people took part in the chat.
 *
 * Exports from late 2026 hold both sides, so a reply is read straight from the
 * file. Older exports hold only the uploader's messages: there the verdict is
 * inferred from the uploader's side of each thread (timing, follow-ups that
 * answer something, contact swaps, plans).
 *
 * This module is a dependency-free leaf so the schema, server services and
 * client components can share the same vocabulary.
 */

export const REAL_CONVERSATION_VERSION = "real-conversations-v1";

export const REAL_CONVERSATION_VERDICTS = [
  "TWO_WAY",
  "ONE_WAY",
  "UNCLEAR",
] as const;
export type RealConversationVerdict =
  (typeof REAL_CONVERSATION_VERDICTS)[number];

/**
 * How a verdict was reached. Only MODEL verdicts involve an AI call; the
 * deterministic shortcuts keep cost down and are exact where they apply.
 */
export type RealConversationMethod =
  /** The export holds both sides, so whether they replied is known. */
  | "BOTH_SIDES"
  /** One outgoing message and nothing after it: no evidence of a reply. */
  | "SINGLE_MESSAGE"
  /** Hinge "we met: Yes" follow-up: the provider recorded an in-person meet. */
  | "PROVIDER_WE_MET"
  /** Haiku read the redacted outgoing thread. */
  | "MODEL";

/** Per-match receipt, stored on `match.conversation_estimate`. Server-only. */
export type MatchConversationEstimate = {
  version: string;
  method: RealConversationMethod;
  verdict: RealConversationVerdict;
  /** 0..1, the classifier's own confidence in `verdict`. */
  confidence: number;
  /** Short generic reason. Never quotes message text. */
  reason: string;
  model: string | null;
  /** Digest of the redacted model input, so unchanged threads are reused. */
  inputHash: string;
  classifiedAt: string;
};

export const REAL_CONVERSATIONS_STATUSES = [
  "PENDING",
  "RUNNING",
  "READY",
  "FAILED",
] as const;
/**
 * Lifecycle of the profile-level estimate on `profile_meta`.
 * NULL means "never requested". Only the owner's request from the insights
 * page (or the explicit operator backfill) moves a row to PENDING.
 */
export type RealConversationsStatus =
  (typeof REAL_CONVERSATIONS_STATUSES)[number];

/** The aggregate fields the UI reads from `profile_meta`. */
export type RealConversationsSummary = {
  realConversationsStatus: RealConversationsStatus | null;
  realConversationsCount: number | null;
  realConversationsUnclearCount: number | null;
};

/** The estimate is shown only once it is complete. */
export function readyRealConversationsCount(
  meta: RealConversationsSummary | null | undefined,
): number | null {
  if (!meta || meta.realConversationsStatus !== "READY") return null;
  return meta.realConversationsCount;
}
