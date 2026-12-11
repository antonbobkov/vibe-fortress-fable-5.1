/**
 * T-1061, T-1062, T-1063, T-1064, T-1069: the graphical map's ground (23 § Graphical mode › Terrain
 * pictures, Fluids, fire and weather, Plants). Deep water is one colour, so a river sloshing between
 * levels 6 and 7 does not flicker; mud on outdoor grass is wet grass with puddles on some tiles, not
 * a brown field; snow is feathered at its edge, so a snowed chunk does not end in a straight line;
 * a tree or shrub on a snowed tile wears snow whatever the season; outdoor grass takes a smooth tone
 * that differs from its neighbours' by a step at most, not a quilt of tile-sized tints.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { FIXED_SCALE } from '@core/fixed';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import { valueNoise2 } from '@core/noise';
import type { Registry } from '@core/registry';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { GRASS_TINT_ALPHA, ISO_GRASS_TONE_STEPS, ISO_GRASS_TONE_STRENGTH, ISO_PUDDLE_ONE_IN, SURFACE_PATCH_PERIOD } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { RasterBackend } from '@render/iso/backend-raster';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, SpriteOp } from '@render/iso/draw-list';
import { waterLook } from '@render/iso/layers/fluids';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import type { Turn } from '@render/iso/projection';
import { blend, Palette, type Rgb } from '@render/palette';
import { treeAnim } from '@render/sprites/art/plants';
import { SNOW_SIDE } from '@render/sprites/art/tiles';
import { SpriteAtlas } from '@render/sprites/atlas';
import { SPRITES } from '@render/sprites/registry';
import { SurfaceVariety } from '@render/surface';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const mat = (id: string): number => registry.table('materials').index(id);

const W = 32;
const Z = 2;
const BIOME = 'temperate_grassland';

/** Every frame of the keys the tests read, by its id: `<key> <anim>`. */
const NAME_OF_FRAME = new Map<number, string>();
for (const key of ['tile:floor/grass', 'tile:floor/mud', 'tile:floor/snow', 'tile:floor/snow-edge', 'tile:floor/snow-fringe', 'tile:floor/puddles', 'tile:floor/rough/soil', 'tile:flowers/small', 'fluid:water-top', 'plant:oak', 'plant:bramble']) {
  const s = atlas.resolve(key);
  for (const [anim, n] of Object.entries(SPRITES.get(key)?.frames ?? {})) {
    for (let k = 0; k < n; k += 1) {
      const id = atlas.frame(s, anim, k * 125, 0).id;
      if (!NAME_OF_FRAME.has(id)) NAME_OF_FRAME.set(id, `${key} ${anim}`);
    }
  }
}
const nameOf = (op: SpriteOp): string => NAME_OF_FRAME.get(op.frame.id) ?? `frame ${op.frame.id}`;

interface Field {
  readonly world: World;
  readonly map: Map3D;
  at(x: number, y: number): number;
  build(turn?: Turn): { list: DrawList; camera: IsoCamera };
}

/**
 * An outdoor meadow on level 2 (loam floors with grass, loam below, open air above), in the
 * temperate grassland, at noon of the first day of spring; `setup` changes tiles before the world starts.
 */
function meadow(setup: (map: Map3D, at: (x: number, y: number) => number) => void = () => undefined): Field {
  const map = new Map3D(W, W, 5);
  const loam = mat('loam');
  const at = (x: number, y: number): number => map.index(x, y, Z);
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = loam;
    map.flags[i] = TileFlag.Discovered;
  }
  for (let y = 0; y < W; y += 1) {
    for (let x = 0; x < W; x += 1) {
      map.setKind(at(x, y), TileKind.Floor, loam);
      map.setFlag(at(x, y), TileFlag.Grass, true);
      for (let z = Z + 1; z < map.d; z += 1) map.setKind(map.index(x, y, z), TileKind.Open, 0);
      for (let z = Z; z < map.d; z += 1) map.setFlag(map.index(x, y, z), TileFlag.Outdoor, true);
    }
  }
  setup(map, at);
  const world = new World({ seed: 't1061', registry, map, startTick: START_HOUR * TICKS_PER_HOUR + 6 * TICKS_PER_HOUR });
  world.init();
  world.readers.register('03', { spec: () => ({ biome: BIOME }), charges: () => [] });
  return {
    world,
    map,
    at,
    build(turn: Turn = 0) {
      const camera = new IsoCamera(world.readers.map);
      camera.resize(1200, 800);
      camera.centreOn(W / 2, W / 2, Z);
      camera.turnBy(turn);
      const list = new IsoRenderer({ registry, palette, atlas }).build({ readers: world.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0 });
      return { list, camera };
    },
  };
}

