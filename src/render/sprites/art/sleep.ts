/**
 * T-1200: a sleeper's `z` as a picture (23 § Graphical mode › Creatures), drawn by code:
 *
 * - `fx:sleep_z`: the three strokes of the `z` the creatures layer draws over a sleeper (a top bar,
 *   the diagonal down to the left, a bottom bar), 3 × 3 px, `idle` 1 frame, its anchor at its top
 *   left. The layer draws the `z` itself as lines; this frame is what it hands the renderer as the
 *   sleeper's silhouette, so where a picture in front hides the `z` it is drawn whole over it, and the
 *   sleeper's body is not drawn through the picture.
 */

import { defineSprite } from '../registry';

/** The key the creatures layer silhouettes a sleeper by. */
export const SLEEP_Z_KEY = 'fx:sleep_z';

/** The `z`'s pixels, as its three lines draw them: (0,0)–(2,0), (2,0)–(0,2), (0,2)–(2,2). */
export const SLEEP_Z_PIXELS: readonly (readonly [number, number])[] = [
  [0, 0],
  [1, 0],
  [2, 0],
  [1, 1],
  [0, 2],
  [1, 2],
  [2, 2],
];

defineSprite({
  key: SLEEP_Z_KEY,
  size: { w: 3, h: 3 },
  anchor: { x: 0, y: 0 },
  facings: 1,
  frames: { idle: 1 },
  tint: 'material',
  draw(r) {
    for (const [x, y] of SLEEP_Z_PIXELS) r.set(x, y, 0xffffff);
  },
});
