/** T-1584, 10 § The midwinter feast: the offer, the answer, how it goes, what puts it off, and what it brings in spring. */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { dayOfSeasonOf } from '@core/calendar';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import type { DwarvesReader, DwarvesSystem } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import type { MoraleReader } from '@systems/morale';
import { AnnouncementLog, lineText } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const Z = 32;
const WINTER = 84 * TICKS_PER_DAY;
const DWARVES = 4;

interface Stock { ale?: number; meals?: number; seats?: number }

/** A hearth hall of four at the eve of the offer (or of another day), with a stock of ale, lavish meals and places at a table. */
function world(seed: string, { ale = 20, meals = 4, seats = 4 }: Stock = {}, year = 1, day = 3): { w: TestWorld; ids: EntityId[] } {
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
  if (meals > 0) w.spawnItem('lavish_meal', 'boar_meat', w.index(41, 26, Z), meals);
  return { w, ids };
}

const reader = (w: TestWorld): DwarvesReader => w.readers.of<DwarvesReader>('10');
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
    const { w, ids } = world('t1584-great');
    expect(answer(w, 'yes')).toEqual({ ok: false, reason: 'no_feast' });
    wait(w, ids, () => w.events('MidwinterOffered').length > 0, 2);
    expect(dayOfSeasonOf(w.tick)).toBe(4);
    expect(say(w, w.events('MidwinterOffered')[0]!)).toBe('! Midwinter is 10 days off. Shall the hall keep a feast? All it takes is here.');
    expect(reader(w).midwinter()).toEqual({ state: 'offered', days: 10, guests: 4, grade: 'great', again: false,
      parts: [{ part: 'ale', have: 20, need: 20 }, { part: 'meals', have: 4, need: 4 }, { part: 'seats', have: 4, need: 4 }] });
    expect(answer(w, 'maybe')).toEqual({ ok: false, reason: 'bad_setting' });
    expect(answer(w, 'no')).toEqual({ ok: true });
    expect(answer(w, 'yes')).toEqual({ ok: true });
    // A save between the call and the evening keeps it.
    expect(roundTrip(w.game).game.hash()).toBe(w.hash());

    wait(w, ids, () => w.events('MidwinterFeast').length > 0, 12);
    expect(dayOfSeasonOf(w.tick)).toBe(14);
    expect(w.events('MidwinterFeast')).toEqual([expect.objectContaining({ grade: 'great', again: false, came: 4, ale: 20, meals: 4, short: '', names: [] })]);
    expect([stock(w, 'drink'), stock(w, 'lavish_meal')]).toEqual([0, 0]);
    expect(ids.every((id) => reader(w).activityText(id) === 'feast' && reader(w).isTipsy(id))).toBe(true);
    w.step(2);
    for (const id of ids) expect(thoughts(w, id)).toContain('midwinter_great');
    expect(reader(w).midwinter()).toBeNull();
    // Its word goes round the next spring, and no other season.
    expect([[0, 2], [1, 2], [0, 1], [0, 3]].map(([season, year]) => reader(w).feastWord(season!, year!))).toEqual([true, false, false, false]);
  });

  it('short of seats it is a fair one, short of half the ale a poor one, and it says of what', () => {
    const fair = hold('t1584-fair', { seats: 1 });
    expect(fair.feast).toMatchObject({ grade: 'fair', short: 'seats', came: 4 });
    expect(say(fair.w, fair.feast)).toBe('The midwinter feast: 20 drinks and 4 good meals. A good evening. Some ate standing.');
    fair.w.step(2);
    expect(thoughts(fair.w, fair.ids[0]!)).toContain('midwinter_kept');
    expect(reader(fair.w).feastWord(0, 2)).toBe(false);

    const poor = hold('t1584-poor', { ale: 9 });
    expect(poor.feast).toMatchObject({ grade: 'poor', short: 'ale', ale: 9 });
    expect(reader(poor.w).isTipsy(poor.ids[0]!)).toBe(false);
    expect(say(poor.w, { ...poor.feast, names: ['Orm Ashbrow'] })).toBe('The midwinter feast: 9 drinks and 4 good meals. The barrels ran dry early. It was a short evening. They drank first to Orm Ashbrow.');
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
    const { w, ids } = called('t1584-again', {}, 2, 1);
    const system = w.game.world.scheduler.byId('10') as DwarvesSystem;
    expect(reader(w).midwinter()).toMatchObject({ grade: 'great', again: true });
    wait(w, ids, () => w.events('MidwinterFeast').length > 0, 2);
    expect(w.events('MidwinterFeast')).toEqual([expect.objectContaining({ grade: 'great', again: true })]);
    w.step(2);
    expect(thoughts(w, ids[0]!)).toContain('midwinter_kept');
    expect(thoughts(w, ids[0]!)).not.toContain('midwinter_great');
    expect(reader(w).feastWord(0, 3)).toBe(false);
    expect(system.midwinter.serialize()).toEqual({ midwinter: { year: 2, state: 'held', great: 1 } });
  });
});
