/**
 * 18 § Morale, Nerve, and § Party AI, Approach. In a long game (T-1857's sweep) an ambush's leader lost
 * his nerve and ran for the edge: the nearest edge tile was looked for again on every step, and between
 * two ways of a length he went to and fro for good. The party followed him, never came to its goal, so
 * never waited and never went home; the hall sat behind its alert for 67 days and died of thirst.
 */
import { describe, expect, it } from 'vitest';
import { C, type Party } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { arriveParty, spawnHostileMember } from '@systems/threats/parties';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;

function ambush(seed: string): { w: TestWorld; P: () => Party; put: (m: EntityId, at: TileIndex) => void } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.build('hearth', w.index(40, 40, Z), 'granite');
  w.step(1);
  const world = w.game.world;
  const reg = w.game.registry;
  const rng = world.rngFor('t1857-runner');
  const { partyId, pendingSpawns } = arriveParty(world as never, reg, rng, 'ambush', 'gloam', 6, 'n', w.tick, 15, 2, false);
  for (const s of pendingSpawns) spawnHostileMember(world as never, reg, rng, s.partyId, s.species, s.role, s.tile, s.gearTier, s.isCaptain);
  w.step(1);
  const put = (m: EntityId, at: TileIndex): void => {
    const p = world.entities.get(m, C.Position)!;
    world.services.movement?.stopWalking(m);
    world.services.spatial?.remove(m, w.index(p.x, p.y, p.z));
    world.entities.add(m, C.Position, { x: world.map.xOf(at), y: world.map.yOf(at), z: world.map.zOf(at) });
    world.services.spatial?.insert(m, at);
  };
  return { w, P: () => world.entities.get(partyId, C.Party)!, put };
}

describe('a raider who runs', () => {
  it('keeps the way it took: two ways of a length do not hold it between them', () => {
    const { w, P, put } = ambush('t1857-runner');
    // Two lanes to the north edge, (12, 0) and (14, 0), that meet only at (20, 8) and (21, 8). From the first tile
    // the nearest edge tile is the far lane's, from the second the near lane's: each lies past the other.
    const lane = new Set<string>();
    for (let y = 0; y <= 8; y += 1) lane.add(`14,${y}`);
    for (let x = 14; x <= 21; x += 1) lane.add(`${x},8`);
    lane.add('21,9');
    for (let x = 12; x <= 21; x += 1) lane.add(`${x},10`);
    for (let y = 0; y <= 10; y += 1) lane.add(`12,${y}`);
    for (let y = 0; y <= 11; y += 1) for (let x = 11; x <= 22; x += 1) if (!lane.has(`${x},${y}`)) w.carve(w.index(x, y, Z), TileKind.Wall);
    w.step(1);
    const ent = w.game.world.entities;
    const runner = P().members.find((m) => ent.get(m, C.Hostile)?.role !== 'captain')!;
    put(runner, w.index(20, 8, Z));
    Object.assign(ent.get(runner, C.Hostile)!, { nerveLost: true, behaviorState: 'flee' });
    expect(w.reachable(w.index(20, 8, Z), w.index(12, 0, Z))).toBe(true);
    w.until(() => !ent.alive(runner), TICKS_PER_DAY);
    expect(ent.alive(runner)).toBe(false);
  });

  it('leads nobody while another stands: the lead goes to the next', () => {
    const { w, P, put } = ambush('t1857-leader');
    const ent = w.game.world.entities;
    const runner = P().leaderId;
    Object.assign(ent.get(runner, C.Hostile)!, { nerveLost: true, behaviorState: 'flee' });
    // A long way from any edge.
    P().members.forEach((m, k) => put(m, w.index(30 + k, 24, Z)));
    w.step(40);
    expect(ent.alive(runner), 'it has not left the map yet').toBe(true);
    expect(P().leaderId).not.toBe(runner);
    expect(ent.get(P().leaderId, C.Hostile)?.nerveLost).not.toBe(true);
  });
});
