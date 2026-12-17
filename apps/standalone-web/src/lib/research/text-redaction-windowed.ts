import {
  applyTextReplacements,
  modelInput,
  RESEARCH_CONVERSATION_CHAR_LIMIT,
  type Conversation,
  type Replacement,
} from "./text-redaction";

// Whole messages overlap so contact questions and answers near a boundary are
// reviewed together. Nothing is truncated or persisted window by window.
export function planRedactionWindows(
  source: Conversation,
  limit = RESEARCH_CONVERSATION_CHAR_LIMIT,
  overlapCharacters = 12_000,
) {
  if (new Set(source.messages.map((m) => m.id)).size !== source.messages.length)
    throw new Error("Windowed input contains duplicate message IDs");
  const overhead = JSON.stringify(
    modelInput([{ ...source, messages: [] }]),
  ).length;
  const sizes = source.messages.map(
    (m) =>
      JSON.stringify({
        id: m.id,
        content: m.content,
        messageType: m.messageType,
      }).length,
  );
  if (sizes.some((size) => size + overhead > limit))
    throw new Error(
      "One message exceeds the redaction window; no text was truncated or saved",
    );
  const windows: Conversation[] = [];
  let start = 0;
  while (start < source.messages.length) {
    let end = start;
    let size = overhead;
    while (
      end < sizes.length &&
      size + sizes[end]! + (end > start ? 1 : 0) <= limit
    ) {
      size += sizes[end]! + (end > start ? 1 : 0);
      end++;
    }
    if (end === start) throw new Error("Redaction window cannot make progress");
    windows.push({ ...source, messages: source.messages.slice(start, end) });
    if (end === source.messages.length) break;
    let next = end;
    let overlap = 0;
    while (
      next > start + 1 &&
      end - next < 32 &&
      overlap + sizes[next - 1]! + 1 <= overlapCharacters
    ) {
      overlap += sizes[--next]! + 1;
    }
    start = next;
  }
  return windows;
}

export async function redactWindowedConversation(
  source: Conversation,
  redact: (window: Conversation) => Promise<Replacement[]>,
  options: {
    limit?: number;
    overlapCharacters?: number;
    onWindow?: (completed: number, total: number) => void;
  } = {},
) {
  const windows = planRedactionWindows(
    source,
    options.limit,
    options.overlapCharacters,
  );
  const edits: Replacement[] = [];
  for (const [index, window] of windows.entries()) {
    const spans = await redact(window);
    // Revalidate cached spans before they can contribute to the final result.
    applyTextReplacements(window, spans);
    edits.push(...spans);
    options.onWindow?.(index + 1, windows.length);
  }
  const merged: Replacement[] = [];
  for (const message of source.messages) {
    const spans = edits
      .filter((edit) => edit.messageId === message.id)
      .sort((a, b) => a.start - b.start || b.end - a.end);
    const combined: Replacement[] = [];
    for (const span of spans) {
      if (message.content.slice(span.start, span.end) !== span.original)
        throw new Error("Window quote no longer matches its source");
      const previous = combined.at(-1);
      if (previous && span.start < previous.end) {
        previous.end = Math.max(previous.end, span.end);
        previous.original = message.content.slice(previous.start, previous.end);
        if (previous.category !== span.category) previous.category = "REDACTED";
      } else combined.push({ ...span });
    }
    merged.push(...combined);
  }
  return {
    sanitized: applyTextReplacements(source, merged),
    windowCount: windows.length,
  };
}
