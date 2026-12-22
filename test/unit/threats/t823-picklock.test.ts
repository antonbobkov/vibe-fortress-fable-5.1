/**
 * T-823: the picklock (18 § Siege breakers; 14 § Doors and hatches). A raid's picklock walks to the
 * lock between its party and the hearth and picks it, in half a day for wood and a day for stone;
 * the door is left `open`, not broken, and can be locked again. A metal door is barred. Heard by a
 * dwarf it raises the alert line; a guard dog's bark, or a dwarf seeing it in candle light, puts it
 * to flight. On its way it may stop at another locked door.
 */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, type Party } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { pickTicksOf } from '@systems/buildings/breaking';
import { LOCK_PICK_TICKS, LOCK_PICK_TICKS_STONE } from '@systems/buildings/constants';
import type { BuildingsReader } from '@systems/buildings/reader';
import { breakersFor } from '@systems/threats/breakers';
import { calculatePartyComposition, spawnHostileMember } from '@systems/threats/parties';
import { earliestTickFromRow } from '@systems/threats/schedule';
import { TestWorld } from '../../scenarios/test-world';
import { makeSquad } from '../../scenarios/wild-squad-arena';

const Z = FLAT_TEST_SURFACE_Z;

const natural = (w: TestWorld) => (t: TileIndex): void => { w.carve(t, TileKind.Wall); w.setBuildingBlock(t, true); };

/** A square ring of rock from `lo` to `hi` around (24, 24), with gaps at `gaps`. */
function ring(w: TestWorld, lo: number, hi: number, gaps: readonly [number, number][]): void {
  for (let x = lo; x <= hi; x++) {
    for (let y = lo; y <= hi; y++) {
      if ((x !== lo && x !== hi && y !== lo && y !== hi) || gaps.some(([gx, gy]) => gx === x && gy === y)) continue;
      natural(w)(w.index(x, y, Z));
    }
  }
}

function lockedDoor(w: TestWorld, x: number, y: number, material: string, z = Z): EntityId {
  const id = w.build('door', w.index(x, y, z), material);
  w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: id, mode: 'locked' });
  return id;
}

/** A raid at (24, 8): a captain leading and its picklock, both spawned now. */
function raid(w: TestWorld, at = w.index(24, 8, Z)): { partyId: EntityId; picklock: EntityId; leader: EntityId } {
  const entities = w.game.world.entities;
  const partyId = entities.create('party');
  entities.add(partyId, C.Party, {
    civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick - 200, stateSince: w.tick, loot: [], edge: 'n', size: 2, morale: 90, breakers: ['picklock'],
  });
  const rng = w.game.world.rngFor('18');
  const leader = spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'gloam_captain', 'captain', at, 2, true);
  const picklock = spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'gloam_picklock', 'picklock', at + 2, 2, false);
  return { partyId, picklock, leader };
}

function party(w: TestWorld, id: EntityId): Party {
  return w.game.world.entities.get(id, C.Party) as Party;
}

/** A hearth ringed in rock with one gate at (24, 20) of `material`, locked. */
function gate(w: TestWorld, material: string): EntityId {
  w.build('hearth', w.index(24, 24, Z), 'granite');
  ring(w, 20, 28, [[24, 20]]);
  return lockedDoor(w, 24, 20, material);
}

