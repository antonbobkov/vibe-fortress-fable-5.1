/**
 * T-1462 (play-test 30): Help › Keys drew the Orders row "the selected order's count −1 (Shift: −10)"
 * as "?1 (Shift: ?10)": U+2212 has no glyph in the glyph set and no alias, so the surface drew the
 * unknown glyph `?`. The row is written with the ASCII hyphen-minus now, and every character of the
 * keymap's rows and of the strings tables has a glyph (its own or an alias's), so the next one fails here.
 */
import { describe, expect, it } from 'vitest';
import type { KeymapRow } from '@ui/keymap';
import { UI_STRINGS } from '@ui/strings';
import { GlyphMap } from '@ui/surface';
import { helpKeyRows } from '@ui/panels/help';
import { keymap, registry, strings } from './ui-fixture';

const glyphs = GlyphMap.of(registry);

/** The characters of `text` the surface would draw as the unknown glyph, with where each was found. */
function unknownIn(texts: Iterable<readonly [string, string]>): string[] {
  const out: string[] = [];
  for (const [where, text] of texts) {
    for (const ch of text) {
      if (ch !== '?' && glyphs.index(ch) === glyphs.unknown) out.push(`${where}: U+${(ch.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')} in "${text}"`);
    }
  }
  return out;
}

describe('T-1462 every player-facing character has a glyph', () => {
  it('the Orders panel\'s count rows read "-1 (Shift: -10)" in Help', () => {
    const rows = helpKeyRows(keymap, strings).map((row) => JSON.stringify(row));
    const down = rows.filter((row) => row.includes("the selected order's count -1"));
    expect(down.length).toBeGreaterThan(0);
    for (const row of down) expect(row).toContain('-1 (Shift: -10)');
    expect(rows.join('\n')).not.toContain('\u2212');
  });

  it('the keymap\'s rows: their keys and their actions', () => {
    const rows = registry.derived<readonly KeymapRow[]>('keymap');
    expect(unknownIn(rows.flatMap((row) => [[`keymap ${row.context} ${row.key}`, row.key], [`keymap ${row.context} ${row.key}`, row.action]] as const))).toEqual([]);
  });

  it('the strings tables: the UI defaults and strings.json', () => {
    const content = registry.derived<Readonly<Record<string, string>>>('strings');
    expect(unknownIn([...Object.entries(UI_STRINGS), ...Object.entries(content)])).toEqual([]);
  });
});
