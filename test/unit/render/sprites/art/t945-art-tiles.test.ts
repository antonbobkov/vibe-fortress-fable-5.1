import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { ISO_FRAME_MS, ISO_OBJECT_PX, ISO_TILE_H } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { Palette } from '@render/palette';
import { CONSTRUCTION_TILES } from '@render/sprites/art/buildings-base';
import { refinedTileKeys, TILE_REFINEMENTS } from '@render/sprites/art/tiles';
import { SpriteAtlas } from '@render/sprites/atlas';
import { OUTLINE_COLOR, Raster, STEEP_OBJECT_BASIS, STEEP_TILE_BASIS, tileOrigin } from '@render/sprites/raster';
import { type SpriteDef, SPRITES } from '@render/sprites/registry';

const registry = loadContent();
const palette = new Palette(registry);
const masks = fontGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), glyphChars(registry));
const atlas = SpriteAtlas.build(registry, palette, null, { masks });

interface MaterialRow {
  readonly id: string;
  readonly class: string;
}
const materials = registry.table<MaterialRow>('materials');
const materialRows = materials.ids().map((id) => materials.byId(id) as MaterialRow);

const PAD = 24;

/** A frame drawn into a raster `PAD` px larger on every side, so a pixel off the frame shows. */
function drawPadded(def: SpriteDef, anim: string, frame: number): Raster {
  const r = new Raster(def.size.w + 2 * PAD, def.size.h + 2 * PAD);
  def.draw(r, { facing: 0, anim, frame, basis: STEEP_TILE_BASIS, object: STEEP_OBJECT_BASIS, origin: tileOrigin({ x: def.anchor.x + PAD, y: def.anchor.y + PAD }, STEEP_TILE_BASIS) });
  return r;
}

function draw(def: SpriteDef, anim: string, frame: number): Raster {
  const r = new Raster(def.size.w, def.size.h);
  def.draw(r, { facing: 0, anim, frame, basis: STEEP_TILE_BASIS, object: STEEP_OBJECT_BASIS, origin: tileOrigin(def.anchor, STEEP_TILE_BASIS) });
  return r;
}

const bytes = (r: Raster): string => Buffer.from(r.data).toString('base64');

function everyFrame(def: SpriteDef): { anim: string; frame: number }[] {
  const out: { anim: string; frame: number }[] = [];
  for (const anim of Object.keys(def.frames)) for (let frame = 0; frame < (def.frames[anim] as number); frame += 1) out.push({ anim, frame });
  return out;
}

/** Every key the batch defines: the tiles, the web, the scaffold and the constructions. */
const batch = SPRITES.all().filter((d) => d.key.startsWith('tile:') || d.key === 'fx:web' || d.key === 'building:scaffold' || Object.keys(CONSTRUCTION_TILES).some((id) => d.key === `building:${id}`));

/** The picture a tile of a material resolves to under the refinement chain. */
function pick(base: string, m: MaterialRow): string {
  return refinedTileKeys(base, m.id, m.class).find((k) => SPRITES.has(k)) as string;
}