/** The static sprite ops anchored at a tile's top centre on the meadow's level, in order. */
function opsAt(f: Field, b: { list: DrawList; camera: IsoCamera }, x: number, y: number): SpriteOp[] {
  const p = b.camera.projection;
  const { u, v } = p.viewOf(x, y);
  const c = p.projectView(u + 0.5, v + 0.5, Z);
  const out: SpriteOp[] = [];
  for (const level of b.list.levels) {
    if (level.z !== Z) continue;
    for (const layer of level.layers) for (const op of layer.ops) if (op.kind === 'sprite' && op.x === c.sx && op.y === c.sy) out.push(op);
  }
  void f;
  return out;
}
const namesAt = (f: Field, b: { list: DrawList; camera: IsoCamera }, x: number, y: number): string[] => opsAt(f, b, x, y).map(nameOf);

const red = (c: Rgb): number => (c >> 16) & 255;
const green = (c: Rgb): number => (c >> 8) & 255;
const blue = (c: Rgb): number => c & 255;
const dist = (a: Rgb, b: Rgb): number => Math.max(Math.abs(red(a) - red(b)), Math.abs(green(a) - green(b)), Math.abs(blue(a) - blue(b)));

/** The pixels of a frame that are drawn, as [x, y, colour]. */
function drawn(op: SpriteOp): [number, number, Rgb][] {
  const r = atlas.pixels(op.frame);
  const out: [number, number, Rgb][] = [];
  for (let y = 0; y < r.height; y += 1) for (let x = 0; x < r.width; x += 1) if (r.alphaAt(x, y) > 0) out.push([x, y, r.get(x, y).c]);
  return out;
}

describe('T-1061 deep water is one colour', () => {
  it('draws levels 6 and 7 within a few percent of each other, and the shallows bright', () => {
    const six = waterLook(palette, 6);
    const seven = waterLook(palette, 7);
    const two = waterLook(palette, 2);
    expect(dist(six.tint, seven.tint)).toBeLessThanOrEqual(8);
    expect(Math.abs(six.alpha - seven.alpha)).toBeLessThanOrEqual(0.03);
    expect(dist(two.tint, seven.tint)).toBeGreaterThan(60);
    // The bands of the glyph ramp, 5–6 and 7, were 72 apart in blue.
    expect(dist(palette.color('water_3'), palette.color('water_7'))).toBeGreaterThan(60);
    // Deep water darkens a little with depth, never lightens.
    expect(blue(waterLook(palette, 5).tint)).toBeGreaterThanOrEqual(blue(six.tint));
    expect(blue(six.tint)).toBeGreaterThanOrEqual(blue(seven.tint));
  });

  it('draws a river tile at level 6 beside one at level 7 in nearly the same colour', () => {
    const f = meadow((map, at) => {
      map.fluid[at(10, 10)] = 6;
      map.fluid[at(11, 10)] = 7;
      map.fluid[at(12, 10)] = 2;
    });
    const b = f.build();
    // The surface stands over the floor by its level: found by its column, not its anchor.
    const top = (x: number): SpriteOp => {
      const p = b.camera.projection;
      const { u, v } = p.viewOf(x, 10);
      const c = p.projectView(u + 0.5, v + 0.5, Z);
      const ops = b.list.levels.filter((l) => l.z === Z).flatMap((l) => l.layers.flatMap((layer) => layer.ops));
      return ops.find((op) => op.kind === 'sprite' && op.x === c.sx && op.y < c.sy && op.y > c.sy - 12 && nameOf(op).startsWith('fluid:water-top')) as SpriteOp;
    };
    expect(dist(top(10).tint as Rgb, top(11).tint as Rgb)).toBeLessThanOrEqual(8);
    expect(dist(top(12).tint as Rgb, top(11).tint as Rgb)).toBeGreaterThan(60);
  });
});

