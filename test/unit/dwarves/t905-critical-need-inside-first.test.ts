/**
 * T-905: under a `hearth` alert a sheltering civilian at critical hunger or thirst serves it from a
 * target that is not outdoors first, and goes outdoors only when nothing indoors serves it (10 §
 * Behavior selection, step 2). The search's ranks (a barrel on a stockpile before one standing
 * elsewhere, a barrel before a well, a meal before raw food) hold indoors and then outdoors, so a
 * barrel on a stockpile outdoors no longer draws a sheltering dwarf out past the drink indoors. In
 * `three-years-p4-1` the barrels behind the second line were drunk out and the fortress drank at its
 * well, 27 tiles from the hall; when the line opened, the thirsty went out to the barrels by the still.
 */

import { describe, it, expect } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TileFlag } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { CRITICAL, WANT } from '@systems/dwarves/needs';
import { TestWorld } from '../../scenarios/test-world';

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
 * T-200's chamber: a 7x7 hearth hall at x 17..23 and, at x 38..43, a yard open to the sky (its
 * tiles `outdoor`) with a food stockpile of meals and a drink stockpile of barrels of ale. Indoors,
 * off any stockpile and so lower in the search's ranks than the yard's stockpiles, one barrel of ale
 * and some raw food: in the hall, or (`farIndoors`) at x 30, indoors but outside the hall.
 */
function fortress(seed: string, indoors: 'hall' | 'farIndoors' | 'none'): Fortress {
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
  if (indoors !== 'none') {
    const x = indoors === 'hall' ? 22 : 30;
    const barrel = w.spawnItem('barrel', 'pine', w.index(x, 18, Z));
    w.spawnItem('drink', 'ale', { containerId: barrel }, 20);
    w.spawnItem('plant_food', 'dimcap', w.index(x, 22, Z), 10);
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

/** Steps `ticks`, holding the needs other than `keep` low; stops early when `each` says so. */
function run(f: Fortress, ticks: number, keep: 'hunger' | 'thirst' | 'none', each?: () => boolean): void {
  for (let t = 0; t < ticks; t += 10) {
    f.w.step(10);
    for (const need of ['hunger', 'thirst', 'rest'] as const) {
      if (need !== keep && needOf(f.w, f.dwarf, need) > 20) f.w.setNeed(f.dwarf, need, 0);
    }
    if (each !== undefined && each()) return;
  }
}

function shelter(f: Fortress): void {
  expect(f.w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' })).toEqual({ ok: true });
  run(f, 400, 'none');
  expect(f.inHall(tileOf(f.w, f.dwarf)), 'the dwarf shelters in the hall').toBe(true);
  expect(f.w.game.world.entities.get(f.dwarf, C.Brain)?.behavior).toBe('retreat');
}

/** Raises `need` past its critical mark and runs until it is served; returns whether the dwarf went outdoors meanwhile. */
function serve(f: Fortress, need: 'hunger' | 'thirst'): boolean {
  f.w.setNeed(f.dwarf, need, (CRITICAL[need] as number) + 5);
  let out = false;
  run(f, 1500, need, () => {
    if (f.outdoors(tileOf(f.w, f.dwarf))) out = true;
    return needOf(f.w, f.dwarf, need) < WANT[need];
  });
  expect(needOf(f.w, f.dwarf, need), `its ${need} was served`).toBeLessThan(WANT[need]);
  return out;
}

describe('T-905 10 a sheltering dwarf serves a critical need indoors first', () => {
  it('critical thirst drinks the barrel in the hall, not the stockpiled barrels outdoors', () => {
    const f = fortress('t905-thirst-hall', 'hall');
    shelter(f);
    expect(serve(f, 'thirst'), 'it never went outdoors').toBe(false);
    run(f, 300, 'none');
    expect(f.inHall(tileOf(f.w, f.dwarf)), 'it is back in the hall').toBe(true);
    expect(f.w.game.world.entities.get(f.dwarf, C.Brain)?.behavior).toBe('retreat');
  });

  it('critical thirst walks to a barrel indoors outside the hall before one outdoors', () => {
    const f = fortress('t905-thirst-far', 'farIndoors');
    shelter(f);
    expect(serve(f, 'thirst'), 'it never went outdoors').toBe(false);
  });

  it('critical hunger eats the raw food indoors, not the stockpiled meals outdoors', () => {
    const f = fortress('t905-hunger', 'hall');
    shelter(f);
    expect(serve(f, 'hunger'), 'it never went outdoors').toBe(false);
  });

  it('with nothing indoors, critical thirst still goes outdoors for the drink', () => {
    const f = fortress('t905-nothing-indoors', 'none');
    shelter(f);
    expect(serve(f, 'thirst'), 'it went outdoors for the drink').toBe(true);
    run(f, 600, 'none');
    expect(f.inHall(tileOf(f.w, f.dwarf)), 'it is back in the hall').toBe(true);
  });
});
