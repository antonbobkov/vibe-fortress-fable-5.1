/** 17 § Player-facing behavior, a bed too far off: said as a dwarf bleeds farther from a hospital than his blood lasts, once a season. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { ticksToBleedOut } from '@systems/health/wounds';
import { farBedNews } from '@ui/far-bed';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

interface Ward { readonly beds?: readonly number[]; readonly bare?: readonly number[] }

/** A meadow with a hospital at each x of y 10, with a bed in it or with none, and a dwarf at (5, 10). */
function meadow(seed: string, { beds = [], bare = [] }: Ward) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (const x of beds) w.build('bed', w.index(x, 10, Z), 'oak');
  for (const x of [...beds, ...bare]) w.zone('hospital', [w.index(x, 10, Z), w.index(x, 11, Z)]);
  const dwarf = w.spawnDwarf({ at: w.index(5, 10, Z), name: 'Leif Shaleroot', ageYears: 40 });
  const told: string[] = [];
  const said: string[] = [];
  w.game.world.onEvents((batch) => { const news = farBedNews(batch, w.readers, strings, told); if (news !== null) said.push(news.text); });
  /** One serious cut runs for eight hundred ticks, two for half of that. */
  const cut = (id: EntityId = dwarf, amount = 12, times = 2): void => {
    for (let k = 0; k < times; k += 1) w.game.world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'torso', damageType: 'edge', amount } as never);
    w.step(2);
  };
  return { w, dwarf, told, said, cut };
}

describe('a hospital bed too far off', () => {
  it('is said with the wound, with what would help, and not again that season', () => {
    const f = meadow('far-bed', { beds: [90] });
    f.cut(f.dwarf, 12, 1);
    expect(f.said, 'there is time for that').toEqual([]);
    f.cut(f.dwarf, 12, 1);
    expect(ticksToBleedOut(f.w.readers, f.dwarf)).toBeLessThan(500);
    expect(f.said).toHaveLength(1);
    expect(f.said[0]).toMatch(/^The nearest hospital bed is 8\d steps from Leif Shaleroot, and the blood will not last so far\. A hospital over there would be nearer: \[z\]\.$/);
    const other = f.w.spawnDwarf({ at: f.w.index(6, 12, Z), ageYears: 40 });
    f.cut(other);
    expect(f.said).toHaveLength(1);
    // The next season has its own.
    f.told[0] = `far_bed:${Math.floor(f.w.tick / (DAYS_PER_SEASON * TICKS_PER_DAY)) - 1}`;
    f.cut(other);
    expect(f.said).toHaveLength(2);
    expect(f.told).toHaveLength(1);
  });

  it('is not said of a bed that is near, of a wound that closes by itself, nor where there is no hospital', () => {
    const near = meadow('far-bed-near', { beds: [25] });
    near.cut();
    expect(near.w.readers.entities.has(near.dwarf, C.Patient)).toBe(true);
    const light = meadow('far-bed-light', { beds: [90] });
    light.cut(light.dwarf, 3);
    expect(ticksToBleedOut(light.w.readers, light.dwarf)).toBe(Infinity);
    const none = meadow('far-bed-none', {});
    none.cut();
    expect([...near.said, ...light.said, ...none.said]).toEqual([]);
  });

  it('a hospital with no bed: as far off as one with a bed, and nearer than the bed it is what wants mending', () => {
    const far = meadow('far-bed-bare', { bare: [90] });
    far.cut();
    expect(far.said[0]).toMatch(/^The nearest hospital is 8\d steps from Leif Shaleroot, and the blood will not last so far\./);
    const near = meadow('far-bed-bare-near', { beds: [90], bare: [20] });
    near.cut();
    expect(near.said[0]).toMatch(/^The nearest hospital bed is 8\d steps from Leif Shaleroot, and the blood will not last so far\. Hospital #\d is nearer, and has no bed: \[b\]\.$/);
  });
});
