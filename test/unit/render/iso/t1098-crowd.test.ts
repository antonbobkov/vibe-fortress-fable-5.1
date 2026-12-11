/**
 * T-1098: a crowd on one tile reads as a crowd (23 § Graphical mode › Creatures). Seven dwarves on
 * a tile behind a grove draw three silhouettes that share no pixel (not one white blob) and a count,
 * "×7", over them; one dwarf alone draws one silhouette and no count; three draw no count.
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
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, SilhouetteOp, SpriteOp } from '@render/iso/draw-list';
import { creatureBoxes } from '@render/iso/layers/creatures';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { silhouettePixels } from '@render/iso/silhouette';
import { Palette } from '@render/palette';
import { digitKey, TIMES_KEY } from '@render/sprites/art/marks';
import { SpriteAtlas } from '@render/sprites/atlas';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const materials = registry.table('materials');
const species = registry.table('creatures');

const Z = 2;

/** Three oaks: at turn 0 they stand in front of (3, 3). */
const GROVE = [[4, 3], [3, 4], [4, 4]] as const;
const BEHIND = [3, 3] as const;
const NAMES = ['Urist Testbeard', 'Kol Ironhand', 'Bomrek Ash', 'Datan Oak', 'Fikod Stone', 'Litast Moss', 'Rigoth Ember'];

/** Granite rock with a hall of floors on level 2 (x 2…6, y 2…6), the grove, and `n` dwarves on the tile behind it. */
function build(n: number): { list: DrawList; renderer: IsoRenderer } {
  const map = new Map3D(10, 10, 4);
  const granite = materials.index('granite');
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = granite;
    map.flags[i] = TileFlag.Discovered;
  }
  for (let y = 2; y <= 6; y += 1) for (let x = 2; x <= 6; x += 1) map.setKind(map.index(x, y, Z), TileKind.Floor, granite);
  for (const [x, y] of GROVE) map.setKind(map.index(x, y, Z), TileKind.Tree, materials.index('oak'));
  const world = new World({ seed: 't1098', registry, map, startTick: START_HOUR * TICKS_PER_HOUR });
  world.init();
  const spatial = new SpatialIndex(map, world.entities);
  world.readers.setTileEntities((i) => spatial.at(i));
  for (let k = 0; k < n; k += 1) {
    const id = world.entities.create('creature');
    const creature = { species: species.index('dwarf'), name: NAMES[k], sex: 0, ageTicks: 0, faction: 'fortress', sizeClass: 1, bodyPlan: 0 } as unknown as Creature;
    world.entities.add(id, C.Creature, creature);
    world.entities.add(id, C.Position, { x: BEHIND[0], y: BEHIND[1], z: Z });
    spatial.insert(id, map.index(BEHIND[0], BEHIND[1], Z));
  }
  const renderer = new IsoRenderer({ registry, palette, atlas });
  const camera = new IsoCamera(world.readers.map);
  camera.resize(320, 240);
  camera.centreOn(4, 4, Z);
  const list = renderer.build({ readers: world.readers, view: { reducedMotion: true, animFrame: 0 }, camera, marks: [], animMs: 0 });
  return { list, renderer };
}

function silhouettes(list: DrawList): SilhouetteOp[] {
  return list.levels.flatMap((l) => l.moving).filter((op): op is SilhouetteOp => op.kind === 'silhouette');
}

/** Each creature's silhouette pixels (over every picture it is drawn over), world px, by its anchor. */
function silhouetteSets(list: DrawList): Set<string>[] {
  const by = new Map<string, Set<string>>();
  for (const op of silhouettes(list)) {
    const s = silhouettePixels(atlas, op);
    const key = `${op.x},${op.y}`;
    const set = by.get(key) ?? new Set<string>();
    for (let j = 0; j < s.h; j += 1) for (let i = 0; i < s.w; i += 1) if (s.px[j * s.w + i] !== 0) set.add(`${s.x0 + i},${s.y0 + j}`);
    by.set(key, set);
  }
  return [...by.values()];
}

/** The ids of a mark's frame. */
function frameOf(key: string): number {
  return atlas.frame(atlas.resolve(key), 'idle', 0, 0).id;
}

function countOps(list: DrawList): SpriteOp[] {
  const ids = new Set([TIMES_KEY, ...Array.from({ length: 10 }, (_, d) => digitKey(d))].map(frameOf));
  return list.levels.flatMap((l) => l.moving).filter((op): op is SpriteOp => op.kind === 'sprite' && ids.has(op.frame.id));
}

describe('T-1098 a crowd on one tile reads as a crowd', () => {
  it('draws seven dwarves behind a grove as three silhouettes that share no pixel, and "×7" over them', () => {
    const { list, renderer } = build(7);
    const sets = silhouetteSets(list);
    expect(sets).toHaveLength(3);
    for (let a = 0; a < sets.length; a += 1) {
      expect((sets[a] as Set<string>).size).toBeGreaterThan(20);
      for (let b = a + 1; b < sets.length; b += 1) for (const p of sets[a] as Set<string>) expect((sets[b] as Set<string>).has(p), `silhouettes ${a} and ${b} meet at ${p}`).toBe(false);
    }
    const count = countOps(list).sort((p, q) => p.x - q.x);
    expect(count.map((op) => op.frame.id)).toEqual([frameOf(TIMES_KEY), frameOf(digitKey(7))]);
    // Over the crowd: above every creature's picture, centred on the tile's creatures.
    const boxes = creatureBoxes(renderer.scene);
    const top = Math.min(...boxes.map((b) => b.y + b.h));
    for (const op of count) expect(op.y).toBeLessThan(top);
    const mid = (Math.min(...boxes.map((b) => b.x)) + Math.max(...boxes.map((b) => b.x + b.w))) / 2;
    expect(Math.abs((count[0] as SpriteOp).x + (count[1] as SpriteOp).x - 2 * mid) / 2).toBeLessThanOrEqual(2);
  });

  it('draws one dwarf alone as one silhouette with no count, and three with none either', () => {
    const one = build(1).list;
    expect(silhouetteSets(one)).toHaveLength(1);
    expect(countOps(one)).toEqual([]);
    expect(countOps(build(3).list)).toEqual([]);
  });
});
