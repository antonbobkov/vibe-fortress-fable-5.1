/**
 * T-1075: the snow's coming and going staggered on the graphical map (23 § Graphical mode › Terrain
 * pictures). 06 covers or melts a chunk in one tick; the renderer shows each tile's new snow at its
 * own stage within `ISO_SNOW_STAGGER_TICKS`, so a 16 × 16 block does not turn white in one frame,
 * builds the chunk's level again at each stage's tick and not between, and a fresh renderer draws
 * the snow as it lies.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { CHUNK_SIZE, START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { ISO_SNOW_STAGGER_STAGES, ISO_SNOW_STAGGER_TICKS } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { snowStage, stageTick } from '@render/iso/snow-stagger';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { SPRITES } from '@render/sprites/registry';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const loam = registry.table('materials').index('loam');

const W = 32;
const Z = 2;

/** The frames of the snow's floor pictures (its cover and its edge's), by id. */
const SNOW_FRAMES = new Set<number>();
for (const key of ['tile:floor/snow', 'tile:floor/snow-edge']) {
  const s = atlas.resolve(key);
  for (const [anim, n] of Object.entries(SPRITES.get(key)?.frames ?? {})) for (let k = 0; k < n; k += 1) SNOW_FRAMES.add(atlas.frame(s, anim, k * 125, 0).id);
}

/** An outdoor meadow on level 2, 32 × 32 (two chunks a side), with open air above. */
function meadow(): { world: World; map: Map3D; at: (x: number, y: number) => number } {
  const map = new Map3D(W, W, 5);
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
  const world = new World({ seed: 't1075', registry, map, startTick: START_HOUR * TICKS_PER_HOUR + 6 * TICKS_PER_HOUR });
  world.init();
  world.readers.register('03', { spec: () => ({ biome: 'temperate_grassland' }), charges: () => [] });
  return { world, map, at };
}

function camera(world: World): IsoCamera {
  const c = new IsoCamera(world.readers.map);
  c.resize(1200, 800);
  c.centreOn(W / 2, W / 2, Z);
  return c;
}

const frame = (r: IsoRenderer, world: World, cam: IsoCamera): DrawList =>
  r.build({ readers: world.readers, view: { reducedMotion: true }, camera: cam, marks: [], animMs: 0 });

/** The tiles of chunk (0, 0) on the meadow's level that the list draws snow on (its cover, or a snowed edge's). */
function snowedTiles(list: DrawList, cam: IsoCamera): Set<string> {
  const p = cam.projection;
  const at = new Map<string, string>();
  for (let y = 0; y < CHUNK_SIZE; y += 1) {
    for (let x = 0; x < CHUNK_SIZE; x += 1) {
      const { u, v } = p.viewOf(x, y);
      const c = p.projectView(u + 0.5, v + 0.5, Z);
      at.set(`${c.sx},${c.sy}`, `${x},${y}`);
    }
  }
  const out = new Set<string>();
  for (const level of list.levels) {
    if (level.z !== Z) continue;
    for (const layer of level.layers) {
      for (const op of layer.ops) {
        if (op.kind !== 'sprite' || !SNOW_FRAMES.has(op.frame.id)) continue;
        const tile = at.get(`${op.x},${op.y}`);
        if (tile !== undefined) out.add(tile);
      }
    }
  }
  return out;
}

/** 06 covers chunk (0, 0) on the meadow's level: its tiles snowed, and the events of that tick. */
function cover(map: Map3D, at: (x: number, y: number) => number, snow = true): GameEvent[] {
  const tiles: number[] = [];
  for (let y = 0; y < CHUNK_SIZE; y += 1) {
    for (let x = 0; x < CHUNK_SIZE; x += 1) {
      map.setFlag(at(x, y), TileFlag.Snow, snow);
      tiles.push(at(x, y));
    }
  }
  const perLevel = (W / CHUNK_SIZE) ** 2;
  return [
    { type: 'TilesChanged', tiles },
    { type: 'SnowCoverChanged', chunks: [Z * perLevel] },
  ] as unknown as GameEvent[];
}

const stepTo = (world: World, tick: number): void => {
  while (world.readers.calendar.tick < tick) world.step();
};

const ALL = CHUNK_SIZE * CHUNK_SIZE;

