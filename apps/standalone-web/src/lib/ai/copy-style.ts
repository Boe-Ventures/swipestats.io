const emDash = String.fromCodePoint(0x2014);

export const GENERATED_COPY_STYLE =
  "Do not use em dashes (Unicode U+2014). Use commas, periods, colons, or parentheses instead.";

function normalizeCopyText(text: string): string {
  return text.replaceAll(emDash, " - ").replace(/ +-[ ]+/g, " - ");
}

function normalizeJsonCopy(value: unknown): unknown {
  if (typeof value === "string") return normalizeCopyText(value);
  if (Array.isArray(value)) return value.map(normalizeJsonCopy);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        key === "contentId" ? item : normalizeJsonCopy(item),
      ]),
    );
  }
  return value;
}

/**
 * Normalize generated JSON copy, preserving content references and keys.
 * Only string leaves change, so a JSON value keeps its shape and type.
 */
export function normalizeGeneratedCopy<T>(value: T): T {
  // Sole cast: TypeScript cannot express "same JSON shape, strings rewritten".
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return normalizeJsonCopy(value) as T;
}
