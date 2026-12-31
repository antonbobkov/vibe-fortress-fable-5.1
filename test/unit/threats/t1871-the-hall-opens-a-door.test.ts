/**
 * T-1871: a door that the hall opens itself is a line that gives (18 § Party AI, Loiter). A raid whose walk to the
 * hearth has failed waits before the shut door; unlocked by hand, by the alert's end or by a lever, it comes in, and
 * with the clock it had: opening a door and shutting it again buys no new stay.
 */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, type Building, type Party } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { LOITER_DAYS_RAID } from '@systems/threats/constants';
import type { BuildingsSystem } from '@systems/buildings';
import { spawnHostileMember } from '@systems/threats/parties';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;
const LOITER = LOITER_DAYS_RAID * TICKS_PER_DAY;

/** A rock ring from `lo` to `hi` round the hearth at (24, 24), with an open granite door at (24, lo). */
function walledWithDoor(w: TestWorld, lo: number, hi: number): EntityId {
  for (let x = lo; x <= hi; x++) {
    for (let y = lo; y <= hi; y++) {
      if ((x !== lo && x !== hi && y !== lo && y !== hi) || (x === 24 && y === lo)) continue;
      const t = w.index(x, y, Z);
      w.carve(t, TileKind.Wall);
      w.setBuildingBlock(t, true);
    }
  }
  return w.build('door', w.index(24, lo, Z), 'granite');
}

/** A raid of three goblin warriors (none breaks doors) on its way to the open door from the north. */
function raid(w: TestWorld): Party {
  const entities = w.game.world.entities;
  const partyId = entities.create('party');
  entities.add(partyId, C.Party, {
    civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: 3,
  });
  const rng = w.game.world.rngFor('18');
  for (let i = 0; i < 3; i++) spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'gloam_warrior', 'warriors', w.index(23 + i, 2, Z), 2, false);
  const P = entities.get(partyId, C.Party) as Party;
  P.leaderId = P.members[0] as EntityId;
  return P;
}

/** A door in a wall of its own, far from the hall. */
function doorAt(w: TestWorld, x: number, y: number): EntityId {
  for (const dx of [-1, 1]) { const t = w.index(x + dx, y, Z); w.carve(t, TileKind.Wall); w.setBuildingBlock(t, true); }
  return w.build('door', w.index(x, y, Z), 'granite');
}

const mode = (w: TestWorld, buildingId: EntityId, to: string): void => { expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId, mode: to }).ok).toBe(true); };
const alert = (w: TestWorld, level: string): void => { expect(w.game.world.applyCommand({ type: 'SetAlert', level }).ok).toBe(true); };
/** The party still looks for a way in (18 § Wrecking): with nothing outside to wreck it would else go home long before its stay is over. */
const looking = (P: Party, tick: number): void => { if (P.wreck !== undefined) P.wreck.idleSince = tick; };
const inside = (w: TestWorld, P: Party): boolean => P.members.some((m) => (w.game.world.entities.get(m, C.Position)?.y ?? 0) > 20);

/** The raid is on its way in when `shut` closes the door before it: its walk fails, and it waits. */
function shutOut(seed: string, shut: (w: TestWorld, door: EntityId) => void): { w: TestWorld; P: Party; door: EntityId } {
  const w = new TestWorld({ world: 'flat-test', seed, embark: 'none', surfaceWildlife: 'none' });
  w.forceWeather('clear');
  w.build('hearth', w.index(24, 24, Z), 'granite');
  const door = walledWithDoor(w, 20, 28);
  w.step(1);
  const P = raid(w);
  w.step(20);
  expect(P.goalUnreachable).not.toBe(true);
  shut(w, door);
  w.until(() => P.state === 'loiter', 1500);
  expect(P.walkUnreachable).toBe(true);
  w.until(() => { looking(P, w.tick); return w.tick >= P.stateSince + 300; }, 400);
  expect(P.state).toBe('loiter');
  expect(inside(w, P)).toBe(false);
  return { w, P, door };
}

