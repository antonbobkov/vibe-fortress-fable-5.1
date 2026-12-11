/**
 * The Thane's crown (10 § Titles; 23 § Graphical mode › Creatures), drawn by code in the classic
 * style:
 *
 * - `fx:crown`: a small gold crown, `idle` 1 frame: a band with three points, lit along its top,
 *   a red stone in the middle of the band, outlined dark so it reads on any hair or helm. Drawn in
 *   its own colours. The creatures layer sets it on the Thane's head, the outline under its band on
 *   the head's top row, so a hall of dwarves alike shows which one is the Thane.
 */

import { defineSprite } from '../registry';
import { outline, type Rgb } from '../raster';

const GOLD: Rgb = 0xe0b030;
const GOLD_LIT: Rgb = 0xfff0a0;
const GOLD_DARK: Rgb = 0xa07018;
const STONE: Rgb = 0xd02828;

/**
 * The crown's frame: five by four px of gold and its outline. Its anchor is its bottom middle, the
 * outline under the band, which the layer lays on the head's top row.
 */
export const CROWN_W = 7;
export const CROWN_H = 6;
/** How many of its rows stand over the head's top row. */
export const CROWN_RISE = CROWN_H - 1;

/** The key the creatures layer draws. */
export const CROWN_KEY = 'fx:crown';

/** Rows of the gold, top to bottom (`#` gold, `+` lit, `-` dark, `o` the stone). */
const ROWS: readonly string[] = ['+.+.+', '#+#+#', '#-o-#', '-----'];

defineSprite({
  key: CROWN_KEY,
  size: { w: CROWN_W, h: CROWN_H },
  anchor: { x: Math.floor(CROWN_W / 2), y: CROWN_H - 1 },
  facings: 1,
  frames: { idle: 1 },
  tint: 'none',
  draw(r) {
    const colors: Readonly<Record<string, Rgb>> = { '#': GOLD, '+': GOLD_LIT, '-': GOLD_DARK, o: STONE };
    ROWS.forEach((row, y) => {
      for (let x = 0; x < row.length; x += 1) {
        const c = colors[row[x] as string];
        if (c !== undefined) r.set(x + 1, y + 1, c);
      }
    });
    outline(r);
  },
});
