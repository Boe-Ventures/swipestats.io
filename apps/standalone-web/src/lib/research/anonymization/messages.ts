import { hasHints, keepKey, type ReviewHints } from "./hints";
import {
  modelInput,
  RESEARCH_CONVERSATION_CHAR_LIMIT,
  type Conversation,
} from "./conversation";
import {
  responseSchemas,
  changesSchema,
  hintedChanges,
  MESSAGE_REDACTION_PROMPT,
  reviewInstruction,
} from "./policy";

export function applyMessageChanges(
  conversations: Conversation[],
  value: unknown,
) {
  const changes = changesSchema.parse(value).messages;
  const ids = new Set(
    conversations.flatMap((c) => c.messages.map((m) => m.id)),
  );
  const duplicates = changes.length - new Set(changes.map((m) => m.id)).size;
  const unknown = changes.filter((m) => !ids.has(m.id)).length;
  if (duplicates || unknown)
    throw new Error(
      `Changed messages must have unique editable IDs: ${duplicates} duplicate entries, ${unknown} IDs outside the editable messages. Copy IDs exactly; return each changed message once and omit context messages.`,
    );
  const byId = new Map(changes.map((m) => [m.id, m.content]));
  // Copy the original arrays and metadata. Omitted messages stay unchanged.
  return conversations.map((c) => ({
    ...c,
    messages: c.messages.map((m) => ({
      ...m,
      content: byId.get(m.id) ?? m.content,
    })),
  }));
}

/** These chats got no usable answer. Other chats are unaffected. */
export class UnusableAnswerError extends Error {}
/** The model declined to answer. Asking again would not change that. */
export class ModelDeclinedError extends UnusableAnswerError {}

export type RunJson = (request: {
  prompt: string;
  schema: object;
}) => Promise<{ response: string }>;

/** Wraps one JSON model call with the redaction rules, checks and retries. */
export function createRedactor(
  run: RunJson,
  hints: ReviewHints = new Map(),
  saveInvalid?: (feedback: string, response: string) => Promise<void>,
) {
  async function redactBatch(
    conversations: Conversation[],
    context: Conversation[] = [],
  ): Promise<{ redacted: Conversation[]; kept: Map<string, string> }> {
    const input = {
      context: modelInput(context),
      editable: modelInput(conversations, hints),
    };
    if (JSON.stringify(input).length > RESEARCH_CONVERSATION_CHAR_LIMIT)
      throw new Error("Message batch exceeds the context window");
    const guided = conversations.some((c) => hasHints(c, hints));
    const schema = guided ? hintedChanges : changesSchema;
    // Split only between conversations, preserving all message context.
    const split = async () => {
      const middle = Math.ceil(conversations.length / 2);
      const left = await redactBatch(conversations.slice(0, middle), context);
      const right = await redactBatch(conversations.slice(middle), context);
      return {
        redacted: [...left.redacted, ...right.redacted],
        kept: new Map([...left.kept, ...right.kept]),
      };
    };
    let feedback = "";
    for (let attempt = 0; attempt < 3; attempt++) {
      let result: Awaited<ReturnType<RunJson>>;
      try {
        result = await run({
          schema: guided ? responseSchemas.guided : responseSchemas.plain,
          prompt: `${MESSAGE_REDACTION_PROMPT}\n${guided ? reviewInstruction : ""}\n${feedback}\n${JSON.stringify(input)}`,
        });
      } catch (error) {
        if (error instanceof ModelDeclinedError && conversations.length > 1)
          return split();
        throw error;
      }
      const kept = new Map<string, string>();
      let redacted: Conversation[];
      try {
        const changes = schema.parse(JSON.parse(result.response));
        redacted = applyMessageChanges(conversations, changes);
        if (guided) {
          const ids = hintedChanges.parse(changes).keptIds;
          const pending = new Set(ids);
          const changed = new Map(
            changes.messages.map((m) => [m.id, m.content]),
          );
          for (const c of conversations)
            for (const m of c.messages) {
              const hint = hints.get(m.id);
              if (!hint) continue;
              if (changed.has(m.id) && changed.get(m.id) !== m.content)
                continue;
              if (changed.has(m.id) || !pending.delete(m.id))
                throw new Error(
                  "Changed messages must edit or explicitly keep each flagged message exactly once.",
                );
              kept.set(m.id, keepKey(m, hint));
            }
          if (pending.size || kept.size !== ids.length)
            throw new Error(
              "Changed messages must only keep unique, unchanged, flagged editable IDs.",
            );
        }
      } catch (cause) {
        feedback = `Previous response rejected: ${
          cause instanceof Error && cause.message.startsWith("Changed messages")
            ? cause.message
            : "Return valid JSON matching the required messages schema."
        }`;
        await saveInvalid?.(feedback, result.response);
        if (attempt === 2) {
          if (conversations.length > 1) {
            console.log(
              JSON.stringify({
                event: "split-invalid-batch",
                conversations: conversations.length,
              }),
            );
            return split();
          }
          throw new UnusableAnswerError(
            `Changed-message response failed validation after 3 attempts. ${feedback}`,
            { cause },
          );
        }
        continue;
      }
      return { redacted, kept };
    }
    throw new Error("Unreachable message retry state");
  }
  return { redactBatch };
}

// Each message has exactly one writable window. Earlier messages supply context
// only, so results concatenate directly without span deduplication or merging.
export function messageWindows(
  source: Conversation,
  limit = RESEARCH_CONVERSATION_CHAR_LIMIT,
  hints?: ReviewHints,
) {
  const windows: { editable: Conversation; context: Conversation[] }[] = [];
  let start = 0;
  while (start < source.messages.length) {
    const prior = source.messages.slice(Math.max(0, start - 32), start);
    while (
      JSON.stringify(modelInput([{ ...source, messages: prior }])).length >
      12000
    )
      prior.shift();
    while (
      prior.length &&
      JSON.stringify({
        context: modelInput([{ ...source, messages: prior }]),
        editable: modelInput(
          [{ ...source, messages: [source.messages[start]!] }],
          hints,
        ),
      }).length > limit
    )
      prior.shift();
    const context = prior.length ? [{ ...source, messages: prior }] : [];
    const editable = { ...source, messages: [] as Conversation["messages"] };
    let size = JSON.stringify({
      context: modelInput(context),
      editable: modelInput([editable]),
    }).length;
    let end = start;
    while (end < source.messages.length) {
      const message = source.messages[end]!;
      const extra =
        JSON.stringify({
          id: message.id,
          content: message.content,
          messageType: message.messageType,
          reviewHint: hints?.get(message.id),
        }).length + (end > start ? 1 : 0);
      if (size + extra > limit) break;
      editable.messages.push(message);
      size += extra;
      end++;
    }
    if (end === start)
      throw new Error("One message exceeds the window; no text truncated");
    windows.push({ editable, context });
    start = end;
  }
  return windows;
}