describe('T-1062 mud on outdoor grass is wet grass', () => {
  it('draws a muddy grass tile as darker grass, and a muddy bare soil tile as mud', () => {
    const f = meadow((map, at) => {
      for (let x = 4; x < 28; x += 1) map.setFlag(at(x, 8), TileFlag.Mud, true);
      map.setFlag(at(20, 20), TileFlag.Grass, false);
      map.setFlag(at(20, 20), TileFlag.Mud, true);
    });
    const b = f.build();
    const dry = opsAt(f, b, 10, 12)[0] as SpriteOp;
    const wet = opsAt(f, b, 10, 8)[0] as SpriteOp;
    expect(nameOf(wet)).toMatch(/^tile:floor\/grass /);
    expect(red(wet.tint as Rgb) + green(wet.tint as Rgb) + blue(wet.tint as Rgb)).toBeLessThan(red(dry.tint as Rgb) + green(dry.tint as Rgb) + blue(dry.tint as Rgb));
    expect(green(wet.tint as Rgb)).toBeGreaterThan(red(wet.tint as Rgb));
    expect(namesAt(f, b, 20, 20)[0]).toMatch(/^tile:floor\/mud /);
    // The mud's puddles on about one wet tile in three, by tile hash.
    let puddled = 0;
    for (let x = 4; x < 28; x += 1) if (namesAt(f, b, x, 8).some((n) => n.startsWith('tile:floor/puddles'))) puddled += 1;
    expect(puddled).toBeGreaterThan(24 / ISO_PUDDLE_ONE_IN / 3);
    expect(puddled).toBeLessThan((24 / ISO_PUDDLE_ONE_IN) * 2);
  });

  it('draws mostly green pixels on a wet meadow, and brown on wet bare soil', () => {
    const f = meadow((map, at) => {
      for (let y = 0; y < W; y += 1) for (let x = 0; x < W; x += 1) map.setFlag(at(x, y), TileFlag.Mud, true);
      for (let y = 18; y < 22; y += 1) for (let x = 18; x < 22; x += 1) map.setFlag(at(x, y), TileFlag.Grass, false);
    });
    const b = f.build();
    const r = new RasterBackend(atlas).draw(b.list);
    const share = (x: number, y: number): number => {
      const p = b.camera.projection;
      const { u, v } = p.viewOf(x, y);
      const c = p.projectView(u + 0.5, v + 0.5, Z);
      const s = b.camera.toScreen(c.sx, c.sy);
      let greenish = 0;
      let n = 0;
      for (let dy = -4; dy <= 4; dy += 1) {
        for (let dx = -8; dx <= 8; dx += 1) {
          const px = r.get(Math.round(s.x) + dx, Math.round(s.y) + dy).c;
          n += 1;
          if (green(px) > red(px)) greenish += 1;
        }
      }
      return greenish / n;
    };
    let meadowShare = 0;
    for (let x = 4; x < 12; x += 1) meadowShare += share(x, 6) / 8;
    expect(meadowShare).toBeGreaterThan(0.7);
    expect(share(20, 20)).toBeLessThan(0.1);
  });
});

