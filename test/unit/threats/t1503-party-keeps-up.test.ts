/**
 * T-1503: a party keeps up with its captain (18 § Party AI, Approach; 22 § Movement helper, A target that
 * moves). Each follower is sent to its captain's tile every tick, and used to begin its step again at each
 * tile he took, so the captain came to the walls alone.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_YEAR } from '@core/constants';
import { tilesApart } from '@core/keeper';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { ARRIVAL_TICKS, FOLLOW_RADIUS } from '@systems/threats/constants';
import { arriveParty, spawnHostileMember } from '@systems/threats/parties';
import { TestWorld } from '../../scenarios/test-world';

describe('T-1503 a party and its captain', () => {
  it('a raid comes to the walls together, its last raider no further behind than it came after', () => {
    const w = new TestWorld({ seed: 't1503-raid', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: TICKS_PER_YEAR });
    const granite = w.game.registry.table('materials').index('granite');
    // A dwarf shut in a cell of granite, far from the raid's edge.
    const [cx, cy] = [48, 75];
    w.spawnDwarf({ at: w.index(cx, cy, Z) });
    for (let x = cx - 1; x <= cx + 1; x += 1) for (let y = cy - 1; y <= cy + 1; y += 1) for (const z of [Z, Z + 1]) if (z > Z || x !== cx || y !== cy) w.game.world.services.terrain.setKind(w.index(x, y, z), TileKind.Wall, granite);
    w.step(1);
    const rng = w.game.world.rngFor('t1503');
    const { partyId, pendingSpawns } = arriveParty(w.game.world, w.game.registry, rng, 'raid', 'gloam', 8, 'n', w.tick, 15, 2, false);
    let waiting = pendingSpawns;
    const party = () => w.game.world.entities.get(partyId, C.Party)!;
    const at = (id: EntityId): number => w.game.movement.tileOf(id);
    const gap = (): number[] => party().members.filter((m) => m !== party().leaderId).map((m) => tilesApart(w.map, at(m) as never, at(party().leaderId) as never));
    const start = at(party().leaderId);
    const from = w.tick;
    const step = (): void => {
      w.step(1);
      for (const p of waiting.filter((q) => q.tick <= w.tick)) spawnHostileMember(w.game.world, w.game.registry, rng, p.partyId, p.species, p.role, p.tile, p.gearTier, p.isCaptain);
      waiting = waiting.filter((q) => q.tick > w.tick);
    };
    // The party trickles in over ARRIVAL_TICKS; its captain walks from the first.
    while (w.tick - from < 2 * ARRIVAL_TICKS) step();
    expect(waiting).toEqual([]);
    const walked = tilesApart(w.map, start as never, at(party().leaderId) as never);
    expect(walked).toBeGreaterThan(25);
    expect(gap()).toHaveLength(8);
    // The last came 87 ticks after him: 14 tiles at a captain's 0.165.
    expect(Math.max(...gap()), `gaps ${gap().join(',')}`).toBeLessThan(walked / 2);
    while (party().state === 'approach' && w.tick - from < 2000) step();
    expect(Math.max(...gap()), `gaps ${gap().join(',')}`).toBeLessThanOrEqual(FOLLOW_RADIUS + 1);
  });
});
