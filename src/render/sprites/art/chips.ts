/**
 * The chips and dust a work stroke knocks loose (23 § Graphical mode › Creatures), drawn by code
 * in the classic style:
 *
 * - `fx:chips`, `burst` 3 frames, in neutral greys tinted by the material struck (the rock of the
 *   face a miner works, the wood of the tree a woodcutter fells): a puff of dust and a spray of
 *   chips from the point the tool's head lands, flying back toward the worker and falling. Drawn
 *   for the worker facing right (facing 0); the atlas mirrors it for the facings to the left.
 *   Its anchor is the point struck.
 *
 * Each chip is a pixel of the material outlined dark, so it reads against the face it came from,
 * which is the same colour; the dust is drawn over them, faint.
 */

import { defineSprite } from '../registry';
import { grey, hash01, outline, type Point, type Raster } from '../raster';

/** The key the creatures layer draws on the stroke that lands. */
export const CHIPS_KEY = 'fx:chips';

/** The burst's frames: the stroke landing, the chips in the air, the chips falling and the dust settling. */
export const CHIPS_FRAMES = 3;

const W = 24;
const H = 20;
const AX = 14;
const AY = 12;

const CHIP: number = grey(255);
const DUST: number = grey(235);

/** How many chips fly. */
const CHIPS = 7;

function puff(r: Raster, c: Point, rx: number, ry: number, alpha: number): void {
  for (let dy = -Math.ceil(ry); dy <= Math.ceil(ry); dy += 1) {
    for (let dx = -Math.ceil(rx); dx <= Math.ceil(rx); dx += 1) {
      const d = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
      if (d > 1) continue;
      r.set(c.x + dx, c.y + dy, DUST, alpha * (1 - 0.5 * d));
    }
  }
}

function drawChips(r: Raster, at: Point, frame: number): void {
  // The chips: thrown back toward the worker (left) and up, then falling.
  const t = (frame + 1) / CHIPS_FRAMES;
  for (let k = 0; k < CHIPS; k += 1) {
    if (frame === 0 && k % 2 === 1) continue;
    const vx = -(1.5 + hash01(31, k, 1) * 6.5);
    const vy = -(3 + hash01(31, k, 2) * 5) + (hash01(31, k, 3) < 0.25 ? 3 : 0);
    const x = Math.round(at.x + 1 + vx * t);
    const y = Math.round(at.y + vy * t + 6 * t * t);
    r.set(x, y, CHIP);
    // A bigger chip now and then.
    if (k % 3 === 0 && frame < 2) r.set(x + 1, y, CHIP);
  }
  // The bite itself: a short cross at the point struck.
  if (frame === 0) for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) r.set(at.x + dx, at.y + dy, CHIP);
  outline(r, undefined, 0.9);
  // The dust: a small puff where the tool bit, rising and spreading, fading.
  const rise = [0, 2, 3][frame] as number;
  const spread = [1.6, 3, 4][frame] as number;
  puff(r, { x: at.x - frame, y: at.y - rise }, spread, spread * 0.7, [0.5, 0.35, 0.2][frame] as number);
}

defineSprite({
  key: CHIPS_KEY,
  size: { w: W, h: H },
  anchor: { x: AX, y: AY },
  facings: 1,
  frames: { burst: CHIPS_FRAMES },
  tint: 'material',
  draw(r, ctx) {
    drawChips(r, { x: AX, y: AY }, ctx.frame);
  },
});
