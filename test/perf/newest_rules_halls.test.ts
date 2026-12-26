/**
 * The newest-rules sweep's driver: one job of measure.yml plays several three-year halls at once, each in a process of
 * its own, since a runner has four cores and a hall uses one. A hall marked `base:` is played by the code of the branch
 * BASE_BRANCH, fetched beside this one, so a pair is played on one machine at one time. Played by hand:
 * `gh workflow run measure.yml -f suite=cases -f file=test/perf/newest_rules_halls.test.ts
 *   -f cases='["BASE_BRANCH=t-newest-sweep-base HALLS=base:p4-1@0,new:p4-1@0"]'`.
 * The arms `none`, `safe`, `robs` and `greedy` play the hall with that raider (`raid_habit.ts`) for `RAID_YEARS` years (5).
 */
import { describe, expect, it } from 'vitest';
import { execFileSync, spawn } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, symlinkSync } from 'node:fs';
import { resolve } from 'node:path';

const HALLS = (process.env['HALLS'] ?? '').split(',').filter((x) => x !== '');
const AT_ONCE = Number(process.env['HALLS_AT_ONCE'] ?? 4);
const BASE_BRANCH = process.env['BASE_BRANCH'] ?? '';
const RAIDERS = ['none', 'safe', 'robs', 'greedy'];
const BASE_DIR = resolve('../sweep-base');

function play(hall: string): Promise<{ hall: string; code: number | null; written: boolean }> {
  const [arm = 'new', place = ''] = hall.includes(':') ? hall.split(':') : ['new', hall];
  const [seed = '', shift = '0'] = place.split('@');
  const out = resolve(`out/${arm}/shift-${shift}`);
  mkdirSync(out, { recursive: true });
  return new Promise((done) => {
    const log = createWriteStream(`${out}/three-years-${seed}.log`);
    const child = spawn('npx', ['vitest', 'run', '-c', 'vitest.perf.config.ts', 'test/perf/three_years_seeds.test.ts', '-t', `'three-years-${seed}'`], {
      cwd: arm === 'base' ? BASE_DIR : process.cwd(),
      env: { ...process.env, ...(RAIDERS.includes(arm) ? { THREE_YEARS_RAIDS: arm, THREE_YEARS_YEARS: process.env['RAID_YEARS'] ?? '5' } : {}), THREE_YEARS_SEEDS_OUT: out, THREE_YEARS_SHIFT: shift, THREE_YEARS_INVARIANTS: 'all' },
    });
    child.stdout.pipe(log, { end: false });
    child.stderr.pipe(log, { end: false });
    child.on('close', (code) => { log.end(); done({ hall, code, written: existsSync(`${out}/three-years-${seed}.json`) }); });
  });
}

describe('newest rules sweep', () => {
  it.skipIf(HALLS.length === 0)('plays the halls of HALLS', async () => {
    if (BASE_BRANCH !== '') {
      execFileSync('git', ['fetch', '--depth', '1', 'origin', BASE_BRANCH], { stdio: 'inherit' });
      execFileSync('git', ['worktree', 'add', '--detach', BASE_DIR, 'FETCH_HEAD'], { stdio: 'inherit' });
      symlinkSync(resolve('node_modules'), `${BASE_DIR}/node_modules`);
    }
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
