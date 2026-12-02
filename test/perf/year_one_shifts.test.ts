/**
 * T-820: the year-one script at the shifts `YEAR_ONE_SHIFTS` names (comma-separated ticks before the
 * opening; default 0), each timeline's figures written to `YEAR_ONE_OUT/year-one-shift-<n>.json`.
 * Every rule-based row is asserted on each timeline; the deaths are judged over the pooled shifts by
 * `year_one_verdict.test.ts`. measure.yml's `year_one` suite runs it, four shifts to a job.
 */
import { describe, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { contentRegistry } from '@content/loader';
import { playYearOne } from '../scenarios/year_one.scenario';

const shifts = (process.env['YEAR_ONE_SHIFTS'] ?? '0').split(',').map((s) => Number(s.trim()));
const out = process.env['YEAR_ONE_OUT'] ?? '.vite/year-one';

describe('T-820 year_one over shifted timelines', () => {
  it.each(shifts)('year_one at shift %i', (shift) => {
    const year = playYearOne(contentRegistry(), shift);
    const runtimeCommit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    mkdirSync(out, { recursive: true });
    writeFileSync(`${out}/year-one-shift-${shift}.json`, JSON.stringify({ runtimeCommit, ...year }, null, 2) + '\n');
    console.log(`T-820 year_one shift ${shift}: ${JSON.stringify({ population: year.population, deaths: year.deaths, admissions: year.admissions, infections: year.infections })}`);
  }, 900_000);
});
