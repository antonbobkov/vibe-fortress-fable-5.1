import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { Palette } from '@render/palette';
import { cropAnim, PLANT_SEASONS, shrubAnim, treeAnim } from '@render/sprites/art/plants';
import { SpriteAtlas } from '@render/sprites/atlas';
import { Raster, STEEP_OBJECT_BASIS, STEEP_TILE_BASIS, tileOrigin } from '@render/sprites/raster';
import { type SpriteDef, SPRITES } from '@render/sprites/registry';

const registry = loadContent();
const palette = new Palette(registry);
const masks = fontGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), glyphChars(registry));

interface PlantRow {
  readonly id: string;
  readonly kind: string;
}
const plants = registry.table<PlantRow>('plants');
const rows: PlantRow[] = plants.ids().map((id) => plants.byId(id) as PlantRow);

const TREE_ANIMS = [
  ...PLANT_SEASONS.flatMap((_s, i) => [treeAnim(i, 0), treeAnim(i, 1)]),
  ...[0, 1, 2].flatMap((i) => [treeAnim(i, 0, true), treeAnim(i, 1, true)]),
  'sapling',
  'sapling-snow',
  'stump',
];
const CROP_ANIMS = ['stage0', 'stage1', 'stage2', 'stage3', 'withered'];
const SHRUB_ANIMS = ['fruit', 'bare', 'winter-fruit', 'winter-bare', 'snow-fruit', 'snow-bare'];

/** The animations 23 › Plants asks of a row's kind. */
function animsOf(kind: string): string[] {
  if (kind === 'tree' || kind === 'fungus_tree') return TREE_ANIMS;
  if (kind === 'crop' || kind === 'cave_crop') return CROP_ANIMS;
  if (kind === 'shrub') return SHRUB_ANIMS;
  throw new Error(`unknown plant kind ${kind}`);
}

function draw(def: SpriteDef, anim: string): Raster {
  const r = new Raster(def.size.w, def.size.h);
  def.draw(r, { facing: 0, anim, frame: 0, basis: STEEP_TILE_BASIS, object: STEEP_OBJECT_BASIS, origin: tileOrigin(def.anchor, STEEP_TILE_BASIS) });
  return r;
}

/** Whether nothing is drawn on the frame's outermost pixels: the picture is not cut off. */
function insideFrame(r: Raster): boolean {
  for (let x = 0; x < r.width; x += 1) if (r.alphaAt(x, 0) > 0 || r.alphaAt(x, r.height - 1) > 0) return false;
  for (let y = 0; y < r.height; y += 1) if (r.alphaAt(0, y) > 0 || r.alphaAt(r.width - 1, y) > 0) return false;
  return true;
}

const same = (a: Raster, b: Raster): boolean => a.data.every((v, i) => v === b.data[i]);

describe('T-954 plant art', () => {
  it('names the animations the plants layer picks', () => {
    expect(treeAnim(0, 0)).toBe('spring-a');
    expect(treeAnim(3, 1)).toBe('winter-b');
    expect(treeAnim(5, 2)).toBe('summer-a');
    expect(cropAnim(0)).toBe('stage0');
    expect(cropAnim(7)).toBe('stage3');
    expect(cropAnim(1, true)).toBe('withered');
    expect(shrubAnim(1, true)).toBe('fruit');
    expect(shrubAnim(0, false)).toBe('bare');
    expect(shrubAnim(3, true)).toBe('winter-fruit');
    expect(shrubAnim(3, false)).toBe('winter-bare');
  });

  it('gives every row of the plants table art of its own, with its kind\'s stages and seasons', () => {
    expect(rows).toHaveLength(47);
    for (const row of rows) {
      const def = SPRITES.get(`plant:${row.id}`);
      expect(def, row.id).toBeDefined();
      expect(Object.keys((def as SpriteDef).frames).sort(), row.id).toEqual([...animsOf(row.kind)].sort());
      expect((def as SpriteDef).tint).toBe('none');
    }
    const atlas = SpriteAtlas.build(registry, palette, null, { masks });
    expect(atlas.coverage().plant).toEqual({ own: 47, shared: 0, generic: 0, glyph: 0 });
    for (const row of rows) {
      const s = atlas.resolve(`plant:${row.id}`);
      expect(s.coverage).toBe('own');
      expect(s.via).toBe(`plant:${row.id}`);
      for (const anim of animsOf(row.kind)) {
        for (const facing of [0, 1, 2, 3]) {
          const ref = atlas.frame(s, anim, 0, facing);
          expect(ref.w).toBe(s.def?.size.w);
          expect(atlas.pixels(ref).empty(), `${row.id} ${anim}`).toBe(false);
        }
      }
    }
  });

  it('draws every frame inside its frame, the same every time', () => {
    for (const row of rows) {
      const def = SPRITES.get(`plant:${row.id}`) as SpriteDef;
      for (const anim of animsOf(row.kind)) {
        const r = draw(def, anim);
        expect(r.empty(), `${row.id} ${anim}`).toBe(false);
        expect(insideFrame(r), `${row.id} ${anim} is cut off`).toBe(true);
        expect(same(r, draw(def, anim))).toBe(true);
      }
    }
  });

  it('draws each state differently: the seasons of a tree, the stages of a crop, fruit on a shrub', () => {
    for (const row of rows) {
      const def = SPRITES.get(`plant:${row.id}`) as SpriteDef;
      const pic = (anim: string): Raster => draw(def, anim);
      if (row.kind === 'tree') {
        for (let s = 0; s < 4; s += 1) for (let t = s + 1; t < 4; t += 1) expect(same(pic(treeAnim(s, 0)), pic(treeAnim(t, 0))), `${row.id} ${s} ${t}`).toBe(false);
      }
      if (row.kind === 'tree' || row.kind === 'fungus_tree') {
        expect(same(pic('summer-a'), pic('summer-b')), `${row.id} shapes`).toBe(false);
        expect(same(pic('sapling'), pic('stump'))).toBe(false);
      }
      if (row.kind === 'fungus_tree') expect(same(pic('summer-a'), pic('winter-a')), `${row.id} has no seasons`).toBe(true);
      if (row.kind === 'crop' || row.kind === 'cave_crop') {
        for (let s = 0; s < 4; s += 1) for (let t = s + 1; t < 4; t += 1) expect(same(pic(cropAnim(s)), pic(cropAnim(t))), `${row.id} ${s} ${t}`).toBe(false);
        expect(same(pic('withered'), pic('stage2'))).toBe(false);
      }
      if (row.kind === 'shrub') {
        expect(same(pic('fruit'), pic('bare')), `${row.id} fruit`).toBe(false);
        expect(same(pic('winter-fruit'), pic('winter-bare')), `${row.id} winter fruit`).toBe(false);
      }
    }
  });
});
