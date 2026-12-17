import { createHash } from "node:crypto";
import { z } from "zod";
import {
  hasHints,
  profileHints,
  unresolved,
  type ReviewHints,
} from "./text-review-hints";
import {
  DEFAULT_PII_THRESHOLD,
  JEV_SCREENING_POLICY,
  REDACTION_SYSTEM_PROMPT,
  TEXT_REDACTION_VERSION,
  type Conversation,
} from "./text-redaction";

export const TEXT_PIPELINE = {
  version: TEXT_REDACTION_VERSION,
  jev: "jev-1.14.0",
  redactor: "gpt-6.1-terra",
  reasoning: "medium" as const,
  threshold: DEFAULT_PII_THRESHOLD,
};
export const digest = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
export const TEXT_PIPELINE_DIGEST = digest({
  ...TEXT_PIPELINE,
  screeningPolicy: JEV_SCREENING_POLICY,
  redactionPolicy: REDACTION_SYSTEM_PROMPT,
  adapterVersion: 1,
});
export const receiptSchema = z
  .object({
    pipeline: z.string(),
    inputDigest: z.string(),
    outputDigest: z.string(),
    score: z.number().min(0).max(1).nullable(),
    screening: z.literal("direct-windowed").optional(),
    windowCount: z.number().int().positive().optional(),
    completedAt: z.string(),
    kept: z.array(z.string()).optional(),
  })
  .refine(
    (receipt) =>
      receipt.score === null
        ? receipt.screening === "direct-windowed" &&
          receipt.windowCount !== undefined
        : receipt.screening === undefined && receipt.windowCount === undefined,
    "Direct redaction requires window provenance and no invented screening score",
  );
export type TextRedactionReceipt = z.infer<typeof receiptSchema>;

export function makeReceipt(
  source: Conversation,
  sanitized: Conversation,
  score: number | null,
  windowCount?: number,
  kept?: ReadonlyMap<string, string>,
): TextRedactionReceipt {
  // No metadata, identity or message-count changes may be persisted.
  const metadata = (conversation: Conversation) => ({
    id: conversation.id,
    messages: conversation.messages.map(
      ({ content: _content, ...message }) => message,
    ),
  });
  if (digest(metadata(source)) !== digest(metadata(sanitized)))
    throw new Error("Redaction changed conversation metadata");
  const keys = sanitized.messages.flatMap((m) => kept?.get(m.id) ?? []);
  return receiptSchema.parse({
    ...(keys.length ? { kept: keys } : {}),
    pipeline: TEXT_PIPELINE_DIGEST,
    inputDigest: digest(source),
    outputDigest: digest(sanitized),
    score,
    completedAt: new Date().toISOString(),
    ...(score === null ? { screening: "direct-windowed", windowCount } : {}),
  });
}

export function isCurrent(
  source: Conversation,
  sanitized: Conversation | null,
  receipt: unknown,
): boolean {
  const parsed = receiptSchema.safeParse(receipt);
  return Boolean(
    sanitized &&
    parsed.success &&
    parsed.data.pipeline === TEXT_PIPELINE_DIGEST &&
    parsed.data.inputDigest === digest(source) &&
    parsed.data.outputDigest === digest(sanitized),
  );
}

// Valid older receipts are reusable unless the remaining text now needs
// review. Use sanitized text as the baseline so prior edits cannot be lost.
export function prepareProfile(
  rows: {
    source: Conversation;
    sanitized: Conversation | null;
    receipt: unknown;
  }[],
) {
  const prepared = rows.map((row) => {
    const valid = isCurrent(row.source, row.sanitized, row.receipt);
    const input = valid ? row.sanitized! : row.source;
    const kept = valid ? receiptSchema.parse(row.receipt).kept : undefined;
    return { ...row, input, valid, kept };
  });
  // Count repeats against stable originals even when a previous page has
  // already redacted one occurrence. Only the count reaches the model.
  const hints = profileHints(
    prepared.map((row) => row.input),
    rows.map((row) => row.source),
  );
  return {
    hints,
    rows: prepared.map((row) => ({
      ...row,
      ready: row.valid && !unresolved(row.input, hints, row.kept),
    })),
  };
}

export function requiresReview(
  input: Conversation,
  score: number,
  hints: ReviewHints,
) {
  return score >= TEXT_PIPELINE.threshold || hasHints(input, hints);
}

export const cohortSchema = z
  .array(
    z.object({
      sourceId: z.string().min(1),
      // Accepted for old cohort files, but no longer used to transform IDs.
      profileId: z.string().min(1).optional(),
      provider: z.enum(["TINDER", "HINGE"]),
    }),
  )
  .min(1)
  .superRefine((members, context) => {
    const ids = members.map((m) => `${m.provider}:${m.sourceId}`);
    if (new Set(ids).size !== ids.length)
      context.addIssue({
        code: "custom",
        message: "Duplicate cohort sourceId",
      });
  });
export type TextCohortMember = z.infer<typeof cohortSchema>[number];

export function researchConversation(
  member: TextCohortMember,
  source: Conversation,
  sanitized: Conversation | null,
  receipt: unknown,
  hints?: ReviewHints,
) {
  if (!sanitized || !isCurrent(source, sanitized, receipt))
    throw new Error(
      "Research export blocked: pending, stale or incomplete redaction",
    );
  const { kept } = receiptSchema.parse(receipt);
  if (unresolved(sanitized, hints ?? profileHints([sanitized]), kept))
    throw new Error("Research export blocked: unresolved review candidates");
  // Preserve the existing stable IDs. Export only processed text and metadata.
  return {
    type: "conversation" as const,
    profileId: member.sourceId,
    provider: member.provider,
    conversationId: source.id,
    ...(kept?.length ? { kept } : {}),
    messages: sanitized.messages.map((message) => ({
      messageId: message.id,
      content: message.content,
      order: message.order,
      sentDate: message.sentDate,
      messageType: message.messageType,
    })),
  };
}
