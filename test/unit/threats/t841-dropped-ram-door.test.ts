/**
 * T-841: a dropped ram slows the door (14 § Doors and hatches; 18 § Siege breakers). A ram's strike
 * counts `RAM_STRIKES` strikes of a breaker without one, so the ram keeps its material times and a
 * lone trollkin takes `RAM_STRIKES` times as long. T-852: the crew's survivor leaves the face once
 * the ram is dropped and does not strike it again; the ram's work is kept for any other breaker.
 */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { DOOR_BREAK_TICKS, DOOR_BREAK_TICKS_STONE, RAM_STRIKES } from '@systems/buildings/constants';
import type { BuildingsReader } from '@systems/buildings/reader';
import { WRECK_LOOK_TICKS, WRECK_NOTHING_TICKS } from '@systems/threats/constants';
import { spawnHostileMember } from '@systems/threats/parties';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;

/** A ring of natural rock around (24, 24) from 20 to 28, with a locked door of `material` at (24, 20). */
function gated(w: TestWorld, material: string): EntityId {
  w.build('hearth', w.index(24, 24, Z), 'granite');
  for (let x = 20; x <= 28; x++) {
    for (let y = 20; y <= 28; y++) {
      if ((x !== 20 && x !== 28 && y !== 20 && y !== 28) || (x === 24 && y === 20)) continue;
      const t: TileIndex = w.index(x, y, Z);
      w.carve(t, TileKind.Wall);
      w.setBuildingBlock(t, true);
    }
  }
  const doorId = w.build('door', w.index(24, 20, Z), material);
  w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: doorId, mode: 'locked' });
  return doorId;
}

/** A siege party; `ram` gives it the pair at (26, 9) and (22, 9), else one trollkin beside the door. */
function siege(w: TestWorld, ram: boolean): EntityId[] {
  const entities = w.game.world.entities;
  const partyId = entities.create('party');
  entities.add(partyId, C.Party, {
    civ: 'gloam', purpose: 'siege', members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick - 200, stateSince: w.tick, loot: [], edge: 'n', size: ram ? 3 : 1, breakers: ram ? ['ram'] : [],
  });
  const rng = w.game.world.rngFor('18');
  if (!ram) return [spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'trollkin', 'warriors', w.index(24, 19, Z), 2, true)];
  spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'gloam_captain', 'captain', w.index(24, 8, Z), 2, true);
  return [26, 22].map((x) => spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'trollkin', 'ram', w.index(x, 9, Z), 2, false));
}

describe('T-841 a dropped ram slows the door', () => {
  it('a trollkin without a ram takes RAM_STRIKES times the ram\'s time at a door', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't841-bare', embark: 'none' });
    const doorId = gated(w, 'oak');
    siege(w, false);
    w.step(DOOR_BREAK_TICKS + 50);
    expect(w.events('DoorBroken').length).toBe(0);
    const progress = w.readers.of<BuildingsReader>('14').breakProgress(doorId);
    expect(progress?.need).toBe(DOOR_BREAK_TICKS * RAM_STRIKES);
    expect(progress?.done).toBeGreaterThan(DOOR_BREAK_TICKS);
    const more = w.until((tw) => tw.events('DoorBroken').length > 0, DOOR_BREAK_TICKS * (RAM_STRIKES - 1));
    expect(more).toBeLessThan(DOOR_BREAK_TICKS * (RAM_STRIKES - 1));
    expect(w.events('DoorBroken')[0]!['by']).toBe('breaker');
  });

  it('the ram strikes RAM_STRIKES a tick, and its survivor leaves the face once it is dropped (T-852)', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't841-drop', embark: 'none' });
    const doorId = gated(w, 'granite');
    const [a, b] = siege(w, true) as [EntityId, EntityId];
    const buildings = w.readers.of<BuildingsReader>('14');
    const done = (): number => buildings.breakProgress(doorId)?.done ?? 0;
    expect(buildings.breakProgress(doorId)?.need).toBe(DOOR_BREAK_TICKS_STONE * RAM_STRIKES);
    w.until(() => done() > 0, 600);
    w.step(10);
    const atRam = done();
    w.step(100);
    expect(done() - atRam).toBe(100 * RAM_STRIKES);
    w.game.world.entities.destroy(a);
    w.step(5);
    expect(w.events('RamDropped').length).toBe(1);
    const H = w.game.world.entities.get(b, C.Hostile);
    expect(H?.leftFaceId).toBe(doorId);
    expect(H?.breakingDoorId).toBe(0);
    const atDrop = done();
    expect(atDrop).toBeGreaterThan(0);
    // It never strikes the door again while it is here. With no way in and nothing outside to wreck, the siege
    // goes home (18 § Siege breakers, Wrecking, T-1563), and the survivor with it.
    const leaves = WRECK_LOOK_TICKS + WRECK_NOTHING_TICKS.siege;
    let here = 0;
    for (let t = 0; t < DOOR_BREAK_TICKS_STONE * RAM_STRIKES; t += 1) {
      w.step(1);
      const left = w.game.world.entities.get(b, C.Hostile);
      if (left === undefined) continue;
      here += 1;
      expect(left.breakingDoorId).toBe(0);
    }
    expect(here).toBeGreaterThanOrEqual(leaves);
    expect(w.game.world.entities.alive(b)).toBe(false);
    expect(w.events('RaidShutOut').map((e) => e['nothing'])).toEqual([true]);
    expect(done()).toBe(atDrop);
    expect(w.events('DoorBroken').length).toBe(0);
  });

  it('a plain trollkin that comes to the dropped ram face goes on with the ram work (T-852)', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't852-other', embark: 'none' });
    const doorId = gated(w, 'granite');
    const [a] = siege(w, true) as [EntityId, EntityId];
    const buildings = w.readers.of<BuildingsReader>('14');
    const done = (): number => buildings.breakProgress(doorId)?.done ?? 0;
    w.until(() => done() > 0, 600);
    w.step(50);
    w.game.world.entities.destroy(a);
    w.step(5);
    expect(w.events('RamDropped').length).toBe(1);
    const atDrop = done();
    // Another trollkin of the siege beside the door strikes it, at one strike a tick, from the ram's
    // work; the crew's survivor, beside it too, does not.
    const partyId = w.game.world.entities.with(C.Party)[0] as EntityId;
    spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'), partyId, 'trollkin', 'warriors', w.index(24, 19, Z), 2, true);
    w.step(100);
    expect(done() - atDrop).toBeGreaterThanOrEqual(95);
    expect(done() - atDrop).toBeLessThanOrEqual(100);
  });
});
