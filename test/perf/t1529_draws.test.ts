/**
 * T-1529: what the generator draws for things worn, by the sources that make them, at the budgets they
 * really come with: the share with each row, and the points left unspent. No world is needed.
 *   T1529_DRAWS=1 npx vitest run -c vitest.perf.config.ts test/perf/t1529_draws.test.ts
 */
import { describe, it } from 'vitest';
import type { ItemTraitDef } from '@content/artifacts';
import { contentRegistry } from '@content/loader';
import { RngStream } from '@core/rng';
import { artifactFacts } from '@systems/items';

const SOURCES: readonly [string, readonly number[]][] = [
  ['vault', [3, 3, 3, 4, 4, 5]], ['trader_mountainhome', [1, 2, 3]], ['trader_wildwood', [1, 2, 3]],
  ['inspired_armorsmithing', [1, 2, 3, 4, 5, 6]], ['inspired_leatherworking', [1, 2, 3, 4, 5, 6]], ['inspired_clothesmaking', [1, 2, 3, 4, 5, 6]],
];

describe('T-1529 the draws of worn things', () => {
  it.runIf(process.env['T1529_DRAWS'] === '1')('shares', () => {
    const registry = contentRegistry();
    const facts = artifactFacts(registry);
    const row = (id: string): ItemTraitDef => registry.table<ItemTraitDef>('itemTraits').byId(id) as ItemTraitDef;
    const out: string[] = [];
    const total = { worn: 0, warm: 0, armor: 0, armorWarm: 0 };
    const byType = new Map<string, { n: number; lost: number; rows: Map<string, number> }>();
    for (const [id, budgets] of SOURCES) for (const [k, budget] of budgets.entries()) {
      const rng = RngStream.forStream('7', `t1529.${id}.${k}`);
      for (let i = 0; i < 4000; i += 1) {
        const d = facts.design({ ...facts.source(id), budget }, rng);
        if (d === null || !facts.classesOf(d.type).has('worn')) continue;
        const spent = d.traits.reduce((sum, t) => sum + row(t).points, 0) + (d.quirk === undefined ? 0 : (registry.table<{ id: string; points: number }>('itemQuirks').byId(d.quirk)?.points ?? 0));
        const armor = facts.classesOf(d.type).has('armor');
        const at = byType.get(d.type) ?? { n: 0, lost: 0, rows: new Map<string, number>() };
        byType.set(d.type, at);
        at.n += 1;
        at.lost += budget - spent;
        for (const t of d.traits) at.rows.set(t, (at.rows.get(t) ?? 0) + 1);
        const warm = d.traits.includes('hearth_warm') ? 1 : 0;
        total.worn += 1; total.warm += warm; total.armor += armor ? 1 : 0; total.armorWarm += armor ? warm : 0;
      }
    }
    for (const [type, at] of byType) out.push(`${type} ${at.n} lost ${(at.lost / at.n).toFixed(2)}: ${[...at.rows].sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t} ${Math.round(n / at.n * 100)}%`).join(', ')}`);
    console.log([`worn ${total.worn}: warm ${(total.warm / total.worn * 100).toFixed(1)}%; armor: warm ${(total.armorWarm / total.armor * 100).toFixed(1)}%`, ...out].join('\n'));
  });
});
