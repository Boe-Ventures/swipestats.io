/**
 * Hinge exports list fields (workplaces, schools, ethnicities, ...) as
 * JSON-encoded strings, e.g. "[\"Asian\",\"Indian\"]". Parse one into its
 * string entries; null when the value is missing, malformed, or not an array.
 */
export function parseHingeStringArray(
  value: string | null | undefined,
): string[] | null {
  if (!value) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;
  return parsed.filter((entry): entry is string => typeof entry === "string");
}
