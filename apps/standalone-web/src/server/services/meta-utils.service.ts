/**
 * Meta Calculation Utilities
 *
 * Shared statistical and mathematical utilities for profile meta services
 */

/**
 * Get median value from array of numbers
 */
export function getMedian(arr: readonly number[]): number {
  return medianOrNull(arr) ?? 0;
}

/**
 * Median of an array of numbers, or null when the array is empty
 */
export function medianOrNull(values: readonly number[]): number | null {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const upper = sorted[mid];
  if (upper === undefined) return null;
  if (sorted.length % 2 !== 0) return upper;
  const lower = sorted[mid - 1] ?? upper;
  return (lower + upper) / 2;
}

/**
 * Each item paired with the item before it, in order: `[previous, current]`
 */
export function adjacentPairs<T extends object>(
  items: readonly T[],
): Array<[previous: T, current: T]> {
  const pairs: Array<[T, T]> = [];
  let previous: T | undefined;
  for (const current of items) {
    if (previous) pairs.push([previous, current]);
    previous = current;
  }
  return pairs;
}

/**
 * Safe ratio calculation - returns 0 when dividing by 0
 */
export function getRatio(x: number, dividedBy: number): number {
  if (dividedBy === 0) return 0;
  return x / dividedBy;
}
