/** The text that a redaction took out, or null when it also changed other text. */
export function removedText(source: string, redacted: string) {
  const parts = redacted.split(/\[[A-Z_]{3,}\]/);
  if (parts.length === 1) return source === redacted ? [] : null;
  const last = parts.pop()!;
  const end = source.length - last.length;
  if (!source.startsWith(parts[0]!) || !source.endsWith(last)) return null;
  const removed: string[] = [];
  let position = parts[0]!.length;
  for (const part of parts.slice(1)) {
    const next = source.indexOf(part, position + 1);
    if (next < 0) return null;
    removed.push(source.slice(position, next));
    position = next + part.length;
  }
  if (position > end) return null;
  return [...removed, source.slice(position, end)];
}

/** Compares a new redaction of one message with an accepted one. */
export function compareRedaction(
  source: string,
  accepted: string,
  candidate: string,
) {
  const words = (removedText(source, accepted) ?? [])
    .flatMap((text) => text.split(/\s+/))
    .filter((word) => word.length > 2);
  return {
    acceptedRemoved: accepted !== source,
    missed:
      accepted !== source &&
      (candidate === source || words.some((word) => candidate.includes(word))),
    extra: accepted === source && candidate !== source,
    rewritten: removedText(source, candidate) === null,
  };
}
