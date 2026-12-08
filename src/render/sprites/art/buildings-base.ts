/**
 * The shared building pictures (23 § Graphical mode › Buildings): the scaffold every building under
 * construction shows, and the planned constructions.
 *
 * - `building:scaffold`: wooden poles at the tile's corners a little taller than a thing standing
 *   there (`ISO_OBJECT_PX` + 3 px), planks round them at half height and at the top, and a brace
 *   across each near side; drawn in greys (`tint: 'material'`), so the buildings layer colours it
 *   in its scaffold colour. One facing, one frame, outlined.
 * - The eight constructions of `buildings` (`wall`, `floor`, `paved_floor`, `ramp`, `stairs_up`,
 *   `stairs_down`, `stairs_updown`, `fortification`) are tiles once built, so a planned one is drawn
 *   by its tile's picture ({@link CONSTRUCTION_TILES}): a wall as the whole built block (its top and
 *   both sides), a floor as the smoothed floor, a paved floor as the paved one, a ramp rising toward
 *   the back (−u), the stairs and the fortification as themselves. The buildings layer draws a
 *   planned building at half opacity in `text_dim`, so only the shape shows.
 */

import { drawBox, type Face, FACE_LIGHT, grey, outline, project, type Raster } from '../raster';
import { defineSprite, SPRITES, type SpriteDrawContext } from '../registry';
import './tiles';

/** Each construction row's tile picture: the tile key and the animations drawn, one over another. */
export const CONSTRUCTION_TILES: Readonly<Record<string, { readonly key: string; readonly anims: readonly string[] }>> = {
  wall: { key: 'tile:wall/constructed', anims: ['top', 'u', 'v'] },
  floor: { key: 'tile:floor/smoothed', anims: ['idle'] },
  paved_floor: { key: 'tile:floor/constructed', anims: ['idle'] },
  ramp: { key: 'tile:ramp/constructed', anims: ['mu'] },
  stairs_up: { key: 'tile:stair/up', anims: ['idle'] },
  stairs_down: { key: 'tile:stair/down', anims: ['idle'] },
  stairs_updown: { key: 'tile:stair/updown', anims: ['idle'] },
  fortification: { key: 'tile:fortification/rough', anims: ['top', 'u', 'v'] },
};

for (const [id, { key, anims }] of Object.entries(CONSTRUCTION_TILES)) {
  const tile = SPRITES.get(key);
  if (tile === undefined) throw new Error(`building:${id}: the tile picture ${key} is not drawn`);
  defineSprite({
    key: `building:${id}`,
    size: tile.size,
    anchor: tile.anchor,
    facings: 1,
    frames: { idle: 1 },
    tint: 'material',
    draw(r: Raster, ctx: SpriteDrawContext): void {
      for (const anim of anims) tile.draw(r, { ...ctx, anim, frame: 0 });
    },
  });
}

/** The scaffold's frame: the floor diamond, the poles above it and a pixel round for the outline. */
const SCAFFOLD_SIZE = { w: 34, h: 44 } as const;
const SCAFFOLD_ANCHOR = { x: 17, y: 31 } as const;

/** The poles' height in things' heights: `ISO_OBJECT_PX` + 3 px over `ISO_OBJECT_PX`. */
const POLE_TOP = 18 / 15;
/** A pole's and a plank's thickness, in tiles. */
const POLE = 0.09;
const PLANK = 0.07;
/** The corners' inset from the tile's edge. */
const INSET = 0.06;

defineSprite({
  key: 'building:scaffold',
  size: SCAFFOLD_SIZE,
  anchor: SCAFFOLD_ANCHOR,
  facings: 1,
  frames: { idle: 1 },
  tint: 'material',
  draw(r: Raster, ctx: SpriteDrawContext): void {
    const o = ctx.origin;
    const b = ctx.object;
    const wood = (face: Face, a: number, bb: number, px: number, py: number): number => {
      const grain = (px * 3 + py * 7) % 5 === 0 ? 0.88 : 1;
      const level = 0.86 * FACE_LIGHT[face] * grain * (face !== 'top' && bb > 0.9 ? 0.85 : 1) * (face === 'top' && a < 0.2 ? 1.08 : 1);
      return grey(Math.round(255 * Math.min(1, level)));
    };
    const lo = INSET;
    const hi = 1 - INSET - POLE;
    const span = hi + POLE - lo;
    const rails = [POLE_TOP / 2, POLE_TOP - PLANK];
    // Back to front: the back pole, the back planks, the side poles, the braces, the front planks, the front pole.
    const pole = (u: number, v: number): void => drawBox(r, o, b, { u, v, z: 0, du: POLE, dv: POLE, dz: POLE_TOP }, wood);
    const plankU = (v: number, z: number): void => drawBox(r, o, b, { u: lo, v, z, du: span, dv: PLANK, dz: PLANK }, wood);
    const plankV = (u: number, z: number): void => drawBox(r, o, b, { u, v: lo, z, du: PLANK, dv: span, dz: PLANK }, wood);
    pole(lo, lo);
    for (const z of rails) {
      plankU(lo, z);
      plankV(lo, z);
    }
    pole(hi, lo);
    pole(lo, hi);
    // A brace across each near side, from a foot to the middle rail of the far corner.
    const brace = (u0: number, v0: number, z0: number, u1: number, v1: number, z1: number): void => {
      const p0 = project(o, b, u0, v0, z0);
      const p1 = project(o, b, u1, v1, z1);
      r.line(Math.round(p0.x), Math.round(p0.y), Math.round(p1.x), Math.round(p1.y), grey(Math.round(255 * 0.62)));
      r.line(Math.round(p0.x), Math.round(p0.y) - 1, Math.round(p1.x), Math.round(p1.y) - 1, grey(Math.round(255 * 0.8)));
    };
    for (const z of rails) {
      plankU(hi + POLE - PLANK, z);
      plankV(hi + POLE - PLANK, z);
    }
    brace(hi + POLE, lo + POLE, 0.05, hi + POLE, hi, POLE_TOP / 2);
    brace(lo + POLE, hi + POLE, POLE_TOP / 2, hi, hi + POLE, 0.05);
    pole(hi, hi);
    outline(r);
  },
});
