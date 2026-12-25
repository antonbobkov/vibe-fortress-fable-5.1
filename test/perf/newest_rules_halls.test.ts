/**
 * The newest-rules sweep's driver: one job of measure.yml plays several three-year halls at once, each in a process of
 * its own, since a runner has four cores and a hall uses one. Played by hand:
 * `gh workflow run measure.yml -f suite=cases -f file=test/perf/newest_rules_halls.test.ts -f cases='["HALLS=p4-1@0,p4-1@25"]'`.
 */
import { describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync } from 'node:fs';

const HALLS = (process.env['HALLS'] ?? '').split(',').filter((x) => x !== '');
const AT_ONCE = Number(process.env['HALLS_AT_ONCE'] ?? 4);

function play(hall: string): Promise<{ hall: string; code: number | null; written: boolean }> {
  const [seed = '', shift = '0'] = hall.split('@');
  const out = `out/shift-${shift}`;
  mkdirSync(out, { recursive: true });
  return new Promise((done) => {
    const log = createWriteStream(`${out}/three-years-${seed}.log`);
    const child = spawn('npx', ['vitest', 'run', '-c', 'vitest.perf.config.ts', 'test/perf/three_years_seeds.test.ts', '-t', `'three-years-${seed}'`], {
      env: { ...process.env, THREE_YEARS_SEEDS_OUT: out, THREE_YEARS_SHIFT: shift, THREE_YEARS_INVARIANTS: 'all' },
    });
    child.stdout.pipe(log, { end: false });
    child.stderr.pipe(log, { end: false });
    child.on('close', (code) => { log.end(); done({ hall, code, written: existsSync(`${out}/three-years-${seed}.json`) }); });
  });
}

describe('newest rules sweep', () => {
  it.skipIf(HALLS.length === 0)('plays the halls of HALLS', async () => {
    const queue = [...HALLS];
    const results: Awaited<ReturnType<typeof play>>[] = [];
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      for (let hall = queue.shift(); hall !== undefined; hall = queue.shift()) {
        const r = await play(hall);
        console.log(`[hall] ${JSON.stringify(r)}`);
        results.push(r);
      }
    }));
    expect(results.filter((r) => r.code !== 0 || !r.written), 'halls that failed').toEqual([]);
  });
});
