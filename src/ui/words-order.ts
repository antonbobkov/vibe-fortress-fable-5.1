/**
 * The order of a list the player reads by name (24 § Input model): A to Z by the words shown, any
 * case, so a row added by later content stands among the others and not at the end.
 */

/** One collator for every comparison: `localeCompare` with options makes a new one for each pair it is given. */
const COLLATOR = new Intl.Collator('en', { sensitivity: 'base' });

/** Compare two shown names A to Z, ignoring case and accents; equal names keep their order in a stable sort. */
export function byWords(a: string, b: string): number {
  return COLLATOR.compare(a, b);
}

/** A copy of `rows` sorted A to Z by the name each shows (stable: rows that read alike keep their order). */
export function sortByWords<T>(rows: readonly T[], name: (row: T) => string): T[] {
  return rows.map((row, k) => ({ row, k, name: name(row) })).sort((x, y) => byWords(x.name, y.name) || x.k - y.k).map((x) => x.row);
}
