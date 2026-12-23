/**
 * The category the player is told an item is of (24 § Inspection, `ui-screens/panels.md` § Stocks):
 * 13's tree, with two of its nodes lifted out to rows of their own at the top level. Stockpile
 * filters, trade preferences and recipes keep 13's paths. A bog body is shown with the skulls: both are
 * remains to bury, and it never rots.
 */

/** 13's soil node: soil loads, so the stone row counts only what a mason can cut. */
const SOIL_NODE = 'stone/soil';
/** 13's bones: they and the other hard parts of a body are no textile. */
const BONE_NODE = 'textile/bone';

/** 13's nodes and the rows they are shown under. */
const LIFTED: readonly (readonly [node: string, shown: string])[] = [
  [SOIL_NODE, 'soil'],
  [BONE_NODE, 'bone'],
  ['textile/shell', 'bone/shell'],
  ['textile/skull', 'bone/skull'],
  ['textile/horn', 'bone/horn'],
  ['textile/tusk', 'bone/tusk'],
  // Named as its one item type is, so the row is that type's (`panels.md` § Stocks).
  ['refuse/bog_body', 'bone/bog body'],
];

function moved(path: string, from: string, to: string): string | null {
  return path === from || path.startsWith(`${from}/`) ? `${to}${path.slice(from.length)}` : null;
}

/** The row a category path of 13 is shown under. */
export function stocksCategory(category: string): string {
  for (const [node, shown] of LIFTED) {
    const to = moved(category, node, shown);
    if (to !== null) return to;
  }
  return category;
}

/** The top-level row a category path of 13 is shown under. */
export function stocksTopCategory(category: string): string {
  return stocksCategory(category).split('/')[0] ?? '';
}

/** 13's path of a shown row, whose picture it has: {@link stocksCategory} undone. */
export function treeCategory(row: string): string {
  // The longest first: `bone/skull` is 13's `textile/skull`, not a node under its bones.
  for (const [node, shown] of [...LIFTED].sort((a, b) => b[1].length - a[1].length)) {
    const from = moved(row, shown, node);
    if (from !== null) return from;
  }
  return row;
}
