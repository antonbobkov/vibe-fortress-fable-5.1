/**
 * T-1051: the graphical frame budget judged over two runs of `measure.yml`'s `graphics` suite
 * (performance-budget.md § Rendering budget; the orchestrator's rule of 2026-12-14, second). A frame
 * over 8 ms normalised fails only when it recurs in the same case on both runs ({@link twoRunVerdict});
 * one over on one run alone is listed as a one-off. Download the two runs' `graphics` artifacts
 * (`gh run download <id> -n graphics -D <dir>`) and point `GRAPHICS_BUDGET_RUNS` at their
 * `graphics-frame-browser.json`, comma-separated:
 *
 *   GRAPHICS_BUDGET_RUNS=a/graphics-frame-browser.json,b/graphics-frame-browser.json npx vitest run -c vitest.perf.config.ts test/perf/graphics_budget_verdict.test.ts
 *
 * With none given the file skips.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type BudgetSource, budgetCases, budgetRows, twoRunVerdict } from './graphics-frame';

type RunFixture = BudgetSource & { readonly fixture: string };

const files = (process.env['GRAPHICS_BUDGET_RUNS'] ?? '').split(',').filter((f) => f !== '');
const ms = (n: number): string => n.toFixed(2);

describe.skipIf(files.length !== 2)('the graphics frame budget over two runs', () => {
  it('no frame over 8 ms normalised recurs in a case on both runs', () => {
    const runs = files.map((f) => JSON.parse(readFileSync(f, 'utf8')) as RunFixture[]);
    // Each run's still frame: the reference fortress's, its first fixture's median.
    const stills = runs.map((r) => (r[0] as RunFixture).still.frame[0] as number);
    const lines: string[] = [`still frames: ${stills.map(ms).join(' and ')} ms`];
    let failed = 0;
    for (const fixture of (runs[0] as RunFixture[]).map((r) => r.fixture)) {
      const [a, b] = runs.map((r, k) => {
        const f = r.find((x) => x.fixture === fixture);
        if (f === undefined) throw new Error(`${fixture} not in run ${k + 1}`);
        return budgetRows(budgetCases(f), stills[k] as number);
      });
      lines.push(fixture);
      for (const row of twoRunVerdict(a ?? [], b ?? [])) {
        if (!row.within) failed += 1;
        const recur = row.recurring.map((f) => `frame ${f.at[0]}/${f.at[1]} at ${ms(f.normalised[0])}/${ms(f.normalised[1])}`).join(', ');
        const once = row.oneOff.map((f) => `run ${f.run} frame ${f.at} at ${ms(f.normalised)}`).join(', ');
        lines.push(`  ${row.name}: ${row.within ? 'within' : `over: ${recur}`}${once === '' ? '' : `; one-off (noted, not failed): ${once}`}`);
      }
    }
    console.log(lines.join('\n'));
    expect(failed).toBe(0);
  });
});
