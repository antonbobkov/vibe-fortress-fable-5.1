/**
 * T-1006, T-1044: a burning block shows its flames in the graphical map (23 § Graphical mode ›
 * Fluids, fire and weather). A wooden wall alight is a block: its static pass marks it, and the
 * renderer's moving pass draws its flames on its top, three frames on the clock; the tiles in front
 * cover them as they cover any moving picture, and the mark comes and goes with the fire. A blast at
 * a block that stands plays on its top.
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
import { ISO_FRAME_MS, ISO_LEVEL_PX } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { RasterBackend } from '@render/iso/backend-raster';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { FIRE_FRAMES } from '@render/sprites/art/fluids';
import { SpriteAtlas } from '@render/sprites/atlas';
import type { Raster } from '@render/sprites/raster';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const granite = registry.table('materials').index('granite');
const pine = registry.table('materials').index('pine');

const Z = 2;
/** At turn 0, (4, 5) is in front of (4, 4). */
const WALL = [4, 4] as const;
const FRONT = [4, 5] as const;

/** The frame ids of the flames. */
const fireIds = new Set(Array.from({ length: FIRE_FRAMES }, (_, k) => atlas.frame(atlas.resolve('fx:fire'), 'burn', k * ISO_FRAME_MS, 0).id));

interface Scene {
  readonly world: World;
  readonly map: Map3D;
  readonly renderer: IsoRenderer;
  readonly camera: IsoCamera;
  build(): DrawList;
}

/**
 * Granite rock with a hall of floors on level 2 (x 2…6, y 2…6); a constructed pine wall at `WALL`,
 * alight if asked, on level 2, or with `low` on level 1 under a hole in the hall's floor; a granite
 * block at `FRONT` on level 2 if asked.
 */
function scene(burning: boolean, front: boolean, low = false, reducedMotion = true): Scene {
  const map = new Map3D(10, 10, 4);
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = granite;
    map.flags[i] = TileFlag.Discovered;
  }
  for (let y = 2; y <= 6; y += 1) for (let x = 2; x <= 6; x += 1) map.setKind(map.index(x, y, Z), TileKind.Floor, granite);
  const wall = map.index(WALL[0], WALL[1], low ? Z - 1 : Z);
  if (low) map.setKind(map.index(WALL[0], WALL[1], Z), TileKind.Open, 0);
  map.setKind(wall, TileKind.Wall, pine);
  map.setFlag(wall, TileFlag.Constructed, true);
  if (burning) map.setFlag(wall, TileFlag.Burning, true);
  if (front) map.setKind(map.index(FRONT[0], FRONT[1], Z), TileKind.Wall, granite);
  const world = new World({ seed: 't1006', registry, map, startTick: START_HOUR * TICKS_PER_HOUR });
  world.init();
  const renderer = new IsoRenderer({ registry, palette, atlas });
  const camera = new IsoCamera(world.readers.map);
  camera.resize(320, 240);
  camera.centreOn(4, 4, Z);
  let animMs = 0;
  return {
    world,
    map,
    renderer,
    camera,
    // With Reduced motion the clock is 0; else a sprite frame further each build.
    build: () => {
      const list = renderer.build({ readers: world.readers, view: { reducedMotion, animFrame: 0 }, camera, marks: [], animMs: reducedMotion ? 0 : animMs });
      animMs += ISO_FRAME_MS;
      return list;
    },
  };
}

/** The flames' sprite ops of a list: in its static layers and in its moving pictures. */
function flames(list: DrawList): { fixed: SpriteOp[]; moving: SpriteOp[] } {
  const fixed: SpriteOp[] = [];
  const moving: SpriteOp[] = [];
  for (const level of list.levels) {
    for (const layer of level.layers) for (const op of layer.ops) if (op.kind === 'sprite' && fireIds.has(op.frame.id)) fixed.push(op);
    for (const op of level.moving) if (op.kind === 'sprite' && fireIds.has(op.frame.id)) moving.push(op);
  }
  return { fixed, moving };
}

function draw(s: Scene): Raster {
  return new RasterBackend(atlas).draw(s.build());
}

/** The pixels where two pictures differ. */
function diff(a: Raster, b: Raster): [number, number][] {
  const out: [number, number][] = [];
  for (let y = 0; y < a.height; y += 1) for (let x = 0; x < a.width; x += 1) if (a.get(x, y).c !== b.get(x, y).c) out.push([x, y]);
  return out;
}

