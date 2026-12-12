/**
 * Narrowing helpers for values that arrive as plain strings or unknowns
 * (form controls, URL params, headers, caught errors). Prefer these over
 * `as` so a bad value is handled instead of silently mistyped.
 */

/** True when `value` is one of `values`. */
export function isOneOf<const T extends string | number>(
  values: readonly T[],
  value: unknown,
): value is T {
  return values.some((candidate) => candidate === value);
}

/** `value` when it is one of `values`, otherwise `fallback`. */
export function oneOf<const T extends string | number, F = T>(
  values: readonly T[],
  value: unknown,
  fallback: F,
): T | F {
  return isOneOf(values, value) ? value : fallback;
}

/** True for a plain JSON-like object (not null, not an array). */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** True for a Node.js system error such as ENOENT. */
export function isErrnoException(
  error: unknown,
): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}

/** The error itself when it is an `Error`, otherwise one wrapping it. */
export function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

/**
 * Keys of a record whose key set is closed (a literal union), such as
 * `Record<TopicKey, boolean>`. `Object.keys` returns `string[]` because an
 * object may carry extra keys at runtime; for records built from our own
 * key lists that cannot happen.
 */
export function keysOf<K extends string>(record: Readonly<Record<K, unknown>>) {
  // Sole cast: the record type is closed, so its runtime keys are exactly K.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return Object.keys(record) as K[];
}

/** Entries of a closed record, keyed by its literal key union. */
export function entriesOf<K extends string, V>(
  record: Readonly<Record<K, V>>,
): [K, V][] {
  return keysOf(record).map((key) => [key, record[key]]);
}

/** A record with one entry per key, built by `value`. */
export function recordFromKeys<const K extends string, V>(
  keys: readonly K[],
  value: (key: K) => V,
): Record<K, V> {
  // Sole cast: every key in `keys` is assigned below before the record is used.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const record = {} as Record<K, V>;
  for (const key of keys) record[key] = value(key);
  return record;
}
