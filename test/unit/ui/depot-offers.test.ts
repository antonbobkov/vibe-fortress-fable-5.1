/** The Depot panel offers the goods a hall makes to sell, a digit key a kind (`panels.md` § Depot). */
import { beforeAll, describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { loadContent } from '@content/loader';
import type { BuildingsSystem } from '@systems/buildings';
import type { ItemCore, ItemsReader } from '@systems/items';
import type { TradeReader } from '@systems/trade';
import { DEPOT_OFFER_CATEGORIES } from '@ui/constants';
import { depotOffers, dressingsKept } from '@ui/depot-offers';
import { drawDepotPanel } from '@ui/panels/depot';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { press, surface } from './ui-fixture';

describe('the goods to send of the Depot panel', () => {
  let g: Game;
  let depot = 0;
  const make = (type: string, material: string, count: number, times = 1): void => {
    const core = g.host.world.services.items as ItemCore;
    const at = g.host.readers.map.index(40, 30, g.ui.z);
    for (let n = 0; n < times; n += 1) core.create(g.registry.table('items').index(type), g.registry.table('materials').index(material), at, count);
  };
  const lines = (): string[] => {
    const s = surface(44, 40);
    drawDepotPanel(s, { col: 0, row: 0, cols: 44, rows: 40 }, g.fortress.depot, g.fortress.ctx, () => {});
    return s.lines();
  };

  const digit = (goods: string): number => g.fortress.depot.slots(g.fortress.ctx).findIndex((slot) => slot.name.includes(goods));

  beforeAll(async () => {
    g = new Game({ canvas: new MockCanvas(), seed: 'depot-offers', registry: loadContent(), createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1280, height: 800 });
    await g.start({ embark: 'default' });
    const world = g.host.world;
    const placed = world.applyCommand({ type: 'PlaceBuilding', buildingType: 'trade_depot', origin: g.host.readers.map.index(45, 8, 32), orientation: 0, materialChoice: 'granite' });
    if (!placed.ok) throw new Error(placed.reason);
    const buildings = world.scheduler.byId('14') as BuildingsSystem;
    depot = buildings.lastPlacedBuilding;
    buildings.completeNow(depot, g.registry.table('materials').index('granite'), 0);
    make('amulet', 'granite', 1, 6);
    make('amulet', 'shale', 1, 6);
    make('drink', 'dimcap_ale', 20, 30);
    make('pick', 'iron', 1, 3);
    g.host.step(1);
    g.fortress.openBuilding(depot);
  });

  it('lists crafts of any stone as one kind, keeps the drink the hall needs, and offers no tools', () => {
    const offers = depotOffers(g.fortress.ctx);
    expect(offers.find((o) => o.name === 'amulets')?.count).toBe(12);
    const ale = offers.find((o) => o.name.includes('ale'));
    expect(ale?.count).toBeGreaterThan(0);
    expect(ale?.count).toBeLessThan(600);
    expect(offers.some((o) => o.name.includes('pick'))).toBe(false);
  });

  it('a digit sends that kind, its row says so, and a line counts what is on the way', () => {
    const at = digit('amulets');
    expect(lines().some((l) => l.includes(`[${at + 1}] 12 amulets`))).toBe(true);
    g.fortress.key(press(String(at + 1)));
    g.host.step(1);
    expect(g.host.readers.of<TradeReader>('20').depotHauls(depot)).toBe(12);
    expect(depotOffers(g.fortress.ctx).some((o) => o.name === 'amulets')).toBe(false);
    expect(lines().some((l) => l.includes('12 stacks on the way here.'))).toBe(true);
  });

  it('while the panel is open the digits stay with their kinds: the same key again sends nothing, and says so', () => {
    const [at, ale] = [digit('amulets'), digit('ale')];
    expect(at).toBeGreaterThanOrEqual(0);
    expect(lines().some((l) => l.includes(`[${at + 1}] amulets: no more to send`))).toBe(true);
    const hauls = g.host.readers.of<TradeReader>('20').depotHauls(depot);
    g.fortress.key(press(String(at + 1)));
    g.host.step(1);
    expect(g.host.readers.of<TradeReader>('20').depotHauls(depot)).toBe(hauls);
    expect(g.fortress.statusRow2()).toContain('There are no more amulets to send.');
    expect(digit('ale')).toBe(ale);
    // More of it made comes back to its own digit.
    make('amulet', 'granite', 1, 2);
    g.host.step(1);
    expect(digit('amulets')).toBe(at);
    expect(lines().join('\n')).toContain(`[${at + 1}] 2 granite amulets`);
    // Opened again the digits are given out afresh, with no empty one.
    g.fortress.key(press(String(at + 1)));
    g.host.step(1);
    g.fortress.openPanel('stocks');
    g.fortress.openBuilding(depot);
    expect(digit('amulets')).toBe(-1);
  });

  it('offers no cloth while the hall needs it for wounds, one a dwarf and no fewer than its hospitals keep, and says so', () => {
    const cloth = (): number => depotOffers(g.fortress.ctx).find((o) => o.name.includes('cloth'))?.count ?? 0;
    const items = g.host.readers.of<ItemsReader>('13');
    const had = items.countAvailable({ category: 'textile/cloth' }) + items.countAvailable({ category: 'medical/bandage' });
    // The wagon's few are the first wounds': a default hospital keeps ten.
    expect(had).toBeLessThanOrEqual(dressingsKept(g.fortress.ctx));
    expect(dressingsKept(g.fortress.ctx)).toBe(10);
    make('cloth', 'flax_cloth', dressingsKept(g.fortress.ctx) - had);
    g.host.step(1);
    expect(cloth()).toBe(0);
    make('cloth', 'flax_cloth', 6);
    g.host.step(1);
    expect(cloth()).toBeGreaterThan(0);
    expect(items.countAvailable({ category: 'textile/cloth' }) - cloth()).toBeGreaterThanOrEqual(10);
    // Marked and not fetched yet, it is as good as gone: the same key does not send the kept ones after it.
    const at = digit('cloth');
    g.fortress.key(press(String(at + 1)));
    g.host.step(1);
    expect(cloth()).toBe(0);
    const s = surface(44, 40);
    drawDepotPanel(s, { col: 0, row: 0, cols: 44, rows: 40 }, g.fortress.depot, g.fortress.ctx, () => {});
    expect(s.tooltips.map((t) => t.text).join(' ')).toContain('The hall keeps food and drink for 28 days, 10 cloth and bandages for wounds, and what its orders, buildings and wishes wait for.');
  });

  it('keeps what an order waits for', () => {
    const gems = (): number => depotOffers(g.fortress.ctx).find((o) => o.name.includes('cut'))?.count ?? 0;
    make('cut_gem', 'ruby', 1, 3);
    g.host.step(1);
    expect(gems()).toBe(3);
    const recipe = g.registry.table('recipes').index('make_circlet');
    expect(g.host.world.applyCommand({ type: 'AddWorkOrder', workshopId: 0, order: { recipe, remaining: 2, mode: 'once', threshold: 0, priority: 5, materialFilter: null } } as never).ok).toBe(true);
    g.host.step(1);
    expect(gems()).toBe(1);
  });

  it('nothing a hall lives by is among its kinds: tools, seed, fuel, coffins, a medic\'s things', () => {
    const items = g.registry.table<{ id: string; category: string }>('items');
    const kinds = items.ids().map((id) => items.byId(id)!).filter((row) => DEPOT_OFFER_CATEGORIES.some((node) => row.category === node || row.category.startsWith(`${node}/`)));
    for (const node of ['tool', 'seed', 'bar', 'wood', 'medical', 'furniture', 'container', 'weapon', 'armor', 'clothing', 'food/plant', 'textile/thread']) {
      expect(kinds.filter((row) => row.category === node || row.category.startsWith(`${node}/`)).map((row) => row.id)).toEqual([]);
    }
  });
});
