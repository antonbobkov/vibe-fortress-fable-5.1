// The guard on content glyphs: `03-content/glyphs-and-colors.md` § Glyph set.
//
// The map's compositor resolves a glyph through the atlas only (CP437 at 0-255, then the content
// extras of `glyphs.json`), with no aliases, and draws `?` for a glyph outside it. So every glyph a
// row names for the map (an item, a building, a building's pattern, a creature, a plant, a far place) must be in
// the set. `content:check` and test/unit/content-glyph-set.test.ts both run this check.

import { CP437 } from '../../src/render/cp437.ts';

/** The tables whose rows carry a map glyph in their `glyph` field. */
const GLYPH_TABLES = ['items', 'buildings', 'creatures', 'plants', 'placeKinds'];

/**
 * Every glyph of the map tables that is not in the glyph set, as a message naming the row.
 * @param {Record<string, unknown>} data every table, after `applyGenerated`
 * @returns {string[]}
 */
export function glyphSetIssues(data) {
  const extras = Array.isArray(data['glyphs']) ? data['glyphs'].map((g) => String(g.char)) : [];
  const set = new Set([...CP437, ...extras]);
  const issues = [];
  const check = (where, text) => {
    for (const ch of Array.from(text)) {
      if (!set.has(ch)) {
        const code = `U+${(ch.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`;
        issues.push(`${where}: "${ch}" (${code}) is not in the glyph set (CP437 or an extra of glyphs-and-colors.md § Glyph set); the map would draw "?"`);
      }
    }
  };
  for (const table of GLYPH_TABLES) {
    for (const row of Array.isArray(data[table]) ? data[table] : []) {
      if (typeof row?.glyph === 'string') check(`${table}[${row.id}].glyph`, row.glyph);
    }
  }
  for (const row of Array.isArray(data['patterns']) ? data['patterns'] : []) {
    for (const line of Array.isArray(row?.rows) ? row.rows : []) check(`patterns[${row.id}].rows`, String(line));
  }
  return issues;
}
