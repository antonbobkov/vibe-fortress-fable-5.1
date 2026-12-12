/**
 * Longer stretches of work between sleeps and meals (the owner's play-test, 2026-12-12): the need
 * rates of 10 § Needs, the bedtime's least rest (`SLEEP_NEED_MIN`), and that a fortress with no
 * drink, food or sleep still dies of thirst, starves or passes out.
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { FLAT_TEST_SURFACE_Z, buildFlatTestMap } from '@app/headless';
import { C, type Needs } from '@core/components';
import { NEED_MAX, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { advanceNeeds, CRITICAL, WANT } from '@systems/dwarves';
import { DEHYDRATE_DAYS, SLEEP_HOURS } from '@systems/dwarves/constants';
import { SLEEP_NEED_MIN } from '@systems/dwarves/needs';
import { TestWorld } from '../../scenarios/test-world';

const zero: Needs = { hunger: 0, thirst: 0, rest: 0, social: 0, comfort: 0, purpose: 0, joy: 0 };
const registry = contentRegistry();
const world = (seed: string): TestWorld => new TestWorld({ seed, registry, map: buildFlatTestMap(registry, 32, 32), embark: 'none' });

/** Hours of `advanceNeeds` at Endurance 50 until `need` reaches `mark`, from 0. */
function hoursTo(need: keyof Needs, mark: number, asleep = false): number {
  let n = { ...zero };
  let hours = 0;
  while (n[need] < mark && hours < 1000) { n = advanceNeeds(n, 50, 100, asleep, false); hours += 1; }
  return hours;
}

describe('T-NEW sleep-food-pacing: longer stretches between sleeps and meals', () => {
  it('a dwarf is awake 30 hours before it wants its bed, 100 before a meal and 63 before a drink', () => {
    expect(hoursTo('rest', WANT.rest)).toBe(30);
    expect(hoursTo('hunger', WANT.hunger)).toBe(100);
    expect(hoursTo('thirst', WANT.thirst)).toBe(63);
    // Its bedtime sends it to bed only after 20 hours awake.
    expect(hoursTo('rest', SLEEP_NEED_MIN + 1)).toBe(21);
  });

  it('a sleep from the want threshold lasts six hours in a bed of 100, inside SLEEP_HOURS', () => {
    let n: Needs = { ...zero, rest: WANT.rest };
    let hours = 0;
    while (n.rest > 0) { n = advanceNeeds(n, 50, 100, true, false); hours += 1; }
    expect(hours).toBe(6);
    expect(hours).toBeLessThanOrEqual(SLEEP_HOURS);
  });

  it('the bedtime passes a dwarf whose rest is below SLEEP_NEED_MIN and sends one above it to bed', () => {
    for (const [rest, sleeps] of [[30, false], [45, true]] as const) {
      const w = world(`bedtime-${rest}`);
      const id = w.spawnDwarf({ at: w.index(10, 10, FLAT_TEST_SURFACE_Z) });
      const schedule = w.game.world.entities.get(id, C.Schedule);
      if (schedule === undefined) throw new Error('no schedule');
      w.game.world.entities.add(id, C.Schedule, { ...schedule, sleepStartHour: 1 });
      w.setNeed(id, 'rest', rest);
      w.step(2 * TICKS_PER_HOUR + 1);
      expect(w.game.world.entities.get(id, C.Brain)?.activity === 'sleep').toBe(sleeps);
    }
  });

  it('with nothing to drink a dwarf still dies of thirst, and with no sleep it still passes out', () => {
    // Thirst reaches NEED_MAX after 125 hours (126 by the float sum); DEHYDRATE_DAYS later the damage starts.
    expect(hoursTo('thirst', NEED_MAX)).toBeGreaterThanOrEqual(125);
    expect(hoursTo('thirst', NEED_MAX)).toBeLessThanOrEqual(126);
    expect(hoursTo('hunger', NEED_MAX)).toBe(200);
    expect(hoursTo('rest', CRITICAL.rest as number)).toBe(45);
    expect(hoursTo('rest', NEED_MAX)).toBe(50);
    const w = world('no-drink');
    const id = w.spawnDwarf({ at: w.index(10, 10, FLAT_TEST_SURFACE_Z) });
    for (const need of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const) w.setNeed(id, need, 0);
    const days = Math.ceil(126 / 24) + DEHYDRATE_DAYS + 1;
    for (let day = 0; day < days; day += 1) { w.setNeed(id, 'hunger', 0); w.step(TICKS_PER_DAY); }
    const starving = w.events('Starving').filter((e) => e['id'] === id && e['need'] === 'thirst');
    expect(starving.length).toBeGreaterThan(0);
    expect(w.events('Starvation').some((e) => e['id'] === id)).toBe(true);
  });
});
