import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { calculatePartyComposition, cavernCap, sizeBandOf } from '@systems/threats';

describe('T-1417 the fungal_depths cap rounds up, and the warning band counts every member', () => {
  it('fungal_depths turns a cavern cap of 3 (the giant cave spider) into 5', () => {
    const spider = contentRegistry().derived<readonly { species: string; cap: number }[]>('cavernSpawns')
      .find((r) => r.species === 'giant_cave_spider');
    expect(spider?.cap).toBe(3);
    expect(cavernCap(3, ['fungal_depths'])).toBe(5);
    expect(cavernCap(3, [])).toBe(3);
  });

  it('a raid of 5 and its captain is six members, a band, not "a few"', () => {
    const members = calculatePartyComposition('raid', 5, 0, 1, false, 1, []);
    expect(members.length).toBe(6);
    expect(sizeBandOf(members.length)).toBe('band');
    expect(sizeBandOf(5)).toBe('few');
  });
});
