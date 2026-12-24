/**
 * T-1529: what a caravan asks for its old work (20 § Old work): the prices of designs drawn as a
 * caravan draws them, by people and reputation, before the price of a good the site lacks. No world is needed.
 *   T1529_PRICES=1 npx vitest run -c vitest.perf.config.ts test/perf/t1529_prices.test.ts
 */
import { describe, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { RngStream } from '@core/rng';
import type { Civ } from '@core/types';
import { artifactFacts } from '@systems/items';
import { artifactValue } from '@systems/items/value';
import { rollOldWork } from '@systems/trade/old-work';
import { merchantPrice, preferencePercent, tradeClass } from '@systems/trade/valuation';
import { ARTIFACT_TRADE_REP, DEEPSILVER_SALE_REP } from '@systems/trade/constants';
import { ItemFacts } from '@systems/items/facts';

describe('T-1529 the prices of old work', () => {
  it.runIf(process.env['T1529_PRICES'] === '1')('by people and reputation', () => {
    const registry = contentRegistry();
    const facts = artifactFacts(registry);
    const items = new ItemFacts(registry);
    const materials = registry.table<{ id: string; class: string }>('materials');
    const types = registry.table<{ id: string; category: string }>('items');
    const lines: string[] = [];
    for (const civ of ['hillfolk', 'wildwood', 'mountainhome'] as Civ[]) for (const rep of [ARTIFACT_TRADE_REP, DEEPSILVER_SALE_REP]) {
      const rng = RngStream.forStream('7', `t1529.${civ}.${rep}`);
      const prices: number[] = [];
      const by = new Map<string, number[]>();
      while (prices.length < 5000) {
        const work = rollOldWork(registry, { designArtifact: (s, r) => facts.design(s, r) }, civ, 3, rep, 0, () => rng);
        if (work === null) continue;
        const type = types.index(work.design.type);
        const row = items.row(type);
        const cls = materials.byId(work.design.material)?.class ?? '';
        const points = facts.traitPoints({ traits: work.design.traits, ...(work.design.quirk === undefined ? {} : { quirk: work.design.quirk }), ...(work.design.kind === undefined ? {} : { kind: work.design.kind }) } as never);
        const value = artifactValue(items.materialValue(materials.index(work.design.material)), row.mult, work.quality, row.quality, points);
        const price = merchantPrice(value * preferencePercent(registry, civ, types.byIndex(type)?.category ?? '', work.design.material, tradeClass(registry, civ, type, cls)) / 100);
        prices.push(price);
        by.set(work.design.material, [...(by.get(work.design.material) ?? []), price]);
      }
      const say = (all: number[]): string => { const s = [...all].sort((a, b) => a - b); return [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1].map((q) => Math.round(s[Math.min(s.length - 1, Math.floor(q * s.length))]!)).join(' '); };
      lines.push(`${civ} rep ${rep}: ${say(prices)}`, ...[...by].map(([m, all]) => `   ${m} ${(all.length / 50).toFixed(0)}%: ${say(all)}`));
    }
    console.log(['prices at the least, tenth, quarter, middle, three quarters, ninth tenth, most', ...lines].join('\n'));
  });
});
