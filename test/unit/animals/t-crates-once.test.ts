import { describe, expect, it, vi } from 'vitest';
import { C } from '@core/components';
import type { PlantsReader } from '@systems/plants';
import { TestWorld } from '../../scenarios/test-world';

/**
 * Play-test 63: a lost caravan leaves its beasts to the hall, a hundred in crates at the depot. Each grazer of them
 * asked every tick which pasture has the most room, and each time every pasture's grass was counted: a sixth of the
 * tick. The answer is the same for all of them, and is worked out once.
 */
const Z = 32;

function grassLooks(cows: number): number {
  const w = new TestWorld({ seed: 'crates-once', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  w.zone('pasture', Array.from({ length: 64 }, (_, k) => w.index(40 + (k % 8), 30 + Math.floor(k / 8), Z)));
  for (let k = 0; k < cows; k += 1) {
    const at = w.index(10 + k, 20, Z);
    const crate = w.spawnItem('cage', 'iron', at);
    const cow = w.spawnTame('cow', at, { sex: 0 });
    ent.add(cow, C.Creature, { ...ent.get(cow, C.Creature)!, cagedIn: crate });
    w.game.world.services.spatial?.remove(cow, at);
    ent.remove(cow, C.Position);
    w.items.setOccupant?.(crate, cow);
  }
  w.step(5);
  const looks = vi.spyOn(w.readers.of<PlantsReader>('07'), 'hasGrass');
  w.step(40);
  return looks.mock.calls.length;
}

describe('beasts in crates that no pasture feeds', () => {
  it('twelve ask no more of the grass than one', () => {
    const one = grassLooks(1);
    expect(one).toBeGreaterThan(0);
    expect(grassLooks(12)).toBeLessThan(one * 2);
  });
});