describe('T-1063 snow is feathered at its edge', () => {
  /** A meadow with a snowed square, x and y 12 … 19. */
  const snowed = (): Field =>
    meadow((map, at) => {
      for (let y = 12; y < 20; y += 1) for (let x = 12; x < 20; x += 1) map.setFlag(at(x, y), TileFlag.Snow, true);
    });

  it('draws snow pixels on an unsnowed tile beside snow, and none on one far from it', () => {
    const f = snowed();
    const b = f.build();
    const beside = opsAt(f, b, 20, 15);
    const fringe = beside.find((op) => nameOf(op).startsWith('tile:floor/snow-fringe'));
    expect(fringe).toBeDefined();
    expect(fringe?.tint).toBe(palette.color('snow_white'));
    const px = drawn(fringe as SpriteOp);
    expect(px.length).toBeGreaterThan(20);
    // Some of the tile's diamond only: a fringe, not a cover.
    expect(px.length).toBeLessThan(32 * 24 * 0.3);
    expect(namesAt(f, b, 25, 15).filter((n) => n.includes('snow'))).toEqual([]);
    expect(namesAt(f, b, 25, 15)[0]).toMatch(/^tile:floor\/grass /);
  });

  it('draws a snowed tile at the edge as its grass with a cover thinning toward the grass, one inside as snow', () => {
    const f = snowed();
    const b = f.build();
    const edge = namesAt(f, b, 19, 15);
    expect(edge[0]).toMatch(/^tile:floor\/grass /);
    expect(edge.some((n) => n.startsWith('tile:floor/snow-edge'))).toBe(true);
    const cover = opsAt(f, b, 19, 15).find((op) => nameOf(op).startsWith('tile:floor/snow-edge')) as SpriteOp;
    const covered = drawn(cover).length;
    expect(covered).toBeGreaterThan(32 * 24 * 0.3);
    expect(namesAt(f, b, 15, 15)).toEqual([expect.stringMatching(/^tile:floor\/snow /)]);
  });

  it('thins the edge toward the side the grass lies on, as the camera turns', () => {
    const f = snowed();
    // The grass is at +x of tile (19, 15): its view side by turn.
    const want: Record<Turn, number> = { 0: SNOW_SIDE.pu, 1: SNOW_SIDE.pv, 2: SNOW_SIDE.mu, 3: SNOW_SIDE.mv };
    for (const turn of [0, 1, 2, 3] as Turn[]) {
      const b = f.build(turn);
      const cover = namesAt(f, b, 19, 15).find((n) => n.startsWith('tile:floor/snow-edge'));
      expect(cover, `turn ${turn}`).toBe(`tile:floor/snow-edge m${want[turn]}`);
    }
  });

  it('draws the fringe and the cover so the snow changes over across the edge, not on it', () => {
    // Along the edge, the snowed side keeps more snow than the grass side, and both some of each.
    const snowPx = (name: string): number => {
      const s = atlas.resolve(name.split(' ')[0] as string);
      let n = 0;
      for (let k = 0; k < 3; k += 1) n += drawn({ kind: 'sprite', frame: atlas.frame(s, name.split(' ')[1] as string, k * 125, 0), x: 0, y: 0, tint: null, alpha: 1 } as unknown as SpriteOp).length;
      return n / 3;
    };
    const fringe = snowPx(`tile:floor/snow-fringe m${SNOW_SIDE.mu}`);
    const edge = snowPx(`tile:floor/snow-edge m${SNOW_SIDE.pu}`);
    const whole = 32 * 24 * 0.66;
    expect(fringe).toBeGreaterThan(0.05 * whole);
    expect(edge).toBeGreaterThan(fringe * 2);
    expect(edge).toBeLessThan(whole);
  });
});

describe('T-1064 trees and shrubs wear snow on a snowed tile', () => {
  const white = (op: SpriteOp): number => drawn(op).filter(([, , c]) => red(c) > 200 && green(c) > 200 && blue(c) > 200).length;

  it('draws a tree on a snowed tile in spring with white on its crown, and one on an unsnowed tile with none', () => {
    const f = meadow((map, at) => {
      map.setKind(at(8, 8), TileKind.Tree, mat('oak'));
      map.setKind(at(14, 8), TileKind.Tree, mat('oak'));
      map.setFlag(at(14, 8), TileFlag.Snow, true);
      map.setKind(at(20, 8), TileKind.Shrub, mat('bramble'));
      map.setFlag(at(20, 8), TileFlag.Snow, true);
    });
    expect(f.world.readers.calendar.season).toBe(0);
    const b = f.build();
    const plant = (x: number, key: string): SpriteOp => opsAt(f, b, x, 8).find((op) => nameOf(op).startsWith(key)) as SpriteOp;
    const bare = plant(8, 'plant:oak');
    const snowedTree = plant(14, 'plant:oak');
    expect(nameOf(bare)).toMatch(/^plant:oak spring-[ab]$/);
    expect(nameOf(snowedTree)).toMatch(/^plant:oak spring-[ab]-snow$/);
    expect(white(bare)).toBe(0);
    expect(white(snowedTree)).toBeGreaterThan(10);
    // The snow lies on the crown, above the trunk's foot.
    const crown = drawn(snowedTree).filter(([, y, c]) => red(c) > 200 && green(c) > 200 && blue(c) > 200 && y < 30);
    expect(crown.length).toBeGreaterThan(10);
    expect(nameOf(plant(20, 'plant:bramble'))).toMatch(/^plant:bramble snow-(fruit|bare)$/);
  });

  it('keeps the winter look in winter, snowed or not', () => {
    expect(treeAnim(3, 0, true)).toBe(treeAnim(3, 0));
    expect(treeAnim(1, 1, true)).toBe('summer-b-snow');
  });
});

