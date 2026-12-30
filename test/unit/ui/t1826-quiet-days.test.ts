/** T-1826: a small true line about somebody in the quiet weeks (24 § Announcements and the log, Quiet weeks). */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { EntityId } from '@core/types';
import type { LogLine } from '@ui/announcements';
import { QUIET_AGAIN_DAYS, QUIET_EVERY_DAYS, QUIET_HOUR } from '@ui/constants';
import { freshPersons, Persons } from '@ui/persons';
import { DayWatch, freshQuiet, QUIET_LINES, quietEvening, quietLinesNow, readQuiet } from '@ui/quiet-days';
import { QUIET_WORDS } from '@ui/quiet-lines';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;
const evening = (day: number): number => day * TICKS_PER_DAY + QUIET_HOUR * TICKS_PER_HOUR;

function hall(seed: string, names: readonly string[]) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ids = names.map((name, k) => {
    const id = w.spawnDwarf({ at: w.index(10 + 2 * k, 10, Z), name });
    w.game.world.entities.get(id, C.Creature)!.name = name;
    return id;
  });
  w.step(1);
  w.game.world.calendar.setTick(evening(30));
  const env = { readers: w.readers, registry: w.game.registry, strings };
  const watch = new DayWatch();
  const now = (): Map<string, string> => new Map(quietLinesNow(env, watch).map((l) => [l.id, l.text]));
  return { w, ids, env, watch, now };
}

const NAMES = ['Oddvar Coppergate', 'Leif Saltbeard', 'Oddvar Runestair', 'Nanna Deepmantle', 'Hakon Frostvein', 'Idunn Veinbrow'];

it('there are lines enough for three years, each with its words, and none shouts', () => {
  const ids = Object.keys(QUIET_LINES);
  expect(ids.length).toBeGreaterThanOrEqual(60);
  const texts = ids.map((id) => QUIET_WORDS[id] ?? '');
  expect(Object.keys(QUIET_WORDS).sort()).toEqual(ids.slice().sort());
  expect(new Set(texts).size).toBe(ids.length);
  for (const text of texts) expect(text.replace(/\{[^}]*\}/g, '')).toMatch(/^[ -~]*[.]$/);
  for (const text of texts) expect(text).not.toContain('!');
});

describe('what a line says is so', () => {
  it('names, grudges, days under the ground, a child', () => {
    const { w, ids: [a = 0, b = 0, , d = 0], now } = hall('t1826-true', NAMES);
    const { entities } = w.game.world;
    expect(now().get('two_of_a_name')).toMatch(/^There are two in the hall called Oddvar, Oddvar /);
    expect(now().has('not_speaking')).toBe(false);
    entities.add(a, C.Relationships, { ...entities.get(a, C.Relationships)!, grudges: [{ id: b, untilTick: w.tick + 9 }] });
    expect(now().get('not_speaking')).toBe('Oddvar Coppergate is not speaking to Leif Saltbeard. Leif Saltbeard has not noticed yet.');
    entities.add(b, C.Relationships, { ...entities.get(b, C.Relationships)!, grudges: [{ id: a, untilTick: w.tick + 9 }] });
    expect(now().has('not_speaking')).toBe(false);
    expect(now().has('neither_speaking')).toBe(true);
    expect(now().has('no_sky')).toBe(false);
    entities.add(d, C.Brain, { ...entities.get(d, C.Brain)!, daysUnderground: 40 });
    expect(now().get('no_sky')).toContain('Nanna Deepmantle has not seen the sky for 40 days.');
    expect(now().has('only_child')).toBe(false);
    entities.add(d, C.Creature, { ...entities.get(d, C.Creature)!, ageTicks: 0 });
    expect(now().get('only_child')).toMatch(/^Nanna Deepmantle is the only child here, and there are 5 of us/);
    for (const text of now().values()) expect(text).not.toMatch(/[{}]|undefined|NaN/);
  });

  it('what somebody did all day was seen, hour by hour', () => {
    const { w, ids: [a = 0], watch, now } = hall('t1826-watch', NAMES);
    const { entities } = w.game.world;
    entities.add(a, C.Brain, { ...entities.get(a, C.Brain)!, behavior: 'idle' });
    const held = (): boolean => now().has('idle') || now().has('idle_restless');
    for (let h = 6; h <= QUIET_HOUR; h += 1) {
      w.game.world.calendar.setTick(30 * TICKS_PER_DAY + h * TICKS_PER_HOUR);
      watch.hour(w.readers);
      if (h < 12) expect(held()).toBe(false);
    }
    expect(held()).toBe(true);
  });

  it('two with a grudge who worked beside each other "today" did so today, not some days ago', () => {
    const { w, ids: [a = 0, b = 0], watch, now } = hall('t1826-beside', NAMES);
    const { entities } = w.game.world;
    entities.add(a, C.Relationships, { ...entities.get(a, C.Relationships)!, grudges: [{ id: b, untilTick: w.tick + 90 * TICKS_PER_DAY }] });
    const pairs = (watch as unknown as { pairs: Map<number, Map<string, number>> }).pairs;
    pairs.set(28, new Map([[`${a}:${b}`, 8]]));
    expect(now().has('beside_grudge')).toBe(false);
    pairs.set(30, new Map([[`${a}:${b}`, 8]]));
    expect(now().get('beside_grudge')).toMatch(/ worked beside .* today/);
  });

  it('a soldier who has slain a foe has, whatever he is called since', () => {
    const { w, ids, now } = hall('t1826-slayer', NAMES);
    w.game.world.calendar.setTick(evening(70));
    const memory = freshPersons();
    new Persons(w.game.registry, () => memory, () => ids).attach(w.readers);
    const [a = 0] = ids;
    w.game.world.entities.add(a, C.Soldier, { squadId: 1 } as never);
    memory.of[a] = { came: ['first', 0], deeds: [] };
    expect(now().get('no_foe_yet')).toContain('Oddvar Coppergate');
    // The journal has his kill under the name he had; the hall knows it as his.
    memory.of[a] = { came: ['first', 0], deeds: [['kill', 12, 'goblin']] };
    expect(now().has('no_foe_yet')).toBe(false);
  });
});

