/**
 * T-998: an occluder is drawn again in its own place in painter's order (23 § Graphical mode ›
 * Draw order). A pillar between two dwarves covers the one behind it and not the one in front.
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
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import type { Raster } from '@render/sprites/raster';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const granite = registry.table('materials').index('granite');
const dwarfSpecies = registry.table('creatures').index('dwarf');

const Z = 2;

/** At turn 0 the pillar at (4, 4) is in front of (4, 3) and behind (4, 5). */
const BACK = [4, 3] as const;
const FRONT = [4, 5] as const;

/**
 * Granite rock with a hall of floors on level 2 (x 2…6, y 2…6), a granite pillar at (4, 4) if
 * asked, and the dwarves at `BACK` and `FRONT` that are shown. Both are always made, in the same
 * order, so each keeps its id and the facing drawn from it.
 */
function draw(show: { back: boolean; front: boolean }, pillar: boolean): Raster {
  const map = new Map3D(10, 10, 4);
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = granite;
    map.flags[i] = TileFlag.Discovered;
  }
  for (let y = 2; y <= 6; y += 1) for (let x = 2; x <= 6; x += 1) map.setKind(map.index(x, y, Z), TileKind.Floor, granite);
  if (pillar) map.setKind(map.index(4, 4, Z), TileKind.Wall, granite);
  const world = new World({ seed: 't998', registry, map, startTick: START_HOUR * TICKS_PER_HOUR });
  world.init();
  const spatial = new SpatialIndex(map, world.entities);
  world.readers.setTileEntities((i) => spatial.at(i));
  for (const [[x, y], shown] of [
    [BACK, show.back],
    [FRONT, show.front],
  ] as const) {
    const id = world.entities.create('creature');
    const creature = { species: dwarfSpecies, name: 'Urist Testbeard', sex: 0, ageTicks: 0, faction: 'fortress', sizeClass: 1, bodyPlan: 0 } as unknown as Creature;
    world.entities.add(id, C.Creature, creature);
    world.entities.add(id, C.Position, { x, y, z: Z });
    if (shown) spatial.insert(id, map.index(x, y, Z));
  }
  const renderer = new IsoRenderer({ registry, palette, atlas });
  const camera = new IsoCamera(world.readers.map);
  camera.resize(320, 240);
  camera.centreOn(4, 4, Z);
  const list = renderer.build({ readers: world.readers, view: { reducedMotion: true, animFrame: 0 }, camera, marks: [], animMs: 0 });
  return new RasterBackend(atlas).draw(list);
}

/** The pixels where two pictures differ. */
function diff(a: Raster, b: Raster): [number, number][] {
  const out: [number, number][] = [];
  for (let y = 0; y < a.height; y += 1) for (let x = 0; x < a.width; x += 1) if (a.get(x, y).c !== b.get(x, y).c) out.push([x, y]);
  return out;
}

describe("T-998 occluders in painter's order", () => {
  it('covers the dwarf behind a pillar and leaves the dwarf in front of it whole', () => {
    const none = { back: false, front: false };
    const both = { back: true, front: true };
    const empty = draw(none, false);
    const backDwarf = diff(draw({ back: true, front: false }, false), empty);
    const frontDwarf = diff(draw({ back: false, front: true }, false), empty);
    expect(backDwarf.length).toBeGreaterThan(20);
    expect(frontDwarf.length).toBeGreaterThan(20);
    const hall = draw(both, false);
    const withPillar = draw(both, true);
    const pillarOnly = draw(none, true);
    // The front dwarf: every pixel of its picture as it is without the pillar.
    expect(frontDwarf.filter(([x, y]) => withPillar.get(x, y).c !== hall.get(x, y).c)).toEqual([]);
    // The back dwarf: covered by the pillar where the pillar is drawn.
    const covered = backDwarf.filter(([x, y]) => withPillar.get(x, y).c !== hall.get(x, y).c && withPillar.get(x, y).c === pillarOnly.get(x, y).c);
    expect(covered.length).toBeGreaterThan(10);
  });
});
