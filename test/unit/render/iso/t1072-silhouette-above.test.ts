/**
 * T-1072: a dwarf or a hostile that the standing pictures of a level above it hide (a hill's blocks
 * in front of it, seen from the level above) is drawn as a silhouette over them, in that level's
 * moving ops (23 § Graphical mode › Draw order); the terrain of its own level is not silhouetted
 * over, so a dwarf behind a cut wall on the view's level draws none.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { C, type Creature } from '@core/components';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import { SpatialIndex } from '@core/spatial';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { RasterBackend } from '@render/iso/backend-raster';
import { IsoCamera } from '@render/iso/camera';
import { type DrawList, opBounds, type SilhouetteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { blue, green, Palette, red, type Rgb } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const materials = registry.table('materials');
const species = registry.table('creatures');

/** The tiles in front of (3, 3) at turn 0. */
const FRONT = [[4, 3], [3, 4], [4, 4]] as const;

/**
 * Outdoors: granite to level 0, a floor of level 1 under open sky (levels 2 and 3), and a hill's
 * granite blocks on level 2 in front of (3, 3), where a dwarf stands on level 1. The view is level 2.
 */
function hill(hillBlocks: boolean): DrawList {
  const map = new Map3D(10, 10, 4);
  const granite = materials.index('granite');
  for (let i = 0; i < map.tileCount; i += 1) {
    const z = Math.floor(i / (map.w * map.h));
    map.kind[i] = z === 0 ? TileKind.Wall : z === 1 ? TileKind.Floor : TileKind.Open;
    map.material[i] = z <= 1 ? granite : 0;
    map.flags[i] = TileFlag.Discovered | (z >= 1 ? TileFlag.Outdoor : 0);
  }
  if (hillBlocks) for (const [x, y] of FRONT) map.setKind(map.index(x, y, 2), TileKind.Wall, granite);
  return draw(map, 1, 2);
}

/** Granite rock with a hall on level 2 and a cut wall of the view's level in front of the dwarf at (3, 3). */
function cutWall(): DrawList {
  const map = new Map3D(10, 10, 4);
  const granite = materials.index('granite');
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = granite;
    map.flags[i] = TileFlag.Discovered;
  }
  for (let y = 2; y <= 6; y += 1) for (let x = 2; x <= 6; x += 1) if (!FRONT.some(([fx, fy]) => fx === x && fy === y)) map.setKind(map.index(x, y, 2), TileKind.Floor, granite);
  return draw(map, 2, 2);
}

function draw(map: Map3D, z: number, viewZ: number): DrawList {
  const world = new World({ seed: 't1072', registry, map, startTick: START_HOUR * TICKS_PER_HOUR });
  world.init();
  const spatial = new SpatialIndex(map, world.entities);
  world.readers.setTileEntities((i) => spatial.at(i));
  const id = world.entities.create('creature');
  const creature = { species: species.index('dwarf'), name: 'Urist Testbeard', sex: 0, ageTicks: 0, faction: 'fortress', sizeClass: 1, bodyPlan: 0 } as unknown as Creature;
  world.entities.add(id, C.Creature, creature);
  world.entities.add(id, C.Position, { x: 3, y: 3, z });
  spatial.insert(id, map.index(3, 3, z));
  const renderer = new IsoRenderer({ registry, palette, atlas });
  const camera = new IsoCamera(world.readers.map);
  camera.resize(320, 240);
  camera.centreOn(4, 4, viewZ);
  return renderer.build({ readers: world.readers, view: { reducedMotion: true, animFrame: 0 }, camera, marks: [], animMs: 0 });
}

function silhouettes(list: DrawList, z?: number): SilhouetteOp[] {
  return list.levels.filter((l) => z === undefined || l.z === z).flatMap((l) => l.moving).filter((op): op is SilhouetteOp => op.kind === 'silhouette');
}

function withoutSilhouettes(list: DrawList): DrawList {
  return { ...list, levels: list.levels.map((l) => ({ ...l, moving: l.moving.filter((op) => op.kind !== 'silhouette') })) };
}

function distance(a: Rgb, b: Rgb): number {
  return Math.abs(red(a) - red(b)) + Math.abs(green(a) - green(b)) + Math.abs(blue(a) - blue(b));
}

describe('T-1072 silhouettes over the terrain of a level above', () => {
  it("draws a dwarf behind a hill's blocks a level up as a silhouette over them, in that level's moving ops", () => {
    expect(silhouettes(hill(false))).toEqual([]);
    const list = hill(true);
    const ops = silhouettes(list, 2);
    expect(ops.length).toBeGreaterThan(0);
    expect(silhouettes(list, 1)).toEqual([]);
    const shown = new RasterBackend(atlas).draw(list);
    const bare = new RasterBackend(atlas).draw(withoutSilhouettes(list));
    const color = (ops[0] as SilhouetteOp).color;
    let tinted = 0;
    for (let y = 0; y < shown.height; y += 1) {
      for (let x = 0; x < shown.width; x += 1) {
        if (shown.get(x, y).c === bare.get(x, y).c) continue;
        tinted += 1;
        const wx = (x - list.originX) / list.zoom;
        const wy = (y - list.originY) / list.zoom;
        expect(ops.some((op) => {
          const b = opBounds(op);
          return wx >= b.x0 && wx < b.x1 && wy >= b.y0 && wy < b.y1;
        })).toBe(true);
        expect(distance(shown.get(x, y).c, color)).toBeLessThan(distance(bare.get(x, y).c, color));
      }
    }
    expect(tinted).toBeGreaterThan(20);
  });

  it("draws none for a dwarf behind a cut wall on the view's level", () => {
    expect(silhouettes(cutWall())).toEqual([]);
  });
});