describe('when one is said', () => {
  const line = (tick: number, text: string, more: Partial<LogLine> = {}): LogLine => ({ tick, severity: 'note', text, count: 1, ...more });

  it('only when nobody has been news for days, nothing is going on, and at its hour', () => {
    const { w, env, watch } = hall('t1826-when', NAMES);
    const say = (lines: readonly LogLine[]): string | undefined => quietEvening(env, watch, freshQuiet(), lines)?.id;
    expect(say([])).toBeDefined();
    expect(say([line(w.tick - TICKS_PER_DAY, 'Leif Saltbeard has brought down a deer.')])).toBeUndefined();
    expect(say([line(w.tick - 4 * TICKS_PER_DAY, 'Leif Saltbeard has brought down a deer.')])).toBeDefined();
    expect(say([line(w.tick - TICKS_PER_DAY, 'Stockpile #3 (Food) is full.')])).toBeDefined();
    expect(say([line(w.tick - 2 * TICKS_PER_DAY, 'A cavern is open.', { severity: 'danger' })])).toBeUndefined();
    expect(say([line(w.tick - 10, 'A thief.', { severity: 'alert' })])).toBeUndefined();
    const combat = w.readers.of<{ alert(): string }>('16');
    const alert = combat.alert.bind(combat);
    combat.alert = () => 'watchful';
    expect(say([])).toBeUndefined();
    combat.alert = alert;
    w.game.world.calendar.setTick(w.tick - TICKS_PER_HOUR);
    expect(say([])).toBeUndefined();
  });

  it('every few days at the most, never twice in three years, never of the same one twice running; the save goes on with it', () => {
    const { w, env, watch, ids } = hall('t1826-years', NAMES);
    const { entities } = w.game.world;
    ids.forEach((id, k) => entities.add(id, C.Relationships, { ...entities.get(id, C.Relationships)!, friends: [ids[(k + 1) % ids.length] as EntityId], grudges: [{ id: ids[(k + 2) % ids.length] as EntityId, untilTick: 1e9 }] }));
    let memory = freshQuiet();
    const said: { day: number; id: string; who: readonly EntityId[] }[] = [];
    for (let day = 30; day < 30 + QUIET_AGAIN_DAYS; day += 1) {
      w.game.world.calendar.setTick(evening(day));
      const now = quietEvening(env, watch, memory, []);
      if (now !== null) said.push({ day, ...now });
      memory = readQuiet(JSON.parse(JSON.stringify(memory)));
    }
    expect(said.length).toBeGreaterThan(3);
    expect(new Set(said.map((s) => s.id)).size).toBe(said.length);
    said.slice(1).forEach((s, k) => {
      const before = said[k]!;
      expect(s.day - before.day).toBeGreaterThanOrEqual(QUIET_EVERY_DAYS);
      expect(s.who.some((id) => before.who.includes(id) && s.day - before.day < 20)).toBe(false);
    });
  });
});
