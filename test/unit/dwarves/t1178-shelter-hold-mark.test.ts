/**
 * T-1178: a shelter held a civilian's want-level hunger and thirst until they were critical when
 * nothing inside it served them, and since T-1128 slowed the needs that was up to two days. In the
 * T-1155/T-1156 sweep (run 49080672004) Brida Boardelve stood `retreat/Retreating` in `three-years-p4-3`
 * at shift 100 for two days (`dwarf.frozen-2d`) with hunger 80.6 and thirst 68. 10 § Behavior
 * selection step 2: the shelter holds a hunger or thirst only to its hold mark (`HOLD_MARK_SHARE`,
 * 67.5); past it, with nothing inside the shelter to serve it, the dwarf goes for food or drink as for
 * a critical need, indoors first, and comes back.
 *
 * The paired sweep of that rule (run 49163876447) found Brida again, at `p4-3` shift 50: she drank
 * just before a three-day alert and stood two days in the hall with thirst 67.2, short of the mark,
 * hunger 30 and rest 73.5 (rest's mark is 75). So a stretch in shelter has a length, as a soldier's
 * watch does (T-1176): at its end (`WATCH_HOURS`) the dwarf takes a turn inside its shelter (a drink
 * or a meal there, else a sit in the hall), and rest over its want sleeps on the shelter's floor.
 */

import { describe, it, expect } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { WATCH_TICKS } from '@systems/dwarves/brain';
import { TileFlag } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { WANT } from '@systems/dwarves/needs';
import { TestWorld } from '../../scenarios/test-world';
import { watchInvariants, type Finding } from '../../scenarios/invariants';

const Z = FLAT_TEST_SURFACE_Z - 7;

function rect(w: TestWorld, x: number, y: number, width: number, height: number): TileIndex[] {
  const out: TileIndex[] = [];
  for (let dy = 0; dy < height; dy += 1) for (let dx = 0; dx < width; dx += 1) out.push(w.index(x + dx, y + dy, Z));
  return out;
}

interface Fortress {
  readonly w: TestWorld;
  readonly dwarf: EntityId;
  inHall(tile: TileIndex): boolean;
  outdoors(tile: TileIndex): boolean;
}

/**
 * T-905's chamber: a 7x7 hearth hall at x 17..23 with nothing to eat or drink in it, and, at x 38..43,
 * a yard open to the sky (its tiles `outdoor`) with a stockpile of meals and one of barrels of ale.
 * With `indoors`, one barrel of ale and some raw food at x 30, indoors but outside the hall.
 */
function fortress(seed: string, indoors: boolean): Fortress {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none' });
  w.digRoom(14, 14, Z, 34, 14);
  for (const tile of rect(w, 14, 14, 34, 14)) w.discover(tile);
  for (const tile of rect(w, 38, 14, 6, 14)) w.game.world.services.terrain.setFlag(tile, TileFlag.Outdoor, true);
  w.build('hearth', w.index(20, 20, Z), 'granite');
  w.zone('hearth_hall', rect(w, 17, 17, 7, 7));
  const food = w.zone('stockpile', rect(w, 40, 19, 2, 2));
  w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: food, filter: 'food' });
  const drink = w.zone('stockpile', rect(w, 40, 22, 2, 2));
  w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: drink, filter: 'drink' });
  for (const tile of rect(w, 40, 19, 2, 2)) w.spawnItem('easy_meal', 'dimcap', tile, 15);
  for (const tile of rect(w, 40, 22, 2, 2)) {
    const barrel = w.spawnItem('barrel', 'pine', tile);
    w.spawnItem('drink', 'ale', { containerId: barrel }, 20);
  }
  if (indoors) {
    const barrel = w.spawnItem('barrel', 'pine', w.index(30, 18, Z));
    w.spawnItem('drink', 'ale', { containerId: barrel }, 20);
    w.spawnItem('plant_food', 'dimcap', w.index(30, 22, Z), 10);
  }
  const dwarf = w.spawnDwarf({ at: w.index(18, 19, Z) });
  return {
    w, dwarf,
    inHall: (tile) => w.readers.of<BuildingsReader>('14').hearthHallTiles().includes(tile),
    outdoors: (tile) => w.game.world.map.hasFlag(tile, TileFlag.Outdoor),
  };
}

function tileOf(w: TestWorld, id: EntityId): TileIndex {
  const at = w.game.world.entities.get(id, C.Position);
  if (at === undefined) throw new Error('no position');
  return w.index(at.x, at.y, at.z);
}

