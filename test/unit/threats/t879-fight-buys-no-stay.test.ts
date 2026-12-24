/**
 * T-879: a fight buys no new stay at a line (18 § Party AI, Loiter). A party loitering at a locked
 * gate, its goal out of reach, that is drawn into a fight and comes back to the same gate goes on with
 * its loiter's clock; only a loiter at a new line (a line broken, the goal moved on) starts its own.
 * On three-years-p4-5 at shift 50 a siege fought twice in a gatehouse it had broken into and waited
 * a fresh five days at the same second line each time: 13.6 days on the map.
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

/** A rock ring from 20 to 28 round the hearth at (24, 24), with a locked granite door at (24, 20). */
function walledWithDoor(w: TestWorld): void {
  for (let x = 20; x <= 28; x++) {
    for (let y = 20; y <= 28; y++) {
      if ((x !== 20 && x !== 28 && y !== 20 && y !== 28) || (x === 24 && y === 20)) continue;
      const t = w.index(x, y, Z);
      w.carve(t, TileKind.Wall);
      w.setBuildingBlock(t, true);
    }
  }
  const door = w.build('door', w.index(24, 20, Z), 'granite');
  w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' });
}

/** A raid of three goblin warriors (none breaks doors) just outside the north door. */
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

describe('T-879 a fight buys no new stay at a line', () => {
  it('a raid drawn from its loiter at a locked gate into a fight goes on with its loiter clock when it comes back', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't879-fight', embark: 'none' });
    w.build('hearth', w.index(24, 24, Z), 'granite');
    walledWithDoor(w);
    w.step(1);
    const P = raid(w);
    w.step(1);
    w.until(() => P.state === 'loiter', 1500);
    expect(P.goalUnreachable).toBe(true);
    const first = P.stateSince;
    const gate = P.goalTile;
    // Late in its loiter a dwarf walks up outside: the raid fights, then comes back to the same gate.
    w.until(() => { looking(P, w.tick); return w.tick >= first + LOITER - 600; }, LOITER);
    expect(P.state).toBe('loiter');
    w.spawnDwarf({ at: w.index(24, 12, Z) });
    let fought = false;
    w.until(() => { if (P.state === 'engage') fought = true; return fought && P.state === 'loiter'; }, 2400);
    expect(fought).toBe(true);
    expect(P.goalUnreachable).toBe(true);
    expect(P.goalTile).toBe(gate);
    // The gate's loiter goes on: the raid goes home on its first clock, not a full loiter later.
    w.until(() => P.state === 'retreat' || P.state === 'gone', LOITER);
    expect(P.state === 'retreat' || P.state === 'gone').toBe(true);
    expect(w.tick).toBeLessThan(first + LOITER + 1500);
  });

  it('a later loiter on the same tile goes on with the line loiter; one on another tile has its own clock', () => {
    const P = { state: 'loiter', stateSince: 1000, goalUnreachable: true, goalTile: 500 } as Party;
    loiterAtGoal(P);
    expect(P.lineLoiter).toEqual({ since: 1000, hold: 0, goal: 500 });
    P.loiterHold = { since: 1000, ticks: 300 };
    holdLoiter(P);
    expect(P.lineLoiter).toEqual({ since: 1000, hold: 301, goal: 500 });
    // The goal moves on during the loiter (a gate broken, the next line still shut): the loiter's tile follows it.
    P.goalTile = 600;
    loiterAtGoal(P);
    expect(P.lineLoiter).toEqual({ since: 1000, hold: 301, goal: 600 });
    // Back from a fight, at the same tile: the same loiter's clock and hold.
    P.stateSince = 4000;
    loiterAtGoal(P);
    expect(P.stateSince).toBe(1000);
    expect(loiterHeld(P)).toBe(301);
    // A line broken in the fight, a loiter at the next one: a clock of its own.
    P.goalTile = 700;
    P.stateSince = 5000;
    loiterAtGoal(P);
    expect(P.stateSince).toBe(5000);
    expect(loiterHeld(P)).toBe(0);
    expect(P.lineLoiter).toEqual({ since: 5000, hold: 0, goal: 700 });
  });
});
