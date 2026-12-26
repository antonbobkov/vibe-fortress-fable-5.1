/**
 * T-825: the rockgnaw and its driver (18 § Siege breakers). A blind beast, chained and goaded on by
 * a goblin driver who walks behind it, gnaws a tunnel through rock, soil and ore on T-824's diggers'
 * frame, three to six hours a tile by hardness. On each day it works it may slip its chain, and it
 * slips it at once when its driver falls; loose, it turns on the nearest creature (a goblin, most
 * often) for a few hours and then burrows away. Its driver stops to deface an engraved wall.
 */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, type Party } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { breakersFor, ROCKGNAW_DIGS, slipsOnDay } from '@systems/threats/breakers';
import { DEFACE_TICKS, ROCKGNAW_LOOSE_TICKS, ROCKGNAW_SLIP_ODDS, ROCKGNAW_TICKS_MAX, ROCKGNAW_TICKS_MIN } from '@systems/threats/constants';
import { calculatePartyComposition, spawnHostileMember } from '@systems/threats/parties';
import { earliestTickFromRow } from '@systems/threats/schedule';
import { AnnouncementLog } from '@ui/announcements';
import { breakerLines } from '@ui/raid-lines';
import { hostileStateWords } from '@ui/panels/units-all';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;

function material(w: TestWorld, id: string): number {
  return w.game.registry.table('materials').index(id);
}

/** Every tile of the box from (x0, y0) to (x1, y1) on levels z0 to z1 that is a wall becomes granite. */
function rockUnder(w: TestWorld, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void {
  const granite = material(w, 'granite');
  for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const t = w.index(x, y, z);
    w.carve(t, w.map.kindAt(t), granite);
    w.setBuildingBlock(t, false);
  }
}

/** The hearth at (24, 24) in a ring of granite from 20 to 28 over granite, its gate a locked iron door at (24, 20). */
function rockFort(w: TestWorld): void {
  rockUnder(w, 12, 36, 12, 36, Z - 2, Z - 1);
  w.build('hearth', w.index(24, 24, Z), 'granite');
  const granite = material(w, 'granite');
  for (let x = 20; x <= 28; x++) for (let y = 20; y <= 28; y++) {
    if ((x !== 20 && x !== 28 && y !== 20 && y !== 28) || (x === 24 && y === 20)) continue;
    w.carve(w.index(x, y, Z), TileKind.Wall, granite);
    w.setBuildingBlock(w.index(x, y, Z), false);
  }
  const door = w.build('door', w.index(24, 20, Z), 'iron');
  w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' });
  w.step(1);
}

/** A raid at (24, 8): a captain leading, a driver and its rockgnaw, and `warriors` more. */
function raid(w: TestWorld, warriors = 0): { partyId: EntityId; captain: EntityId; driver: EntityId; gnaw: EntityId } {
  const entities = w.game.world.entities;
  const at = w.index(24, 8, Z);
  const partyId = entities.create('party');
  entities.add(partyId, C.Party, {
    civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick - 200, stateSince: w.tick, loot: [], edge: 'n', size: 3, morale: 90, breakers: ['rockgnaw'],
  });
  const rng = w.game.world.rngFor('18');
  const captain = spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'gloam_captain', 'captain', at, 2, true);
  const driver = spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'gloam_driver', 'driver', at + 2, 2, false);
  const gnaw = spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'rockgnaw', 'rockgnaw', at + 4, 2, false);
  for (let k = 0; k < warriors; k++) spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'gloam_warrior', 'warriors', at - 2 - 2 * k, 2, false);
  return { partyId, captain, driver, gnaw };
}

/**
 * A raid whose rockgnaw does not slip its chain on any of the next three days: its luck is by its
 * id and the day, so a raid whose beast would is taken off the map and another made.
 */
function steadyRaid(w: TestWorld): ReturnType<typeof raid> {
  const entities = w.game.world.entities;
  for (;;) {
    const r = raid(w);
    if (!slipsBy(r.gnaw, w, 3)) return r;
    for (const id of [r.captain, r.driver, r.gnaw, r.partyId]) entities.destroy(id);
  }
}

function party(w: TestWorld, id: EntityId): Party {
  return w.game.world.entities.get(id, C.Party) as Party;
}

/** The gnaw's slips are by its id and the day; a trial whose first day would slip it is not this test's. */
function slipsBy(gnaw: EntityId, w: TestWorld, days: number): boolean {
  const today = Math.floor(w.tick / 1200);
  for (let d = today; d <= today + days; d++) if (slipsOnDay(gnaw, d)) return true;
  return false;
}

