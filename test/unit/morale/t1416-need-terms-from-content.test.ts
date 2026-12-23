/**
 * T-1416: the standing need thoughts' weights are their rows in the thought table, which the game
 * reads (no `NEED_WEIGHT`): threshold, points per −1, cap.
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { needTermOf } from '@systems/morale/standing';
import type { ThoughtDef } from '@systems/morale/thoughts';

describe('T-1416 standing need thoughts read their rows', () => {
  it('every standing need row gives its terms', () => {
    const thoughts = contentRegistry().table<ThoughtDef>('thoughts');
    const term = (id: string): unknown => needTermOf(thoughts.byId(id) as ThoughtDef);
    expect(term('hungry')).toEqual({ need: 'hunger', threshold: 50, divisor: 5, limit: 10 });
    expect(term('tired')).toEqual({ need: 'rest', threshold: 60, divisor: 5, limit: 8 });
    expect(term('lonely')).toEqual({ need: 'social', threshold: 50, divisor: 10, limit: 5 });
    for (const id of ['thirsty', 'uncomfortable', 'restless', 'bored']) expect(term(id)).not.toBeNull();
  });
});
