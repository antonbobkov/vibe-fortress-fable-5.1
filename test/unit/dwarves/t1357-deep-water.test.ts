/** T-1357: with no drink in the near search, a thirsty dwarf walks to any water it can reach, however deep. */
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import { C } from '@core/components';
import type { TickContext } from '@core/system';
import { water } from '@systems/dwarves/activities';
import { DRINK_SEARCH_LEVELS } from '@systems/dwarves/constants';
import { TestWorld } from '../../scenarios/test-world';

const Z = 32;
const DEPTH = 12;

/** A stair from the surface down `DEPTH` levels to a room with a pool, and a dwarf at the top. */
function deepPool() {
  const w = new TestWorld({ seed: 't1357-deep', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.carve(w.index(20, 20, Z), TileKind.StairsDown);
  for (let z = Z - 1; z > Z - DEPTH; z -= 1) w.carve(w.index(20, 20, z), TileKind.StairsUpDown);
  const bottom = Z - DEPTH;
  w.carve(w.index(20, 20, bottom), TileKind.StairsUp);
  for (let x = 21; x <= 23; x += 1) w.carve(w.index(x, 20, bottom), TileKind.Floor);
  // A pool one level below the room's floor, drunk from its bank (open air over it).
  w.carve(w.index(24, 20, bottom), TileKind.Open);
  w.carve(w.index(24, 20, bottom - 1), TileKind.Floor);
  w.setFluid(w.index(24, 20, bottom - 1), 7, 'water', false);
  const id = w.spawnDwarf({ at: w.index(12, 12, Z) });
  w.step(1);
  return { w, id, bottom };
}

describe('T-1357 a thirsty dwarf walks to water beyond the near search', () => {
  it('the near search misses water 12 levels down; the wide search finds its bank', () => {
    const { w, bottom } = deepPool();
    const ctx = { world: w.game.world, readers: w.readers, registry: w.game.registry, tick: w.tick } as unknown as TickContext;
    const from = w.index(12, 12, Z);
    expect(DEPTH).toBeGreaterThan(DRINK_SEARCH_LEVELS);
    expect(water(ctx, from, () => true)).toBe(-1);
    const deep = water(ctx, from, () => true, w.map.d);
    expect(deep).toBeGreaterThanOrEqual(0);
    expect(w.map.zOf(deep)).toBe(bottom);
    expect(water(ctx, w.index(22, 20, bottom), () => true)).toBe(deep);
  });

  it('a dwarf at critical thirst 12 levels above reachable water walks down and drinks', () => {
    const { w, id, bottom } = deepPool();
    w.setNeed(id, 'hunger', 0);
    w.setNeed(id, 'thirst', 90);
    for (let k = 0; k < 8 && !w.events('DrankWater').some((e) => e['id'] === id); k += 1) {
      w.step(TICKS_PER_DAY / 8);
    }
    expect(w.events('DrankWater').some((e) => e['id'] === id)).toBe(true);
    expect(w.game.world.entities.get(id, C.Position)?.z).toBe(bottom);
  }, 60_000);
});
