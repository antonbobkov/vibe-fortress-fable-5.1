import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { ISO_FRAME_MS } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { Palette } from '@render/palette';
import {
  GEAR_CATEGORIES,
  GEAR_ITEM_IDS,
  GEAR_LYING,
  GEAR_TOP_CATEGORIES,
} from '@render/sprites/art/items-gear';
import { LayeredRaster, SpriteAtlas } from '@render/sprites/atlas';
import { categoryPaths } from '@render/sprites/keys';
import {
  OUTLINE_COLOR,
  Raster,
  STEEP_OBJECT_BASIS,
  STEEP_TILE_BASIS,
  tileOrigin,
} from '@render/sprites/raster';
import { drawnFacings, SPRITES, type SpriteDef } from '@render/sprites/registry';

const registry = loadContent();
const palette = new Palette(registry);
const masks = fontGlyphMasks(
  new Uint8Array(readFileSync('src/assets/unscii-8.ttf')),
  glyphChars(registry),
);
const atlas = SpriteAtlas.build(registry, palette, null, { masks });

interface ItemRow {
  readonly id: string;
  readonly category: string;
  readonly stack: number;
}

/** The batch's rows: every item of the gear categories (weapons, armour, ammunition, tools, containers, clothing, furniture). */
const items = registry.table<ItemRow>('items');
const allRows = items.ids().map((id) => items.byId(id) as ItemRow);
const rows = allRows.filter((r) =>
  GEAR_TOP_CATEGORIES.includes(r.category.split('/')[0] as string),
);

const CONTAINERS = ['bag', 'barrel', 'basket', 'bin', 'bucket', 'pot'];
/** The shots that lie spent on the ground as well (T-1073). */
const SHOTS = ['arrow', 'bolt'];

const PAD = 24;

/** A frame drawn into a raster `PAD` px larger on every side, so a pixel off the frame shows. */
function drawPadded(def: SpriteDef, facing: number, anim: string, frame: number): Raster {
  const r = new Raster(def.size.w + 2 * PAD, def.size.h + 2 * PAD);
  const origin = tileOrigin({ x: def.anchor.x + PAD, y: def.anchor.y + PAD }, STEEP_TILE_BASIS);
  def.draw(r, { facing, anim, frame, basis: STEEP_TILE_BASIS, object: STEEP_OBJECT_BASIS, origin });
  return r;
}

/** The tinted layer alone of a frame drawn as the atlas draws it (its accent, own-coloured pixels apart). */
function drawTinted(def: SpriteDef, anim: string): Raster {
  const r = new LayeredRaster(def.size.w + 2 * PAD, def.size.h + 2 * PAD);
  const origin = tileOrigin({ x: def.anchor.x + PAD, y: def.anchor.y + PAD }, STEEP_TILE_BASIS);
  def.draw(r, { facing: 0, anim, frame: 0, basis: STEEP_TILE_BASIS, object: STEEP_OBJECT_BASIS, origin, paint: r.paint });
  return r;
}

function everyFrame(def: SpriteDef): { facing: number; anim: string; frame: number }[] {
  const out: { facing: number; anim: string; frame: number }[] = [];
  for (const facing of drawnFacings(def.facings))
    for (const anim of Object.keys(def.frames))
      for (let frame = 0; frame < (def.frames[anim] as number); frame += 1)
        out.push({ facing, anim, frame });
  return out;
}

const own = (id: string): SpriteDef => SPRITES.get(`item:${id}`) as SpriteDef;

const bytes = (def: SpriteDef, anim: string): string =>
  Buffer.from(drawPadded(def, 0, anim, 0).data).toString('base64');

