/**
 * T-1364: the three-year script buys the dressings its hospital wants and lacks before anything else,
 * as a player reads the trade screen's "the hospital wants" mark. On `three-years-p4-6` at shift 50 the
 * visit of day 194 spent its goods on logs with three cloth left of the hospital's ten, and from day
 * 212 a wolf pack's bites bled out every dwarf they cut, with nothing to bandage them.
 */
import { describe, expect, it, vi } from 'vitest';
import { C, ItemFlag } from '@core/components';
import type { Command } from '@core/commands';
import { TICKS_PER_DAY } from '@core/constants';
import { trade } from '../scenarios/three_years_economy';
import type { FortressState } from '../scenarios/three_years_fortress';
import type { TestWorld } from '../scenarios/test-world';
import * as measurements from '../scenarios/three_years_measurements';

/** A caravan offering 20 logs (12 for the lot) and 10 cloth (12 for the lot) to a fortress with `cloth` cloth and a hospital or none. */
function visit(cloth: number, hospital: boolean): Command[] {
  const stock = new Map<number, { type: number; count: number; flags: number; containerId: number; carriedBy: number }>([
    [1, { type: 1, count: 1, flags: ItemFlag.AtDepot, containerId: 10, carriedBy: 0 }],
    [2, { type: 2, count: 20, flags: ItemFlag.Merchant, containerId: 10, carriedBy: 0 }],
    [3, { type: 3, count: 1, flags: ItemFlag.Installed, containerId: 0, carriedBy: 0 }],
    [4, { type: 4, count: 10, flags: ItemFlag.Merchant, containerId: 10, carriedBy: 0 }],
  ]);
  const rows: Record<number, { id: string; category: string }> = {
    1: { id: 'figurine', category: 'craft/figurine' }, 2: { id: 'log', category: 'wood/log' },
    3: { id: 'anvil', category: 'tool/anvil' }, 4: { id: 'cloth', category: 'textile/cloth' },
  };
  const offers: Command[] = [];
  const trader = { activeCaravan: () => ({ civ: 'hillfolk', state: 'atDepot' }),
    sessionOpen: () => true, marginPercent: () => 8, depotItems: () => [1], merchantItems: () => [2, 4],
    valuation: (_civ: string, id: number) => id === 1 ? 10 : 0, price: () => 12, dislikes: () => false, refuses: () => false };
  const w = { tick: 243 * TICKS_PER_DAY,
    readers: { of: (id: string) => id === '20' ? trader
      : id === '14' ? { depots: () => [10], get: () => undefined, zonesOfType: (t: string) => hospital && t === 'hospital' ? [99] : [], zoneSetting: () => undefined }
      : id === '13' ? { available: () => 0, count: () => 0, countAvailable: (f: { category: string }) => f.category === 'textile/cloth' ? cloth : 0 }
      : id === '10' ? { adults: () => [] }
      : { byKey: () => undefined, list: () => [], laborPriority: () => 4, laborEnabled: () => true } },
    game: { registry: { table: () => ({ index: (id: string) => id === 'anvil' ? 3 : 0, byIndex: (id: number) => rows[id] ?? { id: 'bar', category: 'bar/metal' } }) },
      world: { entities: { with: (component: unknown) => component === C.Item ? [1, 2, 3, 4] : [], get: (id: number) => stock.get(id) },
        applyCommand: (command: Command) => {
          if (command.type === 'TradeOffer') offers.push(command);
          return { ok: true };
        } } } } as unknown as TestWorld;
  const state = { placedIds: {}, economy: { traded: new Set<string>(), specialists: {} } } as unknown as FortressState;
  const observer = vi.spyOn(measurements, 'threeYearsMeasurements').mockReturnValue({
    purchases: new Set<number>(), caravans: [],
  } as unknown as measurements.ThreeYearsMeasurements);
  try {
    trade(w, state);
  } finally {
    observer.mockRestore();
  }
  return offers;
}

describe('T-1364 the three-year script buys the dressings its hospital lacks first', () => {
  it('seven cloth of the hospital\'s ten bought before the logs, the rest of the budget on logs', () => {
    const offers = visit(3, true);
    expect(offers).toHaveLength(1);
    expect(offers[0]?.['take']).toEqual([{ itemId: 4, count: 7 }, { itemId: 2, count: 1 }]);
  });

  it('with the hospital\'s cloth in stock, or no hospital, the logs come first as before', () => {
    expect(visit(10, true)[0]?.['take']).toEqual([{ itemId: 2, count: 15 }]);
    expect(visit(3, false)[0]?.['take']).toEqual([{ itemId: 2, count: 15 }]);
  });
});
