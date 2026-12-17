/**
 * T-NEW (owner-barrels-default): the owner, "By default food/drink stockpiles should want barrels equal
 * to number of tiles" (13 § Stockpiles). A stockpile whose filter selects only food and drink wants a
 * barrel a tile; wants that still follow that default follow it when the filter or the zone's tiles
 * change, and a count the player set stays.
 */

import { describe, expect, it } from 'vitest';
import type { ItemsReader } from '@systems/items';
import { TestWorld } from '../../scenarios/test-world';
import { rect } from '../../scenarios/m1-helpers';

const Z = 32;

function world(): TestWorld {
  const w = new TestWorld({ seed: 'owner-barrels', world: 'flat-test' });
  w.step(1);
  return w;
}

const items = (w: TestWorld): ItemsReader => w.readers.of<ItemsReader>('13');
const apply = (w: TestWorld, cmd: Record<string, unknown>): unknown => w.game.world.applyCommand(cmd as never);
const barrels = (w: TestWorld, sp: number): number | undefined => items(w).stockpile(sp)?.containersWanted.barrel;

describe('T-NEW food and drink stockpiles want a barrel a tile by default', () => {
  it('the Food and Drink presets, and a filter of food and drink nodes, want a barrel a tile; other presets none', () => {
    const w = world();
    const sp = w.zone('stockpile', rect(w, 10, 30, Z, 4, 3));
    expect(barrels(w, sp)).toBe(0);
    expect(apply(w, { type: 'SetStockpileFilter', zoneId: sp, filter: 'food' })).toEqual({ ok: true });
    expect(barrels(w, sp)).toBe(12);
    expect(apply(w, { type: 'SetStockpileFilter', zoneId: sp, filter: 'drink' })).toEqual({ ok: true });
    expect(barrels(w, sp)).toBe(12);
    expect(apply(w, { type: 'SetStockpileFilter', zoneId: sp, filter: { categories: ['drink', 'food/meal'] } })).toEqual({ ok: true });
    expect(barrels(w, sp)).toBe(12);
    for (const other of ['everything', 'farm', 'seeds', 'stone']) {
      expect(apply(w, { type: 'SetStockpileFilter', zoneId: sp, filter: other })).toEqual({ ok: true });
      expect(barrels(w, sp), other).toBe(0);
    }
    expect(items(w).stockpile(sp)?.containersWanted).toEqual({ barrel: 0, bag: 0, bin: 0 });
  });

  it('wants that follow the default follow the zone when it is resized', () => {
    const w = world();
    const sp = w.zone('stockpile', rect(w, 10, 30, Z, 4, 3));
    apply(w, { type: 'SetStockpileFilter', zoneId: sp, filter: 'food' });
    expect(apply(w, { type: 'ResizeZone', zoneId: sp, tiles: rect(w, 10, 30, Z, 5, 4) })).toEqual({ ok: true });
    w.step(1);
    expect(barrels(w, sp)).toBe(20);
    expect(apply(w, { type: 'ResizeZone', zoneId: sp, tiles: rect(w, 10, 30, Z, 2, 2) })).toEqual({ ok: true });
    w.step(1);
    expect(barrels(w, sp)).toBe(4);
  });

  it('a count the player set stays through a resize and a change of filter', () => {
    const w = world();
    const sp = w.zone('stockpile', rect(w, 10, 30, Z, 4, 3));
    apply(w, { type: 'SetStockpileFilter', zoneId: sp, filter: 'drink' });
    expect(apply(w, { type: 'SetStockpileContainers', zoneId: sp, wants: { barrel: 5 } })).toEqual({ ok: true });
    apply(w, { type: 'ResizeZone', zoneId: sp, tiles: rect(w, 10, 30, Z, 5, 4) });
    w.step(1);
    expect(barrels(w, sp)).toBe(5);
    apply(w, { type: 'SetStockpileFilter', zoneId: sp, filter: 'food' });
    expect(barrels(w, sp)).toBe(5);
    apply(w, { type: 'SetStockpileFilter', zoneId: sp, filter: 'stone' });
    expect(barrels(w, sp)).toBe(5);
  });

  it('in a fortress with no barrel a Food stockpile still takes loose food, which waits only for a barrel on its way', () => {
    const w = new TestWorld({ seed: 'owner-barrels-none', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    w.spawnDwarf({ at: w.index(20, 20, Z) });
    const sp = w.zone('stockpile', rect(w, 10, 10, Z, 3, 3));
    apply(w, { type: 'SetStockpileFilter', zoneId: sp, filter: 'food' });
    expect(barrels(w, sp)).toBe(9);
    const turnip = w.spawnItem('plant_food', 'turnip', w.index(25, 25, Z), 3);
    w.step(3);
    // Not waiting for a barrel there is none to bring: hauled to lie loose on the stockpile.
    expect(items(w).haulState(turnip)).not.toBe('container');
    w.step(600);
    expect(items(w).stockpileAt(items(w).tileOf(turnip))).toBe(sp);
    // Drink, which never lies loose, still waits for its barrel.
    const ale = w.spawnItem('drink', 'ale', w.index(26, 25, Z), 1);
    const cellar = w.zone('stockpile', rect(w, 10, 15, Z, 2, 2));
    apply(w, { type: 'SetStockpileFilter', zoneId: cellar, filter: 'drink' });
    w.step(300);
    expect(items(w).stockpileAt(items(w).tileOf(ale))).toBe(0);
    expect(items(w).haulState(ale)).toBe('container');
  });
});