describe('T-823 the picklock', () => {
  it('a lock takes half a day of wood or bone, a day of stone; a metal one cannot be picked', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't823-times', embark: 'none' });
    const registry = w.game.registry;
    const t = (id: string): number => registry.table('buildings').index(id);
    const m = (id: string): number => registry.table('materials').index(id);
    expect(pickTicksOf({ type: t('door'), material: m('oak') }, registry)).toBe(LOCK_PICK_TICKS);
    expect(pickTicksOf({ type: t('hatch'), material: m('oak') }, registry)).toBe(LOCK_PICK_TICKS);
    expect(pickTicksOf({ type: t('door'), material: m('granite') }, registry)).toBe(LOCK_PICK_TICKS_STONE);
    expect(pickTicksOf({ type: t('door'), material: m('iron') }, registry)).toBe(0);
    expect(pickTicksOf({ type: t('wall'), material: m('granite') }, registry)).toBe(0);
  });

  it('comes by its row: raids and sieges, a first season per peril, a renown floor', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't823-row', embark: 'none' });
    const r = w.game.registry;
    const springY2 = earliestTickFromRow({ year: 2, season: 0 });
    expect(breakersFor(r, 'raid', 4, springY2 - 1, 40, [], true)).toEqual([]);
    // With a raid whether or not the schedule brings sieges, unlike the ram's late raid.
    expect(breakersFor(r, 'raid', 4, springY2, 40, [], true)).toEqual(['picklock']);
    expect(breakersFor(r, 'raid', 4, springY2, 9, [], true)).toEqual([]);
    expect(breakersFor(r, 'siege', 4, earliestTickFromRow({ year: 2, season: 2 }), 40, [], true)).toEqual(['ram', 'picklock', 'ladder']);
    expect(breakersFor(r, 'raid', 2, earliestTickFromRow({ year: 3, season: 0 }), 40, [], false)).toEqual(['picklock']);
    expect(breakersFor(r, 'raid', 2, earliestTickFromRow({ year: 4, season: 0 }), 40, [], false)).toEqual(['ram', 'picklock', 'ladder']);
    expect(breakersFor(r, 'raid', 4, springY2, 40, ['serene_vale'], true)).toEqual([]);
  });

  it('comes on top of the party, last', () => {
    const raidPlain = calculatePartyComposition('raid', 10, 20, 4, false, 2);
    const raidPick = calculatePartyComposition('raid', 10, 20, 4, false, 2, ['picklock']);
    expect(raidPick.length).toBe(raidPlain.length + 1);
    expect(raidPick[raidPick.length - 1]).toEqual({ role: 'picklock', species: 'gloam_picklock', isCaptain: false });
    const siege = calculatePartyComposition('siege', 20, 30, 4, false, 2, ['ram', 'picklock']);
    expect(siege.length).toBe(calculatePartyComposition('siege', 20, 30, 4, false, 2, ['ram']).length + 1);
    expect(siege[siege.length - 1]?.role).toBe('picklock');
  });

  it('picks a locked oak gate in half a day and leaves it open, unbroken; the raid goes in', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't823-oak', embark: 'none' });
    const doorId = gate(w, 'oak');
    const { partyId } = raid(w);
    w.until((tw) => tw.events('LockPicked').length > 0, LOCK_PICK_TICKS + 900);
    const e = w.events('LockPicked')[0]!;
    expect(e['doorId']).toBe(doorId);
    expect(e['material']).toBe('oak');
    expect(party(w, partyId).breach?.['picklock']).toBeDefined();
    w.step(5);
    const buildings = w.readers.of<BuildingsReader>('14');
    expect(buildings.get(doorId)?.state).toBe('built');
    expect(buildings.get(doorId)?.mode).toBe('open');
    expect(w.events('DoorBroken').length).toBe(0);
    // The way is open: the party comes in for the hearth.
    w.until((tw) => party(tw, partyId).goalUnreachable !== true, 200);
    expect(party(w, partyId).goalUnreachable).not.toBe(true);
  });

  it('locked again, the gate keeps the raid on the clock it had: a picked lock buys no new stay', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't823-relock', embark: 'none' });
    const doorId = gate(w, 'oak');
    const { partyId } = raid(w);
    w.until((tw) => party(tw, partyId).state === 'loiter', 600);
    const since = party(w, partyId).stateSince;
    w.until((tw) => tw.events('LockPicked').length > 0, LOCK_PICK_TICKS + 900);
    // The raid makes for the hearth; the player locks the gate again before it is through.
    w.until((tw) => party(tw, partyId).state === 'approach', 200);
    expect(party(w, partyId).state).toBe('approach');
    w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: doorId, mode: 'locked' });
    w.until((tw) => party(tw, partyId).state === 'loiter' && party(tw, partyId).stateSince <= since, 600);
    expect(party(w, partyId).stateSince).toBe(since);
    expect(party(w, partyId).loiterResume).toBeUndefined();
  });

  it('takes a day at a stone lock, as ticks of work beside it', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't823-granite', embark: 'none' });
    gate(w, 'granite');
    raid(w);
    const start = w.tick;
    w.until((tw) => tw.events('LockPicked').length > 0, LOCK_PICK_TICKS_STONE + 900);
    expect(w.events('LockPicked').length).toBe(1);
    expect(w.tick - start).toBeGreaterThanOrEqual(LOCK_PICK_TICKS_STONE);
  });

  it('never picks a metal door', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't823-iron', embark: 'none' });
    gate(w, 'iron');
    const { partyId } = raid(w);
    w.step(1500);
    expect(w.events('LockPicked').length).toBe(0);
    expect(party(w, partyId).breach?.['picklock']?.targetId ?? 0).toBe(0);
  });

  it('picks twice at an airlock', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't823-airlock', embark: 'none' });
    w.build('hearth', w.index(24, 24, Z), 'granite');
    ring(w, 18, 30, [[24, 18]]);
    ring(w, 21, 27, [[24, 21]]);
    const outer = lockedDoor(w, 24, 18, 'oak');
    const inner = lockedDoor(w, 24, 21, 'oak');
    raid(w);
    w.until((tw) => tw.events('LockPicked').length >= 2, 2 * LOCK_PICK_TICKS + 2000);
    expect(w.events('LockPicked').map((e) => e['doorId'])).toEqual([outer, inner]);
  });

  it('picks a locked hatch over the stair', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't823-hatch', embark: 'none' });
    const below = Z - 1;
    // A hall one level down, its only way a stair under (24, 20).
    w.digRoom(22, 22, below, 5, 5);
    w.digRoom(24, 21, below, 1, 1);
    w.carve(w.index(24, 20, below), TileKind.StairsUp);
    w.carve(w.index(24, 20, Z), TileKind.StairsDown);
    for (let x = 21; x <= 27; x++) for (let y = 19; y <= 28; y++) w.discover(w.index(x, y, below));
    w.build('hearth', w.index(24, 24, below), 'granite');
    const hatch = w.build('hatch', w.index(24, 20, Z), 'oak');
    w.game.world.applyCommand({ type: 'SetHatchMode', buildingId: hatch, mode: 'locked' });
    w.step(2);
    raid(w);
    w.until((tw) => tw.events('LockPicked').length > 0, LOCK_PICK_TICKS + 1500);
    const e = w.events('LockPicked')[0];
    expect(e?.['doorId']).toBe(hatch);
    expect(e?.['kind']).toBe('hatch');
    w.step(2);
    expect(w.readers.of<BuildingsReader>('14').get(hatch)?.mode).toBe('open');
  });

  it('a dwarf behind the door hears it once and it goes on; a war dog barks and it runs', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't823-heard', embark: 'none' });
    gate(w, 'oak');
    w.spawnDwarf({ at: w.index(24, 26, Z) });
    raid(w);
    w.until((tw) => tw.events('LockPicked').length > 0, LOCK_PICK_TICKS + 900);
    const heard = w.events('LockPickHeard');
    expect(heard.map((e) => e['by'])).toEqual(['dwarf']);
    expect(w.events('LockPicked').length).toBe(1);

    const d = new TestWorld({ world: 'flat-test', seed: 't823-dog', embark: 'none' });
    gate(d, 'oak');
    d.spawnTame('dog', d.index(24, 26, Z), { trained: 'war' });
    const { picklock } = raid(d);
    d.until((tw) => tw.events('LockPickHeard').length > 0, LOCK_PICK_TICKS + 900);
    expect(d.events('LockPickHeard')[0]?.['by']).toBe('dog');
    expect(d.game.world.entities.get(picklock, C.Hostile)?.nerveLost).toBe(true);
    d.step(LOCK_PICK_TICKS);
    expect(d.events('LockPicked').length).toBe(0);
  });

  it('a soldier posted inside the gate hears it and raises the cry, and it runs', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't823-soldier', embark: 'none' });
    gate(w, 'oak');
    const at = w.index(24, 23, Z);
    const id = w.spawnDwarf({ at });
    makeSquad(w, 'Gate', [id], false, at);
    const { picklock } = raid(w);
    w.until((tw) => tw.events('LockPickHeard').length > 0, LOCK_PICK_TICKS + 900);
    expect(w.events('LockPickHeard')[0]?.['by']).toBe('soldier');
    expect(w.game.world.entities.get(picklock, C.Hostile)?.nerveLost).toBe(true);
  });

  it('seen at the lock in candle light, it runs', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't823-light', embark: 'none' });
    gate(w, 'oak');
    w.build('lantern', w.index(23, 21, Z), 'iron');
    // Nine tiles in: past the dark's hearing, inside the light's.
    w.spawnDwarf({ at: w.index(24, 29, Z) });
    const { picklock } = raid(w);
    w.until((tw) => tw.events('LockPickHeard').length > 0, LOCK_PICK_TICKS + 900);
    expect(w.events('LockPickHeard')[0]?.['by']).toBe('light');
    expect(w.game.world.entities.get(picklock, C.Hostile)?.nerveLost).toBe(true);
  });

  it('may stop at a locked door it comes by on its way, and picks its own after', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't823-wrong', embark: 'none' });
    const doorId = gate(w, 'oak');
    // Eight locked closets along the way from (24, 8) to the gate, their doors a tile off its line.
    const closets: EntityId[] = [];
    for (const y of [10, 12, 14, 16]) {
      for (const side of [-1, 1]) {
        const door = 24 + side, inside = 24 + 2 * side, back = 24 + 3 * side;
        for (const t of [[back, y - 1], [back, y], [back, y + 1], [inside, y - 1], [inside, y + 1], [door, y - 1], [door, y + 1]] as const) {
          natural(w)(w.index(t[0], t[1], Z));
        }
        closets.push(lockedDoor(w, door, y, 'oak'));
      }
    }
    raid(w);
    w.until((tw) => tw.events('LockPicked').some((e) => e['doorId'] === doorId), 12 * LOCK_PICK_TICKS);
    const picked = w.events('LockPicked');
    expect(picked.some((e) => e['wrong'] === true && closets.includes(e['doorId'] as EntityId))).toBe(true);
    expect(picked[picked.length - 1]?.['doorId']).toBe(doorId);
  });
});