describe('T-945 art: every tile, wall, floor and fluid variant', () => {
  it('builds every frame at its sprite size, draws each inside its frame and not empty', () => {
    expect(batch.length).toBeGreaterThan(90);
    for (const def of batch) {
      const s = atlas.resolve(def.key);
      expect(s.coverage, def.key).toBe('own');
      for (const { anim, frame } of everyFrame(def)) {
        const ref = atlas.frame(s, anim, frame * ISO_FRAME_MS, 0);
        expect([ref.w, ref.h], `${def.key} ${anim}`).toEqual([def.size.w, def.size.h]);
        expect(atlas.pixels(ref).empty(), `${def.key} ${anim} ${frame}`).toBe(false);
        const r = drawPadded(def, anim, frame);
        for (let y = 0; y < r.height; y += 1) {
          for (let x = 0; x < r.width; x += 1) {
            const inside = x >= PAD && y >= PAD && x < PAD + def.size.w && y < PAD + def.size.h;
            if (!inside && r.alphaAt(x, y) !== 0) throw new Error(`${def.key} ${anim} ${frame}: a pixel at (${x - PAD}, ${y - PAD}) is off its ${def.size.w} x ${def.size.h} frame`);
          }
        }
      }
    }
  });

  it('draws the same pictures every time, and each texture variant differently', () => {
    for (const def of batch) {
      const seen = new Set<string>();
      for (const { anim, frame } of everyFrame(def)) {
        const once = bytes(draw(def, anim, frame));
        expect(bytes(draw(def, anim, frame)), `${def.key} ${anim} ${frame}`).toBe(once);
        seen.add(`${anim}:${once}`);
      }
      expect(seen.size, def.key).toBe(everyFrame(def).length);
    }
  });

  it('keeps tile pictures in greys for their material (outlines dark), and the web in its own colour', () => {
    for (const def of batch) {
      expect(def.tint, def.key).toBe(def.key === 'fx:web' ? 'none' : 'material');
      expect(def.facings, def.key).toBe(1);
      if (def.tint !== 'material') continue;
      for (const { anim, frame } of everyFrame(def)) {
        const r = draw(def, anim, frame);
        for (let i = 0; i < r.width * r.height; i += 1) {
          if ((r.data[i * 4 + 3] as number) === 0) continue;
          const [cr, cg, cb] = [r.data[i * 4], r.data[i * 4 + 1], r.data[i * 4 + 2]];
          if ((cr !== cg || cg !== cb) && r.get(i % r.width, Math.floor(i / r.width)).c !== OUTLINE_COLOR) throw new Error(`${def.key} ${anim} ${frame}: pixel ${i} is not grey`);
        }
      }
    }
  });

  it('gives each block, floor, ramp and the cut the animations the terrain layer asks for', () => {
    for (const def of batch) {
      const k = def.key;
      if (k.startsWith('tile:wall/') || k.startsWith('tile:fortification/') || k.startsWith('tile:undiscovered/')) expect(Object.keys(def.frames).sort(), k).toEqual(['top', 'u', 'v']);
      else if (k.startsWith('tile:ramp/')) expect(Object.keys(def.frames).sort(), k).toEqual(['mu', 'mv', 'pu', 'pv']);
      else if (k === 'tile:floor/snow-edge' || k === 'tile:floor/snow-fringe') expect(Object.keys(def.frames), k).toEqual(Array.from({ length: 15 }, (_v, m) => `m${m + 1}`));
      // T-1223: a pool of rain water and its glint, tinted apart.
      else if (k === 'tile:floor/puddles') expect(Object.keys(def.frames), k).toEqual(['idle', 'glint']);
      else expect(Object.keys(def.frames), k).toEqual(['idle']);
      if (k.startsWith('tile:wall/') || k.startsWith('tile:cut/') || k.startsWith('tile:ramp/') || k.startsWith('tile:stair/')) expect([def.size, def.anchor], k).toEqual([{ w: 32, h: 34 }, { x: 16, y: 22 }]);
      if (k.startsWith('tile:floor/')) expect([def.size, def.anchor], k).toEqual([{ w: 32, h: 24 }, { x: 16, y: 12 }]);
    }
  });

  it('draws the floor surfaces the terrain layer already picks: cave moss, snow, mud and ash', () => {
    for (const surface of ['moss', 'snow', 'mud', 'ash']) expect(SPRITES.has(`tile:floor/${surface}`), surface).toBe(true);
  });

  it('refines a picture by material id, then class, then the base key', () => {
    expect(refinedTileKeys('tile:wall/rough', 'sand', 'soil')).toEqual(['tile:wall/rough/sand', 'tile:wall/rough/soil', 'tile:wall/rough']);
    expect(refinedTileKeys('tile:wall/rough', 'ice', 'ice')).toEqual(['tile:wall/rough/ice', 'tile:wall/rough']);
    expect(refinedTileKeys('tile:cut/section', null, null)).toEqual(['tile:cut/section']);
    for (const [base, by] of TILE_REFINEMENTS) {
      expect(SPRITES.has(base), base).toBe(true);
      for (const b of by) expect(SPRITES.has(`${base}/${b}`), `${base}/${b}`).toBe(true);
    }
  });

  it('gives every material class a natural wall, floor and cut can be of its own picture, and stone the base one', () => {
    const natural = ['soil', 'ore', 'gem', 'obsidian', 'ice', 'ward'];
    const rocks = materialRows.filter((m) => m.class === 'stone' || natural.includes(m.class));
    expect(rocks.length).toBeGreaterThan(50);
    for (const m of rocks) {
      for (const base of ['tile:wall/rough', 'tile:floor/rough', 'tile:cut/section']) {
        const key = pick(base, m);
        if (m.class === 'stone') expect(key, `${base} ${m.id}`).toBe(base);
        else expect(key, `${base} ${m.id}`).not.toBe(base);
      }
    }
    for (const id of ['sand', 'clay']) for (const base of ['tile:wall/rough', 'tile:floor/rough', 'tile:cut/section']) expect(pick(base, materials.byId(id) as MaterialRow)).toBe(`${base}/${id}`);
    // Every finish of the rocks that take one: smoothed and engraved walls and floors.
    for (const cls of ['ore', 'gem', 'obsidian', 'ward', 'ice']) {
      for (const base of ['tile:wall/smoothed', 'tile:wall/engraved', 'tile:floor/smoothed', 'tile:floor/engraved']) expect(SPRITES.has(`${base}/${cls}`), `${base}/${cls}`).toBe(true);
    }
  });

  it('gives built walls, floors and cuts of wood, metal and glass their own pictures', () => {
    for (const cls of ['wood', 'metal', 'glass']) {
      const m = materialRows.find((r) => r.class === cls) as MaterialRow;
      for (const base of ['tile:wall/constructed', 'tile:floor/constructed', 'tile:cut/section']) expect(pick(base, m), `${base} ${m.id}`).toBe(`${base}/${cls}`);
    }
    expect(pick('tile:ramp/constructed', materialRows.find((r) => r.class === 'wood') as MaterialRow)).toBe('tile:ramp/constructed/wood');
    for (const stair of ['up', 'down', 'updown']) {
      expect(pick(`tile:stair/${stair}`, materials.byId('oak') as MaterialRow)).toBe(`tile:stair/${stair}/wood`);
      expect(pick(`tile:stair/${stair}`, materials.byId('loam') as MaterialRow)).toBe(`tile:stair/${stair}/soil`);
      expect(pick(`tile:stair/${stair}`, materials.byId('granite') as MaterialRow)).toBe(`tile:stair/${stair}`);
    }
    expect(pick('tile:boulder/rough', materials.byId('bone') as MaterialRow)).toBe('tile:boulder/rough/bone');
    expect(SPRITES.has('tile:ramp/grass')).toBe(true);
  });

  it('draws ice and glass walls see-through with opaque shine, and every other wall solid', () => {
    const partial = (def: SpriteDef): { part: number; solid: number } => {
      let part = 0;
      let solid = 0;
      for (const face of ['top', 'u', 'v']) {
        const r = draw(def, face, 0);
        for (let i = 0; i < r.width * r.height; i += 1) {
          const a = r.data[i * 4 + 3] as number;
          if (a === 255) solid += 1;
          else if (a > 0) part += 1;
        }
      }
      return { part, solid };
    };
    for (const def of batch.filter((d) => d.key.startsWith('tile:wall/'))) {
      const { part, solid } = partial(def);
      if (/\/(ice|glass)$/.test(def.key)) {
        expect(part, def.key).toBeGreaterThan(solid);
        expect(solid, def.key).toBeGreaterThan(20);
      } else expect(part, def.key).toBe(0);
    }
  });

  it('hatches each cut in a pattern that repeats across neighbouring tiles, so the cut has no seam', () => {
    for (const def of batch.filter((d) => d.key.startsWith('tile:cut/'))) {
      // Nine cut tiles laid as the map lays them, each (16, 12) px from its neighbours.
      const one = draw(def, 'idle', 0);
      const r = new Raster(one.width + 64, one.height + 48);
      for (let v = 0; v < 3; v += 1) for (let u = 0; u < 3; u += 1) r.draw(one, 32 + (u - v) * 16, (u + v) * 12);
      const dark = (x: number, y: number): number | null => (r.alphaAt(x, y) === 0 ? null : (r.data[(y * r.width + x) * 4] as number));
      let compared = 0;
      for (let y = 0; y < r.height; y += 1) {
        for (let x = 0; x < r.width; x += 1) {
          const here = dark(x, y);
          if (here === null) continue;
          for (const [dx, dy] of [[16, 12], [-16, 12]] as const) {
            const there = dark(x + dx, y + dy);
            if (there === null) continue;
            compared += 1;
            if (there !== here) throw new Error(`${def.key}: (${x}, ${y}) and its neighbour's (${x + dx}, ${y + dy}) differ`);
          }
        }
      }
      expect(compared, def.key).toBeGreaterThan(20);
    }
    const looks = new Set(batch.filter((d) => d.key.startsWith('tile:cut/')).map((d) => bytes(draw(d, 'idle', 0))));
    expect(looks.size).toBe(batch.filter((d) => d.key.startsWith('tile:cut/')).length);
  });
});