describe('T-825 the rockgnaw', () => {
  it('comes by its row: sieges and late raids, peril 4 from year 4, renown 30; no sappers with it', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't825-row', embark: 'none' });
    const r = w.game.registry;
    const y4 = earliestTickFromRow({ year: 4, season: 0 });
    expect(breakersFor(r, 'siege', 4, y4 - 1, 60, [], true)).not.toContain('rockgnaw');
    const siege = breakersFor(r, 'siege', 4, y4, 60, [], true);
    expect(siege).toContain('rockgnaw');
    expect(siege).not.toContain('sapper');
    expect(breakersFor(r, 'siege', 4, y4, 29, [], true)).not.toContain('rockgnaw');
    // With a raid only where no siege comes.
    expect(breakersFor(r, 'raid', 4, y4, 60, [], true)).not.toContain('rockgnaw');
    expect(breakersFor(r, 'raid', 4, y4, 60, [], false)).toContain('rockgnaw');
    expect(breakersFor(r, 'siege', 2, earliestTickFromRow({ year: 6, season: 0 }), 60, [], true)).toContain('rockgnaw');
    // Its year taken, the sappers come back.
    expect(breakersFor(r, 'siege', 4, y4, 60, [], true, ['rockgnaw'])).toContain('sapper');
    expect(breakersFor(r, 'siege', 4, y4, 60, ['serene_vale'], true)).toEqual([]);
    const plain = calculatePartyComposition('siege', 20, 60, 4, false, 4, ['picklock']);
    const withGnaw = calculatePartyComposition('siege', 20, 60, 4, false, 4, ['picklock', 'rockgnaw']);
    expect(withGnaw.length).toBe(plain.length + 2);
    // A bone-caller comes after everyone from year 3 (T-1494).
    expect(withGnaw.slice(-3, -1).map((m) => m.species)).toEqual(['gloam_driver', 'rockgnaw']);
  });

  it('gnaws three to six hours a tile by hardness, granite slowest', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't825-hard', embark: 'none' });
    const at = (mat: string): number => {
      const t = w.index(30, 30, Z - 1);
      w.carve(t, TileKind.Wall, material(w, mat));
      return ROCKGNAW_DIGS.ticksOf!(t, { world: w.game.world, registry: w.game.registry } as never);
    };
    expect(at('granite')).toBe(ROCKGNAW_TICKS_MAX);
    expect(at('loam')).toBe(ROCKGNAW_TICKS_MIN);
    expect(at('slate')).toBe(200);
    expect(ROCKGNAW_DIGS.classes).toContain('stone');
  });

  it('gnaws round a gate cut into rock, and comes out first; a sapper could not', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't825-rock', embark: 'none' });
    rockFort(w);
    const { partyId, gnaw } = steadyRaid(w);
    w.until((tw) => tw.events('TunnelBroke').length > 0, 3000);
    const broke = w.events('TunnelBroke')[0];
    expect(broke?.['digger']).toBe('rockgnaw');
    const plan = party(w, partyId).breach?.['rockgnaw'];
    const dug = (plan?.route ?? []).filter((_, i) => i > 0 && i < (plan?.route?.length ?? 0) - 1);
    expect(dug.length).toBe(1);
    expect(w.map.kindAt(dug[0]!)).toBe(TileKind.Floor);
    expect(w.map.materialAt(dug[0]!)).toBe(material(w, 'granite'));
    expect(w.events('RockgnawLoose').length).toBe(0);
    // The beast is the first through: it makes for the goal.
    w.step(60);
    const g = w.game.world.entities.get(gnaw, C.Position)!;
    expect(g.y).toBeGreaterThanOrEqual(20);
  });

  it('slips its chain at once when its driver falls, turns on the goblins, and burrows away', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't825-loose', embark: 'none' });
    rockFort(w);
    const { partyId, gnaw, driver } = raid(w, 6);
    w.step(20);
    w.game.world.entities.destroy(driver);
    w.until((tw) => tw.events('RockgnawLoose').length > 0, 200);
    const loose = w.events('RockgnawLoose')[0];
    expect(loose?.['cause']).toBe('driver');
    expect(loose?.['id']).toBe(gnaw);
    const entities = w.game.world.entities;
    expect(entities.get(gnaw, C.Hostile)?.partyId).toBe(0);
    expect(party(w, partyId).members).not.toContain(gnaw);
    expect(entities.get(gnaw, C.Creature)?.faction).toBe('hostile:feral');
    // It turns on the captain, the nearest creature.
    w.step(20);
    const combat = w.readers.of<{ targetOf(id: EntityId): EntityId }>('16');
    expect(combat.targetOf(gnaw)).not.toBe(0);
    expect(entities.get(combat.targetOf(gnaw), C.Hostile)).toBeDefined();
    const strings = new Strings(w.game.registry);
    expect(breakerLines(strings, w.game.registry, w.readers, party(w, partyId))).toEqual(['The rockgnaw has slipped its chain.']);
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    expect(log.announce(loose!, w.readers, w.tick)?.line.text).toBe("The rockgnaw's driver is down: the beast has slipped its chain and turned on the goblins!");
    // It had taken a cup in the hall: that does not go into the rock with it.
    const cup = w.spawnItem('mug', 'granite', w.index(3, 3, FLAT_TEST_SURFACE_Z));
    w.game.world.services.items!.attachToCarrier(cup, gnaw);
    w.until((tw) => tw.events('RockgnawGone').length > 0, ROCKGNAW_LOOSE_TICKS + 100);
    expect(w.events('RockgnawGone').length).toBe(1);
    expect(entities.alive(gnaw)).toBe(false);
    expect(entities.get(cup, C.Item)).toMatchObject({ carriedBy: 0 });
    expect(entities.has(cup, C.Position)).toBe(true);
  });

  it('loose, passes by a lingerer beside it for the nearest creature with a body', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't825-lingerer', embark: 'none' });
    const { driver, captain, gnaw } = raid(w);
    w.game.world.entities.destroy(driver);
    w.until((tw) => tw.events('RockgnawLoose').length > 0, 200);
    const put = (id: EntityId, x: number): void => { w.game.world.services.movement?.teleport(id, w.index(x, 50, Z)); };
    put(gnaw, 50);
    w.spawnCreature('lingerer', w.index(51, 50, Z), 'fortress');
    const targets = Array.from({ length: 10 }, () => { put(captain, 53); w.step(1); return w.readers.of<{ targetOf(id: EntityId): EntityId }>('16').targetOf(gnaw); });
    expect(targets).toContain(captain);
  });

  it('gnaws in only from outside: a party already under a roof sets it to no tunnel, so a second line holds', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't825-inside', embark: 'none' });
    rockFort(w);
    // The ground the raid stands on is roofed: the party is in the fortress already.
    for (let x = 12; x <= 36; x++) for (let y = 0; y <= 19; y++) w.map.setFlag(w.index(x, y, Z), TileFlag.Outdoor, false);
    const { partyId } = steadyRaid(w);
    w.step(1500);
    expect(w.events('TunnelBroke').length).toBe(0);
    expect(party(w, partyId).breach?.['rockgnaw']?.route).toBeUndefined();
  });

  it('slips its chain on about one day in six of work, by its id and the day', () => {
    let slips = 0;
    const n = 6000;
    for (let m = 1; m <= n; m++) if (slipsOnDay(m * 7 + 3, 400 + (m % 30))) slips += 1;
    expect(slips / n).toBeGreaterThan(1 / ROCKGNAW_SLIP_ODDS - 0.02);
    expect(slips / n).toBeLessThan(1 / ROCKGNAW_SLIP_ODDS + 0.02);
  });

  it('waits while its driver defaces an engraved wall, then gnaws on', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't825-deface', embark: 'none' });
    rockFort(w);
    for (const x of [23, 25]) {
      const t = w.index(x, 20, Z);
      w.map.setFlag(t, TileFlag.Smoothed, true);
      w.map.setFlag(t, TileFlag.Engraved, true);
    }
    steadyRaid(w);
    w.until((tw) => tw.events('TunnelBroke').length > 0, 3000);
    const defaced = w.events('EngravingDefaced');
    expect(defaced.length).toBe(1);
    const tile = Number(defaced[0]!['tile']) as TileIndex;
    expect(w.map.hasFlag(tile, TileFlag.Engraved)).toBe(false);
    expect(w.map.kindAt(tile)).toBe(TileKind.Floor);
    expect(DEFACE_TICKS).toBe(150);
    const strings = new Strings(w.game.registry);
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    expect(log.announce(defaced[0]!, w.readers, w.tick)?.line.text).toBe('A goblin driver has defaced an engraving north of the hearth.');
  });

  it('is heard as the rock ringing, in the log and the Threats panel', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't825-lines', embark: 'none' });
    rockFort(w);
    w.spawnDwarf({ at: w.index(24, 25, Z) });
    const { partyId, gnaw, driver } = steadyRaid(w);
    const strings = new Strings(w.game.registry);
    w.until((tw) => tw.events('TunnelClose').length > 0, 3000);
    expect(breakerLines(strings, w.game.registry, w.readers, party(w, partyId))).toEqual(['Tunnel: north, close, heading for the hearth.']);
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    const close = log.announce(w.events('TunnelClose')[0]!, w.readers, w.tick);
    expect(close?.line.text).toBe('The gnawing north of the hearth is close: the rockgnaw will break through soon!');
    // Look says what each is at (T-853's words).
    w.step(5);
    expect(hostileStateWords(w.readers, strings, gnaw)).toBe('gnawing a tunnel');
    expect(hostileStateWords(w.readers, strings, driver)).toBe('driving the rockgnaw');
    w.until((tw) => tw.events('TunnelBroke').length > 0, 3000);
    const broke = log.announce(w.events('TunnelBroke')[0]!, w.readers, w.tick);
    expect(broke?.line.text).toBe('The rockgnaw has gnawed through, north of the hearth, and the goblins come behind it!');
  });
});
