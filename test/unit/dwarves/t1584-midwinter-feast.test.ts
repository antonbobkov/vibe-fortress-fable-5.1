/** T-1584, 10 § The midwinter feast: the offer, the answer, how it goes, what puts it off, and what it brings in spring. */
import { describe, expect, it, vi } from 'vitest';
import { roundTrip } from '@app/game-save';
import { dayOfSeasonOf, hourOf } from '@core/calendar';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR, TICKS_PER_YEAR } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import type { DwarvesReader, DwarvesSystem } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import type { MoraleReader } from '@systems/morale';
import type { ThreatsSystem } from '@systems/threats';
import type { WeatherReader } from '@systems/weather';
import { AnnouncementLog, lineText } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const Z = 32;
const WINTER = 84 * TICKS_PER_DAY;
const DWARVES = 4;

interface Stock { ale?: number; meals?: number; seats?: number; quality?: number }

/** A hearth hall of four at the eve of the offer (or of another day), with a stock of ale, lavish meals and places at a table. */
function world(seed: string, { ale = 20, meals = 4, seats = 4, quality = 1 }: Stock = {}, year = 1, day = 3): { w: TestWorld; ids: EntityId[] } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: (year - 1) * TICKS_PER_YEAR + WINTER + day * TICKS_PER_DAY - 2 });
  w.digRoom(14, 14, Z, 30, 14);
  w.build('hearth', w.index(20, 20, Z), 'granite');
  w.zone('hearth_hall', Array.from({ length: 49 }, (_, k) => w.index(17 + (k % 7), 17 + Math.floor(k / 7), Z)));
  for (let k = 0; k < seats; k += 1) {
    w.build('table', w.index(26 + 3 * k, 16, Z), 'granite');
    w.build('chair', w.index(27 + 3 * k, 16, Z), 'granite');
  }
  const ids = Array.from({ length: DWARVES }, (_, k) => w.spawnDwarf({ at: w.index(18 + k, 24, Z), ageYears: 40 }));
  if (ale > 0) w.spawnItem('drink', 'cavewheat', w.index(40, 26, Z), ale);
  if (meals > 0) w.spawnItem('lavish_meal', 'boar_meat', w.index(41, 26, Z), meals, quality);
  return { w, ids };
}

const reader = (w: TestWorld): DwarvesReader => w.readers.of<DwarvesReader>('10');
const sunset = (w: TestWorld): number => w.readers.of<WeatherReader>('06').daylightHours()[1];
const system = (w: TestWorld): DwarvesSystem => w.game.world.scheduler.byId('10') as DwarvesSystem;
const stock = (w: TestWorld, type: string): number => w.readers.of<ItemsReader>('13').count(type);
const thoughts = (w: TestWorld, id: EntityId): string[] => w.readers.of<MoraleReader>('15').thoughts(id).map((t) => t.id);
const answer = (w: TestWorld, say: string): unknown => w.game.world.applyCommand({ type: 'AnswerMidwinter', answer: say } as never);

/** Waits with every need held low, so the stock is what the test put there. */
function wait(w: TestWorld, ids: readonly EntityId[], done: () => boolean, days: number): void {
  w.until(() => {
    for (const id of ids) for (const need of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'joy'] as const) w.setNeed(id, need, 0);
    return done();
  }, days * TICKS_PER_DAY);
}

function say(w: TestWorld, event: GameEvent): string {
  const strings = new Strings(w.game.registry);
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return lineText(log.announce(event, w.readers, w.tick)!.line, strings);
}

/** One already called this winter, on the eve of its day: what `AnswerMidwinter` leaves. */
function called(seed: string, has: Stock = {}, year = 1, great?: number): { w: TestWorld; ids: EntityId[] } {
  const made = world(seed, has, year, 13);
  (made.w.game.world.scheduler.byId('10') as DwarvesSystem).midwinter.restore({ year, state: 'called', ...(great === undefined ? {} : { great }) });
  return made;
}

/** Called, and played to its evening. */
function hold(seed: string, has: Stock): { w: TestWorld; ids: EntityId[]; feast: GameEvent } {
  const { w, ids } = called(seed, has);
  wait(w, ids, () => w.events('MidwinterFeast').length > 0, 2);
  return { w, ids, feast: w.events('MidwinterFeast')[0]! };
}

