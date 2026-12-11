import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { Palette } from '@render/palette';
import {
  ammoKey,
  BLOOD_STAIN_VARIANTS,
  bloodStainKey,
  FLIGHT_DIRECTIONS,
  flightFrame,
  FLYING_SPELLS,
  NATURAL_SWINGS,
  SKELETON_PLANS,
  skeletonKey,
  SPELL_IDS,
  spellKey,
  SWING_CLASSES,
  swingKey,
  WEATHER_FX,
} from '@render/sprites/art/effects';
import { SpriteAtlas } from '@render/sprites/atlas';
import { Raster, STEEP_OBJECT_BASIS, STEEP_TILE_BASIS, tileOrigin } from '@render/sprites/raster';
import { drawnFacings, type SpriteDef, SPRITES } from '@render/sprites/registry';

const registry = loadContent();
const palette = new Palette(registry);
const masks = fontGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), glyphChars(registry));

const ids = (table: string): string[] => [...registry.table<{ id: string }>(table).ids()];

interface WeaponRow {
  readonly id: string;
  readonly weaponClass: string;
}
const weapons = registry.table<WeaponRow>('weapons');

/** The frames each key of the batch must have: animation -> count, and its frame size. */
const EXPECTED: [string, Record<string, number>, number, number][] = [
  ...ids('ammo').map((id): [string, Record<string, number>, number, number] => [ammoKey(id), { fly: 16 }, 24, 24]),
  ...ids('spells').map((id): [string, Record<string, number>, number, number] => {
    const flies = ['emberbolt', 'emberbolt_brimstone', 'firebloom', 'frostbind'].includes(id);
    const big = id === 'firebloom';
    return [spellKey(id), flies ? { cast: 4, fly: 4, trail: 4, impact: 6 } : { cast: 4, impact: 6 }, big ? 112 : 56, big ? 100 : 64];
  }),
  ...[...SWING_CLASSES, ...NATURAL_SWINGS].map((n): [string, Record<string, number>, number, number] => [`fx:swing/${n}`, { swing: 3 }, 44, 44]),
  ['fx:hit', { flash: 3 }, 28, 28],
  ['fx:ward/shell', { shell: 1 }, 56, 64],
  ['fx:ward/glance', { glance: 3 }, 56, 64],
  ...Array.from({ length: BLOOD_STAIN_VARIANTS }, (_v, i): [string, Record<string, number>, number, number] => [`fx:blood/${i}`, { stain: 1 }, 32, 24]),
  ['fx:blood/spray', { spray: 4 }, 28, 32],
  ...ids('bodyPlans').map((p): [string, Record<string, number>, number, number] => [skeletonKey(p), { idle: 1 }, 36, 28]),
  ['fx:weather/rain', { fall: 1, splash: 3 }, 14, 22],
  ['fx:weather/snow', { fall: 4 }, 11, 11],
  ['fx:weather/storm', { strike: 4 }, 44, 148],
  ['fx:fog/bank', { idle: 1 }, 64, 44],
  ['fx:veil/heat', { shimmer: 4 }, 36, 48],
  ['fx:veil/frost', { rime: 2 }, 36, 48],
  ['fx:blast', { burst: 6 }, 72, 80],
  ['fx:blast/rune', { burst: 6 }, 72, 80],
];

function draw(def: SpriteDef, anim: string, frame: number, facing: number): Raster {
  const r = new Raster(def.size.w, def.size.h);
  def.draw(r, { facing, anim, frame, basis: STEEP_TILE_BASIS, object: STEEP_OBJECT_BASIS, origin: tileOrigin(def.anchor, STEEP_TILE_BASIS) });
  return r;
}

/** Whether nothing is drawn on the frame's outermost pixels: the picture is not cut off. */
function insideFrame(r: Raster): boolean {
  for (let x = 0; x < r.width; x += 1) if (r.alphaAt(x, 0) > 0 || r.alphaAt(x, r.height - 1) > 0) return false;
  for (let y = 0; y < r.height; y += 1) if (r.alphaAt(0, y) > 0 || r.alphaAt(r.width - 1, y) > 0) return false;
  return true;
}

const same = (a: Raster, b: Raster): boolean => a.data.every((v, i) => v === b.data[i]);

/** Every drawn frame of a def: animation, frame, facing. */
function framesOf(def: SpriteDef): { anim: string; frame: number; facing: number }[] {
  const out: { anim: string; frame: number; facing: number }[] = [];
  for (const anim of Object.keys(def.frames)) for (let frame = 0; frame < (def.frames[anim] as number); frame += 1) for (const facing of drawnFacings(def.facings)) out.push({ anim, frame, facing });
  return out;
}

