/**
 * T-1314: a request dearer than the fortress's last year of trade comes once, not until the request
 * share is spent; the requests panel's estimate of what a request costs (20 § Requests).
 */
import { describe, expect, it } from 'vitest';
import { RngStream } from '@core/rng';
import { contentRegistry } from '../../../src/content/loader';
import { generateGoods, requestEstimate } from '@systems/trade';

describe('T-1314 a request the fortress cannot afford comes once', () => {
  const registry = contentRegistry();
  const anvils = (afford?: number) => {
    const goods = generateGoods(registry, 'mountainhome', 15, 0, [{ itemType: 'anvil', priority: 3 }], new RngStream(1314), new RngStream(1315), {}, afford);
    return goods.filter((g) => registry.table('items').idOf(g.type) === 'anvil').length;
  };

  it('brings several anvils to a hall that trades 2,000 ☼ a year and one to a hall that trades 250 ☼', () => {
    expect(anvils(2000)).toBeGreaterThan(1);
    expect(anvils(250)).toBe(1);
  });

  it('estimates an iron anvil at about 270 ☼ and a lot of iron bars at about 90 ☼ for 5', () => {
    expect(requestEstimate(registry, 'mountainhome', 0, { itemType: 'anvil' })).toEqual({ count: 1, price: 270 });
    expect(requestEstimate(registry, 'mountainhome', 0, { itemType: 'bar', material: 'iron' })).toEqual({ count: 5, price: 90 });
    expect(requestEstimate(registry, 'mountainhome', 0, { itemType: 'not_an_item' })).toBeNull();
  });
});
