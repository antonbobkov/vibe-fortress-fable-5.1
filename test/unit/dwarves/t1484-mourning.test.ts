/** 10 § Mourning: the wake, sitting with the dead, the Night of Names; 15 § Grief and burial: ancestors. */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { hourOf } from '@core/calendar';
import { C } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import type { BuildingsReader, BuildingsSystem, Remembered } from '@systems/buildings';
import type { MoraleReader } from '@systems/morale';
import { AnnouncementLog, lineText } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const Z = 32;

function world(seed: string, startTick: number, hall = true): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick });
  w.digRoom(14, 14, Z, 30, 14);
  if (hall) {
    w.build('hearth', w.index(20, 20, Z), 'granite');
    const tiles = Array.from({ length: 49 }, (_, k) => w.index(17 + (k % 7), 17 + Math.floor(k / 7), Z));
    w.zone('hearth_hall', tiles);
  }
  return w;
}

function dwarf(w: TestWorld, x: number, traits: readonly string[], friends: readonly EntityId[] = [], name?: string): EntityId {
  const id = w.spawnDwarf({ at: w.index(x, 25, Z), ageYears: 40, ...(name === undefined ? {} : { name }) });
  const entities = w.game.world.entities;
  const table = w.game.registry.table('personality');
  entities.add(id, C.Personality, { ...entities.get(id, C.Personality)!, traits: traits.map((t) => table.index(t)) });
  entities.add(id, C.Relationships, { ...entities.get(id, C.Relationships)!, friends: friends.slice() });
  return id;
}

function kill(w: TestWorld, id: EntityId): void {
  const hp = w.game.world.entities.get(id, C.Body)!.parts[1]!.maxHp;
  w.game.world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'torso', damageType: 'blunt', amount: hp * 2 });
}

const thoughts = (w: TestWorld, id: EntityId): string[] => w.readers.of<MoraleReader>('15').thoughts(id).map((t) => t.id);
const store = (w: TestWorld): BuildingsSystem['remembered'] => (w.game.world.scheduler.byId('14') as BuildingsSystem).remembered;
function say(w: TestWorld, event: GameEvent): string {
  const strings = new Strings(w.game.registry);
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return lineText(log.announce(event, w.readers, w.tick)!.line, strings);
}
/** The needs the wait would raise, held low. */
function rest(w: TestWorld, ids: readonly EntityId[]): void {
  for (const id of ids) for (const need of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'joy'] as const) w.setNeed(id, need, 0);
}

