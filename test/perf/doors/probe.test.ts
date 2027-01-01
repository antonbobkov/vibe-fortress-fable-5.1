/** NOT FOR MASTER: P_PART=0 P_OF=6 P_SET=states P_WAYS=d+h P_LUCKS=0+1 : four shards at a time of probe.ts. */
import { execFileSync, spawn } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
const env = (k: string, d: string): string => process.env[k] ?? d;
it.skipIf(process.env['P_SET'] === undefined)('plays the fights', async () => {
  mkdirSync('out', { recursive: true });
  const dirs = [[resolve('../st-door'), 't-open-door-states'], [resolve('../st-traps'), 't-traps-states']] as const;
  if (env('P_SET', '') === 'states' && process.env['T_DIRS'] === undefined) for (const [dir, branch] of dirs) if (!existsSync(dir)) {
    execFileSync('git', ['fetch', '--depth', '1', 'origin', branch], { stdio: 'inherit' });
    execFileSync('git', ['worktree', 'add', '--detach', dir, 'FETCH_HEAD'], { stdio: 'inherit' });
  }
  execFileSync('npx', ['esbuild', 'test/perf/doors/probe.ts', '--bundle', '--platform=node', '--format=esm', '--outfile=out/probe.mjs', '--log-level=error'], { stdio: 'inherit' });
  const [part, of, side] = [Number(env('P_PART', '0')), Number(env('P_OF', '1')), 4];
  const codes = await Promise.all(Array.from({ length: side }, (_, k) => new Promise<number | null>((done) => {
    const log = createWriteStream(`out/probe-${part}-${k}.log`);
    const child = spawn('node', ['--max-old-space-size=3500', 'out/probe.mjs', `${part * side + k}/${of * side}`, env('P_SET', ''), env('P_WAYS', 'd'), env('P_LUCKS', '0'), `out/probe-${part}-${k}.jsonl`], { env: { T_DIRS: dirs.map((d) => d[0]).join(','), ...process.env } });
    child.stdout.pipe(log); child.stderr.pipe(log); child.on('close', done);
  })));
  expect(codes).toEqual([0, 0, 0, 0]);
}, 21_000_000);