describe('T-1006 flames on a burning block', () => {
  it('a burning constructed wall draws fx:fire at its top, unlit by the night, in the moving pass and not in its chunk\'s static layer', () => {
    const s = scene(true, false);
    const { fixed, moving } = flames(s.build());
    expect(fixed).toEqual([]);
    expect(moving).toHaveLength(1);
    const { u, v } = s.camera.projection.viewOf(WALL[0], WALL[1]);
    const top = s.camera.projection.projectView(u + 0.5, v + 0.5, Z);
    expect([moving[0]?.x, moving[0]?.y]).toEqual([top.sx, top.sy - ISO_LEVEL_PX]);
    expect(moving[0]?.tint).toBeNull();
    expect(flames(scene(false, false).build()).moving).toEqual([]);
  });

  it('the flames come and go with the fire: the burning flag\'s TilesChanged draws the chunk again', () => {
    const s = scene(false, false);
    expect(flames(s.build()).moving).toEqual([]);
    const wall = s.map.index(WALL[0], WALL[1], Z);
    s.map.setFlag(wall, TileFlag.Burning, true);
    s.renderer.onEvents([{ type: 'TilesChanged', tiles: [wall] }]);
    expect(flames(s.build()).moving).toHaveLength(1);
    s.map.setFlag(wall, TileFlag.Burning, false);
    s.renderer.onEvents([{ type: 'TilesChanged', tiles: [wall] }]);
    expect(flames(s.build()).moving).toEqual([]);
  });

  it('T-1044: the flames step through their three frames on the clock, and stand still with Reduced motion', () => {
    const playing = scene(true, false, false, false);
    const ids = Array.from({ length: FIRE_FRAMES * 2 }, () => flames(playing.build()).moving[0]?.frame.id);
    expect(new Set(ids)).toEqual(fireIds);
    // A frame every ISO_FRAME_MS, round and round.
    expect(ids.slice(0, FIRE_FRAMES)).toEqual(ids.slice(FIRE_FRAMES));
    const still = scene(true, false);
    const first = atlas.frame(atlas.resolve('fx:fire'), 'burn', 0, 0).id;
    for (let f = 0; f < FIRE_FRAMES; f += 1) expect(flames(still.build()).moving[0]?.frame.id).toBe(first);
  });

  it('T-1044: a blast at a block that stands plays on its top, in the moving pass', () => {
    const s = scene(false, false);
    s.build();
    const wall = s.map.index(WALL[0], WALL[1], Z);
    s.renderer.onEvents([{ type: 'Blasted', tile: wall, cause: 'charge' }]);
    const blast = new Set(Array.from({ length: 6 }, (_, k) => atlas.frame(atlas.resolve('fx:blast'), 'burst', k * ISO_FRAME_MS, 0).id));
    const list = s.build();
    const ops = list.levels.flatMap((l) => l.moving).filter((op): op is SpriteOp => op.kind === 'sprite' && blast.has(op.frame.id));
    expect(ops).toHaveLength(1);
    const { u, v } = s.camera.projection.viewOf(WALL[0], WALL[1]);
    const top = s.camera.projection.projectView(u + 0.5, v + 0.5, Z);
    expect([ops[0]?.x, ops[0]?.y]).toEqual([top.sx, top.sy - ISO_LEVEL_PX]);
    expect(list.levels.flatMap((l) => l.layers.flatMap((x) => x.ops)).some((op) => op.kind === 'sprite' && blast.has(op.frame.id))).toBe(false);
  });

  it('a burning wall behind another block is hidden by it where the two overlap', () => {
    // The wall burns a level down, seen through a hole in the floor; the block in front stands a level up.
    const open = diff(draw(scene(true, false, true)), draw(scene(false, false, true)));
    const behind = diff(draw(scene(true, true, true)), draw(scene(false, true, true)));
    expect(open.length).toBeGreaterThan(30);
    expect(behind.length).toBeGreaterThan(0);
    // The front block's own pixels (where it differs from the hall without it) show none of the flames.
    const block = new Set(diff(draw(scene(false, true, true)), draw(scene(false, false, true))).map(([x, y]) => y * 1000 + x));
    expect(behind.filter(([x, y]) => block.has(y * 1000 + x))).toEqual([]);
    const coveredHere = open.filter(([x, y]) => block.has(y * 1000 + x));
    expect(coveredHere.length).toBeGreaterThan(10);
    expect(behind.length).toBe(open.length - coveredHere.length);
  });
});