describe('T-1584 the midwinter feast', () => {
  it('prepared in full it is a great one: offered ten days ahead, used up, thought of and saved', () => {
    const { w, ids } = world('t1584-great', {}, 2);
    expect(answer(w, 'yes')).toEqual({ ok: false, reason: 'no_feast' });
    wait(w, ids, () => w.events('MidwinterOffered').length > 0, 2);
    expect(dayOfSeasonOf(w.tick)).toBe(4);
    expect(say(w, w.events('MidwinterOffered')[0]!)).toBe('! Midwinter is 10 days off. Shall the hall keep a feast? [u] [f] answers. All it takes is here.');
    expect(reader(w).midwinter()).toEqual({ state: 'offered', days: 10, guests: 4, grade: 'great', again: false, more: null,
      parts: [{ part: 'ale', have: 20, need: 20 }, { part: 'meals', have: 4, need: 4 }, { part: 'seats', have: 4, need: 4 }] });
    expect(answer(w, 'maybe')).toEqual({ ok: false, reason: 'bad_setting' });
    expect(answer(w, 'no')).toEqual({ ok: true });
    expect(answer(w, 'yes')).toEqual({ ok: true });
    // A save between the call and the evening keeps it.
    expect(roundTrip(w.game).game.hash()).toBe(w.hash());

    wait(w, ids, () => w.events('MidwinterFeast').length > 0, 12);
    expect(dayOfSeasonOf(w.tick)).toBe(14);
    // 26 § Ambience hears it from who sits there, to the evening's end.
    expect(reader(w).feasting()?.guests.slice().sort((a, b) => a - b)).toEqual(ids);
    expect((reader(w).feasting()?.until ?? 0) - w.tick).toBeLessThanOrEqual(6 * TICKS_PER_HOUR);
    // Told once the hall sits at the tables, two hours after its sunset at the soonest.
    expect(hourOf(w.tick)).toBeGreaterThanOrEqual(sunset(w) + 2);
    expect(hourOf(w.tick)).toBeLessThan(sunset(w) + 6);
    expect(w.events('MidwinterFeast')).toEqual([expect.objectContaining({ grade: 'great', again: false, came: 4, ale: 20, meals: 4, short: '', names: [] })]);
    expect([stock(w, 'drink'), stock(w, 'lavish_meal')]).toEqual([0, 0]);
    expect(ids.map((id) => [reader(w).activityText(id), reader(w).isTipsy(id)])).toEqual(ids.map(() => ['feast', true]));
    w.step(2);
    for (const id of ids) expect(thoughts(w, id)).toContain('midwinter_great');
    expect(reader(w).midwinter()).toBeNull();
    // Its word goes round the next spring, and no other season.
    expect([[0, 3], [1, 3], [0, 2], [0, 4]].map(([season, year]) => reader(w).feastWord(season!, year!))).toEqual([true, false, false, false]);
  });

  it('the hall is called at sunset, hours before it is told how it went', () => {
    const { w, ids } = called('t1804-called');
    wait(w, ids, () => w.events('MidwinterCalled').length > 0, 2);
    expect([dayOfSeasonOf(w.tick), hourOf(w.tick)]).toEqual([14, sunset(w)]);
    expect(say(w, w.events('MidwinterCalled')[0]!)).toBe('! The hall is called to the feast.');
    expect(w.events('MidwinterFeast')).toEqual([]);
    wait(w, ids, () => w.events('MidwinterFeast').length > 0, 1);
    expect(w.events('MidwinterCalled')).toHaveLength(1);
  });

  it('a hall in its first year is offered it in the last week of autumn, and in its second ten days ahead', () => {
    const { w, ids } = world('t1895-first', {}, 1, -7);
    wait(w, ids, () => w.events('MidwinterOffered').length > 0, 1);
    expect([dayOfSeasonOf(w.tick), w.readers.calendar.season]).toEqual([22, 2]);
    expect(w.events('MidwinterOffered')).toEqual([expect.objectContaining({ days: 20 })]);
    expect(answer(w, 'yes')).toEqual({ ok: true });
    wait(w, ids, () => w.events('MidwinterFeast').length > 0, 22);
    expect([dayOfSeasonOf(w.tick), w.readers.calendar.season]).toEqual([14, 3]);
    expect(w.events('MidwinterFeast')).toHaveLength(1);
    const second = world('t1895-second', {}, 2, -7);
    wait(second.w, second.ids, () => second.w.events('MidwinterOffered').length > 0, 12);
    expect([dayOfSeasonOf(second.w.tick), second.w.readers.calendar.season]).toEqual([4, 3]);
  });

  it('a hall of more than thirty is offered it in the last week of autumn, and it is held in winter', () => {
    const { w, ids } = world('t1804-large', { ale: 0, meals: 0 }, 2, -7);
    const hall = [...ids, ...Array.from({ length: 27 }, (_, k) => w.spawnDwarf({ at: w.index(15 + k, 25, Z), ageYears: 40 }))];
    wait(w, hall, () => w.events('MidwinterOffered').length > 0, 1);
    expect(w.events('MidwinterOffered')).toEqual([expect.objectContaining({ days: 20 })]);
    expect(reader(w).midwinter()).toMatchObject({ state: 'offered', days: 20, guests: 31 });
    expect(answer(w, 'yes')).toEqual({ ok: true });
    // Its day of autumn is past the feast's day of winter, and no evening of autumn is the feast's.
    const then = w.tick + 1.5 * TICKS_PER_DAY;
    wait(w, hall, () => w.tick >= then, 2);
    expect(reader(w).midwinter()).toMatchObject({ state: 'called', days: 19 });
  });

  it('once it is called the hall keeps its good meals, unless it has more than it needs or nothing else', () => {
    for (const [seed, state, lavish, plain, eaten] of [['a', 'offered', 4, 4, 'lavish_meal'], ['b', 'called', 4, 4, 'easy_meal'], ['c', 'called', 5, 4, 'lavish_meal'], ['d', 'called', 4, 0, 'lavish_meal']] as const) {
      const { w, ids } = world(`t1804-kept-${seed}`, { meals: lavish }, 1, 5);
      (w.game.world.scheduler.byId('10') as DwarvesSystem).midwinter.restore({ year: 1, state });
      if (plain > 0) w.spawnItem('easy_meal', 'boar_meat', w.index(42, 26, Z), plain);
      const had = { lavish_meal: stock(w, 'lavish_meal'), easy_meal: stock(w, 'easy_meal') };
      w.setNeed(ids[0]!, 'hunger', 80);
      w.until(() => w.events('MealEaten').length > 0, TICKS_PER_DAY / 2);
      expect([seed, had[eaten] - stock(w, eaten)]).toEqual([seed, 1]);
    }
  });

  it('short of seats it is a fair one, short of half the ale a poor one, and it says of what', () => {
    const fair = hold('t1584-fair', { seats: 1 });
    expect(fair.feast).toMatchObject({ grade: 'fair', short: 'seats', came: 4 });
    expect(say(fair.w, fair.feast)).toBe('! The midwinter feast: 20 drinks and 4 good meals. The whole hall came. A good evening. Some ate standing.');
    fair.w.step(2);
    expect(thoughts(fair.w, fair.ids[0]!)).toContain('midwinter_kept');
    expect(reader(fair.w).feastWord(0, 2)).toBe(false);

    const poor = hold('t1584-poor', { ale: 9 });
    expect(poor.feast).toMatchObject({ grade: 'poor', short: 'ale', ale: 9 });
    expect(reader(poor.w).isTipsy(poor.ids[0]!)).toBe(false);
    expect(say(poor.w, { ...poor.feast, names: ['Orm Ashbrow'] })).toBe('! The midwinter feast: 9 drinks and 4 good meals. The whole hall came. The barrels ran dry early. It was a short evening.');
    poor.w.step(2);
    expect(thoughts(poor.w, poor.ids[0]!)).toContain('midwinter_poor');
  });

  it('let go or never answered it passes without a word; an alarm puts a called one off, to its last day at most', () => {
    for (const state of ['declined', 'offered'] as const) {
      const { w, ids } = called(`t1584-${state}`);
      (w.game.world.scheduler.byId('10') as DwarvesSystem).midwinter.restore({ year: 1, state });
      wait(w, ids, () => dayOfSeasonOf(w.tick) === 15, 3);
      expect(reader(w).midwinter()).toBeNull();
      expect([...w.events('MidwinterFeast'), ...w.events('MidwinterPutOff')]).toEqual([]);
      expect(stock(w, 'drink')).toBe(20);
      expect(thoughts(w, ids[0]!).filter((t) => t.startsWith('midwinter'))).toEqual([]);
    }
    const { w, ids } = called('t1584-alarm');
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' } as never)).toEqual({ ok: true });
    wait(w, ids, () => w.events('MidwinterPutOff').length > 0, 2);
    expect(w.events('MidwinterPutOff')).toEqual([expect.objectContaining({ over: false })]);
    const saved = roundTrip(w.game).game;
    wait(w, ids, () => dayOfSeasonOf(w.tick) === 19, 6);
    expect(w.events('MidwinterPutOff').at(-1)).toMatchObject({ over: true });
    expect(w.events('MidwinterFeast')).toEqual([]);
    expect(stock(w, 'drink')).toBe(20);
    // The same hall, its alarm called off the day after, sits down that evening.
    w.replaceGame(saved);
    w.game.world.applyCommand({ type: 'SetAlert', level: 'calm' } as never);
    wait(w, ids, () => dayOfSeasonOf(w.tick) === 16, 3);
    expect(w.events('MidwinterFeast').at(-1)).toMatchObject({ grade: 'great' });
  });

  it('a great one the winter after a great one is only a midwinter kept, and the year after pays again', () => {
    const { w, ids } = called('t1584-again', { ale: 20 }, 2, 1);
    const system = w.game.world.scheduler.byId('10') as DwarvesSystem;
    expect(reader(w).midwinter()).toMatchObject({ grade: 'great', again: true, more: { dishes: { have: 0, need: 4 }, drink: { have: 0, need: 20 }, met: false } });
    wait(w, ids, () => w.events('MidwinterFeast').length > 0, 2);
    expect(w.events('MidwinterFeast')).toEqual([expect.objectContaining({ grade: 'great', again: true })]);
    w.step(2);
    expect(thoughts(w, ids[0]!)).toContain('midwinter_kept');
    expect(thoughts(w, ids[0]!)).not.toContain('midwinter_great');
    expect(reader(w).feastWord(0, 3)).toBe(false);
    expect(system.midwinter.serialize()).toMatchObject({ midwinter: { year: 2, state: 'held', great: 1 } });
  });
});

