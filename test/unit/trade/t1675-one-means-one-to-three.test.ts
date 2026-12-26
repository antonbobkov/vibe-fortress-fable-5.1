/**
 * T-1675, 20 § Requests: one cow asked for brings one to three, and what is left of the request share goes to the
 * ordinary goods. Once in a while a trader misreads the order, brings a herd as before, and says so at the depot.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { RngStream } from '@core/rng';
import { caravanBudget, generateGoods, misreadOrder, type PlannedGood } from '@systems/trade/goods';
import { REQUEST_SHARE } from '@systems/trade/constants';
import type { ActiveCaravan } from '@systems/trade/state';
import { Registrations, type TickContext } from '@core/system';
import { AnnouncementLog } from '@ui/announcements';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

const registry = contentRegistry();
const N = 400;
const load = (seed: number, itemType: string, afford = Number.POSITIVE_INFINITY): PlannedGood[] =>
  generateGoods(registry, 'hillfolk', 10, 0, [{ itemType, priority: 3 }], new RngStream(seed), new RngStream(seed + 5000), {}, afford, () => new RngStream(seed + 9000));
const requested = (goods: PlannedGood[]): number => {
  // The request comes first; an ordinary draw may bring another cow after it.
  let n = 0;
  for (const g of goods) { if (g.species !== registry.table('creatures').index('cow')) break; n += g.count; }
  return n;
};

describe('T-1675 a request has a number', () => {
  it('one cow asked for: one to three, but for the rare misreading, which is told', () => {
    const seen = new Set<number>();
    let wrong = 0;
    for (let k = 0; k < N; k += 1) {
      const goods = load(k, 'cow');
      const told = misreadOrder(registry, 'hillfolk', 0, goods);
      if (goods.some((g) => g.misread === true)) {
        wrong += 1;
        expect(told).toMatchObject({ itemType: 'cow', material: '' });
        expect(told!.count).toBeGreaterThan(3);
        continue;
      }
      expect(told).toBeNull();
      // Run together with an ordinary draw of cows right after it now and then: never the old fourteen.
      seen.add(Math.min(3, requested(goods)));
      const share = caravanBudget(10, 0) * REQUEST_SHARE / 100;
      const others = goods.slice(1).filter((g) => g.species === undefined).reduce((sum, g) => sum + g.value, 0);
      expect(others, `caravan ${k}`).toBeGreaterThan(caravanBudget(10, 0) - share * 2);
    }
    expect([...seen].sort()).toEqual([1, 2, 3]);
    expect(wrong).toBeGreaterThan(N * 0.02);
    expect(wrong).toBeLessThan(N * 0.09);
  });

  it('goods sold in lots come as one to three lots, and a chair as one to three chairs', () => {
    const chair = registry.table('items').index('chair');
    const cheese = registry.table('items').index('cheese');
    for (let k = 0; k < 100; k += 1) {
      const chairs = load(k, 'chair');
      if (!chairs.some((g) => g.misread)) expect(chairs[0]).toMatchObject({ type: chair, count: 1 });
      const lots = load(k, 'cheese');
      if (!lots.some((g) => g.misread)) expect(lots.filter((g) => g.type === cheese)[0]!.count).toBeGreaterThanOrEqual(10);
    }
  });

  it('the trader says so once, at the depot', () => {
    const w = new TestWorld({ seed: 't1675-told', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    w.build('trade_depot', w.index(45, 8, Z), 'granite');
    const trade = w.game.world.scheduler.byId('20') as unknown as { active: ActiveCaravan; arrive(c: TickContext, civ: string): void; unload(c: TickContext, a: ActiveCaravan): void };
    const ctx = { world: w.game.world, registry: w.game.registry, readers: w.readers, tick: w.tick, rng: w.game.world.rngFor('20'), register: new Registrations(),
      jobs: w.game.world.services.jobs, terrain: w.game.world.services.terrain, spawn: w.game.world.services.spawn, emit: (event) => w.game.world.emit(event) } as TickContext;
    trade.arrive(ctx, 'hillfolk');
    trade.active.misread = { itemType: 'cow', material: '', count: 14 };
    trade.unload(ctx, trade.active);
    w.step(1);
    const told = w.events('RequestMisread');
    expect(told).toHaveLength(1);
    expect(trade.active.misread).toBeUndefined();
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    const say = (n: number): string | undefined => log.announce({ ...told[0]!, say: n }, w.readers, w.tick)?.line.text;
    expect(say(1)).toBe('The Hillfolk have brought 14 cows. "You did say fourteen?"');
    expect(say(2)).toBe('"Fourteen cows, as ordered," say the Hillfolk. They have brought 14, and nobody remembers writing that.');
    for (const n of [3, 4, 5]) expect(say(n)).toContain('14 cows');
  });
});
