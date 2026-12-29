/** T-1839 (play-test 61), 10 § The midwinter feast, What it takes: the meals counted for a supper are those that will be good on the evening. */
import { describe, expect, it } from 'vitest';
import { C, ItemFlag } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { EntityId } from '@core/types';
import type { DwarvesReader, DwarvesSystem } from '@systems/dwarves';
import { FEAST_DAY } from '@systems/dwarves/constants';
import type { ItemsReader } from '@systems/items';
import { midwinterRows } from '@ui/panels/units-midwinter';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const WINTER = 3 * DAYS_PER_SEASON;
const items = (w: TestWorld): ItemsReader => w.readers.of<ItemsReader>('13');
const feast = (w: TestWorld): NonNullable<ReturnType<DwarvesReader['midwinter']>> => w.readers.of<DwarvesReader>('10').midwinter()!;
const meals = (w: TestWorld): { have: number; need: number; spoils?: number } => feast(w).parts.find((p) => p.part === 'meals')!;

/**
 * Four dwarves in a hall under the grass with a midwinter feast called, `days` days before its evening, with so many lavish meals `old` days
 * old and as many fresh ones as the four take. Under the grass, as what lies out in the frost keeps.
 */
function hall(seed: string, days: number, old: number, stale: number): { w: TestWorld; olds: EntityId; fresh: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: (WINTER + FEAST_DAY - 1 - days - old) * TICKS_PER_DAY });
  const z = w.game.world.map.columnSurfaceZ(48, 48) - 1;
  w.digRoom(44, 44, z, 9, 9);
  for (let x = 43; x <= 53; x += 1) for (let y = 43; y <= 53; y += 1) w.discover(w.index(x, y, z));
  w.build('hearth', w.index(48, 48, z), 'granite');
  const olds = w.spawnItem('lavish_meal', 'dimcap', w.index(50, 50, z), stale);
  w.step(old * TICKS_PER_DAY);
  for (let k = 0; k < 4; k += 1) w.spawnDwarf({ at: w.index(45 + k, 46, z), ageYears: 40 });
  const fresh = w.spawnItem('lavish_meal', 'dimcap', w.index(52, 50, z), 4);
  (w.game.world.scheduler.byId('10') as DwarvesSystem).midwinter.restore({ year: 1, state: 'called' });
  return { w, olds, fresh };
}

describe('T-1839 a supper that keeps', () => {
  it('the page counts what will still be good that evening, and names the rest', () => {
    const { w, olds } = hall('t1839-count', 10, 0, 5);
    expect(feast(w).days).toBe(10);
    const rot = items(w).rotOutlook(olds)!;
    expect(rot.toRot).toBeGreaterThan(10 * TICKS_PER_DAY);
    expect(meals(w)).toMatchObject({ have: 9, need: 4 });
    expect(meals(w).spoils).toBeUndefined();
    const late = hall('t1839-late', 10, 14, 10);
    const left = items(late.w).rotOutlook(late.olds);
    expect(left?.toRot).toBeGreaterThan(0);
    expect(left?.toRot).toBeLessThan(9 * TICKS_PER_DAY);
    expect(meals(late.w)).toMatchObject({ have: 4, need: 4, spoils: 10 });
    const strings = new Strings(late.w.game.registry);
    expect(midwinterRows({ readers: late.w.readers, registry: late.w.game.registry, strings }, feast(late.w)).flat().map((r) => r.text))
      .toContain('And 10 more, which will not keep till then.');
  });

  it('what will not keep is eaten first, and those that will are there on the evening', () => {
    const { w, olds, fresh } = hall('t1839-first', 10, 14, 10);
    const before = items(w).get(olds)!.count;
    for (const id of w.readers.of<DwarvesReader>('10').list()) w.setNeed(id, 'hunger', 70);
    w.step(12 * TICKS_PER_HOUR);
    expect(items(w).get(olds)!.count).toBeLessThan(before);
    expect(items(w).get(fresh)!.count).toBe(4);
  });

  it('a meal in a porter\'s hands on its way to the store counts; one that somebody else has reserved does not', () => {
    const { w, fresh } = hall('t1839-porter', 3, 0, 1);
    const { entities } = w.game.world;
    const jobs = w.readers.of<{ typeOf(id: number): string | null }>('11');
    const real = jobs.typeOf;
    const reserve = (type: string): number => {
      Object.assign(jobs, { typeOf: () => type });
      entities.add(fresh, C.Item, { ...entities.get(fresh, C.Item)!, flags: ItemFlag.Reserved, reservedBy: 77 });
      const { have } = meals(w);
      Object.assign(jobs, { typeOf: real });
      return have;
    };
    expect(reserve('haul_to_stockpile')).toBe(5);
    expect(reserve('haul_to_depot')).toBe(1);
  });
});
