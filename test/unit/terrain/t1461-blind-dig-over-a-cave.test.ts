/**
 * T-1461: digs planned blind over what turns out to be a cave's open air are cleared, with their
 * jobs, when the tiles are discovered (`03` § Tile transitions, § Discovery), not left for good
 * as "Dig ×9: no path".
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { HeadlessGame } from '@app/headless';
import { Designation, Map3D, TileFlag, TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { JobsReader } from '@systems/jobs';
import type { TerrainReader, TerrainSystem } from '@systems/terrain';

const GRANITE = contentRegistry().table('materials').index('granite');

function put(map: Map3D, x: number, y: number, z: number, kind: TileKind): TileIndex {
  const i = map.index(x, y, z);
  map.kind[i] = kind;
  map.material[i] = kind === TileKind.Open ? 0 : GRANITE;
  map.flags[i] = 0;
  return i;
}

describe('T-1461 blind digs over a cave are cleared when it is seen', () => {
  it('a dig designated on undiscovered open air goes, with its job, once the tile is discovered', () => {
    // A granite block with a small open pocket inside cavern band 1, nothing discovered.
    const map = new Map3D(16, 16, 30);
    for (let z = 0; z < 30; z += 1) for (let y = 0; y < 16; y += 1) for (let x = 0; x < 16; x += 1) put(map, x, y, z, TileKind.Wall);
    const air: TileIndex[] = [];
    for (let y = 5; y <= 7; y += 1) for (let x = 5; x <= 7; x += 1) {
      put(map, x, y, 18, TileKind.Floor);
      air.push(put(map, x, y, 19, TileKind.Open));
    }
    const rock = map.index(9, 6, 19);
    const g = new HeadlessGame({ seed: 't1461', map });
    const terrain = g.world.readers.of<TerrainReader>('03');
    // Planned blind: the air and the rock beside it, all undiscovered, take the dig.
    expect(g.world.applyCommand({ type: 'Designate', tiles: [...air, rock], kind: 'dig', priority: 4 })).toEqual({ ok: true });
    for (const t of [...air, rock]) expect(terrain.designationAt(t)?.kind).toBe(Designation.Dig);
    g.step(2);
    const jobs = g.world.readers.of<JobsReader>('11');
    const digJobs = (): TileIndex[] => jobs.list().filter((j) => j.target.kind === 'tile').map((j) => j.target.ref as TileIndex).sort((a, b) => a - b);
    expect(digJobs()).toEqual([...air, rock].sort((a, b) => a - b));
    // The pocket is seen (a breach, a dwarf beside it): every tile of air loses its dig.
    const core = (g.terrain as TerrainSystem).core;
    for (const t of air) core.discoverAround(t);
    for (const t of air) {
      expect(map.hasFlag(t, TileFlag.Discovered)).toBe(true);
      expect(terrain.designationAt(t)?.kind ?? Designation.None).toBe(Designation.None);
    }
    // The rock keeps its dig; the jobs on the air are gone at the producer's next scan.
    expect(terrain.designationAt(rock)?.kind).toBe(Designation.Dig);
    g.step(2);
    expect(digJobs()).toEqual([rock]);
  });
});
