/** 14 § Placement: two builders side by side, each on the tile of the other's wall, do not wait for one another. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import type { JobsSystem } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';

/** Two walls side by side, their stone on the sites, and a dwarf at work on each from the other's tile. */
function facing(): { w: TestWorld; built: () => boolean[]; from: number } {
  const w = new TestWorld({ seed: 'facing-builders', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const tiles = [w.index(40, 40, Z), w.index(41, 40, Z)] as const;
  const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
  const sites = tiles.map((origin) => {
    w.spawnItem('stone_block', 'granite', origin);
    expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'wall', origin, orientation: 0, materialChoice: 0 }).ok).toBe(true);
    return system.lastPlacedBuilding;
  });
  const dwarves = [w.spawnDwarf({ at: tiles[1] }), w.spawnDwarf({ at: tiles[0] })];
  const { board } = w.game.world.scheduler.byId('11') as JobsSystem;
  const jobOf = (site: number) => [...board.jobs.values()].find((j) => j.target.ref === site && board.typeId(j) === 'build');
  w.until(() => sites.every((site, k) => {
    const job = jobOf(site);
    if (job !== undefined) job.data['standTile'] = tiles[1 - k]!;
    return job !== undefined && job.workerId !== 0 && job.state === 'working' && w.game.movement.tileOf(job.workerId) === tiles[1 - k];
  }), 1500);
  expect(dwarves.map((id) => w.game.world.entities.get(id, C.Worker)?.jobId ?? 0)).not.toContain(0);
  const buildings = w.readers.of<BuildingsReader>('14');
  return { w, built: () => sites.map((id) => buildings.get(id)?.state === 'built'), from: w.tick };
}

describe('14 § Placement: builders on the tiles of one another’s walls', () => {
  it('step off as their walls are done, and both walls stand within a few hours', () => {
    const { w, built, from } = facing();
    w.until(() => built().every(Boolean), 400);
    expect(w.tick - from).toBeLessThan(200);
    expect(w.events('BuildingCompleted')).toHaveLength(2);
  });
});
