/**
 * T-1182: a creature's ground shadow (23 § Graphical mode › Creatures), drawn by code:
 *
 * - `fx:shadow`: two dark diamonds one inside the other under a creature's feet, each black at
 *   `ISO_CREATURE_SHADOW_ALPHA`, the inner one over the outer, so the shadow is darkest at its
 *   middle and soft at its edge. `idle` is a creature's (16 × 8 px and 11 × 5), `small` a small
 *   creature's (12 × 6 and 8 × 4). Its anchor is the diamonds' middle, a creature's feet, so the
 *   creatures layer draws it at the creature's own anchor. In its own colours (black).
 *
 * The frame holds the shadow at the strength of its middle: the inner diamond opaque, the outer
 * ring at its share of that (`ISO_CREATURE_SHADOW_ALPHA / SHADOW_OP_ALPHA`), and the creatures layer
 * draws it at `SHADOW_OP_ALPHA`. Drawn at less than whole, it is not one of the creature's layers a
 * canvas backend draws as one picture: a half-clear pixel there under a half-clear pixel of the
 * body would round otherwise than drawn layer by layer (T-1160).
 */

import { ISO_CREATURE_SHADOW_ALPHA } from '../../constants';
import type { Raster } from '../raster';
import { defineSprite } from '../registry';

/** The key the creatures layer draws. */
export const SHADOW_KEY = 'fx:shadow';

/** The alpha the shadow is drawn at: the two diamonds' together, its middle's. */
export const SHADOW_OP_ALPHA = 1 - (1 - ISO_CREATURE_SHADOW_ALPHA) ** 2;

/** The frame: the largest diamond, 16 × 8 px, its middle at the anchor. */
const W = 16;
const H = 8;

/** The diamonds by animation, outer first: width and height, px. */
export const SHADOW_DIAMONDS: Readonly<Record<string, readonly (readonly [number, number])[]>> = {
  idle: [
    [16, 8],
    [11, 5],
  ],
  small: [
    [12, 6],
    [8, 4],
  ],
};

/** Whether pixel `(px, py)` lies in a diamond `w × h` centred on `(cx, cy)`: the diamond op's own test (`draw-list.ts` `inDiamond`). */
function inside(px: number, py: number, cx: number, cy: number, w: number, h: number): boolean {
  const dx = Math.abs(px + 0.5 - cx) / (w / 2);
  const dy = (py + 0.5 - cy) / (h / 2);
  return dx + Math.abs(dy) < 1 || (dx + Math.abs(dy) === 1 && dy < 0);
}

function diamonds(r: Raster, anim: string): void {
  const all = SHADOW_DIAMONDS[anim] ?? [];
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      // The diamonds over the pixel, each at ISO_CREATURE_SHADOW_ALPHA, as a share of the two together.
      const n = all.filter(([w, h]) => inside(x, y, W / 2, H / 2, w, h)).length;
      if (n > 0) r.set(x, y, 0x000000, (1 - (1 - ISO_CREATURE_SHADOW_ALPHA) ** n) / SHADOW_OP_ALPHA);
    }
  }
}

defineSprite({
  key: SHADOW_KEY,
  size: { w: W, h: H },
  anchor: { x: W / 2, y: H / 2 },
  facings: 1,
  frames: { idle: 1, small: 1 },
  tint: 'none',
  draw(r, ctx) {
    diamonds(r, ctx.anim);
  },
});
