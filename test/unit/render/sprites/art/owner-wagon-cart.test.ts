/**
 * The arrival wagon is the owner's option D (2026-12-17, docs/work/T-NEW-owner-wagon-mockups.md): an
 * open cart whose load lies under a green tarp. The tarp is cloth, painted in the frame's accent
 * layer so the wagon's material tints its wood and not the tarp; and its two wheels are discs in
 * the cart's side, wider on screen than the old wagon's upright ellipses.
 */
import { describe, expect, it } from 'vitest';
import { pieceAnim, WORKSHOP_FOOTPRINTS } from '@render/sprites/art/workshops';
import { LayeredRaster } from '@render/sprites/atlas';
import { STEEP_OBJECT_BASIS, STEEP_TILE_BASIS, tileOrigin, type Raster } from '@render/sprites/raster';
import { SPRITES, type SpriteDef } from '@render/sprites/registry';

const PAD = 24;
const def = SPRITES.get('building:wagon') as SpriteDef;
const { w, h } = WORKSHOP_FOOTPRINTS.wagon as { w: number; h: number };

function drawLayers(facing: number, anim: string): LayeredRaster {
  const r = new LayeredRaster(def.size.w + 2 * PAD, def.size.h + 2 * PAD);
  const origin = tileOrigin({ x: def.anchor.x + PAD, y: def.anchor.y + PAD }, STEEP_TILE_BASIS);
  def.draw(r, { facing, anim, frame: 0, basis: STEEP_TILE_BASIS, object: STEEP_OBJECT_BASIS, origin, paint: r.paint });
  return r;
}

/** The pixels of a raster that are green above red and blue: the tarp. */
function greens(r: Raster | null): number {
  if (r === null) return 0;
  let n = 0;
  for (let y = 0; y < r.height; y += 1)
    for (let x = 0; x < r.width; x += 1) {
      if (r.alphaAt(x, y) === 0) continue;
      const i = (y * r.width + x) * 4;
      const [cr, cg, cb] = [r.data[i] as number, r.data[i + 1] as number, r.data[i + 2] as number];
      if (cg > cr && cg > cb) n += 1;
    }
  return n;
}

describe('owner: the arrival wagon is an open cart under a tarp', () => {
  it('draws its tarp in its own green, in the accent layer, at both drawn facings', () => {
    for (const facing of [0, 3]) {
      let tarp = 0;
      let tinted = 0;
      for (let u = 0; u < w; u += 1)
        for (let v = 0; v < h; v += 1) {
          const r = drawLayers(facing, pieceAnim(u, v));
          tarp += greens(r.layer('accent'));
          tinted += greens(r);
        }
      expect(tarp, `facing ${facing}`).toBeGreaterThan(150);
      // The wood and iron stay neutral for the material to tint: nothing green outside the tarp.
      expect(tinted, `facing ${facing}`).toBe(0);
    }
  });

  it('stands on two wheels that are discs: a wheel spans about 20 px across', () => {
    // The near wheel (v 2.48, u 1.35) lies in the middle row of pieces at the front; its tyre is
    // dark iron. Count the widest run of dark, near-grey pixels across a row of the front pieces.
    let widest = 0;
    for (let u = 0; u < w; u += 1) {
      const r = drawLayers(0, pieceAnim(u, h - 1));
      for (let y = 0; y < r.height; y += 1) {
        let lo = Infinity;
        let hi = -Infinity;
        for (let x = 0; x < r.width; x += 1) {
          if (r.alphaAt(x, y) === 0) continue;
          const i = (y * r.width + x) * 4;
          const [cr, cg, cb] = [r.data[i] as number, r.data[i + 1] as number, r.data[i + 2] as number];
          if (Math.max(cr, cg, cb) - Math.min(cr, cg, cb) < 12 && cr < 90 && cr > 20) {
            lo = Math.min(lo, x);
            hi = Math.max(hi, x);
          }
        }
        if (hi >= lo) widest = Math.max(widest, hi - lo + 1);
      }
    }
    expect(widest).toBeGreaterThanOrEqual(16);
  });
});
