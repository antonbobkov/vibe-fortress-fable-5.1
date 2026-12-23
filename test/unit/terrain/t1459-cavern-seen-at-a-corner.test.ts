/**
 * T-1459: a dig that meets a cavern only at a corner past rock breaches it as a sight, not an
 * opening (`03` § Discovery): `CavernBreached` says `open: false`, and `CavernOpened` follows when
 * digging a side tile lets a walker cross.
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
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

/** Granite with a cavern pocket in band 1 (floor z18, air z19) and a dug floor at its corner. */
function corner(): { g: HeadlessGame; map: Map3D; dug: TileIndex; side: TileIndex; seen: GameEvent[] } {
  const map = new Map3D(16, 16, 30);
  for (let z = 0; z < 30; z += 1) for (let y = 0; y < 16; y += 1) for (let x = 0; x < 16; x += 1) put(map, x, y, z, TileKind.Wall);
  for (let y = 4; y <= 8; y += 1) for (let x = 4; x <= 8; x += 1) {
    put(map, x, y, 18, TileKind.Floor);
    put(map, x, y, 19, TileKind.Open);
  }
  // The dug tile touches the pocket's floor (8,8,18) only at its corner; both sides are rock.
  const dug = put(map, 9, 9, 18, TileKind.Floor);
  const g = new HeadlessGame({ seed: 't1459', map });
  const seen: GameEvent[] = [];
  g.world.onEvents((batch) => seen.push(...batch));
  return { g, map, dug, side: map.index(9, 8, 18), seen };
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
    g.step(2);
    const opened = seen.filter((e) => e.type === 'CavernOpened');
    expect(opened.map((e) => e['cavern'])).toEqual([1]);
    expect(opened[0]?.['tile']).toBe(map.index(8, 8, 18));
    expect(terrain.cavernOpen(1)).toBe(true);
  });

  it('a dig straight into the cavern breaches it open at once', () => {
    const { g, map, seen } = corner();
    const core = (g.terrain as TerrainSystem).core;
    const dug = put(map, 9, 6, 18, TileKind.Floor);
    expect(core.checkBreach(dug)).toBe(1);
    g.step(2);
    expect(seen.find((e) => e.type === 'CavernBreached')?.['open']).toBe(true);
    expect(g.world.readers.of<TerrainReader>('03').cavernOpen(1)).toBe(true);
    expect(seen.some((e) => e.type === 'CavernOpened')).toBe(false);
  });
});
