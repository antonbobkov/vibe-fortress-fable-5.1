/**
 * T-1200: a sleeper's `z` as a picture (23 § Graphical mode › Creatures), drawn by code:
 *
 * - `fx:sleep_z`: the `z` the creatures layer draws over a sleeper, 5 × 5 px since T-1221 (a 3 px one
 *   read as a blue `I`): a top bar, the diagonal down to the left, a bottom bar; `idle` 1 frame, its
 *   anchor at its top left. The layer draws the `z` itself as lines; this frame is what it hands the
 *   renderer as the sleeper's silhouette, so where a picture in front hides the `z` it is drawn whole
 *   over it, and the sleeper's body is not drawn through the picture. A tile of sleepers shows the same
 *   `z` once, with their count beside it.
 */

import { defineSprite } from '../registry';

/** The key the creatures layer silhouettes a sleeper by. */
export const SLEEP_Z_KEY = 'fx:sleep_z';

/** The `z`'s rows, top first: `#` a pixel drawn. */
export const SLEEP_Z_ROWS: readonly string[] = ['#####', '...#.', '..#..', '.#...', '#####'];

/** The `z`'s size, px. */
export const SLEEP_Z_SIZE = SLEEP_Z_ROWS.length;

/** The `z`'s pixels. */
export const SLEEP_Z_PIXELS: readonly (readonly [number, number])[] = SLEEP_Z_ROWS.flatMap((row, y) => [...row].flatMap((c, x) => (c === '#' ? [[x, y] as const] : [])));

/** The `z`'s pixels as horizontal runs, `[x0, x1, y]`: what the layer draws as lines. */
export const SLEEP_Z_RUNS: readonly (readonly [number, number, number])[] = SLEEP_Z_ROWS.flatMap((row, y) => {
  const out: [number, number, number][] = [];
  for (let x = 0; x < row.length; x += 1) {
    if (row[x] !== '#') continue;
    let e = x;
    while (row[e + 1] === '#') e += 1;
    out.push([x, e, y]);
    x = e;
  }
  return out;
});

defineSprite({
  key: SLEEP_Z_KEY,
  size: { w: SLEEP_Z_SIZE, h: SLEEP_Z_SIZE },
  anchor: { x: 0, y: 0 },
  facings: 1,
  frames: { idle: 1 },
  tint: 'material',
  draw(r) {
    for (const [x, y] of SLEEP_Z_PIXELS) r.set(x, y, 0xffffff);
  },
});
