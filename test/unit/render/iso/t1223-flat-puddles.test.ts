/**
 * T-1223: after a thaw the meadow was dotted with blue pebbles: each pool of rain water was a light,
 * saturated oval with a dark lip, drawn as an item is (23 § Graphical mode › Terrain pictures). A
 * pool is now flat: one shade with no lip, darker than its ground (on wet grass the grass leaning
 * `ISO_PUDDLE_WATER_MIX` toward `water_1`, on a farm plot's mud the mud's own colour), at
 * `ISO_PUDDLE_ALPHA`, with a short glint in `water_1` lightened; and fewer, one wet grass tile in 24
 * and one mud tile in 9.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { ISO_MUD_PUDDLE_ONE_IN, ISO_PUDDLE_ALPHA, ISO_PUDDLE_GLINT_LIGHT, ISO_PUDDLE_ONE_IN, ISO_PUDDLE_WATER_MIX } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette, type Rgb } from '@render/palette';
import { POOL_LEVEL } from '@render/sprites/art/tiles';
import { SpriteAtlas } from '@render/sprites/atlas';
import { mix } from '@render/sprites/raster';
import { SPRITES } from '@render/sprites/registry';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const loam = registry.table('materials').index('loam');

const W = 48;
const Z = 2;
const PUDDLES = 'tile:floor/puddles';

/** The frame ids of a key's animation. */
function framesOf(key: string, anim: string): Set<number> {
  const out = new Set<number>();
  for (let k = 0; k < (SPRITES.get(key)?.frames[anim] ?? 0); k += 1) out.add(atlas.frame(atlas.resolve(key), anim, k * 125, 0).id);
  return out;
}
const POOL = framesOf(PUDDLES, 'idle');
const GLINT = framesOf(PUDDLES, 'glint');
const GRASS = framesOf('tile:floor/grass', 'idle');
const MUD = framesOf('tile:floor/mud', 'idle');

/** An outdoor loam field on level 2 at noon, every floor under mud: wet grass on rows below 24, bare mud from row 24. */
function field(): { list: DrawList; camera: IsoCamera } {
  const map = new Map3D(W, W, 5);
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = loam;
    map.flags[i] = TileFlag.Discovered;
  }
  for (let y = 0; y < W; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const i = map.index(x, y, Z);
      map.setKind(i, TileKind.Floor, loam);
      map.setFlag(i, TileFlag.Grass, y < W / 2);
      map.setFlag(i, TileFlag.Mud, true);
      for (let z = Z + 1; z < map.d; z += 1) map.setKind(map.index(x, y, z), TileKind.Open, 0);
      for (let z = Z; z < map.d; z += 1) map.setFlag(map.index(x, y, z), TileFlag.Outdoor, true);
    }
  }
  const world = new World({ seed: 't1223', registry, map, startTick: START_HOUR * TICKS_PER_HOUR + 6 * TICKS_PER_HOUR });
  world.init();
  world.readers.register('03', { spec: () => ({ biome: 'temperate_grassland' }), charges: () => [] });
  const camera = new IsoCamera(world.readers.map);
  camera.resize(4000, 3000);
  camera.centreOn(W / 2, W / 2, Z);
  const list = new IsoRenderer({ registry, palette, atlas }).build({ readers: world.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0 });
  return { list, camera };
}

/** The static sprite ops anchored at a tile's top centre on level 2, in drawing order. */
function opsAt(b: { list: DrawList; camera: IsoCamera }, x: number, y: number): SpriteOp[] {
  const p = b.camera.projection;
  const { u, v } = p.viewOf(x, y);
  const c = p.projectView(u + 0.5, v + 0.5, Z);
  const out: SpriteOp[] = [];
  for (const level of b.list.levels) {
    if (level.z !== Z) continue;
    for (const layer of level.layers) for (const op of layer.ops) if (op.kind === 'sprite' && op.x === c.sx && op.y === c.sy) out.push(op);
  }
  return out;
}

const luma = (c: Rgb): number => 0.3 * ((c >> 16) & 255) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255);