/** The four in one squad that drills, or that stands at a post. */
function squad(w: TestWorld, ids: readonly EntityId[], mode: 'train' | 'active', station?: number): EntityId {
  const send = (cmd: object): void => { expect(w.game.world.applyCommand(cmd as never)).toEqual({ ok: true }); };
  send({ type: 'CreateSquad', name: 'The Guard', leaderId: ids[0] });
  const id = w.readers.of<CombatReader>('16').squads()[0]!.id;
  send({ type: 'SetSquadMembers', squadId: id, members: ids.slice() });
  if (station !== undefined) send({ type: 'SetSquadStation', squadId: id, tile: station });
  send({ type: 'SetSquadMode', squadId: id, mode });
  w.step(2);
  return id;
}

const atFeast = (w: TestWorld, ids: readonly EntityId[]): EntityId[] => ids.filter((id) => reader(w).activityText(id) === 'feast');

describe('T-1773 the whole hall comes', () => {
  it('a squad that drills comes too, one that has a post but for a watch, which is named and changes nothing at the post', () => {
    for (const mode of ['train', 'active'] as const) {
      const { w, ids } = called(`t1773-${mode}`);
      squad(w, ids, mode, mode === 'active' ? w.index(16, 16, Z) : undefined);
      wait(w, ids, () => w.events('MidwinterFeast').length > 0, 2);
      const feast = w.events('MidwinterFeast')[0]!;
      const here = atFeast(w, ids);
      expect(here).toHaveLength(mode === 'train' ? 4 : 3);
      expect(feast).toMatchObject({ came: here.length, hall: 4 });
      const kept = ids.filter((id) => !here.includes(id));
      expect(feast['watch'] ?? []).toEqual(kept);
      if (mode === 'active') expect(say(w, feast)).toContain(`3 of 4 came. ${w.readers.entities.get(kept[0]!, C.Creature)!.name} kept the watch. They will`);
      // The table is left eight hours after sunset, and the squad is on duty again.
      const end = w.tick + 6 * TICKS_PER_HOUR;
      wait(w, ids, () => w.tick > end + 2, 1);
      expect(atFeast(w, ids)).toEqual([]);
      expect(system(w).midwinter.serialize().midwinter).not.toHaveProperty('evening');
      expect(reader(w).feasting()).toBeNull();
    }
  });

  it('who was asleep or busy comes in a later hour, is counted if he is there when it is told, and a save in the middle plays on', () => {
    const { w, ids } = called('t1773-late');
    const hungry = ids[0]!;
    // In want of food at sunset: he eats first.
    w.until(() => {
      for (const id of ids) for (const need of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'joy'] as const) w.setNeed(id, need, id === hungry && need === 'hunger' && hourOf(w.tick) < sunset(w) + 1 ? 95 : 0);
      return hourOf(w.tick) === sunset(w) && atFeast(w, ids).length > 0;
    }, TICKS_PER_DAY + 10);
    w.step(5);
    expect(atFeast(w, ids)).not.toContain(hungry);
    expect(roundTrip(w.game).game.hash()).toBe(w.hash());
    wait(w, ids, () => w.events('MidwinterFeast').length > 0, 1);
    expect(w.events('MidwinterFeast')[0]).toMatchObject({ came: 4 });
  });

  it('no feast while a raid that was warned of is a day off, and an alarm empties the tables', () => {
    const { w, ids } = called('t1773-warned');
    const threats = w.game.world.scheduler.byId('18') as ThreatsSystem;
    const coming = { kind: 'raid', civ: 'gloam', sizeBand: 'few', edge: 'n', arrivalTick: w.tick + TICKS_PER_DAY + 20 };
    vi.spyOn(threats.reader(), 'coming').mockReturnValue([coming] as never);
    wait(w, ids, () => dayOfSeasonOf(w.tick) === 15, 2);
    expect(w.events('MidwinterPutOff')).toHaveLength(1);
    expect(stock(w, 'drink')).toBe(20);
    vi.restoreAllMocks();

    const other = called('t1773-alarm');
    wait(other.w, other.ids, () => atFeast(other.w, other.ids).length === 4, 2);
    other.w.step(80);
    other.w.game.world.applyCommand({ type: 'SetAlert', level: 'watchful' } as never);
    other.w.step(3);
    expect(atFeast(other.w, other.ids)).toEqual([]);
    expect(other.w.events('MidwinterFeast')).toEqual([expect.objectContaining({ alarm: true, came: 2, hall: 4 })]);
    expect(say(other.w, other.w.events('MidwinterFeast')[0]!)).toContain('2 of 4 came. An alarm broke it up. They will');
  });
});

