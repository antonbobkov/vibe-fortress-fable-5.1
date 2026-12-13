/**
 * A talker's speech puff (10 § Social, comfort, joy; 23 § Graphical mode › Creatures › Need poses),
 * drawn by code in the classic style:
 *
 * - `fx:talk`: a small pale puff with three dark dots in it and its tail down at the lower left,
 *   `idle` 1 frame, in its own colours. The creatures layer sets it over a talking dwarf's head, a
 *   little to the side, on the beat its hand is up.
 */

import { defineSprite } from '../registry';
import type { Rgb } from '../raster';

const PALE: Rgb = 0xf2efe4;
const INK: Rgb = 0x3a3440;

/** The puff's frame; its anchor is under its tail, which the layer sets a pixel over the head's top. */
export const TALK_W = 7;
export const TALK_H = 5;

/** The key the creatures layer draws. */
export const TALK_KEY = 'fx:talk';

defineSprite({
  key: TALK_KEY,
  size: { w: TALK_W, h: TALK_H },
  anchor: { x: 1, y: TALK_H },
  facings: 1,
  frames: { idle: 1 },
  tint: 'none',
  draw(r) {
    // Four rows, the corners cut; the tail a pixel under the lower left.
    for (let y = 0; y < 4; y += 1) {
      const inset = y === 0 || y === 3 ? 1 : 0;
      for (let x = inset; x < TALK_W - inset; x += 1) r.set(x, y, PALE);
    }
    r.set(1, 4, PALE);
    for (const x of [1, 3, 5]) r.set(x, 2, INK);
  },
});
