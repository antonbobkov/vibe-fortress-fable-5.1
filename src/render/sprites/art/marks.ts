/**
 * T-944: the small marks the overlays draw on the graphical map's ground (23 § Graphical mode ›
 * Overlays): the numerals of the priority digits and the fluid levels.
 *
 * The keys, each one frame (`idle`), one facing:
 *
 * - `mark:digit/<0 … 9>`: a numeral three pixels wide and five tall in white, outlined one pixel
 *   dark, so it reads on any ground; tinted at draw time (`tint: 'material'`), so the layer gives it
 *   its colour. Anchored at its middle: the layer puts it on a tile's diamond centre.
 * - `mark:times`: a times sign the numerals' size, three pixels across, drawn the same way; the
 *   creatures layer puts it before the count over a crowd.
 */

import { defineSprite } from '../registry';
import { outline, type Raster } from '../raster';

/** A numeral's frame: three by five px and the outline round it. */
export const DIGIT_W = 5;
export const DIGIT_H = 7;

/** The numerals, three px wide and five tall, row by row (`#` drawn). */
const NUMERALS: readonly (readonly string[])[] = [
  ['###', '#.#', '#.#', '#.#', '###'],
  ['.#.', '##.', '.#.', '.#.', '###'],
  ['###', '..#', '###', '#..', '###'],
  ['###', '..#', '.##', '..#', '###'],
  ['#.#', '#.#', '###', '..#', '..#'],
  ['###', '#..', '###', '..#', '###'],
  ['###', '#..', '###', '#.#', '###'],
  ['###', '..#', '.#.', '.#.', '.#.'],
  ['###', '#.#', '###', '#.#', '###'],
  ['###', '#.#', '###', '..#', '###'],
];

/** The key of a numeral, 0 … 9 (a number outside is clamped). */
export function digitKey(n: number): string {
  return `mark:digit/${Math.max(0, Math.min(9, Math.floor(n)))}`;
}

/** The key of the times sign. */
export const TIMES_KEY = 'mark:times';

const TIMES: readonly string[] = ['...', '#.#', '.#.', '#.#', '...'];

function drawNumeral(r: Raster, rows: readonly string[]): void {
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) if (row[x] === '#') r.set(x + 1, y + 1, 0xffffff);
  });
  outline(r);
}

NUMERALS.forEach((rows, n) => {
  defineSprite({
    key: digitKey(n),
    size: { w: DIGIT_W, h: DIGIT_H },
    anchor: { x: Math.floor(DIGIT_W / 2), y: Math.floor(DIGIT_H / 2) },
    facings: 1,
    frames: { idle: 1 },
    tint: 'material',
    draw: (r) => drawNumeral(r, rows),
  });
});

defineSprite({
  key: TIMES_KEY,
  size: { w: DIGIT_W, h: DIGIT_H },
  anchor: { x: Math.floor(DIGIT_W / 2), y: Math.floor(DIGIT_H / 2) },
  facings: 1,
  frames: { idle: 1 },
  tint: 'material',
  draw: (r) => drawNumeral(r, TIMES),
});