describe('T-948 gear items art', () => {
  it('draws every row of the gear categories, and nothing else', () => {
    expect(rows.length).toBe(82);
    expect([...GEAR_ITEM_IDS]).toEqual(rows.map((r) => r.id).sort());
  });

  it('gives every row of the batch art of its own, and counts it in the coverage', () => {
    for (const r of rows) {
      const s = atlas.resolve(`item:${r.id}`);
      expect(s.coverage, r.id).toBe('own');
      expect(s.via).toBe(`item:${r.id}`);
      expect(s.tint, r.id).toBe('material');
    }
    expect(atlas.coverage().item.own).toBeGreaterThanOrEqual(rows.length);
  });

  it('draws each category picture for a path of its own categories, from a row of that path', () => {
    const paths = new Set(rows.flatMap((r) => categoryPaths(r.category)));
    const otherPaths = new Set(
      allRows.filter((r) => !rows.includes(r)).flatMap((r) => categoryPaths(r.category)),
    );
    for (const [path, id] of Object.entries(GEAR_CATEGORIES)) {
      expect(paths.has(path), path).toBe(true);
      expect(otherPaths.has(path), path).toBe(false);
      const s = atlas.resolve(`item-cat:${path}`);
      expect(s.coverage).toBe('own');
      if (id === null) continue;
      expect(categoryPaths((items.byId(id) as ItemRow).category)).toContain(path);
      expect(s.def?.draw).toBe(own(id).draw);
      expect(s.def?.frames).toEqual(own(id).frames);
    }
  });

  it('builds every frame at its sprite size, and draws each inside its frame and not empty', () => {
    const keys = [
      ...GEAR_ITEM_IDS.map((id) => `item:${id}`),
      ...Object.keys(GEAR_CATEGORIES).map((p) => `item-cat:${p}`),
    ];
    for (const key of keys) {
      const def = SPRITES.get(key) as SpriteDef;
      expect(def.size.w, key).toBe(34);
      expect(def.anchor).toEqual({ x: 17, y: def.size.h - 13 });
      expect(def.facings).toBe(1);
      const s = atlas.resolve(key);
      for (const { facing, anim, frame } of everyFrame(def)) {
        for (const shown of [0, 1, 2, 3]) {
          const ref = atlas.frame(s, anim, frame * ISO_FRAME_MS, shown);
          expect([ref.w, ref.h], `${key} ${anim}`).toEqual([def.size.w, def.size.h]);
        }
        expect(
          atlas.pixels(atlas.frame(s, anim, frame * ISO_FRAME_MS, 0)).empty(),
          `${key} ${anim} ${frame}`,
        ).toBe(false);
        const r = drawPadded(def, facing, anim, frame);
        for (let y = 0; y < r.height; y += 1) {
          for (let x = 0; x < r.width; x += 1) {
            const inside = x >= PAD && y >= PAD && x < PAD + def.size.w && y < PAD + def.size.h;
            if (!inside && r.alphaAt(x, y) !== 0)
              throw new Error(
                `${key} ${anim} ${frame} facing ${facing}: a pixel at (${x - PAD}, ${y - PAD}) is off its ${def.size.w} x ${def.size.h} frame`,
              );
          }
        }
      }
    }
  });

  it('draws a pile for each stackable row and a full state for each container, unlike the single item', () => {
    for (const r of rows) {
      const def = own(r.id);
      const states = Object.keys(def.frames).sort();
      const expected =
        r.stack > 1
          ? SHOTS.includes(r.id)
            ? ['idle', 'pile', 'strewn']
            : ['idle', 'pile']
          : CONTAINERS.includes(r.id)
            ? ['full', 'idle']
            : GEAR_LYING.includes(r.id)
              ? ['idle', 'strewn']
              : ['idle'];
      expect(states, r.id).toEqual(expected);
      for (const state of states)
        if (state !== 'idle')
          expect(bytes(def, state), `${r.id} ${state}`).not.toBe(bytes(def, 'idle'));
    }
    const arrow = atlas.resolve('item:arrow');
    expect(atlas.frame(arrow, 'full', 0, 0)).toEqual(atlas.frame(arrow, 'idle', 0, 0));
  });

  it('draws every row differently', () => {
    const seen = new Map<string, string>();
    for (const id of GEAR_ITEM_IDS) {
      const b = bytes(own(id), 'idle');
      expect(seen.get(b), id).toBeUndefined();
      seen.set(b, id);
    }
  });

  it('draws in neutral greys whose brightest is white, so a material colours it exactly, outlined in the outline colour', () => {
    const dim: string[] = [];
    for (const id of GEAR_ITEM_IDS) {
      // T-1074: an arrow's and a bolt's fletching and head are accent, in their own colours.
      const r = drawTinted(own(id), 'idle');
      let brightest = 0;
      for (let at = 0; at < r.data.length; at += 4) {
        if ((r.data[at + 3] as number) === 0) continue;
        const [red, green, blue] = [
          r.data[at] as number,
          r.data[at + 1] as number,
          r.data[at + 2] as number,
        ];
        if (((red << 16) | (green << 8) | blue) === OUTLINE_COLOR) continue;
        expect(red === green && green === blue, `${id}: a coloured pixel`).toBe(true);
        brightest = Math.max(brightest, red);
      }
      if (brightest !== 255) dim.push(id);
    }
    expect(dim).toEqual([]);
  });
});
