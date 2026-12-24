/**
 * T-1555: every watch began with the alert, so a whole squad was relieved within the hour, and a raider on the stair
 * above was out of sight and no fight: seven soldiers of eight sat at a talk or an ale as an ambush came down.
 * 10 § Behavior selection step 5: relief comes by turns, and waits while a raider is within `WATCH_FOE_TILES` steps.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, type Motion } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat/reader';
import { WATCH_HOURS } from '@systems/dwarves/constants';
import { NEED_NAMES, pastHoldMark } from '@systems/dwarves/needs';
import { TestWorld } from '../../scenarios/test-world';

const TOP = FLAT_TEST_SURFACE_Z;
const ROOM = TOP - 2;

/** A hall two levels down with meals, ale and beds, a stair up to the open, and a squad stationed at its foot under a `watchful` alert. */
function hall(seed: string, soldiers: number) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.digRoom(20, 20, ROOM, 12, 8);
  for (let x = 20; x < 32; x += 1) for (let y = 20; y < 28; y += 1) w.discover(w.index(x, y, ROOM));
  w.carve(w.index(20, 20, ROOM), TileKind.StairsUp);
  w.carve(w.index(20, 20, ROOM + 1), TileKind.StairsUpDown);
  w.carve(w.index(20, 20, TOP), TileKind.StairsDown);
  w.zone('stockpile', [w.index(30, 21, ROOM), w.index(30, 22, ROOM)]);
  w.spawnItem('easy_meal', 'dimcap', w.index(30, 21, ROOM), 40);
  w.spawnItem('drink', 'ale', w.index(30, 22, ROOM), 40);
  for (let k = 0; k < soldiers; k += 1) w.build('bed', w.index(24 + k, 27, ROOM), 'oak');
  const post = w.index(22, 22, ROOM);
  w.zone('barracks', [post]);
  w.step(5);
  const ids = Array.from({ length: soldiers }, (_, k) => w.spawnDwarf({ at: w.index(22 + (k % 3), 22 + Math.floor(k / 3), ROOM) }));
  const world = w.game.world;
  expect(world.applyCommand({ type: 'CreateSquad', name: 'Guard', leaderId: ids[0] as EntityId }).ok).toBe(true);
  const squadId = w.readers.of<CombatReader>('16').squads()[0]!.id;
  expect(world.applyCommand({ type: 'SetSquadMembers', squadId, members: ids })).toEqual({ ok: true });
  expect(world.applyCommand({ type: 'SetSquadStation', squadId, tile: post }).ok).toBe(true);
  expect(world.applyCommand({ type: 'SetAlert', level: 'watchful' }).ok).toBe(true);
  w.step(5);
  const off = (): number => ids.filter((id) => world.entities.get(id, C.Brain)!.behavior === 'need').length;
  const need = (name: 'social' | 'thirst' | 'rest', value: number): void => ids.forEach((id) => w.setNeed(id, name, value));
  return { w, ids, off, need };
}

/** Six raiders of a party that stand round the stair's head. */
function raid(w: TestWorld): EntityId[] {
  const entities = w.game.world.entities;
  const party = entities.create('party');
  return Array.from({ length: 6 }, (_, k) => {
    const id = w.spawnCreature('gloam_warrior', w.index(24 + (k % 3), 20 + Math.floor(k / 3), TOP), 'hostile:gloam');
    entities.add(id, C.Hostile, { partyId: party, role: 'raider', behaviorState: 'approach', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 });
    entities.add(id, C.Motion, { ...(entities.get(id, C.Motion) as Motion), speed: 0 });
    return id;
  });
}

const WATCH = WATCH_HOURS * TICKS_PER_HOUR;

describe('T-1555: relief by turns, and not with the raid at the door', () => {
  it('no soldier leaves its post for a want while raiders stand at the head of the stair; they go once the raid has gone', () => {
    const { w, ids, off, need } = hall('t1555-raid', 4);
    need('rest', 0);
    w.step(WATCH - 2 * TICKS_PER_HOUR);
    expect(off()).toBe(0);
    const raiders = raid(w);
    let most = 0;
    for (let t = 0; t < 8 * TICKS_PER_HOUR; t += 1) {
      need('social', 85);
      need('thirst', 55);
      need('rest', 30);
      w.step(1);
      most = Math.max(most, off());
    }
    expect(most, 'off their posts with the raid near').toBe(0);
    // A need past its hold mark is still served, and nothing else on the way.
    need('thirst', 75);
    w.step(TICKS_PER_HOUR + 5);
    expect(off()).toBeGreaterThan(0);
    expect(ids.map((id) => w.game.world.entities.get(id, C.Brain)!.activity)).not.toContain('social');
    for (const id of raiders) w.movement.teleport(id, w.index(90, 90, TOP));
    w.until(() => off() === 0, 6 * TICKS_PER_HOUR);
    w.until(() => off() > 0, WATCH + 2 * TICKS_PER_HOUR);
  });

  it('a relief leaves half the squad at its post, and in three days of alert each has eaten or drunk, and slept', () => {
    const { w, ids } = hall('t1555-turns', 5);
    ids.forEach((id, k) => w.setNeed(id, 'rest', 8 * k));
    const brain = (id: EntityId) => w.game.world.entities.get(id, C.Brain)!;
    const slept = new Set<EntityId>();
    let reliefs = 0;
    for (let t = 0; t < 3 * TICKS_PER_DAY; t += 1) {
      const posted = ids.filter((id) => brain(id).behavior === 'duty');
      const early = posted.filter((id) => !NEED_NAMES.some((need) => pastHoldMark(w.game.world.entities.get(id, C.Needs)!, need)));
      w.step(1);
      // One past a hold mark goes whoever is left; the others only while two stay.
      const left = early.filter((id) => brain(id).behavior === 'need');
      reliefs += left.length;
      if (left.length > 0) expect(ids.filter((id) => brain(id).behavior === 'duty').length, `tick ${w.tick}`).toBeGreaterThanOrEqual(2);
      for (const id of ids) if (brain(id).activity === 'sleep') slept.add(id);
    }
    expect(reliefs).toBeGreaterThan(3);
    expect(slept.size).toBe(5);
    for (const id of ids) expect(w.allEvents().some((e) => (e.type === 'DrankAlcohol' || e.type === 'MealEaten') && e['id'] === id), `soldier ${id}`).toBe(true);
  });

  it('a lone soldier is a squad that can spare it', () => {
    const { w, off } = hall('t1555-lone', 1);
    expect(w.until(() => off() > 0, WATCH + 2 * TICKS_PER_HOUR)).toBeGreaterThan(WATCH - 2 * TICKS_PER_HOUR);
  });
});
