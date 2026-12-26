/**
 * T-1562 (play-test 36): the captain of each raid walked in front and died under the first stone-fall trap of
 * the gateway. That works once on a people: later raids and sieges of it have heard, somebody else goes ahead and
 * the captain walks behind (18 § Party AI, Heard of the gateway).
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type Party } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { GameSystem, TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { killCreature } from '@systems/health/tick';
import { ARRIVAL_TICKS, MORALE_BREAK, MORALE_TRAP, MORALE_TRAP_FLOOR, MORALE_TRAP_FOE, MORALE_TRAP_HEARD } from '@systems/threats/constants';
import { noteBlow } from '@systems/threats/deeds';
import { moraleBroken, moraleOf, shakeByFoeBehindTraps, shakeByTrap } from '@systems/threats/morale';
import { arriveParty } from '@systems/threats/parties';
import type { ThreatScheduleEntry } from '@systems/threats/schedule';
import type { PendingArrivalState, PendingSpawnState, ThreatsStateV1 } from '@systems/threats/state';
import { AnnouncementLog } from '@ui/announcements';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

interface Threats { peril: number; schedule: Map<string, ThreatScheduleEntry>; pendingArrivals: PendingArrivalState[]; pendingSpawns: PendingSpawnState[]; serialize(): ThreatsStateV1 }
const threats = (w: TestWorld): Threats => w.game.world.scheduler.byId('18') as unknown as Threats;
const ctxOf = (w: TestWorld): TickContext =>
  (w.game.world as unknown as { tickContext(s: GameSystem): TickContext }).tickContext(w.game.world.scheduler.byId('17') as GameSystem);

/** A wall across the map with a passage three long at x 40, a stone-fall trap in it, and a hearth behind. */
function hall(seed: string): { w: TestWorld; trap: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: TICKS_PER_YEAR + 30 * TICKS_PER_DAY - 1 });
  for (let x = 0; x < w.map.w; x += 1) for (let y = 24; y < 27; y += 1) if (x !== 40) w.carve(w.index(x, y, Z), TileKind.Wall);
  w.build('hearth', w.index(40, 44, Z), 'granite');
  // Only the parties the test sends.
  for (const entry of threats(w).schedule.values()) entry.earliestTick = -1;
  for (let k = 0; k < 6; k += 1) w.spawnItem('log', 'oak', w.index(37 + k, 46, Z));
  return { w, trap: w.build('stone_fall_trap', w.index(40, 25, Z), 'granite') };
}

function raid(w: TestWorld, wary: boolean, kind: 'raid' | 'siege' = 'raid'): EntityId {
  const { partyId, pendingSpawns } = arriveParty(w.game.world as never, w.game.registry, w.game.world.rngFor('t1562'), kind, 'gloam', 10, 'n', w.tick, 15, 2, false);
  if (wary) w.game.world.entities.get(partyId, C.Party)!.wary = true;
  threats(w).pendingSpawns.push(...pendingSpawns);
  return partyId;
}

const roleOf = (w: TestWorld, id: EntityId): string | undefined => w.game.world.entities.get(id, C.Hostile)?.role;

/** The role of the first of the party on the trap. */
function firstOnTrap(w: TestWorld): string | undefined {
  let role: string | undefined;
  w.game.world.onEvents((batch) => {
    for (const e of batch) if (e.type === 'TrapTriggered') role ??= roleOf(w, e['creatureId'] as EntityId) ?? 'gone';
  });
  w.until(() => role !== undefined, 3_000);
  return role;
}

function warned(w: TestWorld): Record<string, unknown> {
  const raids = threats(w).schedule.get('raid')!;
  Object.assign(raids, { base: 10, max: 20, warningDays: 1, earliestTick: 0, nextTick: 0, intervalMin: 20, intervalMax: 30 });
  w.until(() => w.events('ThreatWarning').some((e) => e['kind'] === 'raid'), 2 * TICKS_PER_DAY);
  return w.events('ThreatWarning').find((e) => e['kind'] === 'raid')!;
}

