/**
 * T-822: the purposeful ram (18 § Siege breakers; 14 § Doors and hatches). Two of a siege's
 * trollkin carry a ram, walk on purpose to the face between the party and the hearth, and break it
 * in a time set by its material; a built wall breaks too, natural rock never; one of the crew down
 * drops the ram; work holds the loiter clock for at most three days.
 */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, type Party } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { breakTicksOf } from '@systems/buildings/breaking';
import { DOOR_BREAK_TICKS, DOOR_BREAK_TICKS_METAL, DOOR_BREAK_TICKS_STONE, WALL_BREAK_TICKS_STONE } from '@systems/buildings/constants';
import type { BuildingsReader } from '@systems/buildings/reader';
import { breakersFor, holdLoiter, loiterHeld } from '@systems/threats/breakers';
import { BREAKER_HOLD_DAYS } from '@systems/threats/constants';
import { calculatePartyComposition, spawnHostileMember } from '@systems/threats/parties';
import { earliestTickFromRow } from '@systems/threats/schedule';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;

/** A square ring of `kind` around (24, 24) from 20 to 28, with a gap at (24, 20) when `gate`. */
function ring(w: TestWorld, wall: (t: TileIndex) => void, gate: boolean): void {
  for (let x = 20; x <= 28; x++) {
    for (let y = 20; y <= 28; y++) {
      if (x !== 20 && x !== 28 && y !== 20 && y !== 28) continue;
      if (gate && x === 24 && y === 20) continue;
      wall(w.index(x, y, Z));
    }
  }
}

const natural = (w: TestWorld) => (t: TileIndex): void => { w.carve(t, TileKind.Wall); w.setBuildingBlock(t, true); };
const built = (w: TestWorld, material = 'granite') => (t: TileIndex): void => { w.build('wall', t, material); };

/** A siege at (24, 8): a goblin captain leading and two ram trollkin, every one spawned now. */
function siege(w: TestWorld): { partyId: EntityId; crew: EntityId[]; leader: EntityId } {
  const entities = w.game.world.entities;
  const partyId = entities.create('party');
  entities.add(partyId, C.Party, {
    civ: 'gloam', purpose: 'siege', members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick - 200, stateSince: w.tick, loot: [], edge: 'n', size: 3, breakers: ['ram'],
  });
  const rng = w.game.world.rngFor('18');
  const leader = spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'gloam_captain', 'captain', w.index(24, 8, Z), 2, true);
  const crew = [26, 22].map((x) => spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'trollkin', 'ram', w.index(x, 9, Z), 2, false));
  return { partyId, crew, leader };
}

function party(w: TestWorld, id: EntityId): Party {
  return w.game.world.entities.get(id, C.Party) as Party;
}

