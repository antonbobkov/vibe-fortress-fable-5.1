/**
 * T-1127: stairs are spiral stairs round a newel (23 § Graphical mode › Terrain pictures). Up: the
 * treads wind up round a post to a level's height, outlined like a thing standing on the floor;
 * down: a round hole in the floor, the tile's corners still its footing, with the spiral going down
 * into the dark; up/down: the hole with the spiral rising out of it. In every look (worked stone,
 * wood, soil).
 */

import { describe, expect, it } from 'vitest';
import '@render/sprites/art/tiles';
import { OUTLINE_COLOR, project, Raster, STEEP_OBJECT_BASIS, STEEP_TILE_BASIS, tileOrigin } from '@render/sprites/raster';
import { type SpriteDef, SPRITES } from '@render/sprites/registry';

const LOOKS = ['', '/wood', '/soil'] as const;

function draw(def: SpriteDef): { r: Raster; at: (u: number, v: number, z: number) => { x: number; y: number } } {
  const r = new Raster(def.size.w, def.size.h);
  const origin = tileOrigin(def.anchor, STEEP_TILE_BASIS);
  def.draw(r, { facing: 0, anim: 'idle', frame: 0, basis: STEEP_TILE_BASIS, object: STEEP_OBJECT_BASIS, origin });
  return { r, at: (u, v, z) => { const p = project(origin, STEEP_TILE_BASIS, u, v, z); return { x: Math.floor(p.x), y: Math.floor(p.y) }; } };
}

const light = (r: Raster, x: number, y: number): number => {
  const { c } = r.get(x, y);
  return (((c >> 16) & 255) + ((c >> 8) & 255) + (c & 255)) / 3;
};

/** The mean light of the drawn pixels within `d` (in tiles) of the tile's centre on the floor, and of those past `e`. */
function meanLight(def: SpriteDef, test: (u: number, v: number) => boolean): number {
  const { r, at } = draw(def);
  let sum = 0;
  let n = 0;
  for (let i = 0; i <= 40; i += 1) for (let j = 0; j <= 40; j += 1) {
    const u = i / 40;
    const v = j / 40;
    if (!test(u, v)) continue;
    const p = at(u, v, 0);
    if (r.alphaAt(p.x, p.y) === 0) continue;
    sum += light(r, p.x, p.y);
    n += 1;
  }
  return sum / n;
}

const countOutline = (r: Raster): number => {
  let n = 0;
  for (let y = 0; y < r.height; y += 1) for (let x = 0; x < r.width; x += 1) if (r.alphaAt(x, y) === 255 && r.get(x, y).c === OUTLINE_COLOR) n += 1;
  return n;
};

describe('T-1127: spiral stairs round a newel', () => {
  for (const look of LOOKS) {
    it(`up${look}: outlined, the newel standing a level tall at the tile's centre`, () => {
      const def = SPRITES.get(`tile:stair/up${look}`) as SpriteDef;
      const { r, at } = draw(def);
      expect(countOutline(r)).toBeGreaterThan(20);
      // The newel's top, a level up at the centre, is drawn (lit, not outline).
      const top = at(0.5, 0.5, 1);
      expect(r.alphaAt(top.x, top.y)).toBe(255);
      expect(r.get(top.x, top.y).c).not.toBe(OUTLINE_COLOR);
      // The pixel just above the newel's top is its outline, or the sky of the frame.
      let y = top.y;
      while (y > 0 && r.alphaAt(top.x, y - 1) === 255 && r.get(top.x, y - 1).c !== OUTLINE_COLOR) y -= 1;
      expect(top.y - y).toBeLessThan(4);
    });

    it(`down${look}: a round hole, dark inside, the tile's corners still footing`, () => {
      const def = SPRITES.get(`tile:stair/down${look}`) as SpriteDef;
      const hole = meanLight(def, (u, v) => Math.hypot(u - 0.5, v - 0.5) < 0.3);
      const corners = meanLight(def, (u, v) => Math.hypot(u - 0.5, v - 0.5) > 0.46 && Math.min(u, v, 1 - u, 1 - v) > 0.03);
      expect(hole).toBeLessThan(corners * 0.8);
      // The corners of the diamond, outside the round rim, are the footing's own light.
      const { r, at } = draw(def);
      for (const [u, v] of [[0.13, 0.13], [0.87, 0.87], [0.13, 0.87], [0.87, 0.13]] as const) {
        const p = at(u, v, 0);
        expect(light(r, p.x, p.y), `${u},${v}`).toBeGreaterThan(corners * 0.8);
      }
      // Nothing of it stands above the floor: no outline.
      expect(countOutline(r)).toBe(0);
    });

    it(`updown${look}: the spiral rising out of the hole, outlined, unlike the up stair`, () => {
      const up = draw(SPRITES.get(`tile:stair/up${look}`) as SpriteDef).r;
      const both = draw(SPRITES.get(`tile:stair/updown${look}`) as SpriteDef).r;
      expect(countOutline(both)).toBeGreaterThan(20);
      expect(Buffer.from(both.data).equals(Buffer.from(up.data))).toBe(false);
    });
  }
});