describe('T-1871 raiders at a locked door notice when the hall opens it', () => {
  it('comes in by a door unlocked by hand', () => {
    const { w, P, door } = shutOut('t1871-hand', (x, d) => { mode(x, d, 'locked'); });
    mode(w, door, 'open');
    w.until(() => inside(w, P), 400);
    expect(P.goalUnreachable).toBe(false);
    // Nothing was broken: a roof is no more the hall's than before.
    expect(P.breached).toBeUndefined();
  });

  it('comes in by a Lock on alert door when the alert is lowered to Calm, and not at Watch', () => {
    const { w, P } = shutOut('t1871-alert', (x, d) => { mode(x, d, 'lock_on_alert'); alert(x, 'hearth'); });
    alert(w, 'watchful');
    w.step(400);
    expect(inside(w, P)).toBe(false);
    expect(P.walkUnreachable).toBe(true);
    alert(w, 'calm');
    w.until(() => inside(w, P), 400);
  });

  it('comes over a bridge that is let down', () => {
    const { w, P } = shutOut('t1871-bridge', (x, d) => { mode(x, d, 'locked'); });
    const bridge = w.build('drawbridge', w.index(10, 40, Z), 'oak');
    const b = w.game.world.entities.get(bridge, C.Building) as Building;
    expect(b.toggled).toBe(false);
    w.game.world.emit({ type: 'BuildingStateChanged', id: bridge, state: 'raised' });
    w.step(2);
    expect(P.walkUnreachable).toBe(true);
    w.game.world.emit({ type: 'BuildingStateChanged', id: bridge, state: 'lowered' });
    w.step(2);
    expect(P.walkUnreachable).toBe(false);
  });

  it('comes in where the hall takes the locked door away, with the clock it had', () => {
    const { w, P, door } = shutOut('t1871-apart', (x, d) => { mode(x, d, 'locked'); });
    const buildings = (w.game.world.scheduler.byId('14') as BuildingsSystem).buildings;
    // A bed taken away is no way in.
    const bed = w.build('bed', w.index(10, 40, Z), 'oak');
    buildings.remove(bed);
    w.step(3);
    expect(P.walkUnreachable).toBe(true);
    const first = P.stateSince;
    buildings.remove(door);
    w.until(() => P.state === 'approach', 100);
    expect(P.loiterResume?.since).toBe(first);
    expect(P.breached, 'nothing was broken').toBeUndefined();
    w.until(() => inside(w, P), 400);
  });

  it('asks no way of a door that a raised alert has yet to lock', () => {
    const { w, P, door } = shutOut('t1871-raised', (x, d) => { mode(x, d, 'locked'); });
    const other = doorAt(w, 10, 40);
    mode(w, other, 'lock_on_alert');
    w.step(2);
    P.walkUnreachable = true;
    alert(w, 'hearth');
    w.step(2);
    expect(P.walkUnreachable).toBe(true);
    expect(w.game.world.entities.get(door, C.Building)?.mode).toBe('locked');
  });

  it('a door opened and shut again before it buys no new stay', () => {
    const { w, P, door } = shutOut('t1871-clock', (x, d) => { mode(x, d, 'locked'); });
    const first = P.stateSince;
    w.until(() => { looking(P, w.tick); return w.tick >= first + LOITER - 600; }, LOITER);
    mode(w, door, 'open');
    w.until(() => P.state === 'approach', 100);
    mode(w, door, 'locked');
    w.until(() => { looking(P, w.tick); return P.state === 'loiter' && P.stateSince === first; }, 600);
    w.until(() => { looking(P, w.tick); return P.state === 'retreat' || P.state === 'gone'; }, 1500);
    expect(w.tick).toBeLessThan(first + LOITER + 300);
  });

  it('a line broken after an opened door still has its next loiter a clock of its own', () => {
    const { w, P, door } = shutOut('t1871-broken', (x, d) => { mode(x, d, 'locked'); });
    const other = doorAt(w, 10, 40);
    mode(w, other, 'locked');
    w.step(2);
    mode(w, other, 'open');
    w.step(2);
    expect(P.lineOpened).toBe(true);
    w.game.world.emit({ type: 'DoorBroken', id: door, by: 'ram' });
    w.step(2);
    expect(P.lineOpened).toBeUndefined();
    expect(P.loiterResume).toBeUndefined();
  });
});
