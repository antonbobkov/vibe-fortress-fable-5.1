/**
 * T-1416: a cavern monster respawns at least `SPAWN_MIN_DISTANCE` (25) from every dwarf, Chebyshev
 * with levels counted (18 § Cavern monsters): not at 24, and at 25.
 */
import { describe, expect, it } from 'vitest';
import { Map3D } from '@core/map3d';
import { SPAWN_MIN_DISTANCE } from '@systems/animals/constants';
import { farFromDwarves } from '@systems/threats/caverns';

describe('T-1416 cavern respawn distance', () => {
  it('excludes a tile 24 from a dwarf and allows one 25 away, on any axis', () => {
    const map = new Map3D(64, 64, 32);
    const dwarf = map.index(5, 5, 2);
    expect(SPAWN_MIN_DISTANCE).toBe(25);
    expect(farFromDwarves(map, map.index(5 + 24, 5, 2), [dwarf])).toBe(false);
    expect(farFromDwarves(map, map.index(5 + 25, 5, 2), [dwarf])).toBe(true);
    expect(farFromDwarves(map, map.index(5, 5, 2 + 24), [dwarf])).toBe(false);
    expect(farFromDwarves(map, map.index(5, 5 + 25, 2 + 3), [dwarf])).toBe(true);
  });
});
