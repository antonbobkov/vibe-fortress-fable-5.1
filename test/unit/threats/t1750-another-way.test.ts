/** T-1750: a great beast the hall was warned of tries every edge of the map, and one with no way in from any is told of (18 § Great beasts). */
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import { beastHall, beastState, Z } from '../../scenarios/beast-arena';
import type { TestWorld } from '../../scenarios/test-world';

/** Noon of an autumn day. */
const NOON = 2 * 28 * TICKS_PER_DAY + 12 * TICKS_PER_HOUR;

/** A hall warned of a hill giant from the north, and a line of rock along these edges of the map, `off` tiles in. */
function warned(seed: string, sides: string, off = 0): TestWorld {
  const { w } = beastHall({ seed, dwarves: 1, startTick: NOON });
  const map = w.game.world.map;
  (w.game.world.scheduler.byId('10') as unknown as { wagonTile: number }).wagonTile = map.index(map.w >> 1, map.h >> 1, Z);
  const shut = (x: number, y: number): void => w.carve(map.index(x, y, Z), TileKind.Wall);
  for (let x = 0; x < map.w; x += 1) { if (sides.includes('n')) shut(x, off); if (sides.includes('s')) shut(x, map.h - 1 - off); }
  for (let y = 0; y < map.h; y += 1) { if (sides.includes('w')) shut(off, y); if (sides.includes('e')) shut(map.w - 1 - off, y); }
  beastState(w).beasts = { nextTick: Number.MAX_SAFE_INTEGER, coming: { species: 'hill_giant', edge: 'n', arrivalTick: NOON + 20 } };
  w.step(TICKS_PER_HOUR);
  return w;
}

describe('T-1750 a beast that finds its edge shut', () => {
  it('comes by the next edge that has a way in, and the arrival names it', () => {
    const w = warned('t1750-east', 'n', 1);
    expect(w.events('BeastArrived')).toMatchObject([{ species: 'hill_giant', edge: 'e' }]);
    expect(w.events('BeastCalledOff')).toHaveLength(0);
  });

  it('stays with its own edge when the hall is shut to all of them', () => {
    const w = warned('t1750-shut', 'nesw', 1);
    expect(w.events('BeastArrived')).toMatchObject([{ edge: 'n' }]);
  });

  it('with none goes another way, and says so', () => {
    const w = warned('t1750-none', 'nesw');
    expect(w.events('BeastArrived')).toHaveLength(0);
    expect(w.events('BeastCalledOff')).toMatchObject([{ species: 'hill_giant', why: 'no_way' }]);
  });
});
