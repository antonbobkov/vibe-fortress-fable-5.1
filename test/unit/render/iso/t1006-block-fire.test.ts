/**
 * T-1006: a burning block shows its flames in the graphical map (23 § Graphical mode › Fluids, fire
 * and weather). A wooden wall alight is a block, which the moving pass does not visit, so the
 * fluids layer stands its flames on the block's top in the static pass; the tiles in front cover
 * them in painter's order, and the chunk is drawn again when the fire comes or goes.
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
function scene(burning: boolean, front: boolean, low = false): Scene {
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
  return { world, map, renderer, camera, build: () => renderer.build({ readers: world.readers, view: { reducedMotion: true, animFrame: 0 }, camera, marks: [], animMs: 0 }) };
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
  it('a burning constructed wall draws fx:fire at its top, unlit by the night, in its chunk\'s static layer', () => {
    const s = scene(true, false);
    const { fixed, moving } = flames(s.build());
    expect(moving).toEqual([]);
    expect(fixed).toHaveLength(1);
    const { u, v } = s.camera.projection.viewOf(WALL[0], WALL[1]);
    const top = s.camera.projection.projectView(u + 0.5, v + 0.5, Z);
    expect([fixed[0]?.x, fixed[0]?.y]).toEqual([top.sx, top.sy - ISO_LEVEL_PX]);
    expect(fixed[0]?.tint).toBeNull();
    expect(flames(scene(false, false).build()).fixed).toEqual([]);
  });

  it('the flames come and go with the fire: the burning flag\'s TilesChanged draws the chunk again', () => {
    const s = scene(false, false);
    expect(flames(s.build()).fixed).toEqual([]);
    const wall = s.map.index(WALL[0], WALL[1], Z);
    s.map.setFlag(wall, TileFlag.Burning, true);
    s.renderer.onEvents([{ type: 'TilesChanged', tiles: [wall] }]);
    expect(flames(s.build()).fixed).toHaveLength(1);
    s.map.setFlag(wall, TileFlag.Burning, false);
    s.renderer.onEvents([{ type: 'TilesChanged', tiles: [wall] }]);
    expect(flames(s.build()).fixed).toEqual([]);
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