function needOf(w: TestWorld, id: EntityId, need: 'hunger' | 'thirst' | 'rest'): number {
  return w.game.world.entities.get(id, C.Needs)?.[need] ?? Number.NaN;
}

const behavior = (f: Fortress): string | undefined => f.w.game.world.entities.get(f.dwarf, C.Brain)?.behavior;

/** Steps `ticks`, holding the needs other than `keep` low (and `keep` at `hold` when given); stops early when `each` says so. */
function run(f: Fortress, ticks: number, keep: 'hunger' | 'thirst' | 'none', each?: () => boolean, hold?: number): void {
  for (let t = 0; t < ticks; t += 10) {
    f.w.step(10);
    for (const need of ['hunger', 'thirst', 'rest'] as const) {
      if (need !== keep && needOf(f.w, f.dwarf, need) > 20) f.w.setNeed(f.dwarf, need, 0);
    }
    if (hold !== undefined && keep !== 'none') f.w.setNeed(f.dwarf, keep, hold);
    if (each !== undefined && each()) return;
  }
}

function shelter(f: Fortress): void {
  expect(f.w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' })).toEqual({ ok: true });
  run(f, 400, 'none');
  expect(f.inHall(tileOf(f.w, f.dwarf)), 'the dwarf shelters in the hall').toBe(true);
  expect(behavior(f)).toBe('retreat');
}

/**
 * Sets `need` to `value` and runs until it is served, at most four hours (short of critical, which is
 * 17.5 above the mark); returns whether the dwarf went outdoors meanwhile.
 */
function serve(f: Fortress, need: 'hunger' | 'thirst', value: number): boolean {
  f.w.setNeed(f.dwarf, need, value);
  let out = false;
  run(f, 4 * TICKS_PER_HOUR, need, () => {
    if (f.outdoors(tileOf(f.w, f.dwarf))) out = true;
    return needOf(f.w, f.dwarf, need) < WANT[need];
  });
  expect(needOf(f.w, f.dwarf, need), `its ${need} was served`).toBeLessThan(WANT[need]);
  return out;
}

describe('T-1178 10 a shelter holds hunger and thirst only to their hold mark', () => {
  it('below the mark the dwarf waits in the hall; past it, it drinks indoors outside the hall and comes back', () => {
    const f = fortress('t1178-thirst', true);
    shelter(f);
    // A want-level thirst below the mark (67.5) with nothing in the hall: the shelter holds it.
    run(f, 4 * TICKS_PER_HOUR, 'thirst', undefined, 66);
    expect(f.inHall(tileOf(f.w, f.dwarf)), 'still in the hall below the mark').toBe(true);
    expect(behavior(f)).toBe('retreat');
    expect(f.w.events('DrankAlcohol').some((e) => e['id'] === f.dwarf)).toBe(false);
    // Past the mark: no threshold is crossed, the hour's look sends it, to the barrel indoors first.
    expect(serve(f, 'thirst', 68), 'it never went outdoors').toBe(false);
    run(f, 300, 'none');
    expect(f.inHall(tileOf(f.w, f.dwarf)), 'it is back in the hall').toBe(true);
    expect(behavior(f)).toBe('retreat');
  });

  it('past the mark hunger eats the raw food indoors, not the stockpiled meals outdoors', () => {
    const f = fortress('t1178-hunger', true);
    shelter(f);
    expect(serve(f, 'hunger', 68), 'it never went outdoors').toBe(false);
  });

  it('with nothing indoors, a thirst past the mark goes outdoors for the drink and comes back', () => {
    const f = fortress('t1178-outdoors', false);
    shelter(f);
    expect(serve(f, 'thirst', 68), 'it went outdoors for the drink').toBe(true);
    run(f, 600, 'none');
    expect(f.inHall(tileOf(f.w, f.dwarf)), 'it is back in the hall').toBe(true);
  });

  it('a rested dwarf of Endurance 90 through a three-day hearth alert: served before two days, no frozen dwarf', () => {
    const f = fortress('t1178-three-days', true);
    const e = f.w.game.world.entities;
    e.add(f.dwarf, C.Attributes, { ...e.get(f.dwarf, C.Attributes)!, end: 90 });
    shelter(f);
    // Brida's case: hunger and thirst at their want, rest low, and nothing in the hall to serve them. Thirst
    // (0.8 an hour) passes its mark after a day and a half and turns critical only after two and a third.
    for (const need of ['social', 'comfort', 'joy', 'purpose', 'rest'] as const) f.w.setNeed(f.dwarf, need, 0);
    f.w.setNeed(f.dwarf, 'hunger', 50);
    f.w.setNeed(f.dwarf, 'thirst', 40);
    const findings: Finding[] = [];
    const stop = watchInvariants(f.w.game, (rows) => findings.push(...rows.filter((r) => r.inv === 'dwarf.frozen-2d')));
    const start = f.w.tick;
    const drank = f.w.until(() => f.w.events('DrankAlcohol').some((ev) => ev['id'] === f.dwarf), 2 * TICKS_PER_DAY);
    f.w.step(Math.max(0, start + 3 * TICKS_PER_DAY - f.w.tick));
    stop();
    expect(drank, 'it drank within two days').toBeGreaterThanOrEqual(0);
    expect(findings).toEqual([]);
  });

  /** Brida at `p4-3` shift 50: rested, fed and just watered at the alert's start, Endurance 90. */
  function brida(f: Fortress): void {
    const e = f.w.game.world.entities;
    e.add(f.dwarf, C.Attributes, { ...e.get(f.dwarf, C.Attributes)!, end: 90 });
    shelter(f);
    for (const need of ['social', 'comfort', 'joy', 'purpose'] as const) f.w.setNeed(f.dwarf, need, 0);
    expect(f.w.game.world.entities.get(f.dwarf, C.Brain)?.shelterSince, 'its stretch began when it took shelter').toBeDefined();
    f.w.setNeed(f.dwarf, 'hunger', 5);
    f.w.setNeed(f.dwarf, 'thirst', 27);
    f.w.setNeed(f.dwarf, 'rest', 10);
  }

  /** The ticks left of the dwarf's stretch in shelter, less `margin`. */
  function stretchLeft(f: Fortress, margin: number): number {
    const since = f.w.game.world.entities.get(f.dwarf, C.Brain)?.shelterSince ?? Number.NaN;
    return since + WATCH_TICKS - margin - f.w.tick;
  }

  /** Steps `ticks` one at a time, collecting `behavior/activity` and whether the dwarf left the hall. */
  function watch(f: Fortress, ticks: number): { seen: Set<string>; left: boolean } {
    const seen = new Set<string>();
    let left = false;
    for (let t = 0; t < ticks; t += 1) {
      f.w.step(1);
      if (!f.inHall(tileOf(f.w, f.dwarf))) left = true;
      const b = f.w.game.world.entities.get(f.dwarf, C.Brain);
      if (b !== undefined) seen.add(`${b.behavior}/${b.activity}`);
    }
    return { seen, left };
  }

  it('a dwarf that drank just before a three-day alert takes a turn in the hall at the end of its stretch: no frozen dwarf', () => {
    const f = fortress('t1178-stretch', true);
    brida(f);
    // In two days thirst reaches 65.4 and rest 67.6: no want passes its hold mark, so the mark alone holds her.
    const findings: Finding[] = [];
    const stop = watchInvariants(f.w.game, (rows) => findings.push(...rows.filter((r) => r.inv === 'dwarf.frozen-2d')));
    const start = f.w.tick;
    const before = watch(f, stretchLeft(f, 50));
    expect([...before.seen], 'the stretch holds her').toEqual(['retreat/Retreating']);
    // The barrel outside the hall waits for the mark: the turn is a sit in the hall.
    const turn = watch(f, 4 * TICKS_PER_HOUR);
    expect([...turn.seen], 'a turn at its end').toContain('need/comfort');
    expect(turn.left, 'it stayed in the hall').toBe(false);
    const back = watch(f, 6 * TICKS_PER_HOUR);
    expect([...back.seen], 'back in shelter after its turn').toContain('retreat/Retreating');
    f.w.step(Math.max(0, start + 3 * TICKS_PER_DAY - f.w.tick));
    stop();
    expect(findings).toEqual([]);
  });

  it('with a drink in the hall, the turn at the stretch\'s end is a drink there', () => {
    const f = fortress('t1178-stretch-drink', false);
    const barrel = f.w.spawnItem('barrel', 'pine', f.w.index(22, 22, Z));
    f.w.spawnItem('drink', 'ale', { containerId: barrel }, 20);
    brida(f);
    const drank = (): boolean => f.w.events('DrankAlcohol').some((ev) => ev['id'] === f.dwarf);
    const held = watch(f, stretchLeft(f, 50));
    expect(drank(), 'thirst 27 is below its want: the hall serves it no drink yet').toBe(false);
    expect(held.left).toBe(false);
    const turn = watch(f, 4 * TICKS_PER_HOUR);
    expect(drank(), 'it drank at the end of its stretch').toBe(true);
    expect(turn.left, 'from the barrel in the hall').toBe(false);
  });
});
