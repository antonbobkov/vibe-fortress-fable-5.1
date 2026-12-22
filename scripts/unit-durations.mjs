#!/usr/bin/env node
// T-1396: rebuilds test/unit-durations.json, the per-file test times test/duration-sequencer.ts
// shards and orders the unit suite by, from the unit logs of green ci.yml runs on GitHub.
//
//   node scripts/unit-durations.mjs <run-id> [<run-id> ...]
//
// Downloads each run's unit-1 .. unit-N artifacts with `gh`, reads the per-file line Vitest prints
// ("✓ <project> <file> (<n> tests) <ms>ms"), and writes each file's median time in seconds over the
// runs, to a tenth of a second, sorted by path. Files no run saw are dropped (they were deleted or
// renamed); a file the table lacks counts as a short one until the next refresh. Give three or more
// runs, so one slow runner does not set the split.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const runs = process.argv.slice(2);
if (runs.length === 0 || runs.some((r) => !/^\d+$/.test(r))) {
  console.error('usage: node scripts/unit-durations.mjs <run-id> [<run-id> ...]');
  process.exit(2);
}

const ANSI = /\x1b\[[0-9;]*m/g;
const FILE_LINE = /^ [✓×❯↓]\s+(?:\S+\s+)?(test\/\S+\.test\.ts) \(\d+ tests?[^)]*\)\s*(\d+)ms/;

/** @type {Map<string, number[]>} */
const seen = new Map();
for (const run of runs) {
  const dir = mkdtempSync(join(tmpdir(), `unit-durations-${run}-`));
  try {
    execFileSync('gh', ['run', 'download', run, '-D', dir, '-p', 'unit-*'], { stdio: 'inherit' });
    let files = 0;
    for (const artifact of readdirSync(dir)) {
      for (const log of readdirSync(join(dir, artifact)).filter((f) => f.endsWith('.log'))) {
        for (const raw of readFileSync(join(dir, artifact, log), 'utf8').split('\n')) {
          const m = FILE_LINE.exec(raw.replace(ANSI, ''));
          if (!m) continue;
          const [, path, ms] = m;
          if (!seen.has(path)) seen.set(path, []);
          seen.get(path).push(Number(ms) / 1000);
          files++;
        }
      }
    }
    console.log(`run ${run}: ${files} files`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};
const table = Object.fromEntries(
  [...seen.keys()].sort().map((path) => [path, Math.round(median(seen.get(path)) * 10) / 10]),
);
writeFileSync('test/unit-durations.json', `${JSON.stringify(table, null, 2)}\n`);
const total = Object.values(table).reduce((a, b) => a + b, 0);
console.log(`test/unit-durations.json: ${Object.keys(table).length} files, ${Math.round(total)} s in all`);
