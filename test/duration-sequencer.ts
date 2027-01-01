import { createHash } from 'node:crypto';
import { relative } from 'node:path';
import { BaseSequencer, type TestSpecification } from 'vitest/node';
import recorded from './unit-durations.json';

// T-1396: ci.yml's unit job lasts as long as its slowest shard. Vitest's own sequencer shards by a hash
// of each file's path, which put the three longest files (m8, t184-paused-command-catalog, inventory)
// in shard 3 together, and with no results cache on a fresh runner it orders a shard by project name
// and then by file size, so they started minutes in. This one shards and orders by each file's
// recorded duration (`test/unit-durations.json`, refreshed by `scripts/unit-durations.mjs`):
// - shard: longest file first, each to the shard with the least recorded time so far (ties to the
//   lower shard, then by path), so every job computes the same split from the same file list;
// - sort: a project at a time, the files that run alone first (the longest are among them), and the
//   longest file first within a project. Vitest hands a worker process on to the next file in the
//   queue only while that is of the same project, so projects mixed would start a process for nearly
//   every file (docs/process/testing-strategy.md § Shared processes).
// A file not in the table (a new one) counts as UNKNOWN_SECONDS until the table is refreshed. Every
// file also costs something for its environment and its own imports, which the table (test time
// alone) leaves out, and one that runs alone loads the game besides. Neither changes what runs, only
// where and in what order.
//
// `DEEPHOLM_TEST_ORDER=<any word>` shuffles the files within each project by that word, for a check
// that no file depends on the order (`gh workflow run ci.yml -f order=<word>`).
const UNKNOWN_SECONDS = 2;
const PER_FILE_SECONDS = { alone: 2, jsdom: 0.5, node: 0.1 } as const;
/** The projects of `projects.ts`, in the order they are played. */
const PROJECTS = ['node-alone', 'jsdom-alone', 'node-plain', 'jsdom-plain', 'node-art', 'jsdom-art'];
const durations: Readonly<Record<string, number>> = recorded;

export class DurationSequencer extends BaseSequencer {
  private estimate(spec: TestSpecification): number {
    const path = relative(this.ctx.config.root, spec.moduleId).split('\\').join('/');
    const { name } = spec.project;
    return (durations[path] ?? UNKNOWN_SECONDS) + PER_FILE_SECONDS[name.endsWith('-alone') ? 'alone' : name.startsWith('jsdom') ? 'jsdom' : 'node'];
  }

  private longestFirst(files: TestSpecification[]): TestSpecification[] {
    const keyed = files.map((spec) => ({ spec, seconds: this.estimate(spec) }));
    keyed.sort(
      (a, b) =>
        b.seconds - a.seconds ||
        (a.spec.moduleId < b.spec.moduleId ? -1 : a.spec.moduleId > b.spec.moduleId ? 1 : 0) ||
        (a.spec.project.name < b.spec.project.name ? -1 : 1),
    );
    return keyed.map(({ spec }) => spec);
  }

  override async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    const { shard } = this.ctx.config;
    if (!shard) return files;
    const load = new Array<number>(shard.count).fill(0);
    const mine: TestSpecification[] = [];
    for (const spec of this.longestFirst(files)) {
      let target = 0;
      for (let i = 1; i < load.length; i++) if (load[i]! < load[target]!) target = i;
      load[target]! += this.estimate(spec);
      if (target === shard.index - 1) mine.push(spec);
    }
    return mine;
  }

  override async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    const word = process.env['DEEPHOLM_TEST_ORDER'] ?? '';
    const ordered = this.longestFirst(files);
    if (word !== '') {
      const key = new Map(files.map((spec) => [spec, createHash('sha1').update(`${word}|${spec.moduleId}`).digest('hex')]));
      ordered.sort((a, b) => (key.get(a)! < key.get(b)! ? -1 : 1));
    }
    return ordered.sort((a, b) => PROJECTS.indexOf(a.project.name) - PROJECTS.indexOf(b.project.name));
  }
}
