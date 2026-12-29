/** T-1839 (play-test 61), 10 § The midwinter feast, What it takes; 28 § The Thane next door: the meals counted for a supper are those that will be good on the evening. */
import { describe, expect, it } from 'vitest';
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { EntityId } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves';
import type { ImmigrationReader } from '@systems/immigration';
import type { ItemsReader } from '@systems/items';
import { guestOf, guestTakes } from '@ui/panels/units-guest';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const DAY = 40;
const items = (w: TestWorld): ItemsReader => w.readers.of<ItemsReader>('13');
const meals = (w: TestWorld): { have: number; need: number; spoils?: number } => guestOf(w.readers)!.parts!.find((p) => p.part === 'meals')!;

/** Four dwarves, whom a Thane comes to in `days` days, with so many lavish meals `old` days old and as many fresh ones as they and five guests take. */
function hall(seed: string, days: number, old: number, stale: number): { w: TestWorld; olds: EntityId; fresh: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: DAY * TICKS_PER_DAY });
  const z = w.game.world.map.columnSurfaceZ(48, 48);
  w.build('hearth', w.index(48, 48, z), 'granite');
  const olds = w.spawnItem('lavish_meal', 'dimcap', w.index(50, 50, z), stale);
  w.step(old * TICKS_PER_DAY);
  for (let k = 0; k < 4; k += 1) w.spawnDwarf({ at: w.index(45 + k, 46, z), ageYears: 40 });
  const fresh = w.spawnItem('lavish_meal', 'dimcap', w.index(56, 50, z), 9);
  const civ = w.game.registry.table<{ id: string }>('civilizations').ids()[0] ?? 'hillfolk';
  const due = (Math.floor(w.tick / TICKS_PER_DAY) + days) * TICKS_PER_DAY;
  (w.game.world.scheduler.byId('21') as unknown as { guests: { restore(state: unknown): void } }).guests.restore({ now: { kind: 'thane', name: 'Orm', sex: 0, civ, hall: 'Stonewell', phase: 'road', ids: [], due } });
  return { w, olds, fresh };
}

describe('T-1839 a supper that keeps', () => {
  it('the page counts what will still be good that evening, and names the rest', () => {
    const { w, olds } = hall('t1839-count', 6, 0, 5);
    const rot = items(w).rotOutlook(olds)!;
    expect(rot.toRot).toBeGreaterThan(6 * TICKS_PER_DAY);
    expect(meals(w)).toMatchObject({ have: 14, need: 9 });
    expect(meals(w).spoils).toBeUndefined();
    const late = hall('t1839-late', 6, 10, 10);
    const left = items(late.w).rotOutlook(late.olds);
    expect(left?.toRot ?? 0).toBeLessThan(5 * TICKS_PER_DAY);
    expect(meals(late.w)).toMatchObject({ have: 9, need: 9, spoils: 10 });
    const strings = new Strings(late.w.game.registry);
    expect(guestTakes({ readers: late.w.readers, registry: late.w.game.registry, strings }, guestOf(late.w.readers)!, {}).map((r) => r.text))
      .toContain('And 10 more, which will not keep till then.');
  });

  it('what will not keep is eaten first, and those that will are there on the evening', () => {
    const { w, olds, fresh } = hall('t1839-first', 6, 10, 10);
    const before = items(w).get(olds)!.count;
    for (const id of w.readers.of<DwarvesReader>('10').list()) w.setNeed(id, 'hunger', 70);
    w.step(12 * TICKS_PER_HOUR);
    expect(items(w).get(olds)!.count).toBeLessThan(before);
    expect(items(w).get(fresh)!.count).toBe(9);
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
    expect(reserve('haul_to_stockpile')).toBe(10);
    expect(reserve('haul_to_depot')).toBe(1);
  });

  it('the evening is the last hour of the first day they can be here', () => {
    const { w } = hall('t1839-when', 3, 0, 1);
    const at = (): number => w.readers.of<ImmigrationReader>('21').supperAt();
    expect(at()).toBe((DAY + 3) * TICKS_PER_DAY + 22 * TICKS_PER_HOUR);
    w.game.world.calendar.setTick((DAY + 3) * TICKS_PER_DAY + 12 * TICKS_PER_HOUR);
    expect(at()).toBe((DAY + 4) * TICKS_PER_DAY + 22 * TICKS_PER_HOUR);
  });
});
