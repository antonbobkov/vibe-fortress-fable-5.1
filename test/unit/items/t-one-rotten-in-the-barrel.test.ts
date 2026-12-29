/**
 * 13 § Stockpiles: one turnip gone bad in a barrel is no reason to carry the barrel out of the larder, nor to carry the good
 * food beside it to another stockpile's barrel, where another bad turnip sends it back. (Seen in the play-tests' halls: the
 * same stack of dimcap thirty times in two weeks.)
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import type { ItemsReader } from '@systems/items';
import { TestWorld } from '../../scenarios/test-world';
import { rect } from '../../scenarios/m1-helpers';

const Z = 32;
const apply = (w: TestWorld, cmd: Record<string, unknown>): void => { expect((w.game.world.applyCommand(cmd as never) as { ok: boolean }).ok).toBe(true); };

/** A one-tile Food stockpile with a barrel that holds a good stack and a rotten one. */
function larder(w: TestWorld, x: number, good: string): { sp: number; barrel: number; food: number; bad: number } {
  const tile = w.index(x, 20, Z);
  const sp = w.zone('stockpile', rect(w, x, 20, Z, 1, 1));
  apply(w, { type: 'SetStockpileFilter', zoneId: sp, filter: 'food' });
  const barrel = w.spawnItem('barrel', 'oak', tile);
  const food = w.spawnItem('plant_food', good, tile, 3);
  const bad = w.spawnItem('rotten', 'turnip', tile, 1);
  const api = w.game.world.services.items;
  expect(api?.putIn(food, barrel)).toBe(true);
  expect(api?.putIn(bad, barrel)).toBe(true);
  const it = w.game.world.entities.get(bad, C.Item)!;
  w.game.world.entities.add(bad, C.Item, { ...it, rotStage: 2 });
  return { sp, barrel, food, bad };
}

describe('one rotten good in a barrel', () => {
  it('moves neither the good ones beside it nor the barrel', () => {
    const w = new TestWorld({ seed: 'one-rotten', world: 'flat-test', embark: 'default', surfaceWildlife: 'none' });
    const items = w.readers.of<ItemsReader>('13');
    const [a, b] = [larder(w, 40, 'turnip'), larder(w, 46, 'cavewheat')];
    const hauls: number[] = [];
    w.game.world.onEvents((events) => { for (const e of events) if (e.type === 'JobCreated' && e['jobType'] === 'haul_to_stockpile') hauls.push(Number(e['target'])); });
    w.step(1200);
    expect(hauls.filter((id) => [a.barrel, a.food, b.barrel, b.food].includes(id))).toEqual([]);
    expect([items.containerOf(a.food), items.containerOf(b.food)]).toEqual([a.barrel, b.barrel]);
    expect([items.stockpileAt(items.tileOf(a.barrel)), items.stockpileAt(items.tileOf(b.barrel))]).toEqual([a.sp, b.sp]);
  });
});
