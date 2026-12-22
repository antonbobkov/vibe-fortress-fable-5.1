/**
 * T-1378 (play-test 27, finding 9): marking the whole "seed" category for the depot sold every turnip
 * seed the only farm plot was set to sow in spring, and nothing said so. The trade screen marks a seed
 * of ours that a farm plot is set to sow ("a farm sows it"), and an offer that would leave fewer than
 * its plots' tiles for the next season that sows it says so under the offer (20 § The session).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import type { ReaderSet } from '@core/readers';
import { ItemFlag } from '@core/components';
import type { EntityId } from '@core/types';
import type { ItemCore } from '@systems/items';
import type { TradeReader } from '@systems/trade';
import { TradeSessionScreen } from '@ui/screens/trade_session';
import { TestWorld } from '../../scenarios/test-world';
import { surface } from './ui-fixture';

/** Autumn of year one; a plot of 5 × 2 = 10 tiles set to turnip in spring and summer; ours at the depot, theirs from the caravan. */
function session(ours: (w: TestWorld) => EntityId[], theirs: (w: TestWorld) => EntityId[] = () => [], crop = 'turnip') {
  const w = new TestWorld({ seed: 't1378-seeds', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: (2 * DAYS_PER_SEASON + 11) * TICKS_PER_DAY });
  w.step(1);
  const tiles: number[] = [];
  for (let dy = 0; dy < 2; dy += 1) for (let dx = 0; dx < 5; dx += 1) tiles.push(w.index(30 + dx, 30 + dy, Z));
  const plot = w.zone('farm_plot', tiles);
  for (const season of [0, 1]) expect(w.game.world.applyCommand({ type: 'SetPlotCrop', zoneId: plot, season, speciesId: crop }).ok).toBe(true);
  w.step(1);
  const depot = ours(w);
  const merchant = theirs(w);
  const trade = w.readers.of<TradeReader>('20');
  const mocked: TradeReader = {
    ...trade,
    activeCaravan: () => ({ civ: 'wildwood', state: 'atDepot', daysRemaining: 3 }),
    merchantItems: () => merchant,
    depotItems: () => depot,
    reputation: () => 0,
    marginPercent: () => 10,
    price: () => 100,
    valuation: () => 60,
    depotHauls: () => 0,
  };
  const readers = new Proxy(w.readers, {
    get(target, key) {
      if (key === 'of') return (id: string) => (id === '20' ? mocked : target.of(id));
      return Reflect.get(target, key);
    },
  }) as ReaderSet;
  const screen = new TradeSessionScreen({ readers, registry: w.game.registry, submit: () => {}, commandTick: () => {}, back: () => {} });
  const lines = (): string[] => { const s = surface(120, 30); screen.draw(s); return s.lines().map((l) => l.trimEnd()); };
  return { w, screen, depot, merchant, lines, plot };
}

const at = (w: TestWorld, k: number) => w.index(10 + 2 * k, 10, Z);

describe('T-1378 the trade screen marks the seeds a farm sows', () => {
  it('marks turnip seeds "a farm sows it", and not the seeds of a crop no plot sows', () => {
    const f = session((w) => [w.spawnItem('seed', 'turnip', at(w, 0), 12, 1), w.spawnItem('seed', 'barley', at(w, 1), 8, 1)]);
    const text = f.lines();
    const turnip = text.findIndex((l) => l.includes('12 turnip seeds'));
    const barley = text.findIndex((l) => l.includes('8 barley seeds'));
    expect(turnip).toBeGreaterThan(0);
    expect(barley).toBeGreaterThan(0);
    expect(text[turnip + 1]).toContain('a farm sows it');
    expect(text[barley + 1]).not.toContain('a farm sows it');
  });

  it('an offer of all of them says "Leaves 0 turnip seeds: Farm plot #1 sows 10 in Spring."; one that leaves 10 says nothing', () => {
    const f = session((w) => [w.spawnItem('seed', 'turnip', at(w, 0), 12, 1)]);
    const line = 'Leaves 0 turnip seeds: Farm plot #1 sows 10 in Spring.';
    expect(f.lines().join('\n')).not.toContain('Leaves');
    f.screen.setQuantity('fortress', f.depot[0]!, 12);
    expect(f.screen.seedLine()).toBe(line);
    const text = f.lines();
    const row = text.findIndex((l) => l.includes(line));
    expect(row).toBeGreaterThan(0);
    // Under the offer: the verdict above it, the keys under it.
    expect(text[row - 1]).toMatch(/fair offer|gift|Not enough/);
    expect(text[row + 1]).toContain('[Enter] Offer');
    f.screen.setQuantity('fortress', f.depot[0]!, 2);
    expect(f.screen.seedLine()).toBeNull();
    f.screen.setQuantity('fortress', f.depot[0]!, 3);
    expect(f.screen.seedLine()).toBe('Leaves 9 turnip seeds: Farm plot #1 sows 10 in Spring.');
  });

  it('counts the seeds of theirs the offer takes, and the seeds of ours not at the depot', () => {
    const theirs = (w: TestWorld): EntityId[] => {
      const id = w.spawnItem('seed', 'turnip', at(w, 2), 6, 1);
      (w.game.world.services.items as ItemCore).setFlag(id, ItemFlag.Merchant, true);
      return [id];
    };
    const f = session((w) => [w.spawnItem('seed', 'turnip', at(w, 0), 12, 1)], theirs);
    f.w.spawnItem('seed', 'turnip', at(f.w, 3), 4, 1);
    f.screen.setQuantity('fortress', f.depot[0]!, 12);
    expect(f.screen.seedLine()).toBe('Leaves 4 turnip seeds: Farm plot #1 sows 10 in Spring.');
    f.screen.setQuantity('merchant', f.merchant[0]!, 6);
    expect(f.screen.seedLine()).toBeNull();
  });
});
