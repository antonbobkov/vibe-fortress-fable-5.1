/**
 * The art of a sulk (15 § Sulks; 23 § Graphical mode › Creatures, Projectiles and effects), drawn by
 * code in the classic style, with no random stream (every variation is `hash01`):
 *
 * - `fx:splinters`: a piece of furniture smashed in a tantrum, `burst` 5 frames: planks and chips
 *   thrown up and out of a puff of dust, falling back to the floor. Drawn in greys and tinted by the
 *   furniture's material (`tint: 'material'`), so a wooden chair throws wood and a stone table stone.
 * - `fx:wreck/<0 … 1>` ({@link wreckKey}): what is left of it on its floor, `stain` 1 frame: a low
 *   heap of broken planks and chips, outlined, in greys tinted by the same material.
 * - `fx:sulk`: the sulker's mark over its head, `idle` 2 frames: a small dark cloud with a pale
 *   scribble through it that wriggles, drawn in its own colours.
 */

import { defineSprite } from '../registry';
import { hash01, outline, type Raster, type Rgb } from '../raster';

/** How many heaps are drawn; a tile picks one by its hash. */
export const WRECK_VARIANTS = 2;

/** The heap of a tile with hash `h` (any whole number). */
export function wreckKey(h: number): string {
  return `fx:wreck/${((Math.floor(h) % WRECK_VARIANTS) + WRECK_VARIANTS) % WRECK_VARIANTS}`;
}

/** The frames of the splinters' burst. */
export const SPLINTER_FRAMES = 5;

/** A floor's flattening: a round thing lying on it is this much as tall as wide. */
const FLOOR = 0.5;

const PLANK: Rgb = 0xe8e8e8;
const PLANK_SIDE: Rgb = 0xa8a8a8;
const PLANK_DARK: Rgb = 0x707070;
const DUST: Rgb = 0xc8c8c8;
const CLOUD: Rgb = 0x343440;
const CLOUD_LIT: Rgb = 0x4c4c5c;
const SCRIBBLE: Rgb = 0xb8b8d0;

function put(r: Raster, x: number, y: number, c: Rgb, a = 1): void {
  r.set(Math.round(x), Math.round(y), c, a);
}

/** Every pixel of an ellipse. */
function blob(r: Raster, cx: number, cy: number, rx: number, ry: number, c: Rgb, a = 1): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y += 1) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x += 1) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) r.set(x, y, c, a);
    }
  }
}

/** A plank `len` px long from (x, y) along (dx, dy), lit along its top and shaded along its foot. */
function plank(r: Raster, x: number, y: number, dx: number, dy: number, len: number, a = 1): void {
  const n = Math.hypot(dx, dy) || 1;
  const ux = dx / n;
  const uy = dy / n;
  for (let s = 0; s < len; s += 0.5) {
    put(r, x + ux * s, y + uy * s, PLANK, a);
    put(r, x + ux * s, y + uy * s + 1, PLANK_SIDE, a);
  }
  put(r, x + ux * (len - 1), y + uy * (len - 1) + 1, PLANK_DARK, a);
}

// ---------- the burst ----------

const BURST_W = 44;
const BURST_H = 40;
const BURST_AX = 22;
const BURST_AY = 30;

/** The pieces thrown: their start, their throw (px a frame, up negative), their length and their spin. */
const PIECES = Array.from({ length: 9 }, (_, k) => ({
  vx: (hash01(31, k, 1) - 0.5) * 18,
  vy: -(5 + hash01(31, k, 2) * 7),
  len: 2 + Math.floor(hash01(31, k, 3) * 4),
  spin: hash01(31, k, 4) * Math.PI,
}));

