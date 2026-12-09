/**
 * T-1001: the plants' shared pictures by kind (`plant-kind:<kind>`, `art/plants-base.ts`). Each
 * kind of the `plants` table has one, in greys for its row's colour, drawing inside its frame with
 * every state the plants layer names; a row with no art of its own resolves to its kind's.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { Palette } from '@render/palette';
import { PLANT_KIND_KEYS } from '@render/sprites/art/plants-base';
import { PLANT_SEASONS, treeAnim } from '@render/sprites/art/plants';
import { SpriteAtlas } from '@render/sprites/atlas';
import { Raster, STEEP_OBJECT_BASIS, STEEP_TILE_BASIS, tileOrigin } from '@render/sprites/raster';
import { type SpriteDef, SpriteRegistry, SPRITES } from '@render/sprites/registry';

const registry = loadContent();
const palette = new Palette(registry);
const masks = fontGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), glyphChars(registry));
const plants = registry.table<{ id: string; kind: string; fg: string }>('plants');

const TREE = [...PLANT_SEASONS.flatMap((_s, i) => [treeAnim(i, 0), treeAnim(i, 1)]), 'sapling', 'stump'];
const CROP = ['stage0', 'stage1', 'stage2', 'stage3', 'withered'];
const SHRUB = ['fruit', 'bare', 'winter-fruit', 'winter-bare'];
const ANIMS: Readonly<Record<string, readonly string[]>> = { tree: TREE, fungus_tree: TREE, crop: CROP, cave_crop: CROP, shrub: SHRUB };

function draw(def: SpriteDef, anim: string): Raster {
  const r = new Raster(def.size.w, def.size.h);
  def.draw(r, { facing: 0, anim, frame: 0, basis: STEEP_TILE_BASIS, object: STEEP_OBJECT_BASIS, origin: tileOrigin(def.anchor, STEEP_TILE_BASIS) });
  return r;
}

describe('T-1001 the plants\' pictures by kind', () => {
  it('defines one plant-kind picture for each kind of the plants table, in greys for the row\'s colour', () => {
    const kinds = [...new Set(plants.ids().map((id) => plants.byId(id)?.kind as string))].sort();
    expect(PLANT_KIND_KEYS).toEqual(kinds.map((k) => `plant-kind:${k}`));
    for (const key of PLANT_KIND_KEYS) expect(SPRITES.get(key)?.tint, key).toBe('species');
  });

  it('draws every state the plants layer names, inside its frame, in greys', () => {
    for (const key of PLANT_KIND_KEYS) {
      const def = SPRITES.get(key) as SpriteDef;
      const kind = key.slice('plant-kind:'.length);
      const tree = kind === 'tree' || kind === 'fungus_tree';
      expect(def.size, key).toEqual(tree ? { w: 44, h: 60 } : { w: 36, h: 44 });
      expect(def.anchor, key).toEqual(tree ? { x: 22, y: 46 } : { x: 18, y: 30 });
      for (const anim of ANIMS[kind] ?? []) {
        expect(def.frames[anim], `${key} ${anim}`).toBe(1);
        const r = draw(def, anim);
        let opaque = 0;
        for (let y = 0; y < r.height; y += 1) {
          for (let x = 0; x < r.width; x += 1) {
            if (r.alphaAt(x, y) === 0) continue;
            opaque += 1;
            const p = (y * r.width + x) * 4;
            expect(r.data[p] === r.data[p + 1] && r.data[p + 1] === r.data[p + 2], `${key} ${anim} grey at ${x},${y}`).toBe(true);
          }
        }
        expect(opaque, `${key} ${anim}`).toBeGreaterThan(0);
        for (let x = 0; x < r.width; x += 1) expect(r.alphaAt(x, 0) + r.alphaAt(x, r.height - 1), `${key} ${anim} edge`).toBe(0);
      }
    }
  });

  it('resolves a plant row with no art of its own to its kind\'s picture, in its row\'s colour', () => {
    const sprites = new SpriteRegistry();
    for (const key of PLANT_KIND_KEYS) sprites.define(SPRITES.get(key) as SpriteDef);
    const atlas = SpriteAtlas.build(registry, palette, null, { masks, sprites });
    for (const id of ['oak', 'tower_shroom', 'barley', 'dimcap', 'bramble']) {
      const row = plants.byId(id) as { kind: string; fg: string };
      const s = atlas.resolve(`plant:${id}`);
      expect(s.via, id).toBe(`plant-kind:${row.kind}`);
      expect(s.coverage, id).toBe('shared');
      expect(s.tint, id).toBe('species');
      expect(s.fg, id).toBe(palette.color(row.fg));
    }
  });
});
