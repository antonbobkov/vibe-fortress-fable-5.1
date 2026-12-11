/**
 * T-1048: glyph mode draws a key in the key colour over every cell `keySpans` gives it, so the key
 * `]`, written `[]]`, is yellow over its three cells as `[[]` is (23 § Text cells; 24 § Concepts ›
 * Widget, Label).
 */

import { describe, expect, it } from 'vitest';
import { CellBuffer } from '@render/cellbuffer';
import { Palette } from '@render/palette';
import { Surface } from '@ui/surface';
import { label } from '@ui/widgets/label';
import { glyphs, registry, theme } from './ui-fixture';

const palette = new Palette(registry);

function surface(cols: number): Surface {
  const cells = new CellBuffer(cols, 1);
  cells.fill(0, theme.black, theme.black);
  return new Surface(cells, glyphs, theme, palette);
}

describe('T-1048 the ] key\'s caption in the key colour', () => {
  it('[]] later: its three first cells in text_key, the words in the text colour', () => {
    const s = surface(12);
    label(s, 0, 0, '[]] later');
    const fg = (col: number): number => s.cells.fg[col] as number;
    expect([0, 1, 2].map(fg)).toEqual([theme.key, theme.key, theme.key]);
    expect([3, 4].map(fg)).toEqual([theme.text, theme.text]);
  });

  it('a [ before a later key is text, and an ordinary key is coloured as before', () => {
    const s = surface(16);
    label(s, 0, 0, '[x [y] [a] b');
    const fg = (col: number): number => s.cells.fg[col] as number;
    expect([0, 1, 2].map(fg)).toEqual([theme.text, theme.text, theme.text]);
    expect([3, 4, 5, 7, 8, 9].map(fg)).toEqual([theme.key, theme.key, theme.key, theme.key, theme.key, theme.key]);
    expect([6, 10, 11].map(fg)).toEqual([theme.text, theme.text, theme.text]);
  });
});
