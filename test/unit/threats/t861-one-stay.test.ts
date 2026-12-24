/**
 * T-861: a party has one stay at its goal (18 § Party AI, Loiter). A raid that loiters at a locked
 * gate and gets through near the end of its loiter goes on, at the hearth it reaches, with its first
 * loiter's clock: it does not wait a second full loiter there. A loiter at a second locked line, a
 * goal still unreachable, keeps a clock of its own (T-822).
 */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, type Party } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { holdLoiter, loiterAtGoal, loiterHeld } from '@systems/threats/breakers';
import { LOITER_DAYS_RAID } from '@systems/threats/constants';
import { spawnHostileMember } from '@systems/threats/parties';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;
const LOITER = LOITER_DAYS_RAID * TICKS_PER_DAY;

/** A rock ring from `lo` to `hi` round the hearth at (24, 24), with a locked granite door at (24, lo). */
function walledWithDoor(w: TestWorld, lo: number, hi: number): EntityId {
  for (let x = lo; x <= hi; x++) {
    for (let y = lo; y <= hi; y++) {
      if ((x !== lo && x !== hi && y !== lo && y !== hi) || (x === 24 && y === lo)) continue;
      const t = w.index(x, y, Z);
      w.carve(t, TileKind.Wall);
      w.setBuildingBlock(t, true);
    }
  }
  const door = w.build('door', w.index(24, lo, Z), 'granite');
  w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' });
  return door;
}

/** A raid of three goblin warriors (none breaks doors) just outside the north door at (24, 19). */
function raid(w: TestWorld): Party {
  const entities = w.game.world.entities;
  const partyId = entities.create('party');
  entities.add(partyId, C.Party, {
    civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: 3,
  });
  const rng = w.game.world.rngFor('18');
  for (let i = 0; i < 3; i++) spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'gloam_warrior', 'warriors', w.index(23 + i, 18, Z), 2, false);
  const P = entities.get(partyId, C.Party) as Party;
  P.leaderId = P.members[0] as EntityId;
  return P;
}

/** The party still looks for a way in (18 § Siege breakers, Wrecking, T-1563): with nothing outside to wreck it would else go home long before its loiter is over. */
function looking(P: Party, tick: number): void {
  if (P.wreck !== undefined) P.wreck.idleSince = tick;
}

function setup(seed: string): { w: TestWorld; P: Party; outer: EntityId } {
  const w = new TestWorld({ world: 'flat-test', seed, embark: 'none' });
  w.build('hearth', w.index(24, 24, Z), 'granite');
  const outer = walledWithDoor(w, 20, 28);
  w.step(1);
  const P = raid(w);
  w.step(1);
  return { w, P, outer };
}

describe('T-861 a party has one stay at its goal', () => {
  it('a raid that gets through its gate late in its loiter does not wait a second loiter at the hearth', () => {
    const { w, P, outer } = setup('t861-one-stay');
    w.until(() => P.state === 'loiter', 1500);
    expect(P.goalUnreachable).toBe(true);
    const first = P.stateSince;
    // Near the end of its loiter, the gate is opened: the hearth is reachable and the raid goes in.
    w.until(() => { looking(P, w.tick); return w.tick >= first + LOITER - 300; }, LOITER);
    expect(P.state).toBe('loiter');
    w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: outer, mode: 'open' });
    let wentIn = false;
    w.until(() => { if (P.state === 'approach') wentIn = true; return wentIn && P.state === 'loiter'; }, 1500);
    expect(P.goalUnreachable).not.toBe(true);
    // Its loiter at the hearth goes on with the first loiter's clock: it goes home on that clock's
    // time, not a full loiter later.
    w.until(() => P.state === 'retreat' || P.state === 'gone', LOITER);
    expect(w.tick).toBeLessThan(first + LOITER + 900);
    expect(P.outcome).toBe('withdrew');
  });

  it('a loiter at a second locked line, a goal still out of reach, has a clock of its own (T-822)', () => {
    const P = { state: 'loiter', stateSince: 1000, goalUnreachable: true, goalTile: 500 } as Party;
    loiterAtGoal(P);
    expect(P.firstLoiter).toEqual({ since: 1000, hold: 0 });
    P.loiterHold = { since: 1000, ticks: 400 };
    holdLoiter(P);
    expect(P.firstLoiter).toEqual({ since: 1000, hold: 401 });
    // A later loiter at a line still to break, the next one (another loiter tile), keeps its own clock.
    P.goalTile = 600;
    P.stateSince = 5000;
    loiterAtGoal(P);
    expect(P.stateSince).toBe(5000);
    expect(loiterHeld(P)).toBe(0);
    // A later loiter at a goal it can reach goes on with the first loiter's clock and hold.
    P.goalUnreachable = false;
    P.stateSince = 7000;
    loiterAtGoal(P);
    expect(P.stateSince).toBe(1000);
    expect(loiterHeld(P)).toBe(401);
    expect(P.firstLoiter).toEqual({ since: 1000, hold: 401 });
  });
});
