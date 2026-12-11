/**
 * T-1055: the paper doll's empty slots have pictures (`render/sprites/art/ui-icons.ts`'s
 * `SLOT_ICONS`; 24 § Graphical interface › Marks › Icon). Each `icon:slot/<slot>` of the doll's
 * slots resolves to a 16 × 16 picture of its own, not the plinth: a faint one-pixel outline in the
 * dim stone colour, every slot's different.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { Palette } from '@render/palette';
import { ICON_PX, SLOT_ICONS } from '@render/sprites/art/ui-icons';
import { SpriteAtlas } from '@render/sprites/atlas';
import { Raster, STEEP_OBJECT_BASIS, STEEP_TILE_BASIS, tileOrigin } from '@render/sprites/raster';
import { SPRITES } from '@render/sprites/registry';
import { DOLL_SLOTS } from '@ui/panels/look-dwarf';

const registry = loadContent();
/** The dim stone colour the outlines are drawn in (`ui-icons.ts`'s `stoneD`). */
const DIM_STONE = 0x6e685a;

function draw(key: string): Raster {
  const def = SPRITES.get(key);
  if (def === undefined) throw new Error(`no sprite ${key}`);
  const r = new Raster(def.size.w, def.size.h);
  def.draw(r, { facing: 0, anim: 'idle', frame: 0, basis: STEEP_TILE_BASIS, object: STEEP_OBJECT_BASIS, origin: tileOrigin(def.anchor, STEEP_TILE_BASIS) });
  return r;
}

describe('T-1055 the paper doll slot icons', () => {
  const keys = DOLL_SLOTS.map((slot) => `icon:slot/${slot}`);

  it('every slot of the doll resolves to a picture of its own in the atlas', () => {
    expect(Object.keys(SLOT_ICONS).sort()).toEqual([...keys].sort());
    const atlas = SpriteAtlas.build(registry, new Palette(registry), null, { masks: fontGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), glyphChars(registry)) });
    for (const key of keys) {
      const s = atlas.resolve(key);
      expect(s.via, key).toBe(key);
      expect(SPRITES.get(key)?.size).toEqual({ w: ICON_PX, h: ICON_PX });
    }
  });

  it('each is an outline in the dim stone colour, with an empty inside, and no two are the same', () => {
    const seen = new Set<string>();
    for (const key of keys) {
      const r = draw(key);
      let drawn = 0;
      for (let y = 0; y < r.height; y += 1) {
        for (let x = 0; x < r.width; x += 1) {
          if (r.alphaAt(x, y) === 0) continue;
          drawn += 1;
          expect(r.get(x, y).c, `${key} (${x}, ${y})`).toBe(DIM_STONE);
          // An outline: no drawn pixel has drawn pixels on all four sides.
          const solid = (u: number, v: number): boolean => r.alphaAt(u, v) > 0;
          expect(solid(x - 1, y) && solid(x + 1, y) && solid(x, y - 1) && solid(x, y + 1), `${key} (${x}, ${y})`).toBe(false);
        }
      }
      expect(drawn, key).toBeGreaterThan(20);
      seen.add(Array.from(r.data).join(','));
    }
    expect(seen.size).toBe(keys.length);
  });
});
