/**
 * T-1887: 18 § The Deep, Behind a shut door: with no way open to anybody the Hollow-born go to the shut door nearest
 * their goal and break it, those whose kind breaks doors; the hall is told which door, and about how long it holds.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { C, type Hostile } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { CombatReader } from '@systems/combat/reader';
import { AnnouncementLog } from '@ui/announcements';
import { hollowDoorLines } from '@ui/hollow-lines';
import { strings } from '../ui/ui-fixture';
import { TestWorld } from '../../scenarios/test-world';

const Y = 26;
const DOOR_X = 16;
const NO_WAY = 'They find no way in. Rock, walls, locked hatches, raised bridges and closed floodgates hold them.';

/** Underground: a room (10..15, 10..14) with a dwarf in it, a door at (16,12), a passage (17..25) and a den (26..30, 10..14). */
function hall(seed: string, material: string | null = 'granite', mode = 'locked'): { w: TestWorld; dwarf: EntityId; door: EntityId; den: TileIndex } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.digRoom(10, 10, Y, 6, 5);
  w.digRoom(DOOR_X, 12, Y, 10, 1);
  w.digRoom(26, 10, Y, 5, 5);
  for (let y = 8; y <= 16; y += 1) for (let x = 8; x <= 32; x += 1) w.discover(w.index(x, y, Y));
  const dwarf = w.spawnDwarf({ at: w.index(11, 12, Y) });
  let door = 0;
  if (material !== null) {
    door = w.build('door', w.index(DOOR_X, 12, Y), material);
    w.submit({ type: 'SetDoorMode', buildingId: door, mode } as never);
  }
  w.step(1);
  keep(w, dwarf);
  return { w, dwarf, door, den: w.index(28, 12, Y) };
}

/** Food, drink and rest: a dwarf shut in for days is not what is asked here. */
function keep(w: TestWorld, id: EntityId): void {
  for (const need of ['hunger', 'thirst', 'rest'] as const) w.setNeed(id, need, 100);
}

function hollow(w: TestWorld, species: string, at: TileIndex, hides = false): EntityId {
  const id = w.spawnCreature(species, at, 'deep');
  w.game.world.emit({ type: 'SummonTurned', id } as unknown as GameEvent);
  w.step(1);
  const H = hostile(w, id);
  if (!hides) H.stealthed = false;
  return id;
}

const hostile = (w: TestWorld, id: EntityId): Hostile => w.game.world.entities.get(id, C.Hostile) as Hostile;
const tileOf = (w: TestWorld, id: EntityId): TileIndex => {
  const p = w.game.world.entities.get(id, C.Position)!;
  return w.index(p.x, p.y, p.z);
};
const logOf = (w: TestWorld): AnnouncementLog => {
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return log;
};
const stands = (w: TestWorld, door: EntityId): boolean => w.game.world.entities.alive(door);
const struck = (w: TestWorld): number => w.events('DoorBreakAttempt').length;

/** Steps until `done`, the dwarf's needs kept, and gives the ticks it took. */
function play(w: TestWorld, dwarf: EntityId, done: () => boolean, most: number): number {
  const from = w.tick;
  while (!done() && w.tick - from < most) {
    if (w.tick % 200 === 0 && w.game.world.entities.alive(dwarf)) keep(w, dwarf);
    w.step(1);
  }
  return w.tick - from;
}

