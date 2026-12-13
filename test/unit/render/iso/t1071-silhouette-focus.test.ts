/**
 * T-1071: the creature Look shows, selected or followed (the frame's `focus` mark), is drawn as a
 * silhouette wherever the pictures in front of it hide any of it, whatever it is (23 § Graphical
 * mode › Draw order): a tame yak behind a grove draws one in `world_cursor` when it is the focus and
 * its own dim `text_dim` one when it is not (T-1116), a wild one none; a dwarf hidden too little for its own silhouette draws one when it is the focus.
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
import type { EntityId } from '@core/types';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { ISO_UNDERGROUND_SHADE } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, SilhouetteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import type { MapMark } from '@render/map-marks';
import { Palette } from '@render/palette';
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

/** Granite rock with a hall of floors on level 2, the grove (or the oaks given), and one creature at (3, 3); focused if asked. */
function build(speciesId: string, faction: string, focus: boolean, grove: readonly (readonly [number, number])[] = GROVE): DrawList {
  const map = new Map3D(10, 10, 4);
  const granite = materials.index('granite');
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = granite;
    map.flags[i] = TileFlag.Discovered;
  }
  for (let y = 2; y <= 6; y += 1) for (let x = 2; x <= 6; x += 1) map.setKind(map.index(x, y, Z), TileKind.Floor, granite);
  for (const [x, y] of grove) map.setKind(map.index(x, y, Z), TileKind.Tree, materials.index('oak'));
  const world = new World({ seed: 't1071', registry, map, startTick: START_HOUR * TICKS_PER_HOUR });
  world.init();
  const spatial = new SpatialIndex(map, world.entities);
  world.readers.setTileEntities((i) => spatial.at(i));
  const id: EntityId = world.entities.create('creature');
  const creature = { species: species.index(speciesId), name: 'Testy', sex: 0, ageTicks: 0, faction, sizeClass: 1, bodyPlan: 0 } as unknown as Creature;
  world.entities.add(id, C.Creature, creature);
  world.entities.add(id, C.Position, { x: 3, y: 3, z: Z });
  spatial.insert(id, map.index(3, 3, Z));
  const renderer = new IsoRenderer({ registry, palette, atlas });
  const camera = new IsoCamera(world.readers.map);
  camera.resize(320, 240);
  camera.centreOn(4, 4, Z);
  const marks: MapMark[] = focus ? [{ kind: 'focus', id }] : [];
  return renderer.build({ readers: world.readers, view: { reducedMotion: true, animFrame: 0 }, camera, marks, animMs: 0 });
}

function silhouettes(list: DrawList): SilhouetteOp[] {
  return list.levels.flatMap((l) => l.moving).filter((op): op is SilhouetteOp => op.kind === 'silhouette');
}

describe('T-1071 the creature Look shows is silhouetted whatever it is', () => {
  it('draws a focused tame yak behind a grove as a silhouette in world_cursor, the same yak not focused in text_dim, and a wild one as none', () => {
    const focused = silhouettes(build('yak', 'fortress', true));
    expect(focused.length).toBeGreaterThan(0);
    for (const op of focused) expect(op.color).toBe(shade(palette.color('world_cursor')));
    const own = silhouettes(build('yak', 'fortress', false));
    expect(own.length).toBeGreaterThan(0);
    for (const op of own) expect(op.color).toBe(shade(palette.color('text_dim')));
    expect(silhouettes(build('yak', 'wild', false))).toEqual([]);
  });

  it('draws a focused dwarf that one tree hides a little, and none for it unfocused', () => {
    // One oak at (4, 4) alone hides less than ISO_SILHOUETTE_MIN_HIDDEN of the dwarf.
    const one = [[4, 4]] as const;
    expect(silhouettes(build('dwarf', 'fortress', false, one))).toEqual([]);
    const focused = silhouettes(build('dwarf', 'fortress', true, one));
    expect(focused.length).toBeGreaterThan(0);
    expect((focused[0] as SilhouetteOp).color).toBe(shade(palette.color('dwarf_normal')));
  });
});