/** A frame's opaque pixels' grey levels, by level. */
function levelsOf(anim: string, k: number): Map<number, number> {
  const r = atlas.pixels(atlas.frame(atlas.resolve(PUDDLES), anim, k * 125, 0));
  const levels = new Map<number, number>();
  for (let y = 0; y < r.height; y += 1) for (let x = 0; x < r.width; x += 1) if (r.alphaAt(x, y) > 0) levels.set(r.get(x, y).c & 255, (levels.get(r.get(x, y).c & 255) ?? 0) + 1);
  return levels;
}

describe('T-1223 a pool of rain water is a flat wet patch, not a pebble', () => {
  it('the pool is one flat shade with no lip, and its glint a short line at full light inside it', () => {
    const frames = SPRITES.get(PUDDLES)?.frames ?? {};
    expect(frames['glint']).toBe(frames['idle']);
    for (let k = 0; k < (frames['idle'] ?? 0); k += 1) {
      const pool = levelsOf('idle', k);
      expect([...pool.keys()], `frame ${k}`).toEqual([Math.round(POOL_LEVEL * 255)]);
      const glint = levelsOf('glint', k);
      expect([...glint.keys()], `frame ${k}`).toEqual([255]);
      const n = glint.get(255) as number;
      expect(n, `frame ${k}`).toBeGreaterThan(0);
      expect(n, `frame ${k}`).toBeLessThan((pool.get(Math.round(POOL_LEVEL * 255)) as number) / 4);
    }
  });

  const b = field();
  const tiles = (y0: number, y1: number): SpriteOp[][] => {
    const out: SpriteOp[][] = [];
    for (let y = y0; y < y1; y += 1) for (let x = 2; x < W - 2; x += 1) out.push(opsAt(b, x, y));
    return out;
  };
  const grass = tiles(2, W / 2 - 2);
  const mud = tiles(W / 2 + 2, W - 2);
  const water = palette.color('water_1');

  it('on wet grass the pool is the grass leaning toward the water, darker than the grass, with a light blue glint', () => {
    let pools = 0;
    for (const ops of grass) {
      const pool = ops.find((op) => POOL.has(op.frame.id));
      if (pool === undefined) continue;
      pools += 1;
      const ground = ops.find((op) => GRASS.has(op.frame.id)) as SpriteOp;
      expect(pool.tint).toBe(mix(ground.tint as Rgb, water, ISO_PUDDLE_WATER_MIX));
      expect(pool.alpha).toBe(ISO_PUDDLE_ALPHA);
      expect(luma(pool.tint as Rgb) * POOL_LEVEL).toBeLessThan(luma(ground.tint as Rgb) * 0.7);
      const glint = ops.find((op) => GLINT.has(op.frame.id)) as SpriteOp;
      expect(glint.tint).toBe(mix(water, 0xffffff, ISO_PUDDLE_GLINT_LIGHT));
      expect(ops.indexOf(glint)).toBeGreaterThan(ops.indexOf(pool));
    }
    expect(pools).toBeGreaterThan(grass.length / ISO_PUDDLE_ONE_IN / 2);
    expect(pools).toBeLessThan((grass.length / ISO_PUDDLE_ONE_IN) * 1.5);
  });

  it('on mud the pool is the mud\'s own colour, darkened, not blue or grey', () => {
    let pools = 0;
    for (const ops of mud) {
      const pool = ops.find((op) => POOL.has(op.frame.id));
      if (pool === undefined) continue;
      pools += 1;
      const ground = ops.find((op) => MUD.has(op.frame.id)) as SpriteOp;
      expect(pool.tint).toBe(ground.tint);
    }
    expect(pools).toBeGreaterThan(mud.length / ISO_MUD_PUDDLE_ONE_IN / 2);
    expect(pools).toBeLessThan((mud.length / ISO_MUD_PUDDLE_ONE_IN) * 1.5);
  });

  it('fewer pools: one wet grass tile in 24, one mud tile in 9', () => {
    expect(ISO_PUDDLE_ONE_IN).toBe(24);
    expect(ISO_MUD_PUDDLE_ONE_IN).toBe(9);
  });
});