describe('T-1562 heard of the gateway', () => {
  it('the first captain leads and meets the trap; one that has heard sends a warrior ahead', () => {
    const first = hall('t1562-first');
    raid(first.w, false);
    expect(firstOnTrap(first.w)).toBe('captain');
    const later = hall('t1562-later');
    const partyId = raid(later.w, true);
    expect(firstOnTrap(later.w)).toBe('warriors');
    const party = later.w.game.world.entities.get(partyId, C.Party)!;
    // The next one goes ahead when that one falls; the captain leads only when nobody else is left.
    killCreature(ctxOf(later.w), party.leaderId, 'crushed', later.trap);
    later.w.step(10);
    expect(party.captainIds).not.toContain(party.leaderId);
  });

  it('a trap of the hall shakes a party that has heard more, once a trap; one that has not, as ever', () => {
    const { w, trap } = hall('t1562-shaken');
    const fresh = w.game.world.entities.get(raid(w, false), C.Party)!;
    const wary = w.game.world.entities.get(raid(w, true), C.Party)!;
    const start = moraleOf(wary);
    shakeByTrap(fresh, trap);
    expect(start - moraleOf(fresh)).toBe(MORALE_TRAP);
    shakeByTrap(wary, trap);
    expect(start - moraleOf(wary)).toBe(MORALE_TRAP_HEARD);
    shakeByTrap(wary, trap);
    expect(start - moraleOf(wary)).toBe(MORALE_TRAP_HEARD + MORALE_TRAP);
    // A trap that is not the hall's, an old one of a ruin: nobody told of it.
    shakeByTrap(wary);
    expect(start - moraleOf(wary)).toBe(MORALE_TRAP_HEARD + 2 * MORALE_TRAP);
  });

  it('T-1727: five traps break a raid of 12 or 17 that has heard; a siege of 40 is shaken, and by the smallest trap at least by 1', () => {
    /** Five traps of the hall, each taking three of them. */
    const after = (purpose: string, size: number): Party => {
      const P = { purpose, state: 'approach', wary: true, members: Array.from({ length: size }, (_, i) => i + 1) } as unknown as Party;
      for (let k = 0; k < 15; k += 1) shakeByTrap(P, 101 + (k % 5));
      return P;
    };
    expect([12, 17].map((n) => moraleBroken(after('raid', n), false))).toEqual([true, true]);
    expect(moraleOf(after('raid', 12))).toBe(moraleOf(after('raid', 25)));
    const siege = after('siege', 40);
    expect(moraleBroken(siege, false)).toBe(false);
    expect(moraleOf(siege)).toBeGreaterThan(MORALE_BREAK + 20);
    const host = { purpose: 'siege', state: 'approach', members: Array.from({ length: 200 }, (_, i) => i + 1) } as unknown as Party;
    shakeByTrap(host, 7);
    expect(moraleOf(host)).toBe(99);
  });

  it('T-1745: no number of traps takes a siege of 40 below the floor; the first blood of each of the hall behind them does, and only behind them', () => {
    const party = (purpose: string, size: number, traps: number): Party => {
      const P = { purpose, state: 'approach', wary: true, members: Array.from({ length: size }, (_, i) => i + 1), deeds: [] } as unknown as Party;
      for (let k = 0; k < traps * 3; k += 1) shakeByTrap(P, 101 + (k % traps));
      for (let k = 0; k < traps; k += 1) P.deeds!.push({ id: 101 + k, kind: 'trap', what: 'stone_fall_trap', name: '' });
      return P;
    };
    const siege = party('siege', 40, 12);
    expect(moraleOf(siege)).toBe(MORALE_TRAP_FLOOR);
    // One already below it, by its dead, is not lifted to it.
    siege.morale = 50;
    shakeByTrap(siege, 200);
    expect(moraleOf(siege)).toBe(50);
    const after = (P: Party, foes: number): number => { const was = moraleOf(P); for (let k = 0; k < foes; k += 1) shakeByFoeBehindTraps(P); return was - moraleOf(P); };
    expect(after(party('siege', 40, 12), 3)).toBe(3 * MORALE_TRAP_FOE);
    expect(after(party('siege', 40, 2), 3)).toBe(6);
    expect(after(party('siege', 40, 0), 3)).toBe(0);
    expect(after(party('raid', 25, 6), 3)).toBe(0);
  });

  it('T-1745: a blow that draws blood counts once for each of the hall', () => {
    const { w } = hall('t1745-blood');
    const party = w.game.world.entities.get(raid(w, true, 'siege'), C.Party)!;
    party.members = Array.from({ length: 40 }, (_, i) => party.members[i % party.members.length]!);
    party.deeds = [{ id: 7, kind: 'trap', what: 'weapon_trap', name: '' }];
    const [a, b] = [w.spawnDwarf({ at: w.index(20, 20, Z) }), w.spawnDwarf({ at: w.index(21, 20, Z) })];
    const was = moraleOf(party);
    for (const by of [a, a, b]) noteBlow(party, by, ctxOf(w));
    expect(was - moraleOf(party)).toBe(2);
  });

  it('the trap itself tells the party so', () => {
    const { w, trap } = hall('t1562-tells');
    const party = w.game.world.entities.get(raid(w, true), C.Party)!;
    w.until(() => party.trapsMet !== undefined, 6_000);
    expect(party.trapsMet).toEqual([trap]);
  });

  it('a siege\'s captains wait at the edge for the one who goes ahead', () => {
    const { w } = hall('t1562-siege');
    const party = w.game.world.entities.get(raid(w, true, 'siege'), C.Party)!;
    w.step(ARRIVAL_TICKS + 10);
    expect(party.captainIds).not.toContain(party.leaderId);
    expect(roleOf(w, party.leaderId)).toBe('warriors');
  });

  it('a trollkin does not go ahead: it takes no stair, and the siege would wait behind it at the edge (T-1727)', () => {
    const { w } = hall('t1727-ahead');
    const ent = w.game.world.entities;
    const party = ent.get(raid(w, true, 'siege'), C.Party)!;
    w.step(ARRIVAL_TICKS + 10);
    const first = party.leaderId;
    ent.get(first, C.Motion)!.movementClass = 'large';
    // The one who goes ahead falls: the next is again one who walks as a dwarf does, though a large one stands before him in the list.
    const large = party.members.find((m) => m !== first && roleOf(w, m) === 'warriors')!;
    ent.get(large, C.Motion)!.movementClass = 'large';
    killCreature(ctxOf(w), first, 'crushed');
    w.step(60);
    expect(party.leaderId).not.toBe(large);
    expect(ent.get(party.leaderId, C.Motion)!.movementClass).toBe('walker');
    expect(party.captainIds).not.toContain(party.leaderId);
  });

  it('a captain a trap of the hall killed is heard of: the next warning says so, and it is saved', () => {
    const { w, trap } = hall('t1562-heard');
    const party = w.game.world.entities.get(raid(w, false), C.Party)!;
    expect(threats(w).serialize().heardOfTraps).toBeUndefined();
    killCreature(ctxOf(w), party.captainIds![0]!, 'crushed', trap);
    w.step(5);
    expect(threats(w).serialize().heardOfTraps).toEqual(['gloam']);
    const warning = warned(w);
    expect(warning).toMatchObject({ wary: true });
    expect(threats(w).pendingArrivals.find((a) => a.kind === 'raid')).toMatchObject({ wary: true });
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    expect(log.announce(warning as never, w.readers, w.tick)?.line.text)
      .toMatch(/They will come \w+\. They have heard about your gateway: somebody else will walk in front of their captain\.$/);
    expect(log.announce({ ...warning, wary: undefined } as never, w.readers, w.tick + 5_000)?.line.text).toMatch(/They will come \w+\.$/);
    const loaded = roundTrip(w.game);
    expect((loaded.game.world.scheduler.byId('18') as unknown as Threats).serialize().heardOfTraps).toEqual(['gloam']);
  });

  it('a captain a dwarf killed, or a warrior a trap killed, is not', () => {
    const { w, trap } = hall('t1562-not');
    const party = w.game.world.entities.get(raid(w, false), C.Party)!;
    w.step(ARRIVAL_TICKS + 10);
    killCreature(ctxOf(w), party.members.find((m) => roleOf(w, m) === 'warriors')!, 'crushed', trap);
    killCreature(ctxOf(w), party.captainIds![0]!, 'blood_loss');
    w.step(5);
    expect(threats(w).serialize().heardOfTraps).toBeUndefined();
    expect(warned(w)).not.toHaveProperty('wary');
  });
});
