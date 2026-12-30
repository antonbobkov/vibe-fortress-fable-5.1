/**
 * `slow-ticks.ts` on GitHub, on saves of old halls, today's code or an older commit's against it in the same run (runners
 * differ too much to compare two runs). It runs only when it is given saves; those of the play-tests are not in the
 * repository, so a branch for measuring alone carries them.
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=cases -f file=test/perf/slow_ticks_halls.test.ts
 *     -f cases='["SLOW_SAVES=<dir>/a.deepholm,<dir>/b.deepholm SLOW_ARGS=year,{},134400,2"]'
 *   (`SLOW_BASE=<commit>`: that commit's code first, then this one's. `{}` in `SLOW_ARGS` stands for the save. `SLOW_SCRIPT` names another script beside it, as `cut-off-cost.ts`.)
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, symlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const SAVES = (process.env['SLOW_SAVES'] ?? '').split(',').filter((s) => s !== '');
const ARGS = (process.env['SLOW_ARGS'] ?? 'time,{},3000,3').split(',');
const BASE = process.env['SLOW_BASE'] ?? '';
const SCRIPT = `test/perf/${process.env['SLOW_SCRIPT'] ?? 'slow-ticks.ts'}`;
const OUT = resolve('out/scratch/slow-ticks');
const run = (command: string, args: readonly string[], cwd?: string): string =>
  execFileSync(command, [...args], { encoding: 'utf8', maxBuffer: 1 << 28, ...(cwd === undefined ? {} : { cwd }) });

/** The script bundled with the code of `root`. */
function bundle(root: string, name: string): string {
  const file = `${OUT}/${name}.mjs`;
  run('node_modules/.bin/esbuild', [SCRIPT, '--bundle', '--platform=node', '--format=esm', `--outfile=${file}`, '--log-level=error'], root);
  return file;
}

/** The code of `commit` in a tree of its own, with today's script. */
function baseTree(commit: string): string {
  const root = `${OUT}/base-tree`;
  if (existsSync(root)) return root;
  run('git', ['fetch', '--depth', '1', 'origin', commit]);
  run('git', ['worktree', 'add', '--detach', root, commit]);
  symlinkSync(resolve('node_modules'), `${root}/node_modules`);
  copyFileSync(SCRIPT, `${root}/${SCRIPT}`);
  return root;
}

describe.skipIf(SAVES.length === 0)('slow ticks of old halls', () => {
  it('tells them', () => {
    mkdirSync(OUT, { recursive: true });
    const codes: [string, string][] = [];
    if (BASE !== '') codes.push(['before', bundle(baseTree(BASE), 'before')]);
    codes.push(['now', bundle(resolve('.'), 'now')]);
    for (const save of SAVES) {
      for (const [label, file] of codes) {
        const out = run('node', [file, ...ARGS.map((a) => (a === '{}' ? save : a))]);
        console.log(`== ${label}\n${out}`);
        expect(out.length).toBeGreaterThan(0);
      }
    }
  }, 18_000_000);
});
