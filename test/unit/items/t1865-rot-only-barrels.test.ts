/**
 * T-1865 (13 § Stockpiles, § Rot): a container in which nothing is left but rot is taken nowhere for it. No Refuse stockpile
 * takes it, one that stands on it is put aside, any other stockpile keeps it, and the rot in it goes as fast as on the
 * ground. (Seen in play-test 63's hall: all nine tiles of the Refuse stockpile held by barrels with a mushroom each.)
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { ItemsReader } from '@systems/items';
import { TestWorld } from '../../scenarios/test-world';
import { rect } from '../../scenarios/m1-helpers';

const Z = 32;
const apply = (w: TestWorld, cmd: Record<string, unknown>): void => { expect((w.game.world.applyCommand(cmd as never) as { ok: boolean }).ok).toBe(true); };
const world = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'default', surfaceWildlife: 'none' });

function pile(w: TestWorld, x: number, filter: string, barrels?: number): number {
  const sp = w.zone('stockpile', rect(w, x, 20, Z, 1, 1));
  apply(w, { type: 'SetStockpileFilter', zoneId: sp, filter });
  if (barrels !== undefined) apply(w, { type: 'SetStockpileContainers', zoneId: sp, wants: { barrel: barrels, bag: 0, bin: 0 } });
  return sp;
}

/** A barrel with one turnip in it, a day short of rotting or rotten already. */
function barrelOf(w: TestWorld, x: number, rotten: boolean): { barrel: number; turnip: number } {
  const tile = w.index(x, 20, Z);
  const barrel = w.spawnItem('barrel', 'oak', tile);
  const turnip = w.spawnItem(rotten ? 'rotten' : 'plant_food', 'turnip', tile, 1);
  if (rotten) w.game.world.entities.add(turnip, C.Item, { ...w.game.world.entities.get(turnip, C.Item)!, rotStage: 2 });
  expect(w.game.world.services.items?.putIn(turnip, barrel)).toBe(true);
  return { barrel, turnip };
}

describe('T-1865 a barrel with nothing but rot in it', () => {
  it('is taken by no Refuse stockpile, and is put aside from one it stands on, which then has room', () => {
    const w = world('t1865-refuse');
    const items = w.readers.of<ItemsReader>('13');
    const refuse = pile(w, 40, 'refuse');
    const { barrel } = barrelOf(w, 40, true);
    const loose = barrelOf(w, 46, true);
    const rot = w.spawnItem('rotten', 'turnip', w.index(50, 20, Z), 1);
    expect([barrel, loose.barrel].map((id) => items.stockpileAccepts(refuse, id))).toEqual([false, false]);
    w.until(() => items.stockpileAt(items.tileOf(rot)) === refuse, 3 * TICKS_PER_DAY);
    expect(items.stockpileAt(items.tileOf(barrel))).toBe(0);
    expect(items.at(w.index(40, 20, Z))).not.toContain(loose.barrel);
  });

  it.each([1, 0])('stays in a larder, which fills it again, though it asks for %i barrels, and so does an emptied one', (barrels) => {
    const w = world('t1865-larder');
    const items = w.readers.of<ItemsReader>('13');
    const larder = pile(w, 40, 'food', barrels);
    pile(w, 46, 'refuse');
    const { barrel, turnip } = barrelOf(w, 40, true);
    w.step(2 * TICKS_PER_DAY);
    expect(items.stockpileAt(items.tileOf(barrel))).toBe(larder);
    if (items.get(turnip) !== undefined) w.game.world.services.items!.destroy(turnip, 'rotted');
    w.step(2 * TICKS_PER_DAY);
    expect(items.stockpileAt(items.tileOf(barrel))).toBe(larder);
  });

  it('leaves a Refuse stockpile within a day or so once the bones it held are gone', () => {
    const w = new TestWorld({ seed: 't1865-emptied', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    w.spawnDwarf({ at: w.index(44, 24, Z), ageYears: 30 });
    const items = w.readers.of<ItemsReader>('13');
    const refuse = pile(w, 40, 'refuse');
    const barrel = w.spawnItem('barrel', 'oak', w.index(40, 20, Z));
    const bones = w.spawnItem('skeleton', 'skull_bone', w.index(40, 20, Z), 1);
    expect(w.game.world.services.items?.putIn(bones, barrel)).toBe(true);
    w.step(5);
    expect(items.stockpileAt(items.tileOf(barrel))).toBe(refuse);
    w.game.world.services.items!.destroy(bones, 'rotted');
    w.until(() => items.stockpileAt(items.tileOf(barrel)) !== refuse, 2 * TICKS_PER_DAY);
  });

  it('keeps goods four times as long as the ground does, and rot no longer', () => {
    const w = new TestWorld({ seed: 't1865-speed', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const items = w.readers.of<ItemsReader>('13');
    pile(w, 40, 'food', 1);
    const { turnip, barrel } = barrelOf(w, 40, false);
    const ground = w.spawnItem('plant_food', 'turnip', w.index(80, 60, Z), 1);
    w.step(1);
    const [kept, open] = [items.rotOutlook(turnip)!, items.rotOutlook(ground)!];
    expect(kept.toRot! / open.toRot!).toBeCloseTo(4, 0);
    w.until(() => items.get(turnip)?.rotStage === 2, 4 * kept.toRot!);
    // The last stage is half as long as the two before it: from here on the barrel is no better than the ground.
    const left = items.rotOutlook(turnip)!.toGone!;
    w.game.world.services.items!.dropAt(turnip, w.index(81, 60, Z));
    expect(items.rotOutlook(turnip)!.toGone!).toBe(left);
    expect(items.inContainer(barrel)).toEqual([]);
  });
});
