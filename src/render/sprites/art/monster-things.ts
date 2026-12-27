/**
 * What the monsters leave on the map (23 § Graphical mode › Creatures, The sprite atlas): the
 * beavers' dam, the dawn troll's boulders and his statue, a magpie's nest; and a great beast's marks:
 * the eyes of a hidden one, the triangle under one on a level above. In colour, but for the boulders
 * and the statue, which are greys tinted by their stone. The dam, the boulders and the statue are
 * the pictures of building rows still to come; the nest is a tree's.
 */

import { defineSprite, setPaint, type SpriteDrawContext, SPRITES } from '../registry';
import { drawBox, hash01, litBox, outline, type Raster, type Rgb, shade } from '../raster';
import { toGreys } from './greys';
import './creatures-monsters';

const BARK: Rgb = 0x7a5230;
const PALE: Rgb = 0xc8a070;
const MUD: Rgb = 0x5a4430;

/** A dam's tile: two felled trunks across the brook, gnawed at the ends, sticks and mud between and over them. Facing 0 lies along v. */
defineSprite({
  key: 'building:beaver_dam', size: { w: 44, h: 40 }, anchor: { x: 22, y: 24 }, facings: 2, frames: { idle: 1 }, tint: 'none',
  draw(r: Raster, ctx: SpriteDrawContext) {
    const box = (a: number, b: number, z: number, da: number, db: number, dz: number, c: Rgb): void =>
      litBox(r, ctx.origin, ctx.object, ctx.facing === 0 ? { u: a, v: b, z, du: da, dv: db, dz } : { u: b, v: a, z, du: db, dv: da, dz }, c);
    box(0.12, 0, 0, 0.76, 1, 0.16, MUD);
    box(0.2, -0.04, 0.12, 0.2, 1.08, 0.24, BARK);
    box(0.56, -0.04, 0.12, 0.2, 1.08, 0.24, shade(BARK, 0.9));
    box(0.38, 0, 0.32, 0.2, 1, 0.22, shade(BARK, 1.12));
    // The gnawed ends, pale.
    const end = (a: number, z: number): void => drawBox(r, ctx.origin, ctx.object, ctx.facing === 0 ? { u: a, v: 1.02, z, du: 0.2, dv: 0.03, dz: 0.22 } : { u: 1.02, v: a, z, du: 0.03, dv: 0.2, dz: 0.22 }, () => PALE);
    end(0.2, 0.12); end(0.56, 0.12); end(0.38, 0.32);
    // Sticks, every way.
    for (let k = 0; k < 13; k += 1) {
      const x = 7 + Math.floor(hash01(k, 3) * 28);
      const y = 13 + Math.floor(Math.abs(x - 21) * 0.1) + Math.floor(hash01(k, 5) * 9);
      const dx = Math.round((hash01(k, 7) - 0.5) * 12);
      if (r.get(x, y).a > 0) r.line(x, y, x + dx, y - 3 - Math.floor(hash01(k, 9) * 4), k % 3 === 0 ? PALE : shade(BARK, 0.7 + 0.6 * hash01(k, 11)));
    }
    outline(r);
  },
});

/** A round grey stone lit from the upper left, `rx` by `ry` px. */
function rock(r: Raster, cx: number, cy: number, rx: number, ry: number, seed: number): void {
  for (let y = -ry - 1; y <= ry + 1; y += 1) for (let x = -rx - 1; x <= rx + 1; x += 1) {
    const d = (x / rx) ** 2 + (y / ry) ** 2 + (hash01(x >> 2, y >> 2, seed) - 0.5) * 0.16;
    if (d > 1) { if (d < 1.24 && (x / rx) ** 2 + (y / ry) ** 2 <= 1.16) r.set(cx + x, cy + y, 0x100c0a); continue; }
    const l = 0.72 - (x / rx) * 0.22 - (y / ry) * 0.34 + (hash01(x, y, seed) < 0.06 ? -0.16 : 0);
    const g = Math.round(Math.max(0.24, Math.min(1, Math.floor(l * 6) / 6 + 0.08)) * 255);
    r.set(cx + x, cy + y, (g << 16) | (g << 8) | g);
  }
}

/** The dawn troll's boulders: `idle` a stack of five as high as a wall, `one` a single stone. */
defineSprite({
  key: 'building:troll_boulders', size: { w: 48, h: 58 }, anchor: { x: 24, y: 42 }, facings: 1, frames: { idle: 1, one: 1 }, tint: 'material',
  draw(r: Raster, ctx: SpriteDrawContext) {
    if (ctx.anim === 'one') { rock(r, 24, 34, 12, 10, 4); outline(r); return; }
    rock(r, 13, 38, 9, 8, 2);
    rock(r, 35, 38, 9, 8, 3);
    rock(r, 24, 30, 10, 8, 1);
    rock(r, 24, 43, 11, 9, 4);
    rock(r, 23, 19, 9, 8, 5);
    outline(r);
  },
});

