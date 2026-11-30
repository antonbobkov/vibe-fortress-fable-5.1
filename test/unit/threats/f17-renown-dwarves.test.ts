import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '@core/constants';
import type { DwarvesReader } from '@systems/dwarves';
import { RENOWN_POP_WEIGHT, RENOWN_SMOOTH_DAYS } from '@systems/threats/constants';
import type { ThreatsReader } from '@systems/threats/reader';
import { TestWorld } from '../../scenarios/test-world';

/** `18` § Renown: the people part is `dwarf population × RENOWN_POP_WEIGHT`, smoothed over a season. */
describe('F-17c renown counts dwarves, not animals', () => {
  it('tame animals add nothing to renown; each dwarf adds RENOWN_POP_WEIGHT', () => {
    const w = new TestWorld({ seed: 'f17-renown', world: 'flat-test', embark: 'none' });
    const threats = w.readers.of<ThreatsReader>('18');
    const dwarves = w.readers.of<DwarvesReader>('10');
    for (let k = 0; k < 3; k += 1) w.spawnDwarf({ at: w.index(10 + k, 10, 32) });
    w.step(TICKS_PER_DAY + 1);
    expect(dwarves.population()).toBe(3);
    // The first day starts the mean at the day's parts.
    expect(threats.renownParts().people).toBeCloseTo(3 * RENOWN_POP_WEIGHT, 6);

    // Five fortress animals: the creature count is 8, the dwarf population still 3.
    for (const [k, species] of ['dog', 'dog', 'cat', 'cow', 'sheep'].entries()) w.spawnTame(species, w.index(10 + k, 14, 32));
    w.step(TICKS_PER_DAY);
    expect(dwarves.population()).toBe(3);
    expect(threats.renownParts().people).toBeCloseTo(3 * RENOWN_POP_WEIGHT, 6);

    // A fourth dwarf does count, a season's mean at a time.
    w.spawnDwarf({ at: w.index(14, 10, 32) });
    w.step(TICKS_PER_DAY);
    const a = 2 / (RENOWN_SMOOTH_DAYS + 1);
    expect(threats.renownParts().people).toBeCloseTo(3 * RENOWN_POP_WEIGHT + a * RENOWN_POP_WEIGHT, 6);
  });
});
