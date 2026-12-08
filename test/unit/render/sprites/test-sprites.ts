/**
 * T-931: a few sprites the atlas tests draw. Art is not the atlas task's; these exist only here.
 */

import { cutTop, grey, litBox, outline, type Raster } from '@render/sprites/raster';
import { type SpriteDef, SpriteRegistry } from '@render/sprites/registry';

/** A four-legged body: two drawn facings, two idle frames and four walk frames, asymmetric so a mirror shows. */
export const QUADRUPED: SpriteDef = {
  key: 'body:quadruped',
  size: { w: 32, h: 32 },
  anchor: { x: 16, y: 20 },
  facings: 2,
  frames: { idle: 2, walk: 4 },
  tint: 'species',
  draw(r: Raster, ctx) {
    const body = grey(255);
    const lift = ctx.anim === 'walk' ? ctx.frame % 2 : 0;
    litBox(r, ctx.origin, ctx.object, { u: 0.2, v: 0.35, z: 0.3 + lift * 0.05, du: 0.6, dv: 0.3, dz: 0.4 }, body);
    // The head: forward on the front drawing, a tail stub on the back one.
    const head = ctx.facing === 0 ? { u: 0.75, v: 0.4, z: 0.6, du: 0.2, dv: 0.2, dz: 0.3 } : { u: 0.1, v: 0.45, z: 0.6, du: 0.1, dv: 0.1, dz: 0.1 };
    litBox(r, ctx.origin, ctx.object, head, body);
    r.set(2 + ctx.frame, 2, 0xff0000);
    outline(r);
  },
};

/** A melee weapon category sprite: one facing, one frame, material-tinted. */
export const MELEE: SpriteDef = {
  key: 'item-cat:weapon/melee',
  size: { w: 16, h: 16 },
  anchor: { x: 8, y: 10 },
  facings: 1,
  frames: { idle: 1 },
  tint: 'material',
  draw(r) {
    r.line(3, 12, 12, 3, grey(255));
    r.set(4, 9, grey(120));
    outline(r);
  },
};

/** A cut block: a tile sprite, drawn in colour. */
export const CUT_WALL: SpriteDef = {
  key: 'tile:wall/cut',
  size: { w: 34, h: 36 },
  anchor: { x: 17, y: 22 },
  facings: 1,
  frames: { idle: 1 },
  tint: 'none',
  draw(r, ctx) {
    litBox(r, ctx.origin, ctx.basis, { u: 0, v: 0, z: 0, du: 1, dv: 1, dz: 1 }, 0x8a8478);
    cutTop(r, ctx.origin, ctx.basis, { u: 0, v: 0, z: 0, du: 1, dv: 1, dz: 1 }, 0x8a8478);
  },
};

export function testSprites(...defs: readonly SpriteDef[]): SpriteRegistry {
  const reg = new SpriteRegistry();
  for (const d of defs.length === 0 ? [QUADRUPED, MELEE, CUT_WALL] : defs) reg.define(d);
  return reg;
}
