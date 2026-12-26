/** The review of daily life (2026-12-26): what lies in a forbidden barrel is no more to be had than the barrel, and the counts say so. */
import { expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { roundTrip } from '@app/game-save';
import { contentRegistry } from '@content/loader';
import type { ItemsReader } from '@systems/items';
import { checkInvariants } from '../../scenarios/invariants';
import { TestWorld } from '../../scenarios/test-world';

it('meals in a barrel the player forbade are not counted as available, and are again when he allows it', () => {
  const w = new TestWorld({ seed: 'forbidden-barrel', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const items = w.readers.of<ItemsReader>('13');
  const meal = contentRegistry().table('items').index('easy_meal');
  const barrel = w.spawnItem('barrel', 'oak', w.index(30, 30, Z));
  const meals = w.spawnItem('easy_meal', 'dimcap', w.index(30, 30, Z), 10);
  expect(w.game.world.services.items!.putIn(meals, barrel)).toBe(true);
  const counts = (r = items): number[] => [r.available(meal), r.countAvailable({ type: meal }), r.countAvailable({ edible: true }), r.countAvailable({ edible: true, minQuality: 0 })];
  const forbid = (on: boolean): void => { expect(w.game.world.applyCommand({ type: 'ForbidItem', itemId: barrel, on }).ok).toBe(true); w.step(1); };
  expect(counts()).toEqual([10, 10, 10, 10]);
  forbid(true);
  expect(counts()).toEqual([0, 0, 0, 0]);
  expect(items.count(meal)).toBe(10);
  // One taken out by hand counts by itself; a save counts alike.
  expect(counts(roundTrip(w.game).game.world.readers.of<ItemsReader>('13'))).toEqual([0, 0, 0, 0]);
  w.game.world.services.items!.dropAt(meals, w.index(31, 30, Z));
  expect(counts()[0]).toBe(10);
  w.game.world.services.items!.putIn(meals, barrel);
  expect(counts()[0]).toBe(0);
  forbid(false);
  expect(counts()).toEqual([10, 10, 10, 10]);
  expect(checkInvariants(w.game).filter((f) => f.inv === 'stock.available-drift')).toEqual([]);
});