describe('T-1774 the winter after a great feast', () => {
  it('fine meals for everybody, or a barrel of a drink that was not on the table, make it great again', () => {
    const fine = called('t1774-fine', { quality: 2 }, 2, 1);
    expect(reader(fine.w).midwinter()).toMatchObject({ again: true, more: { dishes: { have: 4, need: 4 }, met: true } });

    const { w, ids } = called('t1774-drink', {}, 2, 1);
    w.spawnItem('drink', 'mead', w.index(40, 28, Z), 19);
    expect(reader(w).midwinter()!.more).toMatchObject({ drink: { have: 19, need: 20 }, met: false });
    w.spawnItem('drink', 'mead', w.index(40, 28, Z), 1);
    expect(reader(w).midwinter()!.more).toMatchObject({ drink: { have: 20, need: 20 }, met: true });
    wait(w, ids, () => w.events('MidwinterFeast').length > 0, 2);
    const feast = w.events('MidwinterFeast')[0]!;
    expect(feast).toMatchObject({ grade: 'great', again: false, more: true });
    expect(say(w, feast)).toContain('The whole hall came. Better than last winter\'s, they say. They will talk of it till spring.');
    w.step(2);
    expect(thoughts(w, ids[0]!)).toContain('midwinter_great');
    expect(reader(w).feastWord(0, 3)).toBe(true);
    // The new drink came to the table first, and is no news next winter.
    const mead = w.game.registry.table('materials').index('mead');
    expect(system(w).midwinter.serialize().midwinter).toMatchObject({ great: 2, drinks: [mead] });
  });
});
