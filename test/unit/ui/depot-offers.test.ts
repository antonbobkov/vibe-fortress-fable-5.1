/** The Depot panel offers the goods a hall makes to sell, a digit key a kind (`panels.md` § Depot). */
import { beforeAll, describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { loadContent } from '@content/loader';
import type { BuildingsSystem } from '@systems/buildings';
import type { ItemCore } from '@systems/items';
import type { TradeReader } from '@systems/trade';
import { depotOffers } from '@ui/depot-offers';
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

  it('a digit sends that kind, its row goes, and a line counts what is on the way', () => {
    const at = depotOffers(g.fortress.ctx).findIndex((o) => o.name === 'amulets');
    expect(lines().some((l) => l.includes(`[${at + 1}] 12 amulets`))).toBe(true);
    g.fortress.key(press(String(at + 1)));
    g.host.step(1);
    expect(g.host.readers.of<TradeReader>('20').depotHauls(depot)).toBe(12);
    expect(depotOffers(g.fortress.ctx).some((o) => o.name === 'amulets')).toBe(false);
    expect(lines().some((l) => l.includes('12 stacks on the way here.'))).toBe(true);
  });
});
