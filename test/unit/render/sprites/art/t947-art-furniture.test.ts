import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { ISO_FRAME_MS } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { Palette } from '@render/palette';
import { FURNITURE_IDS, FURNITURE_TAGS } from '@render/sprites/art/furniture';
import { SpriteAtlas } from '@render/sprites/atlas';
import { Raster, STEEP_OBJECT_BASIS, STEEP_TILE_BASIS, tileOrigin } from '@render/sprites/raster';
import { drawnFacings, SPRITES, type SpriteDef } from '@render/sprites/registry';

const registry = loadContent();
const palette = new Palette(registry);
const masks = fontGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), glyphChars(registry));
const atlas = SpriteAtlas.build(registry, palette, null, { masks });

interface BuildingRow {
  readonly id: string;
  readonly category: string;
  readonly pattern?: string;
  readonly tags: readonly string[];
  readonly footprint: { readonly w: number; readonly h: number };
}

/** The batch's rows: every one-tile building that is not a construction (a construction is a tile once built); a dawn troll's stones are T-1573's (`monster-things.ts`). */
const buildings = registry.table<BuildingRow>('buildings');
const rows = buildings
  .ids()
  .map((id) => buildings.byId(id) as BuildingRow)
  .filter((r) => r.pattern === undefined && r.category !== 'construction' && r.footprint.w === 1 && r.footprint.h === 1 && !r.id.startsWith('troll_'));

const PAD = 24;

/** A frame drawn into a raster `PAD` px larger on every side, so a pixel off the frame shows. */
function drawPadded(def: SpriteDef, facing: number, anim: string, frame: number): Raster {
  const r = new Raster(def.size.w + 2 * PAD, def.size.h + 2 * PAD);
  const origin = tileOrigin({ x: def.anchor.x + PAD, y: def.anchor.y + PAD }, STEEP_TILE_BASIS);
  def.draw(r, { facing, anim, frame, basis: STEEP_TILE_BASIS, object: STEEP_OBJECT_BASIS, origin });
  return r;
}

function everyFrame(def: SpriteDef): { facing: number; anim: string; frame: number }[] {
  const out: { facing: number; anim: string; frame: number }[] = [];
  for (const facing of drawnFacings(def.facings)) for (const anim of Object.keys(def.frames)) for (let frame = 0; frame < (def.frames[anim] as number); frame += 1) out.push({ facing, anim, frame });
  return out;
}

const own = (id: string): SpriteDef => SPRITES.get(`building:${id}`) as SpriteDef;

describe('T-947 furniture art', () => {
  it('draws every one-tile building that is not a construction, and nothing else', () => {
    expect(rows.length).toBe(35);
    expect([...FURNITURE_IDS].sort()).toEqual(rows.map((r) => r.id).sort());
  });

  it('gives every row of the batch art of its own, and counts it in the coverage', () => {
    for (const r of rows) {
      const s = atlas.resolve(`building:${r.id}`);
      expect(s.coverage, r.id).toBe('own');
      expect(s.via).toBe(`building:${r.id}`);
    }
    expect(atlas.coverage().building.own).toBeGreaterThanOrEqual(rows.length);
  });

  it('draws each shared tag picture, only for tags no workshop carries, from a row that carries it', () => {
    const workshopTags = new Set(buildings.ids().map((id) => buildings.byId(id) as BuildingRow).filter((r) => !rows.includes(r)).flatMap((r) => r.tags));
    for (const [tag, id] of Object.entries(FURNITURE_TAGS)) {
      expect(workshopTags.has(tag), tag).toBe(false);
      expect((buildings.byId(id) as BuildingRow).tags).toContain(tag);
      const s = atlas.resolve(`building-tag:${tag}`);
      expect(s.coverage).toBe('own');
      expect(s.def?.draw).toBe(own(id).draw);
    }
  });

  it('builds every frame at its sprite size, and draws each inside its frame and not empty', () => {
    for (const id of FURNITURE_IDS) {
      const def = own(id);
      expect(def.size.w, id).toBe(34);
      expect(def.anchor).toEqual({ x: 17, y: def.size.h - 13 });
      const s = atlas.resolve(def.key);
      for (const { facing, anim, frame } of everyFrame(def)) {
        const ref = atlas.frame(s, anim, frame * ISO_FRAME_MS, facing);
        expect([ref.w, ref.h], `${id} ${anim}`).toEqual([def.size.w, def.size.h]);
        expect(atlas.pixels(ref).empty(), `${id} ${anim} ${frame} ${facing}`).toBe(false);
        const r = drawPadded(def, facing, anim, frame);
        for (let y = 0; y < r.height; y += 1) {
          for (let x = 0; x < r.width; x += 1) {
            const inside = x >= PAD && y >= PAD && x < PAD + def.size.w && y < PAD + def.size.h;
            if (!inside && r.alphaAt(x, y) !== 0) throw new Error(`${id} ${anim} ${frame} facing ${facing}: a pixel at (${x - PAD}, ${y - PAD}) is off its ${def.size.w} x ${def.size.h} frame`);
          }
        }
      }
    }
  });

  it('draws each state, each animation frame and each back drawing differently', () => {
    const bytes = (def: SpriteDef, facing: number, anim: string, frame: number): string => Buffer.from(drawPadded(def, facing, anim, frame).data).toString('base64');
    for (const id of FURNITURE_IDS) {
      const def = own(id);
      const seen = new Set<string>();
      for (const anim of Object.keys(def.frames)) for (let f = 0; f < (def.frames[anim] as number); f += 1) seen.add(bytes(def, 0, anim, f));
      const count = Object.values(def.frames).reduce((n, k) => n + k, 0);
      expect(seen.size, id).toBe(count);
      if (def.facings === 2) expect(bytes(def, 3, 'idle', 0), id).not.toBe(bytes(def, 0, 'idle', 0));
    }
  });

  it('names its states as the scene does, a missing state falling back to the built one', () => {
    expect(Object.keys(own('door').frames).sort()).toEqual(['idle', 'locked', 'open']);
    expect(Object.keys(own('drawbridge').frames).sort()).toEqual(['idle', 'raised']);
    expect(Object.keys(own('lever').frames).sort()).toEqual(['idle', 'on']);
    for (const trap of rows.filter((r) => r.category === 'trap')) expect(Object.keys(own(trap.id).frames).sort()).toEqual(['idle', 'sprung']);
    expect(Object.keys(own('cage_building').frames).sort()).toEqual(['back', 'front', 'idle']);
    const door = atlas.resolve('building:door');
    expect(atlas.frame(door, 'closed', 0, 0)).toEqual(atlas.frame(door, 'idle', 0, 0));
    const trap = atlas.resolve('building:spike_trap');
    expect(atlas.frame(trap, 'jammed', 0, 0)).toEqual(atlas.frame(trap, 'idle', 0, 0));
  });
});
