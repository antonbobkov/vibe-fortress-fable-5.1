/**
 * T-1459: a dig that meets a cavern only at a corner past rock breaches it as a sight, not an
 * opening (`03` § Discovery): `CavernBreached` says `open: false`, and `CavernOpened` follows when
 * digging a side tile lets a walker cross.
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { TICKS_PER_HOUR } from '@core/constants';
import { dwarfComponents } from '@systems/dwarves/rules/components';
import { makeDwarf } from '@systems/dwarves/rules/make-dwarf';
import { HeadlessGame } from '@app/headless';
import { Map3D, TileKind } from '@core/map3d';
import type { GameEvent } from '@core/events';
import type { TileIndex } from '@core/types';
import type { TerrainReader, TerrainSystem } from '@systems/terrain';

const GRANITE = contentRegistry().table('materials').index('granite');

function put(map: Map3D, x: number, y: number, z: number, kind: TileKind): TileIndex {
  const i = map.index(x, y, z);
  map.kind[i] = kind;
  map.material[i] = kind === TileKind.Open ? 0 : GRANITE;
  map.flags[i] = 0;
  return i;
}

/** One dwarf on a tile: the hall is where the dwarves stand. */
function hallDwarf(g: HeadlessGame, at: TileIndex): void {
  const record = makeDwarf(g.world.rngFor('testworld'), g.registry, { taken: new Set(), skills: {} });
  g.world.services.spawn.creature(g.registry.table('creatures').index('dwarf'), at, 'fortress', {
    name: record.name, sex: record.sex, ageTicks: 0, child: false, dwarf: dwarfComponents(record, g.registry, g.world.rngFor('10'), 'none'),
  });
}

/** Granite with a cavern pocket in band 1 (ground z17, air z18 and z19) and a dug floor at its corner. */
function corner(): { g: HeadlessGame; map: Map3D; dug: TileIndex; side: TileIndex; seen: GameEvent[] } {
  const map = new Map3D(16, 16, 30);
  for (let z = 0; z < 30; z += 1) for (let y = 0; y < 16; y += 1) for (let x = 0; x < 16; x += 1) put(map, x, y, z, TileKind.Wall);
  for (let y = 4; y <= 8; y += 1) for (let x = 4; x <= 8; x += 1) {
    put(map, x, y, 17, TileKind.Floor);
    put(map, x, y, 18, TileKind.Open);
    put(map, x, y, 19, TileKind.Open);
  }
  // The dug tile touches the pocket's floor (8,8,17) only at its corner; both sides are rock.
  const dug = put(map, 9, 9, 17, TileKind.Floor);
  // Where the hall stands: three tiles beside the dug one, with a dwarf on them.
  for (let x = 10; x <= 12; x += 1) put(map, x, 9, 17, TileKind.Floor);
  const g = new HeadlessGame({ seed: 't1459', map });
  hallDwarf(g, map.index(12, 9, 17));
  const seen: GameEvent[] = [];
  g.world.onEvents((batch) => seen.push(...batch));
  return { g, map, dug, side: map.index(9, 8, 17), seen };
}

describe('T-1459 a cavern seen at a corner is not open', () => {
  it('breaches with open false, and opens when a side tile is dug', () => {
    const { g, map, dug, side, seen } = corner();
    const core = (g.terrain as TerrainSystem).core;
    const terrain = g.world.readers.of<TerrainReader>('03');
    expect(core.checkBreach(dug)).toBe(1);
    g.step(2);
    const breach = seen.find((e) => e.type === 'CavernBreached');
    expect(breach?.['open']).toBe(false);
    expect(terrain.cavernBreached(1)).toBe(true);
    expect(terrain.cavernOpen(1)).toBe(false);
    expect(seen.some((e) => e.type === 'CavernOpened')).toBe(false);
    // Dig the rock north of the dug tile: a walker now steps straight into the pocket.
    core.writeMany([{ tile: side, kind: TileKind.Floor, material: GRANITE }]);
    g.step(TICKS_PER_HOUR + 1);
    const opened = seen.filter((e) => e.type === 'CavernOpened');
    expect(opened.map((e) => e['cavern'])).toEqual([1]);
    expect(opened[0]?.['tile']).toBe(map.index(8, 8, 17));
    expect(terrain.cavernOpen(1)).toBe(true);
  });

  it('a dig straight into the cavern breaches it open at once', () => {
    const { g, map, seen } = corner();
    const core = (g.terrain as TerrainSystem).core;
    const dug = put(map, 9, 6, 17, TileKind.Floor);
    for (let y = 6; y <= 8; y += 1) put(map, 10, y, 17, TileKind.Floor);
    for (let y = 6; y <= 9; y += 1) map.markChunkDirty(map.index(10, y, 17), true, true);
    g.step(1);
    expect(core.checkBreach(dug)).toBe(1);
    g.step(2);
    expect(seen.find((e) => e.type === 'CavernBreached')?.['open']).toBe(true);
    expect(g.world.readers.of<TerrainReader>('03').cavernOpen(1)).toBe(true);
    expect(seen.some((e) => e.type === 'CavernOpened')).toBe(false);
  });
});