describe('T-1069 outdoor grass takes a smooth tone, not a quilt', () => {
  const surface = new SurfaceVariety(registry, palette);
  surface.setBiome(BIOME);
  const base = palette.color('grass_green');
  const tints = (registry.table<{ id: string; surface?: { grassTints: string[] } }>('biomes').byId(BIOME)?.surface?.grassTints ?? []).map((id) => palette.color(id));

  it('differs from its neighbours by a little, where the glyph map\'s tints jump tile by tile', () => {
    // The changes of colour between neighbouring tiles of a wide meadow, the tone's and the glyph map's.
    const hash = (x: number, y: number): number => (Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663)) >>> 0;
    const tone: number[] = [];
    const glyph: number[] = [];
    for (let y = 0; y < 150; y += 1) {
      for (let x = 0; x < 150; x += 1) {
        const c = surface.grassTone(base, x, y);
        tone.push(dist(c, surface.grassTone(base, x + 1, y)), dist(c, surface.grassTone(base, x, y + 1)));
        glyph.push(dist(surface.grass(base, x, y, hash(x, y)).fg, surface.grass(base, x + 1, y, hash(x + 1, y)).fg));
      }
    }
    const at = (a: number[], p: number): number => a.sort((m, n) => m - n)[Math.floor(a.length * p)] as number;
    // Most neighbours alike or a step apart; the steepest slope of the patch field a few steps.
    let tintGap = 0;
    for (let k = 0; k + 1 < tints.length; k += 1) tintGap = Math.max(tintGap, dist(tints[k] as Rgb, tints[k + 1] as Rgb));
    const step = (tintGap * GRASS_TINT_ALPHA * ISO_GRASS_TONE_STRENGTH) / ISO_GRASS_TONE_STEPS;
    expect(at(tone, 0.5)).toBeLessThanOrEqual(Math.ceil(step));
    expect(at(tone, 0.99)).toBeLessThanOrEqual(Math.ceil(step * 3));
    expect(Math.max(...tone)).toBeLessThanOrEqual(Math.ceil(step * 5));
    // The glyph map's per-tile strengths: a quilt.
    expect(at(glyph, 0.5)).toBeGreaterThan(at(tone, 0.5) * 2);
    expect(at(glyph, 0.9)).toBeGreaterThan(at(tone, 0.9) * 3);
  });

  it('changes over across a patch edge over several tiles, not on one tile edge', () => {
    // Along a row, find where the patch field crosses from one tint's band into the next.
    const n = tints.length;
    const band = (x: number, y: number): number => Math.min(n - 1, Math.floor((valueNoise2(0x2c1b3c6d, x, y, SURFACE_PATCH_PERIOD, 1) * n) / FIXED_SCALE));
    let found = false;
    for (let y = 0; y < 60 && !found; y += 1) {
      for (let x = 4; x < 100 && !found; x += 1) {
        if (band(x, y) === band(x + 1, y)) continue;
        found = true;
        // The tones on either side of the band's edge differ by a step or so; the change spans at least 3 tiles.
        const tones = [-3, -2, -1, 0, 1, 2, 3, 4].map((d) => surface.grassTone(base, x + d, y));
        const changes = tones.slice(1).filter((c, k) => c !== tones[k]).length;
        expect(changes).toBeGreaterThanOrEqual(3);
      }
    }
    expect(found).toBe(true);
  });

  it('draws a tile deep in a patch in that patch\'s tint at the tone\'s strength', () => {
    const n = tints.length;
    for (let y = 0; y < 80; y += 1) {
      for (let x = 0; x < 80; x += 1) {
        const q = (valueNoise2(0x2c1b3c6d, x, y, SURFACE_PATCH_PERIOD, 1) * n) / FIXED_SCALE - 0.5;
        const j = Math.round(q);
        if (Math.abs(q - j) > 0.5 / ISO_GRASS_TONE_STEPS || j < 0 || j >= n) continue;
        expect(surface.grassTone(base, x, y)).toBe(blend(base, tints[j] as Rgb, GRASS_TINT_ALPHA * ISO_GRASS_TONE_STRENGTH));
      }
    }
  });

  it('is the colour the terrain layer draws outdoor grass in, flowers and all', () => {
    const f = meadow();
    const b = f.build();
    for (let x = 2; x < 30; x += 3) {
      const op = opsAt(f, b, x, 9)[0] as SpriteOp;
      expect(nameOf(op)).toMatch(/^tile:floor\/grass /);
      expect(op.tint).toBe(surface.grassTone(base, x, 9));
    }
  });
});
