/**
 * "Real conversations" are matches where both people took part in the chat, as
 * judged by AI. This module has no dependencies so the schema, server and
 * client can share it.
 */

export const REAL_CONVERSATION_VERDICTS = [
  "TWO_WAY",
  "ONE_WAY",
  "UNCLEAR",
] as const;
export type RealConversationVerdict =
  (typeof REAL_CONVERSATION_VERDICTS)[number];

/** The AI's stamp on a match (`match.ai_conversation_verdict`). */
export type AiConversationVerdict = {
  verdict: RealConversationVerdict;
  model: string;
  completedAt: string;
};

/** The run on `profile_meta`. NULL means the owner never asked for one. */
export type RealConversationsStatus = "RUNNING" | "READY" | "FAILED";

/** The estimate is shown only once it is complete. */
export function readyRealConversationsCount(
  meta:
    | {
        realConversationsStatus: RealConversationsStatus | null;
        realConversationsCount: number | null;
      }
    | null
    | undefined,
): number | null {
  if (!meta || meta.realConversationsStatus !== "READY") return null;
  return meta.realConversationsCount;
}
