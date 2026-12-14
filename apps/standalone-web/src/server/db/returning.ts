/**
 * The single row an `insert(...).returning()` produced. Postgres returns one
 * row per inserted value, so an empty result means the write did not happen.
 */
export function insertedRow<T>(rows: readonly T[]): T {
  const [row] = rows;
  if (row === undefined) throw new Error("Insert returned no row");
  return row;
}
