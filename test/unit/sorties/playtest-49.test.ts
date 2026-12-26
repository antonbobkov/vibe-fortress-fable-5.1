/** What play-test 49 found of the hall's own raids (T-1717, T-1718, T-1722, T-1723, T-1725, T-1726). */

import { describe, expect, it } from 'vitest';
import { campHall } from './camp-hall';

const LONG = 300_000;

describe('T-1717 a troll the sun caught', () => {
  it('is not at home in its lair, and one that walked home is', () => {
    const h = campHall({ kinds: ['beast_lair'], peril: 2 });
    const key = h.camp('beast_lair');
    const species = h.system().reader().place(key)!.beast!;
    const left = (outcome: string): void => {
      h.w.game.world.emit({ type: 'BeastLeft', partyId: 0, species, outcome, took: [] });
      h.w.step(1);
    };
    left('sated');
    expect(h.reader().seenPlace(key)!.empty).toBeUndefined();
    left('dawn');
    expect(h.reader().seenPlace(key)!.empty).toBeDefined();
  }, LONG);
});
