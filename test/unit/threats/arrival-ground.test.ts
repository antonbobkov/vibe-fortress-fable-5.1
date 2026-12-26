/** 18 § Arrival and warning: nobody arrives inside what stands on the edge: a troll's stones, a statue, a wall. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { ARRIVAL_SPREAD, ARRIVAL_TICKS } from '@systems/threats/constants';
import { arriveParty, type PendingSpawnState } from '@systems/threats';
import { TestWorld } from '../../scenarios/test-world';

describe('who arrives where something stands', () => {
  it('comes in beside it, at once or later, and is shut in nothing', () => {
    const w = new TestWorld({ seed: 'arrival-ground', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const { world } = w.game;
    w.build('troll_statue', w.index(0, 0, Z), 'granite');
    w.build('troll_boulders', w.index(4 * ARRIVAL_SPREAD, 0, Z), 'granite');
    const { partyId, pendingSpawns } = arriveParty(world as never, w.game.registry, world.rngFor('18'), 'raid', 'gloam', 8, 'n', w.tick, 60, 3, false);
    expect(pendingSpawns.map((s) => s.tile)).toContain(w.index(4 * ARRIVAL_SPREAD, 0, Z));
    (world.scheduler.byId('18') as unknown as { pendingSpawns: PendingSpawnState[] }).pendingSpawns.push(...pendingSpawns);
    // A wall that goes up while they come.
    w.carve(w.index(3 * ARRIVAL_SPREAD, 0, Z), TileKind.Wall);
    const met = new Set<EntityId>();
    for (let t = 0; t <= ARRIVAL_TICKS + 5; t += 1) {
      for (const id of world.entities.get(partyId, C.Party)?.members ?? []) {
        if (met.has(id)) continue;
        met.add(id);
        const p = world.entities.get(id, C.Position)!;
        expect(w.pathing.graph.passable(w.index(p.x, p.y, p.z), 'walker'), `${p.x},${p.y}`).toBe(true);
      }
      w.step(1);
    }
    expect(met.size).toBe(pendingSpawns.length + 1);
  });
});
