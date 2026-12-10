/**
 * T-1065: a dwarf or a hostile hidden behind a thing (an item, a building, a plant) is drawn as a
 * silhouette over the pixels the thing covered (23 § Graphical mode › Draw order). A dwarf behind a
 * tree leaves silhouette-coloured pixels inside the trees' pictures; a dwarf in the open, a dwarf in
 * front of the trees and a wild animal behind it draw none.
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

const Z = 2;

/** Three oaks: at turn 0 they stand in front of (3, 3), and behind (4, 5). */
const GROVE = [[4, 3], [3, 4], [4, 4]] as const;
const BEHIND = [3, 3] as const;
const IN_FRONT = [5, 5] as const;

interface Who {
  readonly species: string;
  readonly faction: string;
  readonly at: readonly [number, number];
}

/** Granite rock with a hall of floors on level 2 (x 2…6, y 2…6), the grove if asked, and the creatures. */
function build(who: readonly Who[], tree: boolean): DrawList {
  const map = new Map3D(10, 10, 4);
  const granite = materials.index('granite');
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = granite;
    map.flags[i] = TileFlag.Discovered;
  }
  for (let y = 2; y <= 6; y += 1) for (let x = 2; x <= 6; x += 1) map.setKind(map.index(x, y, Z), TileKind.Floor, granite);
  if (tree) for (const [x, y] of GROVE) map.setKind(map.index(x, y, Z), TileKind.Tree, materials.index('oak'));
  const world = new World({ seed: 't1065', registry, map, startTick: START_HOUR * TICKS_PER_HOUR });
  world.init();
  const spatial = new SpatialIndex(map, world.entities);
  world.readers.setTileEntities((i) => spatial.at(i));
  for (const w of who) {
    const id = world.entities.create('creature');
    const creature = { species: species.index(w.species), name: 'Urist Testbeard', sex: 0, ageTicks: 0, faction: w.faction, sizeClass: 1, bodyPlan: 0 } as unknown as Creature;
    world.entities.add(id, C.Creature, creature);
    world.entities.add(id, C.Position, { x: w.at[0], y: w.at[1], z: Z });
    spatial.insert(id, map.index(w.at[0], w.at[1], Z));
  }
  const renderer = new IsoRenderer({ registry, palette, atlas });
  const camera = new IsoCamera(world.readers.map);
  camera.resize(320, 240);
  camera.centreOn(4, 4, Z);
  return renderer.build({ readers: world.readers, view: { reducedMotion: true, animFrame: 0 }, camera, marks: [], animMs: 0 });
}

function silhouettes(list: DrawList): SilhouetteOp[] {
  return list.levels.flatMap((l) => l.moving).filter((op): op is SilhouetteOp => op.kind === 'silhouette');
}

function withoutSilhouettes(list: DrawList): DrawList {
  return { ...list, levels: list.levels.map((l) => ({ ...l, moving: l.moving.filter((op) => op.kind !== 'silhouette') })) };
}

function distance(a: Rgb, b: Rgb): number {
  return Math.abs(red(a) - red(b)) + Math.abs(green(a) - green(b)) + Math.abs(blue(a) - blue(b));
}

describe('T-1065 silhouettes of dwarves and hostiles hidden behind things', () => {
  it('draws a dwarf behind a grove as a silhouette inside the trees\' pictures', () => {
    const list = build([{ species: 'dwarf', faction: 'fortress', at: BEHIND }], true);
    const ops = silhouettes(list);
    expect(ops.length).toBeGreaterThan(0);
    const shown = new RasterBackend(atlas).draw(list);
    const bare = new RasterBackend(atlas).draw(withoutSilhouettes(list));
    const tinted: [number, number][] = [];
    for (let y = 0; y < shown.height; y += 1) for (let x = 0; x < shown.width; x += 1) if (shown.get(x, y).c !== bare.get(x, y).c) tinted.push([x, y]);
    expect(tinted.length).toBeGreaterThan(10);
    // Every changed pixel lies in the picture of a thing a silhouette is drawn over, and moved toward the silhouette's colour.
    const color = (ops[0] as SilhouetteOp).color;
    for (const [x, y] of tinted) {
      expect(ops.some((op) => {
        // Screen px to world px: the list's origin, at its zoom.
        const b = opBounds(op);
        const wx = (x - list.originX) / list.zoom;
        const wy = (y - list.originY) / list.zoom;
        return wx >= b.x0 && wx < b.x1 && wy >= b.y0 && wy < b.y1;
      })).toBe(true);
      expect(distance(shown.get(x, y).c, color)).toBeLessThan(distance(bare.get(x, y).c, color));
    }
  });

  it('draws a goblin raider behind the grove as a silhouette too', () => {
    expect(silhouettes(build([{ species: 'gloam_warrior', faction: 'hostile_raid', at: BEHIND }], true)).length).toBeGreaterThan(0);
  });

  it('draws none for a dwarf in the open, a dwarf in front of the grove, or a wild animal behind it', () => {
    expect(silhouettes(build([{ species: 'dwarf', faction: 'fortress', at: BEHIND }], false))).toEqual([]);
    expect(silhouettes(build([{ species: 'dwarf', faction: 'fortress', at: IN_FRONT }], true))).toEqual([]);
    expect(silhouettes(build([{ species: 'wolf', faction: 'wild', at: BEHIND }], true))).toEqual([]);
  });
});