defineSprite({
  key: 'fx:splinters',
  size: { w: BURST_W, h: BURST_H },
  anchor: { x: BURST_AX, y: BURST_AY },
  facings: 1,
  frames: { burst: SPLINTER_FRAMES },
  tint: 'material',
  draw(r, ctx) {
    const f = ctx.frame;
    const t = (f + 1) / SPLINTER_FRAMES;
    // The dust puff at the furniture's seat height, swelling and thinning.
    const cy = BURST_AY - 6;
    const dust = 0.7 - f * 0.14;
    blob(r, BURST_AX, cy, 5 + f * 3, (5 + f * 3) * 0.7, DUST, Math.max(0.1, dust * 0.5));
    if (f < 2) blob(r, BURST_AX, cy, 3 + f * 2, 2 + f, 0xffffff, 0.8 - f * 0.3);
    // The pieces fly out and fall back under a pull of 14 px a frame squared, and lie where they land.
    for (const p of PIECES) {
      const x = BURST_AX + p.vx * t;
      const y = Math.min(BURST_AY + 2, cy + p.vy * t * 2 + 14 * t * t);
      const an = p.spin + f * 0.9;
      plank(r, x, y, Math.cos(an), Math.sin(an) * 0.6, p.len);
    }
  },
});

// ---------- the heap ----------

/** A heap of broken pieces on the floor: a few planks across each other, chips about them, outlined. */
function drawWreck(r: Raster, ax: number, ay: number, v: number): void {
  const seed = 71 + v * 17;
  blob(r, ax, ay + 1, 8, 8 * FLOOR, PLANK_DARK, 0.5);
  for (let k = 0; k < 5; k += 1) {
    const an = hash01(seed, k, 1) * Math.PI;
    const len = 4 + Math.floor(hash01(seed, k, 2) * 4);
    const x = ax + (hash01(seed, k, 3) - 0.5) * 10 - Math.cos(an) * len * 0.5;
    const y = ay - 1 + (hash01(seed, k, 4) - 0.5) * 4 - k * 0.6;
    plank(r, x, y, Math.cos(an), Math.sin(an) * FLOOR, len);
  }
  outline(r);
  for (let k = 0; k < 6; k += 1) {
    const an = hash01(seed, k, 5) * 2 * Math.PI;
    const d = 8 + hash01(seed, k, 6) * 4;
    put(r, ax + Math.cos(an) * d, ay + Math.sin(an) * d * FLOOR, k % 2 === 0 ? PLANK : PLANK_SIDE, 0.9);
  }
}

for (let v = 0; v < WRECK_VARIANTS; v += 1) {
  defineSprite({
    key: `fx:wreck/${v}`,
    size: { w: 32, h: 22 },
    anchor: { x: 16, y: 12 },
    facings: 1,
    frames: { stain: 1 },
    tint: 'material',
    draw: (r) => drawWreck(r, 16, 12, v),
  });
}

// ---------- the sulker's cloud ----------

/** The cloud's size; its anchor is its bottom middle, which the creatures layer sets over the sulker's head. */
export const SULK_CLOUD_W = 13;
export const SULK_CLOUD_H = 9;

defineSprite({
  key: 'fx:sulk',
  size: { w: SULK_CLOUD_W, h: SULK_CLOUD_H },
  anchor: { x: 6, y: SULK_CLOUD_H },
  facings: 1,
  frames: { idle: 2 },
  tint: 'none',
  draw(r, ctx) {
    blob(r, 4, 5, 3.5, 2.8, CLOUD);
    blob(r, 8.5, 4.5, 3.5, 3.2, CLOUD);
    blob(r, 6.5, 6, 5, 2.4, CLOUD);
    put(r, 4, 3, CLOUD_LIT);
    put(r, 8, 2, CLOUD_LIT);
    // The scribble: a zigzag across the cloud, its turns one pixel apart on the other frame.
    const lift = ctx.frame % 2;
    const pts: readonly (readonly [number, number])[] = [[2, 5], [4, 3 + lift], [5, 6], [7, 3], [8, 6 - lift], [10, 4]];
    for (let k = 0; k + 1 < pts.length; k += 1) {
      const [x0, y0] = pts[k] as readonly [number, number];
      const [x1, y1] = pts[k + 1] as readonly [number, number];
      r.line(x0, y0, x1, y1, SCRIBBLE);
    }
  },
});