describe('T-1075 the snow comes and goes tile by tile', () => {
  it('draws some tiles of a covered chunk snowed and some not within the window, and every one after it', () => {
    const { world, map, at } = meadow();
    const cam = camera(world);
    const r = new IsoRenderer({ registry, palette, atlas });
    expect(snowedTiles(frame(r, world, cam), cam).size).toBe(0);
    const t0 = world.readers.calendar.tick;
    r.onEvents(cover(map, at));
    // At once: none yet.
    expect(snowedTiles(frame(r, world, cam), cam).size).toBe(0);
    const seen: number[] = [];
    for (let s = 1; s <= ISO_SNOW_STAGGER_STAGES; s += 1) {
      stepTo(world, stageTick(t0, s));
      const snowed = snowedTiles(frame(r, world, cam), cam);
      seen.push(snowed.size);
      // Each tile snowed is of a stage reached.
      for (const t of snowed) {
        const [x, y] = t.split(',').map(Number) as [number, number];
        expect(snowStage(x, y, Z)).toBeLessThanOrEqual(s);
      }
    }
    expect(seen[0]).toBeGreaterThan(0);
    expect(seen[0]).toBeLessThan(ALL);
    for (let s = 1; s < seen.length; s += 1) expect(seen[s]).toBeGreaterThan(seen[s - 1] as number);
    expect(seen[seen.length - 1]).toBe(ALL);
    expect(stageTick(t0, ISO_SNOW_STAGGER_STAGES)).toBe(t0 + ISO_SNOW_STAGGER_TICKS);
  });

  it('melts a chunk the same way: its tiles lose their snow at their stages', () => {
    const { world, map, at } = meadow();
    for (let y = 0; y < CHUNK_SIZE; y += 1) for (let x = 0; x < CHUNK_SIZE; x += 1) map.setFlag(at(x, y), TileFlag.Snow, true);
    const cam = camera(world);
    const r = new IsoRenderer({ registry, palette, atlas });
    expect(snowedTiles(frame(r, world, cam), cam).size).toBe(ALL);
    const t0 = world.readers.calendar.tick;
    r.onEvents(cover(map, at, false));
    expect(snowedTiles(frame(r, world, cam), cam).size).toBe(ALL);
    stepTo(world, stageTick(t0, 1));
    const first = snowedTiles(frame(r, world, cam), cam).size;
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(ALL);
    stepTo(world, t0 + ISO_SNOW_STAGGER_TICKS);
    expect(snowedTiles(frame(r, world, cam), cam).size).toBe(0);
  });

  it('shows the last stage of a chunk though the next hour\'s snow is heard before a frame has come to it', () => {
    const { world, map, at } = meadow();
    const cam = camera(world);
    const r = new IsoRenderer({ registry, palette, atlas });
    frame(r, world, cam);
    const t0 = world.readers.calendar.tick;
    r.onEvents(cover(map, at));
    stepTo(world, t0 + ISO_SNOW_STAGGER_TICKS - 1);
    expect(snowedTiles(frame(r, world, cam), cam).size).toBeLessThan(ALL);
    // At eight ticks a frame the next one is of the hour after, when 06 covers another chunk.
    stepTo(world, t0 + TICKS_PER_HOUR);
    map.setFlag(at(W - 1, W - 1), TileFlag.Snow, true);
    r.onEvents([{ type: 'TilesChanged', tiles: [at(W - 1, W - 1)] }, { type: 'SnowCoverChanged', chunks: [Z * (W / CHUNK_SIZE) ** 2 + 3] }] as unknown as GameEvent[]);
    stepTo(world, t0 + TICKS_PER_HOUR + 2);
    expect(snowedTiles(frame(r, world, cam), cam).size).toBe(ALL);
  });

  it('draws the snow as it lies in a fresh renderer (a load, a screenshot, a golden)', () => {
    const { world, map, at } = meadow();
    const cam = camera(world);
    const r = new IsoRenderer({ registry, palette, atlas });
    frame(r, world, cam);
    r.onEvents(cover(map, at));
    expect(snowedTiles(frame(r, world, cam), cam).size).toBe(0);
    const fresh = new IsoRenderer({ registry, palette, atlas });
    expect(snowedTiles(frame(fresh, world, cam), cam).size).toBe(ALL);
  });

  it("builds the chunk's level again at each stage's tick and not between, the column's other levels kept", () => {
    const { world, map, at } = meadow();
    const cam = camera(world);
    const r = new IsoRenderer({ registry, palette, atlas });
    frame(r, world, cam);
    const t0 = world.readers.calendar.tick;
    r.onEvents(cover(map, at));
    frame(r, world, cam);
    const cache = r.layers;
    if (cache === null) throw new Error('no cache');
    const stages = new Set<number>();
    for (let s = 1; s <= ISO_SNOW_STAGGER_STAGES; s += 1) stages.add(stageTick(t0, s));
    let mine = cache.wholeVersion(0, 0, Z);
    let east = cache.wholeVersion(1, 0, Z);
    const column = cache.version(0, 0);
    const below = cache.levelVersion(0, 0, Z - 1);
    const far = cache.wholeVersion(1, 1, Z);
    for (let tick = t0 + 1; tick <= t0 + ISO_SNOW_STAGGER_TICKS + 5; tick += 1) {
      stepTo(world, tick);
      frame(r, world, cam);
      const m = cache.wholeVersion(0, 0, Z);
      const e = cache.wholeVersion(1, 0, Z);
      expect(m !== mine, `tick +${tick - t0}`).toBe(stages.has(tick));
      // The chunk across its east edge: its feathered edge reaches over, so it is built again with it.
      expect(e !== east, `east, tick +${tick - t0}`).toBe(stages.has(tick));
      mine = m;
      east = e;
    }
    expect(cache.version(0, 0)).toBe(column);
    expect(cache.levelVersion(0, 0, Z - 1)).toBe(below);
    expect(cache.wholeVersion(1, 1, Z)).toBe(far);
  });
});