describe('T-1484 mourning', () => {
  it("friends and the gregarious keep a wake at sunset, one in want stays away, and a friend sits an hour by the grave", () => {
    const w = world('t1484-wake', 2 * TICKS_PER_DAY + 8 * TICKS_PER_HOUR);
    const dead = dwarf(w, 38, ['brave', 'tidy'], [], 'Orm Ashbrow');
    const friend = dwarf(w, 36, ['stoic', 'tidy'], [dead]);
    const thirsty = dwarf(w, 35, ['stoic', 'tidy'], [dead]);
    const merry = dwarf(w, 34, ['gregarious', 'tidy']);
    const other = dwarf(w, 33, ['solitary', 'tidy']);
    const all = [friend, thirsty, merry, other];
    w.build('coffin', w.index(40, 20, Z), 'granite');
    w.step(2);
    kill(w, dead);
    w.until(() => { rest(w, all); return w.events('Buried').length > 0; }, 500);
    expect(hourOf(w.tick)).toBeLessThan(18);
    // A save between the burial and the wake keeps the note.
    expect((w.game.world.scheduler.byId('10')!.serialize() as { wake?: EntityId[] }).wake).toEqual([dead]);
    expect(roundTrip(w.game).game.hash()).toBe(w.hash());

    w.until(() => { rest(w, all); return w.events('SatWithTheDead').length >= 1; }, 400);
    expect(w.events('SatWithTheDead')[0]).toMatchObject({ dwarfId: dead, name: 'Orm Ashbrow' });
    expect([friend, thirsty]).toContain(w.events('SatWithTheDead')[0]!['id']);

    w.until(() => { rest(w, all); w.setNeed(thirsty, 'thirst', 95); return w.events('WakeHeld').length > 0; }, 900);
    expect(hourOf(w.tick)).toBe(19);
    const held = w.events('WakeHeld')[0]!;
    expect(held).toMatchObject({ dwarfIds: [dead], names: ['Orm Ashbrow'], came: 2 });
    expect(say(w, held)).toContain('The hall keeps a wake for Orm Ashbrow. 2 came.');
    expect(say(w, { ...held, names: ['Orm Ashbrow', 'Una', 'Ketil'], came: 9 })).toContain('for Orm Ashbrow and 2 more. 9 came.');
    w.until(() => { rest(w, [friend, merry, other]); return thoughts(w, friend).includes('kept_the_wake') && thoughts(w, merry).includes('kept_the_wake'); }, 300);
    expect(w.readers.of<MoraleReader>('15').thoughts(friend).find((t) => t.id === 'kept_the_wake')!.text).toBe('Kept the wake for Orm Ashbrow.');
    expect(thoughts(w, thirsty)).not.toContain('kept_the_wake');
    expect(thoughts(w, other)).not.toContain('kept_the_wake');
    // One visit a dwarf a death.
    for (let t = 0; t < TICKS_PER_DAY; t += 10) { rest(w, all); w.step(10); }
    for (const id of [friend, thirsty]) expect(w.events('SatWithTheDead').filter((e) => e['id'] === id).length).toBeLessThanOrEqual(1);
    expect(w.events('SatWithTheDead').filter((e) => e['id'] === friend)).toHaveLength(1);
    expect(w.events('WakeHeld')).toHaveLength(1);
  });

  it('the visit halves the hours left of the grief for that death only', () => {
    const w = world('t1484-grief', 0, false);
    const id = dwarf(w, 30, ['stoic', 'tidy']);
    w.step(2);
    const index = w.game.registry.table('thoughts').index('friend_died');
    const mood = w.game.world.entities.get(id, C.Mood)!;
    const start = w.tick - 36 * TICKS_PER_HOUR;
    w.game.world.entities.add(id, C.Mood, { ...mood, thoughts: [901, 902].map((subject) => ({ thought: index, startTick: start, baseValue: -15, subject })) });
    expect(w.readers.of<MoraleReader>('15').mourned(id)).toEqual([901, 902]);
    w.game.world.emit({ type: 'SatWithTheDead', id, dwarfId: 902, name: 'Orm', tile: 0 });
    w.step(1);
    const left = w.game.world.entities.get(id, C.Mood)!.thoughts.filter((t) => t.thought === index)
      .map((t) => 336 - Math.round((w.tick - t.startTick) / TICKS_PER_HOUR));
    expect(left).toEqual([300, 150]);
    expect(w.readers.of<MoraleReader>('15').thoughts(id).some((t) => t.text === 'Sat with Orm a while. Did most of the talking.')).toBe(true);
  });

  it("the names are read at autumn's last sunset, and not without any", () => {
    const start = (3 * DAYS_PER_SEASON - 1) * TICKS_PER_DAY + 14 * TICKS_PER_HOUR;
    const read = (n: number): TestWorld => {
      const w = world(`t1484-names-${n}`, start);
      dwarf(w, 30, ['stoic', 'tidy'], [], 'Dagny Shale');
      const entries = ['Ketil', 'Una', 'Brynja', 'Orm'].slice(0, n).map((name, k): Remembered => ({ dwarfId: 900 + k, name, coffinId: 1, buildingId: 1, tick: k }));
      store(w).restore(entries, []);
      w.step(8 * TICKS_PER_HOUR);
      return w;
    };
    const w = read(4);
    expect(w.events('NamesRead')).toHaveLength(1);
    const event = w.events('NamesRead')[0]!;
    expect(event).toMatchObject({ count: 4, names: ['Orm', 'Brynja', 'Una'] });
    expect(thoughts(w, event['readerId'] as number)).toContain('night_of_names');
    expect(say(w, event)).toContain('The Night of Names. Dagny Shale read 4 names at the hearth: Orm, Brynja, Una and 1 more.');
    expect(say(w, { ...event, count: 14 })).toContain('Una and 11 more. It took a while.');
    expect(read(0).events('NamesRead')).toHaveLength(0);
  });

  it('five dead in a fine tomb are ancestors near everyone', () => {
    const w = world('t1484-ancestors', 0);
    const id = dwarf(w, 30, ['stoic', 'tidy']);
    const tiles = [28, 30, 32, 34, 36].map((x) => w.index(x, 16, Z));
    const coffins = tiles.map((at) => w.build('coffin', at, 'granite'));
    const tomb = w.zone('tomb', Array.from({ length: 27 }, (_, k) => w.index(28 + (k % 9), 15 + Math.floor(k / 9), Z)));
    w.step(2);
    const buildings = w.readers.of<BuildingsReader>('14');
    const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
    for (const coffin of coffins) system.buildings.get(coffin)!.settings['occupantId'] = 7;
    expect(buildings.deadIn(tomb)).toBe(5);
    expect(buildings.room(tomb)!.tier).toBeLessThan(3);
    expect(buildings.ancestorTier()).toBeNull();
    // The room scored grand.
    const rooms = (system.remembered as unknown as { rooms: { room(zone: EntityId): { tier: number } | undefined } }).rooms;
    const roomOf = rooms.room.bind(rooms);
    rooms.room = (zone) => (zone === tomb ? { ...roomOf(zone)!, tier: 4 } : roomOf(zone));
    expect(buildings.ancestorTier()).toBe(4);
    w.step(TICKS_PER_HOUR + 1);
    expect(w.readers.of<MoraleReader>('15').thoughts(id).find((t) => t.id === 'ancestors_near')?.value).toBeCloseTo(2, 0);
  });
});