/** A magpie's nest, a bowl of twigs with something bright in it; `idle` empty, `full` with loot. Placed on its tree's crown. */
defineSprite({
  key: 'mark:nest', size: { w: 22, h: 16 }, anchor: { x: 11, y: 10 }, facings: 1, frames: { idle: 1, full: 1 }, tint: 'none',
  draw(r: Raster, ctx: SpriteDrawContext) {
    for (let y = 0; y < 7; y += 1) { const w = 8 - Math.round((y / 7) ** 2 * 5); for (let x = -w; x <= w; x += 1) r.set(11 + x, 6 + y, shade(0x8a6238, 0.6 + 0.7 * hash01(x + 9, y, 2) - y * 0.03)); }
    for (let x = -6; x <= 6; x += 1) r.set(11 + x, 6, 0x2e2016);
    for (const [x, y] of [[1, 5], [2, 9], [20, 5], [19, 10], [4, 4], [17, 4]] as const) r.set(x, y, 0x6a4a2a);
    if (ctx.anim === 'full') {
      for (let x = -4; x <= 4; x += 1) r.set(11 + x, 5, x % 3 === 0 ? 0xffd24a : 0xe0a020);
      r.set(9, 4, 0xffd24a); r.set(10, 4, 0xfff4c0); r.set(13, 4, 0x8ae0ff); r.set(14, 4, 0x50a8e0); r.set(12, 4, 0xe0a020);
      outline(r);
      const before = setPaint(ctx, 'glow');
      r.set(10, 4, 0xffffff); r.set(13, 4, 0xd8f8ff);
      setPaint(ctx, before);
    } else outline(r);
  },
});

/** Where a miner noticed ore (03 § Discovery, ore signs): a chalk ring on the ground, and in it a stain in the ore's colour with threads running out. */
defineSprite({
  key: 'mark:ore_sign', size: { w: 32, h: 24 }, anchor: { x: 16, y: 12 }, facings: 1, frames: { idle: 1 }, tint: 'material',
  draw(r: Raster, ctx: SpriteDrawContext) {
    for (let y = -5; y <= 5; y += 1) for (let x = -8; x <= 8; x += 1) {
      const d = Math.hypot(x / 7, y / 4.6);
      if (d <= 0.55 + 0.35 * hash01(x + 9, y + 9, 5)) r.set(16 + x, 12 + y, shade(0xe8e8e8, 0.72 + 0.4 * hash01(x + 20, y + 20, 3)));
    }
    for (const [x, y] of [[7, 8], [6, 7], [24, 9], [25, 8], [26, 8], [9, 17], [8, 18], [22, 16], [23, 17], [24, 17]] as const) r.set(x, y, 0xe0e0e0);
    const before = setPaint(ctx, 'accent');
    // Every third pixel is left out, as chalk on rough stone does.
    for (let k = 0; k < 60; k += 1) {
      if (k % 3 === 2) continue;
      const a = (k / 60) * Math.PI * 2;
      r.set(16 + Math.round(Math.cos(a) * 12), 12 + Math.round(Math.sin(a) * 8), 0xf0ead8);
    }
    setPaint(ctx, before);
  },
});

/** Two eyes in the dark (they shine in the night). */
defineSprite({
  key: 'mark:eyes', size: { w: 20, h: 28 }, anchor: { x: 10, y: 24 }, facings: 1, frames: { idle: 1 }, tint: 'none',
  draw(r: Raster, ctx: SpriteDrawContext) {
    const before = setPaint(ctx, 'glow');
    for (const x of [5, 11]) { r.rect(x, 9, 3, 2, 0xff3020); r.set(x + 1, 9, 0xffd060); r.set(x - 1, 9, 0x8a1810); r.set(x + 3, 10, 0x8a1810); }
    setPaint(ctx, before);
  },
});

/** A red mark over the tile a great beast is above, on a level under its own: up there. */
defineSprite({
  key: 'mark:above', size: { w: 22, h: 16 }, anchor: { x: 11, y: 12 }, facings: 1, frames: { idle: 1 }, tint: 'none',
  draw(r: Raster, ctx: SpriteDrawContext) {
    const before = setPaint(ctx, 'glow');
    for (let y = 0; y < 9; y += 1) for (let x = -y; x <= y; x += 1) r.set(11 + x, 3 + y, x < 0 ? 0xff4a38 : 0xd01c10);
    outline(r);
    setPaint(ctx, before);
  },
});

/** The dawn troll caught by the sun, in stone: his own picture with his fists up for the blow, turned to greys. */
const troll = SPRITES.get('creature:dawn_troll');
if (troll !== undefined) {
  defineSprite({
    key: 'building:troll_statue', size: troll.size, anchor: troll.anchor, facings: troll.facings, frames: { idle: 1 }, tint: 'material',
    draw(r: Raster, ctx: SpriteDrawContext) {
      const { paint: _paint, ...plain } = ctx;
      troll.draw(r, { ...plain, anim: 'attack', frame: 0 });
      toGreys(r);
    },
  });
}
