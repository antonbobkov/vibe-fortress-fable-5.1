/**
 * T-1286: the graphical map's outdoor grass takes its season (23 § Graphical mode › Terrain
 * pictures). The smooth grass tone leans toward `ISO_GRASS_SEASON`'s colour by its share in autumn
 * and winter (olive, then a dull straw grey); spring and summer keep the biome's greens. A new
 * season redraws every chunk, so the meadow turns with the trees.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { ISO_GRASS_SEASON } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { blend, blue, green, Palette, red, type Rgb } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { SurfaceVariety } from '@render/surface';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });

const Z = 2;
const W = 16;
const BIOME = 'temperate_grassland';
const NOON = 12 * (TICKS_PER_DAY / 24);
const seasonTick = (season: number): number => season * DAYS_PER_SEASON * TICKS_PER_DAY + 10 * TICKS_PER_DAY + NOON;

/** An outdoor meadow on level 2 (loam floors with grass, open air above) at noon of a season's day 11. */
function meadow(season: number): World {
  const map = new Map3D(W, W, 5);
  const loam = registry.table('materials').index('loam');
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = loam;
    map.flags[i] = TileFlag.Discovered;
  }
  for (let y = 0; y < W; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const at = map.index(x, y, Z);
      map.setKind(at, TileKind.Floor, loam);
      map.setFlag(at, TileFlag.Grass, true);
      for (let z = Z + 1; z < map.d; z += 1) map.setKind(map.index(x, y, z), TileKind.Open, 0);
      for (let z = Z; z < map.d; z += 1) map.setFlag(map.index(x, y, z), TileFlag.Outdoor, true);
    }
  }
  const world = new World({ seed: 't1286', registry, map, startTick: seasonTick(season) });
  world.init();
  world.readers.register('03', { spec: () => ({ biome: BIOME }), charges: () => [] });
  return world;
}

function build(world: World, renderer = new IsoRenderer({ registry, palette, atlas })): { list: DrawList; camera: IsoCamera; renderer: IsoRenderer } {
  const camera = new IsoCamera(world.readers.map);
  camera.resize(1200, 800);
  camera.centreOn(W / 2, W / 2, Z);
  return { list: renderer.build({ readers: world.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0 }), camera, renderer };
}

/** The tint of the first static sprite (the floor) anchored at a tile's top centre on level `Z`. */
function floorTint(b: { list: DrawList; camera: IsoCamera }, x: number, y: number): Rgb | null {
  const p = b.camera.projection;
  const { u, v } = p.viewOf(x, y);
  const c = p.projectView(u + 0.5, v + 0.5, Z);
  for (const level of b.list.levels) {
    if (level.z !== Z) continue;
    for (const layer of level.layers) for (const op of layer.ops) if (op.kind === 'sprite' && op.x === c.sx && op.y === c.sy) return (op as SpriteOp).tint;
  }
  return null;
}

/** How grey a colour is: its channels' spread (0 for a grey). */
const spread = (c: Rgb): number => Math.max(red(c), green(c), blue(c)) - Math.min(red(c), green(c), blue(c));

describe('T-1286 the meadow takes its season', () => {
  const surface = new SurfaceVariety(registry, palette);
  surface.setBiome(BIOME);
  const base = palette.color('grass_green');
  const TILES = [[3, 3], [8, 8], [12, 5], [5, 12]] as const;

  it('leaves spring and summer green, and leans autumn and winter toward their colours', () => {
    expect(ISO_GRASS_SEASON[0]).toBeNull();
    expect(ISO_GRASS_SEASON[1]).toBeNull();
    for (const [x, y] of TILES) {
      const tone = surface.grassTone(base, x, y);
      expect(surface.grassInSeason(tone, 0)).toBe(tone);
      expect(surface.grassInSeason(tone, 1)).toBe(tone);
      for (const season of [2, 3]) {
        const s = ISO_GRASS_SEASON[season] as { color: number; alpha: number };
        expect(surface.grassInSeason(tone, season)).toBe(blend(tone, s.color, s.alpha));
      }
      // Winter is duller than summer: its channels lie closer together.
      expect(spread(surface.grassInSeason(tone, 3))).toBeLessThan(spread(tone) * 0.7);
    }
  });

  it('draws the grass in its season', () => {
    for (const season of [0, 1, 2, 3]) {
      const b = build(meadow(season));
      for (const [x, y] of TILES) expect(floorTint(b, x, y), `season ${season} at ${x},${y}`).toBe(surface.grassInSeason(surface.grassTone(base, x, y), season));
    }
    const summer = build(meadow(1));
    const winter = build(meadow(3));
    for (const [x, y] of TILES) expect(floorTint(winter, x, y)).not.toBe(floorTint(summer, x, y));
  });

  it('turns with a new season on a kept renderer', () => {
    const world = meadow(2);
    const first = build(world);
    expect(floorTint(first, 8, 8)).toBe(surface.grassInSeason(surface.grassTone(base, 8, 8), 2));
    world.calendar.setTick(seasonTick(3));
    first.renderer.onEvents([{ type: 'SeasonChanged' }]);
    const next = build(world, first.renderer);
    expect(floorTint(next, 8, 8)).toBe(surface.grassInSeason(surface.grassTone(base, 8, 8), 3));
  });
});