describe('T-975 the planned constructions drawn by their tiles', () => {
  const buildings = registry.table<{ id: string; category: string }>('buildings');
  const constructions = buildings.ids().filter((id) => buildings.byId(id)?.category === 'construction');

  it('draws every construction row, as its tile picture', () => {
    expect(constructions.sort()).toEqual(Object.keys(CONSTRUCTION_TILES).sort());
    for (const id of constructions) {
      const s = atlas.resolve(`building:${id}`);
      expect(s.coverage, id).toBe('own');
      expect(s.via).toBe(`building:${id}`);
      const def = s.def as SpriteDef;
      const { key, anims } = CONSTRUCTION_TILES[id] as { key: string; anims: readonly string[] };
      const tile = SPRITES.get(key) as SpriteDef;
      const expected = new Raster(tile.size.w, tile.size.h);
      for (const anim of anims) tile.draw(expected, { facing: 0, anim, frame: 0, basis: STEEP_TILE_BASIS, object: STEEP_OBJECT_BASIS, origin: tileOrigin(tile.anchor, STEEP_TILE_BASIS) });
      expect(bytes(draw(def, 'idle', 0)), id).toBe(bytes(expected));
    }
  });

  it('draws a planned wall whole: its top and both sides', () => {
    const wall = draw(SPRITES.get('building:wall') as SpriteDef, 'idle', 0);
    const top = draw(SPRITES.get('tile:wall/constructed') as SpriteDef, 'top', 0);
    let more = 0;
    for (let i = 0; i < wall.width * wall.height; i += 1) if ((wall.data[i * 4 + 3] as number) > 0 && (top.data[i * 4 + 3] as number) === 0) more += 1;
    expect(more).toBeGreaterThan(100);
  });
});

describe('T-1002 the shared scaffold', () => {
  it('stands taller than a thing on its tile, outlined, in greys for the scaffold colour', () => {
    const def = SPRITES.get('building:scaffold') as SpriteDef;
    expect(atlas.resolve('building:scaffold').coverage).toBe('own');
    expect([def.facings, def.tint, def.frames]).toEqual([1, 'material', { idle: 1 }]);
    const r = draw(def, 'idle', 0);
    let top = r.height;
    let outlined = 0;
    for (let y = 0; y < r.height; y += 1) {
      for (let x = 0; x < r.width; x += 1) {
        if (r.alphaAt(x, y) === 0) continue;
        top = Math.min(top, y);
        if (r.get(x, y).c === OUTLINE_COLOR) outlined += 1;
      }
    }
    // The diamond's back corner is half a tile above the anchor; the back pole, set in from it, rises higher than a thing does.
    expect(def.anchor.y - ISO_TILE_H / 2 - top).toBeGreaterThan(ISO_OBJECT_PX);
    expect(outlined).toBeGreaterThan(30);
  });
});
