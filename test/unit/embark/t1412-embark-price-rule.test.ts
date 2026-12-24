/**
 * T-1412: every embark catalog entry costs what the catalog's price rule gives (embark-catalog.md:
 * value × (100 + `EMBARK_MARKUP_PERCENT`) / 100, rounded up; seeds without their bag; animals at the
 * species' value, twice for a war-trained one).
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { embarkRulePrice } from '@systems/embark';

const registry = contentRegistry();
const catalog = registry.table<{ id: string; price: number }>('embarkCatalog');

describe('T-1412 embark prices follow the catalog rule', () => {
  it('every entry', () => {
    const off = catalog.ids()
      .map((id) => ({ id, price: catalog.byId(id)?.price, rule: embarkRulePrice(registry, id) }))
      .filter((e) => e.price !== e.rule);
    expect(off).toEqual([]);
  });

  it('splints at the rule, seeds below an empty bag', () => {
    expect(catalog.byId('e_splints')?.price).toBe(20);
    expect(catalog.byId('e_seed_dimcap')?.price).toBeLessThan(catalog.byId('e_bag')?.price ?? 0);
  });
});
