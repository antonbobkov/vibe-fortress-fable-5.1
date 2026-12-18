/**
 * T-1167: at 80 columns row 1 of the status bar shortens the weather's words before the date
 * (`fortress-screen.md` § Status row 1). The weather word changes every few seconds at 4×, and the
 * date used to flip between "Day 27 of Summer, Year 3" and "27 Sum Y3" with it, moving every
 * field after it. Now the weather goes to its glyph alone first, and the date keeps its words.
 */
import { describe, expect, it } from 'vitest';
import type { ReaderSet } from '@core/readers';
import { statusFields, statusRow1, statusShort } from '@ui/status';
import { strings } from './ui-fixture';

/** A summer fortress of 79 under an overcast sky, ten hostiles spotted and a caravan at the depot. */
function readers(weather = 'overcast'): ReaderSet {
  const hostiles = Array.from({ length: 10 }, (_, k) => 100 + k);
  const systems: Record<string, unknown> = {
    '06': { state: () => weather, isDaylight: () => true, surfaceTempC: () => 18 },
    '10': { population: () => 79, list: () => [] },
    '15': { hallSpiritTier: () => 1 },
    '18': { isHostile: () => true, isSpotted: () => true, isStealthed: () => false, partyOf: () => ({ id: 1 }) },
    '20': { activeCaravan: () => ({ state: 'at_depot' }) },
  };
  return {
    calendar: { seasonName: 'summer', dayOfSeason: 27, year: 3 },
    has: (id: string) => id in systems,
    of: (id: string) => systems[id],
    entities: { with: () => hostiles, alive: () => true, get: () => ({ x: 0, y: 0, z: 0 }) },
  } as unknown as ReaderSet;
}

describe('T-1167 the status row shortens the weather before the date', () => {
  it('at 80 columns, overcast with !10, $ and 4× slow: the date keeps its words, the weather is its glyph alone', () => {
    const r = readers();
    expect(statusShort(r, strings, 27, 4, true, false, 80)).toBe(1);
    const fields = statusFields(r, strings, 27, 4, true, false, 80);
    expect(fields[0]).toBe('Day 27 of Summer, Year 3');
    expect(Array.from(fields[1] ?? '')).toHaveLength(1);
    expect(fields).toContain('♥ Unhappy');
    expect(fields).toContain('!10');
    expect(fields).toContain('$');
    expect(fields[fields.length - 1]).toBe('►►► 4× slow');
    const row = statusRow1(r, strings, 27, 4, 80, true, false);
    expect(row).toContain('Day 27 of Summer, Year 3');
    expect(row).not.toContain('»');
    expect(Array.from(row)).toHaveLength(80);
  });

  it('at 80 columns the date reads the same in every weather', () => {
    for (const weather of ['clear', 'overcast', 'rain', 'fog', 'heatwave', 'cold_snap']) {
      expect(statusFields(readers(weather), strings, 27, 4, true, false, 80)[0], weather).toBe('Day 27 of Summer, Year 3');
    }
  });

  it('on the large-text grid the date still shortens, and the spirit after it', () => {
    const r = readers();
    expect(statusShort(r, strings, 27, 4, true, false, 64)).toBe(2);
    const fields = statusFields(r, strings, 27, 4, true, false, 64);
    expect(fields[0]).toBe('27 Sum Y3');
    expect(fields).toContain('♥ Unhappy');
    expect(statusShort(r, strings, 27, 4, true, false, 56)).toBe(3);
    const tight = statusFields(r, strings, 27, 4, true, false, 56);
    expect(tight[0]).toBe('27 Sum Y3');
    expect(tight).toContain('♥');
    expect(statusRow1(r, strings, 27, 4, 56, true, false)).not.toContain('»');
  });
});
