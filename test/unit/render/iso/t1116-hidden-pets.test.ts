/**
 * T-1116: a crowd's count never floats over pets the pictures in front of them hide (23 § Graphical
 * mode › Draw order, › Creatures). A tame animal hidden by at least `ISO_SILHOUETTE_MIN_HIDDEN` of
 * its picture gets a silhouette in a dim `text_dim`, as a dwarf gets one in its state colour: four
 * cats on a tile behind a grove draw three silhouettes (the three shown) under their `×4`; four cats
 * in the open draw `×4` and no silhouette, as before; a wild animal behind the grove still has none.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { C, type Creature, type Tame } from '@core/components';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import { SpatialIndex } from '@core/spatial';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { ISO_UNDERGROUND_SHADE } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, SilhouetteOp, SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { digitKey, TIMES_KEY } from '@render/sprites/art/marks';
import { SpriteAtlas } from '@render/sprites/atlas';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);

/** T-1183: a colour as the underground out of every light draws it, half a lighting step darker. */
const shade = (c: number): number => palette.dim(c, ISO_UNDERGROUND_SHADE);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const materials = registry.table('materials');
const species = registry.table('creatures');

const Z = 2;

/** Three oaks: at turn 0 they stand in front of (3, 3). */
const GROVE = [[4, 3], [3, 4], [4, 4]] as const;
const BEHIND = [3, 3] as const;

/** Granite rock with a hall of floors on level 2 (x 2…6, y 2…6), the grove if asked, and `n` cats (tame, else wild) on the tile behind it. */
function build(n: number, grove: boolean, tame = true): DrawList {
  const map = new Map3D(10, 10, 4);
  const granite = materials.index('granite');
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = granite;
    map.flags[i] = TileFlag.Discovered;
  }
  for (let y = 2; y <= 6; y += 1) for (let x = 2; x <= 6; x += 1) map.setKind(map.index(x, y, Z), TileKind.Floor, granite);
  if (grove) for (const [x, y] of GROVE) map.setKind(map.index(x, y, Z), TileKind.Tree, materials.index('oak'));
  const world = new World({ seed: 't1116', registry, map, startTick: START_HOUR * TICKS_PER_HOUR });
  world.init();
  const spatial = new SpatialIndex(map, world.entities);
  world.readers.setTileEntities((i) => spatial.at(i));
  for (let k = 0; k < n; k += 1) {
    const id = world.entities.create('creature');
    const creature = { species: species.index('cat'), name: '', sex: 0, ageTicks: 0, faction: tame ? 'fortress' : 'wild', sizeClass: 1, bodyPlan: 0 } as unknown as Creature;
    world.entities.add(id, C.Creature, creature);
    if (tame) {
      const t = { pastureId: 0, condition: 0, trained: 'none', assignedTo: 0, pregnantUntil: 0, lastProductTick: {}, juvenileUntil: 0, slaughter: false, petOf: 0, noBreed: false, curled: true } as Tame;
      world.entities.add(id, C.Tame, t);
    }
    world.entities.add(id, C.Position, { x: BEHIND[0], y: BEHIND[1], z: Z });
    spatial.insert(id, map.index(BEHIND[0], BEHIND[1], Z));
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

function frameOf(key: string): number {
  return atlas.frame(atlas.resolve(key), 'idle', 0, 0).id;
}

function countOps(list: DrawList): SpriteOp[] {
  const ids = new Set([TIMES_KEY, ...Array.from({ length: 10 }, (_, d) => digitKey(d))].map(frameOf));
  return list.levels.flatMap((l) => l.moving).filter((op): op is SpriteOp => op.kind === 'sprite' && ids.has(op.frame.id));
}

describe('T-1116 a crowd\'s count over hidden pets', () => {
  it('four cats behind a grove draw a dim silhouette each one shown, under their ×4', () => {
    const list = build(4, true);
    const ops = silhouettes(list);
    expect(ops.length).toBeGreaterThan(0);
    // Three cats shown on the tile (the fourth cycles into the third place): three silhouettes, each in text_dim.
    expect(new Set(ops.map((op) => `${op.x},${op.y}`)).size).toBe(3);
    for (const op of ops) expect(op.color).toBe(shade(palette.color('text_dim')));
    expect(countOps(list).sort((p, q) => p.x - q.x).map((op) => op.frame.id)).toEqual([frameOf(TIMES_KEY), frameOf(digitKey(4))]);
  });

  it('four cats in the open draw ×4 and no silhouette, as before', () => {
    const list = build(4, false);
    expect(silhouettes(list)).toEqual([]);
    expect(countOps(list).sort((p, q) => p.x - q.x).map((op) => op.frame.id)).toEqual([frameOf(TIMES_KEY), frameOf(digitKey(4))]);
  });

  it('a wild cat behind the grove has none', () => {
    expect(silhouettes(build(1, true, false))).toEqual([]);
  });
});