describe('T-1887 the Deep behind a shut door', () => {
  it.each([['oak', 1200], ['granite', 2400], ['iron', 4800]])('the Hollow Maw comes to a locked door of %s and breaks it alone in %i ticks', (material, need) => {
    const { w, dwarf, door, den } = hall(`t1887-${material}`, material);
    const id = hollow(w, 'hollow_maw', den, true);
    const came = play(w, dwarf, () => hostile(w, id).breakingDoorId === door, 600);
    expect(came).toBeLessThan(600);
    expect(hostile(w, id).way).toEqual({ stand: w.index(DOOR_X + 1, 12, Y), door });
    // Whoever strikes a door is heard.
    expect(hostile(w, id).stealthed).toBe(false);
    const took = play(w, dwarf, () => !stands(w, door), need + 100);
    expect(took).toBeGreaterThan(need - 10);
    expect(took).toBeLessThan(need + 10);
    w.step(1);
    expect(w.events('DoorBroken')).toHaveLength(1);
    // The way is open: it goes for the dwarf.
    play(w, dwarf, () => !w.game.world.entities.alive(dwarf) || w.readers.of<CombatReader>('16').targetOf(id) === dwarf, 200);
    expect(hostile(w, id).way).toBeUndefined();
  });

  it('two at one door take half the time, and the hall is told once, with the door and about how long', () => {
    const { w, dwarf, door, den } = hall('t1887-two');
    const log = logOf(w);
    const ids = [hollow(w, 'hollow_maw', den), hollow(w, 'hollow_maw', den)];
    play(w, dwarf, () => ids.every((id) => hostile(w, id).breakingDoorId === door), 600);
    const told = w.events('HollowAtDoor');
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({ how: 'breaks', doorId: door, ids, material: 'granite', ticks: TICKS_PER_DAY });
    expect(log.announce(told[0]!, w.readers, w.tick)?.line.text).toMatch(/^The \w+ door \(granite\) is being broken by 2 Hollow Maws\. It will hold for about 24 hours\.$/);
    const [line] = hollowDoorLines(strings, w.game.registry, w.readers, ids);
    expect(line).toMatch(/^They are breaking the \w+ door \(granite\): \d+% broken\. It holds for about 2[34] hours more\.$/);
    const took = play(w, dwarf, () => !stands(w, door), 1300);
    expect(took).toBeGreaterThan(1150);
    expect(took).toBeLessThan(1210);
    expect(w.events('HollowAtDoor')).toHaveLength(1);
  });

  it('a hollow crawler, whose kind breaks no doors, stands at it for good, and the hall is told that it holds', () => {
    const { w, dwarf, door, den } = hall('t1887-crawler', 'oak');
    const log = logOf(w);
    const id = hollow(w, 'hollow_crawler', den);
    play(w, dwarf, () => false, 2000);
    expect(tileOf(w, id)).toBe(w.index(DOOR_X + 1, 12, Y));
    expect(struck(w)).toBe(0);
    expect(stands(w, door)).toBe(true);
    const told = w.events('HollowAtDoor');
    expect(told).toHaveLength(1);
    const said = log.announce(told[0]!, w.readers, w.tick);
    expect(said?.line.text).toMatch(/^The \w+ door \(oak\) keeps out a hollow crawler: their kind breaks no doors\.$/);
    expect(said?.severity).toBe('note');
    expect(hollowDoorLines(strings, w.game.registry, w.readers, [id])[0]).toMatch(/holds them: their kind breaks no doors\.$/);
  });

  it('hollow stalkers break none either; one that hides at the door is told of when crawlers stand there, and not named', () => {
    const { w, dwarf, door, den } = hall('t1887-stalker', 'oak');
    const log = logOf(w);
    const id = hollow(w, 'hollow_stalker', den, true);
    play(w, dwarf, () => false, 1500);
    expect(tileOf(w, id)).toBe(w.index(DOOR_X + 1, 12, Y));
    expect([struck(w), stands(w, door), hostile(w, id).stealthed]).toEqual([0, true, true]);
    expect(w.events('HollowAtDoor')).toHaveLength(0);
    hollow(w, 'hollow_crawler', den);
    play(w, dwarf, () => w.events('HollowAtDoor').length > 0, 600);
    expect(log.announce(w.events('HollowAtDoor')[0]!, w.readers, w.tick)?.line.text).toMatch(/^The \w+ door \(oak\) keeps out a hollow crawler: their kind breaks no doors\.$/);
  });

  it('crawlers that come first say nothing while the Maw that breaks the door is on its way', () => {
    const { w, dwarf, door, den } = hall('t1887-both', 'oak');
    hollow(w, 'hollow_crawler', w.index(20, 12, Y));
    const maw = hollow(w, 'hollow_maw', den);
    play(w, dwarf, () => hostile(w, maw).breakingDoorId === door, 600);
    expect(w.events('HollowAtDoor').map((e) => e['how'])).toEqual(['breaks']);
  });

  it('a door that is shut and not locked is broken too', () => {
    const { w, dwarf, door, den } = hall('t1887-unlocked', 'oak', 'closed');
    w.game.world.entities.get(dwarf, C.Brain);
    const id = hollow(w, 'hollow_maw', den);
    play(w, dwarf, () => hostile(w, id).breakingDoorId === door, 600);
    expect(hostile(w, id).breakingDoorId).toBe(door);
  });

  it('a built wall holds them: they strike nothing, and the panel says they find no way in', () => {
    const { w, dwarf, den } = hall('t1887-wall', null);
    w.build('wall', w.index(DOOR_X, 12, Y), 'granite');
    const id = hollow(w, 'hollow_maw', den);
    play(w, dwarf, () => false, 1000);
    expect(struck(w)).toBe(0);
    expect(hostile(w, id).way?.door).toBe(0);
    expect(w.events('HollowAtDoor')).toHaveLength(0);
    expect(hollowDoorLines(strings, w.game.registry, w.readers, [id])).toEqual([NO_WAY]);
  });

  it('a locked hatch over their stair holds them, and is a way again once it is unlocked', () => {
    const w = new TestWorld({ seed: 't1887-hatch', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    w.digRoom(10, 10, Y + 1, 6, 5);
    w.digRoom(10, 10, Y - 1, 6, 5);
    w.carve(w.index(12, 12, Y - 1), TileKind.StairsUp);
    w.carve(w.index(12, 12, Y), TileKind.StairsUpDown);
    w.carve(w.index(12, 12, Y + 1), TileKind.StairsDown);
    const dwarf = w.spawnDwarf({ at: w.index(14, 13, Y + 1) });
    for (let z = Y - 1; z <= Y + 1; z += 1) for (let y = 9; y <= 16; y += 1) for (let x = 9; x <= 17; x += 1) w.discover(w.index(x, y, z));
    const hatch = w.build('hatch', w.index(12, 12, Y + 1), 'oak');
    w.submit({ type: 'SetHatchMode', buildingId: hatch, mode: 'locked' } as never);
    w.step(1);
    const id = hollow(w, 'hollow_stalker', w.index(10, 10, Y - 1));
    play(w, dwarf, () => false, 1500);
    expect(struck(w)).toBe(0);
    expect(stands(w, hatch)).toBe(true);
    expect(hostile(w, id).way?.door).toBe(0);
    // Unlocked, it is a way like any other.
    w.submit({ type: 'SetHatchMode', buildingId: hatch, mode: 'open' } as never);
    play(w, dwarf, () => hostile(w, id).way === undefined, 60);
    expect(hostile(w, id).way).toBeUndefined();
  });

  it('a door taken away under its claws is an open way', () => {
    const { w, dwarf, door, den } = hall('t1887-gone');
    const id = hollow(w, 'hollow_maw', den);
    play(w, dwarf, () => hostile(w, id).breakingDoorId === door, 600);
    w.game.world.emit({ type: 'DoorBreakAttempt', id: 0, doorId: door, eaten: true } as unknown as GameEvent);
    play(w, dwarf, () => hostile(w, id).way === undefined, 5);
    expect(hostile(w, id).way).toBeUndefined();
    expect(hostile(w, id).breakingDoorId).toBe(0);
  });

  it('whoever stands on their side of the door comes first: they leave it for him', () => {
    const { w, dwarf, door, den } = hall('t1887-ours');
    const id = hollow(w, 'hollow_maw', den);
    play(w, dwarf, () => hostile(w, id).breakingDoorId === door, 600);
    const other = w.spawnDwarf({ at: w.index(30, 14, Y) });
    play(w, dwarf, () => w.readers.of<CombatReader>('16').targetOf(id) === other, 60);
    expect(w.readers.of<CombatReader>('16').targetOf(id)).toBe(other);
    expect(hostile(w, id).way).toBeUndefined();
  });

  it('with nobody left to go for it stands, and leaves the door be', () => {
    const { w, dwarf, door, den } = hall('t1887-nobody');
    const id = hollow(w, 'hollow_maw', den);
    play(w, dwarf, () => hostile(w, id).breakingDoorId === door, 600);
    w.game.world.entities.destroy(dwarf);
    w.step(60);
    const before = struck(w);
    w.step(100);
    expect(struck(w)).toBe(before);
    expect(hostile(w, id).breakingDoorId).toBe(0);
  });

  it('a load in the middle of it plays on as the unbroken game', () => {
    const { w, dwarf, door, den } = hall('t1887-load');
    const id = hollow(w, 'hollow_maw', den);
    play(w, dwarf, () => hostile(w, id).breakingDoorId === door, 600);
    w.step(130);
    const { game } = roundTrip(w.game);
    expect(game.world.entities.get(id, C.Hostile)).toEqual(hostile(w, id));
    for (let k = 0; k < 300; k += 1) { w.step(1); game.step(); }
    expect(game.hash()).toBe(w.hash());
    expect(game.world.entities.alive(door)).toBe(true);
  });

  it.each([['oak', 1200], ['granite', 2400], ['iron', 4800]])('the magma wyrm breaks a door of %s in the %i ticks the alert and the panel tell, and goes in', (material, need) => {
    const { w, dwarf, door, den } = hall(`t1887-wyrm-${material}`, material);
    const id = hollow(w, 'magma_wyrm', den);
    const came = play(w, dwarf, () => hostile(w, id).breakingDoorId === door, 600);
    expect(came).toBeLessThan(600);
    const told = w.events('HollowAtDoor');
    expect(told).toMatchObject([{ how: 'breaks', doorId: door, ids: [id], ticks: need }]);
    expect(hollowDoorLines(strings, w.game.registry, w.readers, [id])[0]).toMatch(new RegExp(`^They are breaking the \\w+ door \\(${material}\\): \\d+% broken\\.`));
    const took = play(w, dwarf, () => !stands(w, door), need + 100);
    expect(Math.abs(took - need)).toBeLessThan(10);
    w.step(1);
    expect(w.events('DoorBroken')).toHaveLength(1);
    expect(w.events('HollowAtDoor')).toHaveLength(1);
    play(w, dwarf, () => !w.game.world.entities.alive(dwarf), 600);
    expect(w.game.world.entities.alive(dwarf)).toBe(false);
  });

  it('the wyrm and the Maw at one door: a load in the middle plays on, and the door goes in half the time', () => {
    const { w, dwarf, door, den } = hall('t1887-wyrm-load', 'oak');
    const ids = [hollow(w, 'magma_wyrm', den), hollow(w, 'hollow_maw', den)];
    play(w, dwarf, () => ids.every((id) => hostile(w, id).breakingDoorId === door), 600);
    const from = w.tick;
    w.step(200);
    const { game } = roundTrip(w.game);
    while (stands(w, door) && w.tick - from < 800) {
      expect(game.world.entities.alive(door)).toBe(true);
      w.step(1);
      game.step();
    }
    expect(w.tick - from).toBeLessThan(610);
    expect(game.world.entities.alive(door)).toBe(false);
    expect(game.hash()).toBe(w.hash());
    expect(w.events('HollowAtDoor')).toHaveLength(1);
  });

  it('a closed floodgate holds the wyrm, and the panel names it', () => {
    const { w, dwarf, den } = hall('t1887-gate', null);
    const gate = w.build('floodgate_building', w.index(DOOR_X, 12, Y), 'granite');
    const id = hollow(w, 'magma_wyrm', den);
    play(w, dwarf, () => false, 700);
    expect([struck(w), stands(w, gate), w.events('HollowAtDoor').length]).toEqual([0, true, 0]);
    expect(hollowDoorLines(strings, w.game.registry, w.readers, [id])).toEqual([NO_WAY]);
  });

  it('the next that comes to a door after the first is dead is told of, also when a crawler stands there still', () => {
    const { w, dwarf, door, den } = hall('t1887-next', 'granite');
    hollow(w, 'hollow_crawler', den);
    const first = hollow(w, 'hollow_maw', den);
    play(w, dwarf, () => hostile(w, first).breakingDoorId === door, 600);
    const breaks = (): number => w.events('HollowAtDoor').filter((e) => e['how'] === 'breaks').length;
    expect(breaks()).toBe(1);
    w.step(100);
    w.game.world.entities.destroy(first);
    w.step(120);
    const second = hollow(w, 'hollow_maw', den);
    play(w, dwarf, () => hostile(w, second).breakingDoorId === door, 600);
    w.step(2);
    expect(stands(w, door)).toBe(true);
    expect(breaks()).toBe(2);
    // What the first broke stays broken.
    const [line] = hollowDoorLines(strings, w.game.registry, w.readers, [second]);
    expect(Number(/: (\d+)% broken/.exec(line ?? '')?.[1])).toBeGreaterThan(2);
  });
});
