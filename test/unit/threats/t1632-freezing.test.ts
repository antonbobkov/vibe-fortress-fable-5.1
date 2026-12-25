/**
 * T-1632 (play-test 43, finding 7): a raid shut out of a hall in a cold snap froze where it stood, and nothing said
 * so (18 § Party AI, Freezing). The log tells of it once, its end counts the frozen, and a party that has stood half a
 * day in a cold that wounds goes home once it has nothing left to break; what is still to be broken is broken.
 */

import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, type Party } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { FROST_PATIENCE_TICKS, WRECK_LOOK_TICKS } from '@systems/threats/constants';
import { spawnHostileMember } from '@systems/threats/parties';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { frostLines } from '@ui/wreck-lines';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;
const COLD = -32;

/** A walled and roofless hall round a hearth, from 20 to 30, its granite door at (25, 20) locked; the open at `c` degrees. */
function hall(seed: string, c: number) {
  const w = new TestWorld({ world: 'flat-test', seed, embark: 'none', surfaceWildlife: 'none' });
  for (let x = 20; x <= 30; x += 1) for (let y = 20; y <= 30; y += 1) {
    if ((x === 20 || x === 30 || y === 20 || y === 30) && !(x === 25 && y === 20)) w.carve(w.index(x, y, Z), TileKind.Wall);
  }
  w.build('hearth', w.index(25, 27, Z), 'granite');
  const door = w.build('door', w.index(25, 20, Z), 'granite');
  w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' });
  w.forceWeather('clear');
  for (let x = 0; x < w.map.w; x += 1) for (let y = 0; y < w.map.h; y += 1) w.forceTemperature(w.index(x, y, Z), c);
  const strings = new Strings(w.game.registry);
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  w.game.world.onEvents((batch) => { for (const event of batch) log.announce(event, w.readers, w.tick); });
  const told = (part: string): string[] => log.lines.map((l) => l.text).filter((t) => t.includes(part));
  return { w, strings, told };
}

function party(w: TestWorld, purpose: Party['purpose'], size: number, stealthed = false): Party {
  const { entities } = w.game.world;
  const partyId = entities.create('party');
  entities.add(partyId, C.Party, {
    civ: 'gloam', purpose, members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size,
  });
  for (let k = 0; k < size; k += 1) {
    const m = spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'), partyId, 'gloam_warrior', 'warriors', w.index(18 + k, 2, Z), 1, false);
    const H = entities.get(m, C.Hostile);
    if (H !== undefined) H.stealthed = stealthed;
  }
  const P = entities.get(partyId, C.Party) as Party;
  P.leaderId = P.members[0] as EntityId;
  return P;
}

const leaves = (w: TestWorld, P: Party, most: number): number => w.until(() => P.state === 'retreat', most);

describe('T-1632 a party that freezes before a shut hall', () => {
  it('a raid with nothing to break is told of once, and goes home after half a day in the frost', () => {
    const { w, strings, told } = hall('t1632-raid', COLD);
    w.step(1);
    const P = party(w, 'raid', 8);
    w.until(() => P.frost?.told === true, 2000);
    expect(told('freezing')).toEqual(['The goblins are freezing in the cold before the gate.']);
    expect(frostLines(strings, P)).toEqual(['They are freezing where they stand, and will not wait long.']);
    // Saved in the middle of it, it goes on alike.
    expect(roundTrip(w.game).game.hash()).toBe(w.game.hash());
    leaves(w, P, 2000);
    expect(P.state).toBe('retreat');
    expect(P.frost?.ticks).toBeGreaterThanOrEqual(FROST_PATIENCE_TICKS.raid);
    expect(P.frost?.ticks).toBeLessThanOrEqual(FROST_PATIENCE_TICKS.raid + WRECK_LOOK_TICKS);
    w.until(() => P.state === 'gone', 3 * TICKS_PER_DAY);
    expect(told('freezing')).toHaveLength(1);
  });

  it('in a cold that wounds nobody the party keeps no count, and nothing is said', () => {
    const { w, told } = hall('t1632-mild', -10);
    w.step(1);
    const P = party(w, 'raid', 8);
    leaves(w, P, 3 * TICKS_PER_DAY);
    expect(P.frost).toBeUndefined();
    expect(told('freezing')).toEqual([]);
  });

  it('a raid with something left to break stays until it is broken, whatever the frost', () => {
    const { w } = hall('t1632-yard', -10);
    const statues = [32, 34, 36, 38, 40, 42, 44, 46, 48, 50, 52, 54].map((x) => w.build('statue', w.index(x, 14, Z), 'granite'));
    w.step(1);
    const P = party(w, 'raid', 12);
    w.until(() => P.wreck?.shutOut !== undefined, 2000);
    expect(P.wreck!.total).toBeGreaterThan(1);
    // The frost had its half a day of them on the way here, and the snap has passed: nobody falls of it now.
    P.frost = { ticks: FROST_PATIENCE_TICKS.raid };
    w.step(100);
    expect(P.state).toBe('loiter');
    leaves(w, P, 4 * TICKS_PER_DAY);
    // It turns home only once all that is left of its share is in the hands of its bands, and they finish it.
    expect(P.wreck!.total).toBeLessThanOrEqual(P.wreck!.bands.length);
    expect(P.wreck!.bands.length).toBeGreaterThan(0);
    const inHand = P.wreck!.bands.length;
    const broken = statues.filter((id) => !w.game.world.entities.alive(id)).length;
    w.until(() => P.wreck!.bands.length === 0, 2 * TICKS_PER_DAY);
    w.step(5);
    expect(statues.filter((id) => !w.game.world.entities.alive(id)).length).toBe(broken + inHand);
  });

  it('a siege stands it for a day', () => {
    const { w } = hall('t1632-siege', COLD);
    w.step(1);
    const P = party(w, 'siege', 10);
    w.until(() => (P.frost?.ticks ?? 0) >= FROST_PATIENCE_TICKS.raid + 100 || P.state === 'gone', 3000);
    expect(P.state).toBe('loiter');
  });

  it('bandits are told of by their name; an ambush that hides goes home unseen, and unsaid', () => {
    const a = hall('t1632-bandits', COLD);
    a.w.step(1);
    const B = party(a.w, 'bandits', 4);
    a.w.until(() => B.frost?.told === true || B.state !== 'approach' && B.state !== 'loiter', 2000);
    expect(a.told('freezing')).toEqual(['The bandits are freezing in the cold before the gate.']);
    leaves(a.w, B, 2000);
    expect(B.frost?.ticks).toBeLessThanOrEqual(FROST_PATIENCE_TICKS.bandits + 50);
    const b = hall('t1632-ambush', COLD);
    b.w.step(1);
    const A = party(b.w, 'ambush', 5, true);
    leaves(b.w, A, 3000);
    expect(A.state).toBe('retreat');
    expect(A.frost?.ticks).toBeLessThanOrEqual(FROST_PATIENCE_TICKS.ambush + 50);
    expect(b.told('freezing')).toEqual([]);
  });

  it('those the cold laid low are counted as frozen at its end', () => {
    const { w, told } = hall('t1632-end', COLD);
    w.step(1);
    const P = party(w, 'siege', 10);
    w.until(() => P.state === 'gone', 7 * TICKS_PER_DAY);
    w.step(2);
    expect(told('siege')[0]).toMatch(/\d+ (raiders )?left behind, frozen/);
    expect(told('unconscious')).toEqual([]);
  });
});
