/**
 * The two pictures of a tale's places (27 § The tale, *The place*) that nothing else in the game has: a beast's bed of
 * dry grass, and a torch stuck in the ground. In their own colours.
 */

import { defineSprite, type SpriteDrawContext } from '../registry';
import { hash01, outline, type Raster, type Rgb, shade } from '../raster';

const STRAW: readonly Rgb[] = [0x5e5028, 0x766433, 0x8e7a42, 0xa89352];
const HOLLOW: Rgb = 0x33281a;

/** A bed trodden into dry grass: a ring of stalks round a dark hollow, stalks lying out of it every way. */
defineSprite({
  key: 'place:nest', size: { w: 48, h: 34 }, anchor: { x: 24, y: 17 }, facings: 1, frames: { idle: 3 }, tint: 'none',
  draw(r: Raster, ctx: SpriteDrawContext) {
    const seed = ctx.frame;
    for (let y = 0; y < 34; y += 1) {
      for (let x = 0; x < 48; x += 1) {
        const d = Math.hypot((x - 24) / 18, (y - 17) / 12) + (hash01(x >> 2, y >> 1, seed) - 0.5) * 0.22;
        if (d > 1) continue;
        if (d < 0.5) r.set(x, y, shade(HOLLOW, 0.8 + 0.5 * hash01(x, y, seed)));
        else r.set(x, y, STRAW[Math.min(3, Math.floor(hash01(x >> 1, y, seed + 5) * 3 + (y < 17 ? 0.7 : 0)))] as Rgb);
      }
    }
    for (let k = 0; k < 34; k += 1) {
      const a = hash01(k, 1, seed) * Math.PI * 2;
      const out = 0.72 + 0.34 * hash01(k, 2, seed);
      const [x, y] = [Math.round(24 + Math.cos(a) * 18 * out), Math.round(17 + Math.sin(a) * 12 * out)];
      const turn = a + 1.2 + hash01(k, 3, seed);
      r.line(x, y, x + Math.round(Math.cos(turn) * 6), y + Math.round(Math.sin(turn) * 3), STRAW[k % 4] as Rgb);
    }
  },
});

const FLAME: readonly Rgb[] = [0xfff2a8, 0xffc23c, 0xf07818, 0xb83410];

/** A torch in the ground: a stake, and a flame as high as a dwarf's head. */
defineSprite({
  key: 'place:torch', size: { w: 16, h: 38 }, anchor: { x: 8, y: 34 }, facings: 1, frames: { idle: 4 }, tint: 'none',
  draw(r: Raster, ctx: SpriteDrawContext) {
    for (let y = 15; y < 35; y += 1) {
      r.set(7, y, 0x7a5230);
      r.set(8, y, 0x4e321a);
    }
    for (let y = 13; y < 17; y += 1) for (let x = 6; x < 10; x += 1) r.set(x, y, y === 13 ? 0x6a3c1c : 0x3a2616);
    outline(r);
    const f = ctx.frame;
    const lean = [0, 1, 0, -1][f] as number;
    const tall = [11, 9, 12, 10][f] as number;
    for (let k = 0; k < tall; k += 1) {
      const y = 14 - k;
      const part = k / tall;
      const half = 3.4 * Math.sin(Math.PI * Math.min(1, 0.25 + part * 0.8));
      const mid = 7.5 + lean * part * 2.4;
      for (let x = 2; x < 14; x += 1) {
        const off = Math.abs(x - mid);
        if (off > half) continue;
        const heat = off / Math.max(0.6, half) * 1.6 + part * 1.7;
        r.set(x, y, FLAME[Math.min(3, Math.floor(heat))] as Rgb);
      }
    }
  },
});
