import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { ISO_FRAME_MS } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { Palette } from '@render/palette';
import { GOODS_CATEGORIES, GOODS_IN_COLOUR, GOODS_ITEM_IDS, GOODS_PILE_IDS } from '@render/sprites/art/items-goods';
import { SpriteAtlas } from '@render/sprites/atlas';
import { categoryPaths } from '@render/sprites/keys';
import { OUTLINE_COLOR, Raster, STEEP_OBJECT_BASIS, STEEP_TILE_BASIS, tileOrigin } from '@render/sprites/raster';
import { SPRITES, type SpriteDef } from '@render/sprites/registry';

const registry = loadContent();
const palette = new Palette(registry);
const masks = fontGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), glyphChars(registry));
const atlas = SpriteAtlas.build(registry, palette, null, { masks });

interface ItemRow {
  readonly id: string;
  readonly category: string;
}

/** The gear batch's categories; every other item row is this batch's. */
const GEAR = new Set(['weapon', 'armor', 'ammo', 'tool', 'container', 'clothing', 'furniture']);
const items = registry.table<ItemRow>('items');
const allRows = items.ids().map((id) => items.byId(id) as ItemRow);
const rows = allRows.filter((r) => !GEAR.has(r.category.split('/')[0] as string));
const top = (r: ItemRow): string => r.category.split('/')[0] as string;

/** Every key the batch defines. */
const keys = [...GOODS_ITEM_IDS.map((id) => `item:${id}`), ...GOODS_PILE_IDS.map((id) => `pile:${id}`), ...Object.keys(GOODS_CATEGORIES).map((c) => `item-cat:${c}`)];
const def = (key: string): SpriteDef => SPRITES.get(key) as SpriteDef;

const PAD = 24;

/** A frame drawn into a raster `PAD` px larger on every side, so a pixel off the frame shows. */
function drawPadded(d: SpriteDef, frame: number): Raster {
  const r = new Raster(d.size.w + 2 * PAD, d.size.h + 2 * PAD);
  const origin = tileOrigin({ x: d.anchor.x + PAD, y: d.anchor.y + PAD }, STEEP_TILE_BASIS);
  d.draw(r, { facing: 0, anim: 'idle', frame, basis: STEEP_TILE_BASIS, object: STEEP_OBJECT_BASIS, origin });
  return r;
}

describe('T-949 goods item art', () => {
  it('draws every item row outside the gear categories, and nothing else', () => {
    expect(rows.length).toBe(98);
    expect([...GOODS_ITEM_IDS]).toEqual(rows.map((r) => r.id).sort());
  });

  it('gives every row of the batch art of its own, and counts it in the coverage', () => {
    for (const r of rows) {
      const s = atlas.resolve(`item:${r.id}`);
      expect(s.coverage, r.id).toBe('own');
      expect(s.via).toBe(`item:${r.id}`);
    }
    expect(atlas.coverage().item.own).toBeGreaterThanOrEqual(rows.length);
  });

  it('draws each category picture by a row of that category, for no gear category', () => {
    for (const [cat, id] of Object.entries(GOODS_CATEGORIES)) {
      const row = items.byId(id) as ItemRow;
      expect(categoryPaths(row.category), cat).toContain(cat);
      expect(GEAR.has(cat.split('/')[0] as string), cat).toBe(false);
      const s = atlas.resolve(`item-cat:${cat}`);
      expect(s.coverage).toBe('own');
      expect(s.tint).toBe('material');
    }
    // Every top-level category of the batch has a picture, so a new row in it is drawn as its kind.
    for (const t of new Set(rows.map(top))) expect(Object.keys(GOODS_CATEGORIES), t).toContain(t);
  });

  it('piles every stackable row of food, bars, blocks, logs and seed', () => {
    const stackable = rows.filter((r) => ['food', 'bar', 'seed', 'wood'].includes(top(r)) || r.category === 'stone/block').map((r) => r.id);
    expect([...GOODS_PILE_IDS]).toEqual(stackable.sort());
    for (const id of GOODS_PILE_IDS) expect(def(`pile:${id}`).tint, id).toBe(def(`item:${id}`).tint);
  });

  it('builds every frame at its sprite size, and draws each inside its frame, not empty, the same every time', () => {
    for (const key of keys) {
      const d = def(key);
      expect(d.size.w, key).toBe(34);
      expect(d.anchor).toEqual({ x: 17, y: d.size.h - 13 });
      expect(d.facings).toBe(1);
      const s = atlas.resolve(key);
      const frames = d.frames['idle'] as number;
      for (let frame = 0; frame < frames; frame += 1) {
        const ref = atlas.frame(s, 'idle', frame * ISO_FRAME_MS, 0);
        expect([ref.w, ref.h], key).toEqual([d.size.w, d.size.h]);
        expect(atlas.pixels(ref).empty(), `${key} ${frame}`).toBe(false);
        const r = drawPadded(d, frame);
        for (let y = 0; y < r.height; y += 1) {
          for (let x = 0; x < r.width; x += 1) {
            const inside = x >= PAD && y >= PAD && x < PAD + d.size.w && y < PAD + d.size.h;
            if (!inside && r.alphaAt(x, y) !== 0) throw new Error(`${key} ${frame}: a pixel at (${x - PAD}, ${y - PAD}) is off its ${d.size.w} x ${d.size.h} frame`);
          }
        }
        expect(Buffer.from(drawPadded(d, frame).data).equals(Buffer.from(r.data)), key).toBe(true);
      }
    }
  });

  it('draws the material rows in neutral greys, white at their brightest, and only the dark-coloured rows in colour', () => {
    expect([...GOODS_IN_COLOUR]).toEqual(['bog_body', 'charcoal_bar', 'coal_bar', 'corpse', 'peat_brick', 'powder', 'powder_keg']);
    for (const key of keys) {
      const d = def(key);
      const id = key.slice(key.indexOf(':') + 1);
      const inColour = GOODS_IN_COLOUR.includes(id) && !key.startsWith('item-cat:');
      expect(d.tint, key).toBe(inColour ? 'none' : 'material');
      if (inColour) continue;
      const r = drawPadded(d, 0);
      let brightest = 0;
      for (let y = 0; y < r.height; y += 1) {
        for (let x = 0; x < r.width; x += 1) {
          if (r.alphaAt(x, y) === 0) continue;
          const { c } = r.get(x, y);
          if (c === OUTLINE_COLOR) continue;
          const [cr, cg, cb] = [(c >> 16) & 255, (c >> 8) & 255, c & 255];
          if (cr !== cg || cg !== cb) throw new Error(`${key}: a pixel at (${x - PAD}, ${y - PAD}) is not grey`);
          brightest = Math.max(brightest, cr);
        }
      }
      expect(brightest, key).toBe(255);
    }
  });

  it('animates the rotten heap’s flies in two frames, and draws every other row still', () => {
    for (const key of keys) expect(Object.keys(def(key).frames), key).toEqual(['idle']);
    const rotten = def('item:rotten');
    expect(rotten.frames['idle']).toBe(2);
    expect(Buffer.from(drawPadded(rotten, 0).data).equals(Buffer.from(drawPadded(rotten, 1).data))).toBe(false);
    for (const key of keys.filter((k) => k !== 'item:rotten' && k !== 'item-cat:refuse')) expect(def(key).frames['idle'], key).toBe(1);
  });
});