describe('T-955 effects art', () => {
  it('defines exactly the batch\'s keys, each with its animations and frame size', () => {
    const defined = SPRITES.all().map((d) => d.key);
    expect(defined.sort()).toEqual(EXPECTED.map((e) => e[0]).sort());
    for (const [key, frames, w, h] of EXPECTED) {
      const def = SPRITES.get(key) as SpriteDef;
      expect(def, key).toBeDefined();
      expect(def.frames, key).toEqual(frames);
      expect(def.size, key).toEqual({ w, h });
      expect(def.tint, key).toBe(key === 'fx:ammo/sling_stone' || key === 'fx:fog/bank' ? 'material' : 'none');
      expect(def.facings, key).toBe(key.startsWith('fx:swing/') || key === 'fx:ward/glance' ? 2 : 1);
    }
  });

  it('covers every row of its tables: spells, ammunition, body plans, melee weapon classes, weather states', () => {
    expect([...SPELL_IDS].sort()).toEqual(ids('spells').sort());
    expect([...FLYING_SPELLS].sort()).toEqual(['emberbolt', 'emberbolt_brimstone', 'firebloom', 'frostbind']);
    expect([...SKELETON_PLANS].sort()).toEqual(ids('bodyPlans').sort());
    expect(Object.keys(WEATHER_FX).sort()).toEqual(ids('weatherStates').sort());
    for (const list of Object.values(WEATHER_FX)) for (const key of list) expect(SPRITES.has(key), key).toBe(true);
    const ranged = new Set(['bow', 'crossbow', 'sling']);
    for (const id of weapons.ids()) {
      const cls = (weapons.byId(id) as WeaponRow).weaponClass;
      const key = swingKey(cls);
      expect(SPRITES.has(key), `${id} ${key}`).toBe(true);
      expect(key, id).toBe(ranged.has(cls) ? 'fx:swing/blow' : `fx:swing/${cls}`);
    }
    for (const id of ids('ammo')) expect(SPRITES.has(ammoKey(id)), id).toBe(true);
  });

  it('resolves every key through the atlas to its own art, every frame drawn', () => {
    const atlas = SpriteAtlas.build(registry, palette, null, { masks });
    for (const [key, frames, w, h] of EXPECTED) {
      const s = atlas.resolve(key);
      expect(s.coverage, key).toBe('own');
      for (const anim of Object.keys(frames)) {
        for (let f = 0; f < (frames[anim] as number); f += 1) {
          const ref = atlas.frame(s, anim, f * 125, 0);
          expect([ref.w, ref.h], key).toEqual([w, h]);
          expect(atlas.pixels(ref).empty(), `${key} ${anim} ${f}`).toBe(false);
        }
      }
    }
  });

  it('draws every frame inside its frame, differently from its neighbours, the same every time', () => {
    for (const [key] of EXPECTED) {
      const def = SPRITES.get(key) as SpriteDef;
      let last: Raster | null = null;
      for (const { anim, frame, facing } of framesOf(def)) {
        const r = draw(def, anim, frame, facing);
        const at = `${key} ${anim} ${frame} facing ${facing}`;
        expect(r.empty(), at).toBe(false);
        expect(insideFrame(r), `${at} is cut off`).toBe(true);
        expect(same(r, draw(def, anim, frame, facing)), at).toBe(true);
        if (last !== null) expect(same(r, last), `${at} repeats the frame before`).toBe(false);
        last = r;
      }
    }
  });

  it('picks the flight frame by screen direction, and the keys the layers ask for', () => {
    expect(FLIGHT_DIRECTIONS).toBe(16);
    expect(flightFrame(1, 0)).toBe(0);
    expect(flightFrame(0, 1)).toBe(4);
    expect(flightFrame(-1, 0)).toBe(8);
    expect(flightFrame(0, -1)).toBe(12);
    expect(flightFrame(1, 1)).toBe(2);
    expect(flightFrame(0, 0)).toBe(0);
    expect(swingKey(null, { name: 'bite', type: 'edge' })).toBe('fx:swing/bite');
    expect(swingKey(null, { name: 'claw', type: 'edge' })).toBe('fx:swing/claw');
    expect(swingKey(null, { name: 'gore', type: 'pierce' })).toBe('fx:swing/gore');
    expect(swingKey(null, { name: 'punch', type: 'blunt' })).toBe('fx:swing/blow');
    expect(swingKey(null, { name: 'touch', type: 'ember' })).toBe('fx:swing/blow');
    expect(swingKey('sword')).toBe('fx:swing/sword');
    expect(bloodStainKey(7)).toBe('fx:blood/1');
    expect(bloodStainKey(-1)).toBe('fx:blood/2');
  });

  it('turns a missile with its flight: the frames of opposite directions are mirror images', () => {
    for (const id of ['arrow', 'bolt']) {
      const def = SPRITES.get(ammoKey(id)) as SpriteDef;
      const right = draw(def, 'fly', 0, 0);
      const left = draw(def, 'fly', 8, 0);
      // Pointing left is pointing right mirrored, within a pixel of rounding (the frame is even-sized).
      const mirrored = right.flipped();
      let match = 0;
      let drawn = 0;
      for (let y = 0; y < left.height; y += 1) {
        for (let x = 0; x < left.width; x += 1) {
          if (left.alphaAt(x, y) === 0) continue;
          drawn += 1;
          if (mirrored.alphaAt(x, y) > 0 || mirrored.alphaAt(x + 1, y) > 0 || mirrored.alphaAt(x - 1, y) > 0) match += 1;
        }
      }
      expect(match / drawn, id).toBeGreaterThan(0.9);
    }
  });
});
