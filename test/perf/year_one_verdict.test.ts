/**
 * T-820: `year_one`'s deaths judged over its pooled shifted timelines. measure.yml's `year_one` suite
 * plays `year_one_shifts.test.ts` at `YEAR_ONE_SHIFTS` and runs this file over their result files
 * (`YEAR_ONE_SAMPLES`); locally, run that file into one folder and point `YEAR_ONE_SAMPLES` at it.
 * With no samples the file skips.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { YearOneResult } from '../scenarios/year_one.scenario';
import { YEAR_ONE_CAUSE_MAX, YEAR_ONE_DEATHS_MAX, YEAR_ONE_SHIFTS } from './year_one_constants';

type Sample = YearOneResult & { runtimeCommit: string };

const dir = process.env['YEAR_ONE_SAMPLES'] ?? '.vite/year-one';
const names = existsSync(dir) ? readdirSync(dir).filter((name) => /^year-one-shift-\d+\.json$/.test(name)) : [];
const samples: Sample[] = names.map((name) => JSON.parse(readFileSync(join(dir, name), 'utf8')) as Sample)
  .sort((a, b) => a.shift - b.shift);

const round = (n: number): number => Math.round(n * 1000) / 1000;

describe.skipIf(samples.length === 0)('T-820 year_one judged over its pooled timelines', () => {
  it(`pools the ${YEAR_ONE_SHIFTS.length} shifts of one commit and keeps the deaths bound`, () => {
    const n = samples.length;
    const deaths = samples.flatMap((s) => s.deaths);
    const byCause: Record<string, number> = {};
    for (const d of deaths) byCause[d.cause] = (byCause[d.cause] ?? 0) + 1;
    const meanDeaths = round(deaths.length / n);
    const causeMeans = Object.fromEntries(Object.entries(byCause).map(([cause, count]) => [cause, round(count / n)]));
    const worstCause = Object.entries(causeMeans).sort((a, b) => b[1] - a[1])[0];
    const commits = new Set(samples.map((s) => s.runtimeCommit));
    const judged = commits.size === 1 && samples.map((s) => s.shift).join() === YEAR_ONE_SHIFTS.join();
    const pass = meanDeaths <= YEAR_ONE_DEATHS_MAX && (worstCause === undefined || worstCause[1] <= YEAR_ONE_CAUSE_MAX);
    const mean = (f: (s: Sample) => number): number => round(samples.reduce((sum, s) => sum + f(s), 0) / n);
    const lines = [
      `## year_one: ${n} timelines of ${[...commits].map((c) => c.slice(0, 8)).join(', ')}`,
      '',
      '| Shift | Population | Dwarf deaths | Causes | Admissions | Infections | Tame deaths | Wealth | Harvests | Hash |',
      '|---|---|---|---|---|---|---|---|---|---|',
      ...samples.map((s) => `| ${s.shift} | ${s.population} | ${s.deaths.length} | ${s.deaths.map((d) => `${d.cause}${d.killer === '' ? '' : ` (${d.killer})`} day ${d.day}`).join('; ')} | ${s.admissions} | ${s.infections} | ${s.tameDeaths} | ${s.wealth} | ${s.harvests} | ${s.hash.slice(0, 10)} |`),
      `| **Mean** | ${mean((s) => s.population)} | ${meanDeaths} | ${JSON.stringify(causeMeans)} | ${mean((s) => s.admissions)} | ${mean((s) => s.infections)} | ${mean((s) => s.tameDeaths)} | ${mean((s) => s.wealth)} | ${mean((s) => s.harvests)} | ${new Set(samples.map((s) => s.hash)).size} distinct |`,
      `| Bounds | | ≤ ${YEAR_ONE_DEATHS_MAX} | each cause ≤ ${YEAR_ONE_CAUSE_MAX} | | | | | | |`,
      '',
      `Timelines with a dwarf death: ${samples.filter((s) => s.deaths.length > 0).length} of ${n}.`,
      '',
      `**Verdict: ${!judged ? `not judged (a verdict pools shifts ${YEAR_ONE_SHIFTS.join(', ')} of one commit)` : pass ? 'pass' : 'blocked'}.**`,
      '',
    ];
    writeFileSync(join(dir, 'verdict.md'), lines.join('\n'));
    writeFileSync(join(dir, 'verdict.json'), JSON.stringify({ meanDeaths, causeMeans, bounds: { deaths: YEAR_ONE_DEATHS_MAX, cause: YEAR_ONE_CAUSE_MAX },
      samples: samples.map((s) => ({ shift: s.shift, runtimeCommit: s.runtimeCommit, population: s.population, deaths: s.deaths, admissions: s.admissions, infections: s.infections })) }, null, 2) + '\n');
    console.log(lines.join('\n'));
    expect(commits.size, 'one commit').toBe(1);
    expect(samples.map((s) => s.shift), 'the shifts').toEqual([...YEAR_ONE_SHIFTS]);
    expect(meanDeaths, 'mean dwarf deaths a timeline').toBeLessThanOrEqual(YEAR_ONE_DEATHS_MAX);
    expect(worstCause === undefined || worstCause[1] <= YEAR_ONE_CAUSE_MAX, `no cause over ${YEAR_ONE_CAUSE_MAX} a timeline: ${JSON.stringify(causeMeans)}`).toBe(true);
  });
});