describe('T-822 the ram', () => {
  it('a door breaks in a time set by its material; a wall only to a ram', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't822-times', embark: 'none' });
    const registry = w.game.registry;
    const door = registry.table('buildings').index('door');
    const wall = registry.table('buildings').index('wall');
    const m = (id: string): number => registry.table('materials').index(id);
    expect(breakTicksOf({ type: door, material: m('oak') }, false, registry)).toBe(DOOR_BREAK_TICKS);
    expect(breakTicksOf({ type: door, material: m('granite') }, true, registry)).toBe(DOOR_BREAK_TICKS_STONE);
    expect(breakTicksOf({ type: door, material: m('iron') }, false, registry)).toBe(DOOR_BREAK_TICKS_METAL);
    expect(breakTicksOf({ type: wall, material: m('granite') }, true, registry)).toBe(WALL_BREAK_TICKS_STONE);
    expect(breakTicksOf({ type: wall, material: m('granite') }, false, registry)).toBe(0);
  });

  it('comes by its row: a first season per peril, a renown floor, raids only where no siege comes', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't822-row', embark: 'none' });
    const r = w.game.registry;
    // T-823: the picklock has its own row; only the ram's is read here.
    const ram = (...args: Parameters<typeof breakersFor>): string[] => breakersFor(...args).filter((role) => role === 'ram');
    const autumnY2 = earliestTickFromRow({ year: 2, season: 2 });
    expect(ram(r, 'siege', 4, autumnY2 - 1, 40, [], true)).toEqual([]);
    expect(ram(r, 'siege', 4, autumnY2, 40, [], true)).toEqual(['ram']);
    expect(ram(r, 'siege', 4, autumnY2, 9, [], true)).toEqual([]);
    expect(ram(r, 'raid', 4, autumnY2, 40, [], true)).toEqual([]);
    expect(ram(r, 'siege', 4, autumnY2, 40, ['serene_vale'], true)).toEqual([]);
    const y4 = earliestTickFromRow({ year: 4, season: 0 });
    expect(ram(r, 'raid', 2, y4, 40, [], false)).toEqual(['ram']);
    expect(ram(r, 'raid', 2, y4 - 1, 40, [], false)).toEqual([]);
    // The schedule peril's column: a peril-2 region stepped to 3 reads year 3.
    expect(ram(r, 'raid', 3, earliestTickFromRow({ year: 3, season: 0 }), 40, [], false)).toEqual(['ram']);
  });

  it('two of a siege\'s trollkin carry the ram; a raid brings the pair on top', () => {
    const plain = calculatePartyComposition('siege', 20, 30, 4, false, 2);
    const ram = calculatePartyComposition('siege', 20, 30, 4, false, 2, ['ram']);
    expect(ram.length).toBe(plain.length);
    expect(ram.filter((p) => p.role === 'ram').map((p) => p.species)).toEqual(['trollkin', 'trollkin']);
    expect(ram.filter((p) => p.species === 'trollkin').length).toBe(plain.filter((p) => p.species === 'trollkin').length);
    const raid = calculatePartyComposition('raid', 10, 40, 2, false, 4, ['ram']);
    expect(raid.length).toBe(calculatePartyComposition('raid', 10, 40, 2, false, 4).length + 2);
    expect(raid.slice(-2).map((p) => p.role)).toEqual(['ram', 'ram']);
  });

  it('walks on purpose to the locked metal gate and breaks it in two days, as one strike a tick', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't822-metal-door', embark: 'none' });
    w.build('hearth', w.index(24, 24, Z), 'granite');
    ring(w, natural(w), true);
    const doorId = w.build('door', w.index(24, 20, Z), 'iron');
    w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: doorId, mode: 'locked' });
    const { partyId } = siege(w);
    const start = w.tick;
    const broke = w.until((tw) => tw.events('DoorBroken').length > 0, DOOR_BREAK_TICKS_METAL + 600);
    expect(broke).toBeGreaterThanOrEqual(DOOR_BREAK_TICKS_METAL);
    const e = w.events('DoorBroken')[0]!;
    expect(e['by']).toBe('ram');
    expect(e['material']).toBe('iron');
    expect(w.tick - start).toBeLessThan(DOOR_BREAK_TICKS_METAL + 600);
    expect(party(w, partyId).breach?.['ram']?.kind).toBe('door');
  });

  it('breaks a built wall where no door serves, and leaves a floor', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't822-wall', embark: 'none' });
    w.build('hearth', w.index(24, 24, Z), 'granite');
    ring(w, built(w), false);
    siege(w);
    w.until((tw) => tw.events('WallBroken').length > 0, WALL_BREAK_TICKS_STONE + 900);
    const e = w.events('WallBroken')[0]!;
    const tile = e['tile'] as TileIndex;
    w.step(20);
    expect(w.map.kindAt(tile)).toBe(TileKind.Floor);
    expect(w.map.hasFlag(tile, TileFlag.Constructed)).toBe(false);
    expect(w.readers.of<BuildingsReader>('14').at(tile)).toBe(0);
  });

  it('never works natural rock', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't822-rock', embark: 'none' });
    w.build('hearth', w.index(24, 24, Z), 'granite');
    ring(w, natural(w), false);
    const { partyId } = siege(w);
    w.step(1500);
    expect(w.events('DoorBroken').length + w.events('WallBroken').length).toBe(0);
    expect(party(w, partyId).breach?.['ram']?.targetId ?? 0).toBe(0);
  });

  it('leaves a door alone whose both sides the party already holds', () => {
    // A gatehouse: its north door open (the goblins pass it, the ram's trollkin cannot), its south door
    // locked, and an inner gate of rock with a locked door the crew cannot come to. Breaking the
    // south door would gain nothing: outside and gatehouse are already the party's.
    const w = new TestWorld({ world: 'flat-test', seed: 't822-held', embark: 'none' });
    w.build('hearth', w.index(24, 24, Z), 'granite');
    const square = (lo: number, hi: number, gaps: [number, number][]): void => {
      for (let x = lo; x <= hi; x++) {
        for (let y = lo; y <= hi; y++) {
          if ((x !== lo && x !== hi && y !== lo && y !== hi) || gaps.some(([gx, gy]) => gx === x && gy === y)) continue;
          natural(w)(w.index(x, y, Z));
        }
      }
    };
    square(18, 30, [[24, 18], [24, 30]]);
    square(21, 27, [[24, 21]]);
    w.build('door', w.index(24, 18, Z), 'granite');
    for (const [x, y] of [[24, 30], [24, 21]] as const) {
      const id = w.build('door', w.index(x, y, Z), 'granite');
      w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: id, mode: 'locked' });
    }
    const { partyId } = siege(w);
    w.step(1500);
    expect(w.events('DoorBroken').length).toBe(0);
    expect(party(w, partyId).breach?.['ram']?.targetId ?? 0).toBe(0);
  });

  it('kill one of the crew and the ram drops, leaving a log', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't822-drop', embark: 'none' });
    w.build('hearth', w.index(24, 24, Z), 'granite');
    ring(w, natural(w), true);
    const doorId = w.build('door', w.index(24, 20, Z), 'granite');
    w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: doorId, mode: 'locked' });
    const { partyId, crew } = siege(w);
    w.step(300);
    const [a, b] = crew as [EntityId, EntityId];
    const logs = (): number => w.game.world.entities.with(C.Item).filter((id) => w.game.world.entities.get(id, C.Item)?.type === w.game.registry.table('items').index('log')).length;
    const before = logs();
    w.game.world.entities.destroy(a);
    w.step(5);
    expect(w.events('RamDropped').length).toBe(1);
    expect(logs()).toBe(before + 1);
    expect(w.game.world.entities.get(b, C.Hostile)?.role).toBe('warriors');
    expect(party(w, partyId).breach?.['ram']?.dropped).toBe(true);
  });

  it('work holds a loiter for at most three days', () => {
    const P = { state: 'loiter', stateSince: 100 } as Party;
    for (let i = 0; i < BREAKER_HOLD_DAYS * TICKS_PER_DAY + 50; i++) holdLoiter(P);
    expect(loiterHeld(P)).toBe(BREAKER_HOLD_DAYS * TICKS_PER_DAY);
    P.stateSince = 5000;
    expect(loiterHeld(P)).toBe(0);
    P.state = 'approach';
    holdLoiter(P);
    expect(loiterHeld(P)).toBe(0);
  });
});
