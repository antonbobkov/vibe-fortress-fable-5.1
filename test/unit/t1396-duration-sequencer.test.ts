import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TestSpecification, Vitest } from 'vitest/node';
import { DurationSequencer } from '../duration-sequencer';
import { testProjects } from '../projects';
import recorded from '../unit-durations.json';

// T-1396: ci.yml's unit shards are split and ordered by recorded duration, so the slowest job is
// as short as the split allows and the long files start first.
const ROOT = resolve('/repo');
const durations: Record<string, number> = recorded;
const projectOf = new Map([...testProjects()].flatMap(([name, list]) => list.map((path) => [path, name] as const)));
const LONG = Object.keys(durations).filter((p) => projectOf.get(p)?.endsWith('-alone')).sort((a, b) => (durations[b] as number) - (durations[a] as number)).slice(0, 3);

function spec(path: string, project = projectOf.get(path) ?? 'node') {
  return { moduleId: `${ROOT}/${path}`, project: { name: project } } as unknown as TestSpecification;
}

function sequencer(shard?: { index: number; count: number }): DurationSequencer {
  return new DurationSequencer({ config: { root: ROOT, shard } } as unknown as Vitest);
}

const paths = [...Object.keys(durations), 'test/unit/t9999-not-yet-recorded.test.ts'];
const files = paths.map((p) => spec(p));
const rel = (s: TestSpecification) => s.moduleId.slice(ROOT.length + 1);

describe('T-1396 the unit suite is sharded and ordered by recorded duration', () => {
  // The run that plays this file may be a shuffled one itself.
  beforeEach(() => { vi.stubEnv('DEEPHOLM_TEST_ORDER', ''); return () => { vi.unstubAllEnvs(); }; });

  const shards = [1, 2, 3, 4, 5].map((index) => sequencer({ index, count: 5 }).shard([...files].reverse()));

  it('the five shards hold every file once, whatever order the files come in', async () => {
    const got = (await Promise.all(shards)).flat().map(rel);
    expect(got.length).toBe(paths.length);
    expect(new Set(got)).toEqual(new Set(paths));
    const again = await sequencer({ index: 2, count: 5 }).shard(files);
    expect(again.map(rel).sort()).toEqual((await shards[1]!).map(rel).sort());
  });

  it('the three longest files land in three different shards, and the shards carry even shares', async () => {
    const split = (await Promise.all(shards)).map((s) => s.map(rel));
    const homes = LONG.map((p) => split.findIndex((s) => s.includes(p)));
    expect(new Set(homes).size).toBe(3);
    const loads = split.map((s) => s.reduce((sum, p) => sum + (durations[p] ?? 2), 0));
    expect(Math.max(...loads) - Math.min(...loads)).toBeLessThan(0.05 * Math.max(...loads));
  });

  it('within a run the files come a project at a time, those that run alone first, the longest of each first', async () => {
    const sorted = await sequencer().sort(files);
    expect(sorted.slice(0, 3).map(rel)).toEqual(LONG);
    const names = sorted.map((s) => s.project.name);
    const turns = names.filter((name, k) => name !== names[k - 1]);
    expect(turns).toHaveLength(new Set(names).size);
    expect(turns.findIndex((name) => !name.endsWith('-alone'))).toBe(turns.filter((name) => name.endsWith('-alone')).length);
    for (const name of turns) {
      const mine = sorted.filter((s) => s.project.name === name).map((s) => durations[rel(s)] ?? 2);
      expect(mine).toEqual([...mine].sort((a, b) => b - a));
    }
  });

  it('a word shuffles the files of each project, the same word the same way, and keeps the projects apart', async () => {
    const order = async (word: string): Promise<string[]> => {
      vi.stubEnv('DEEPHOLM_TEST_ORDER', word);
      try {
        return (await sequencer().sort(files)).map(rel);
      } finally {
        vi.unstubAllEnvs();
      }
    };
    const plain = await order('');
    const one = await order('one');
    expect(one).not.toEqual(plain);
    expect([...one].sort()).toEqual([...plain].sort());
    expect(await order('one')).toEqual(one);
    expect(await order('two')).not.toEqual(one);
    expect(one.map((p) => projectOf.get(p) ?? 'node')).toEqual(plain.map((p) => projectOf.get(p) ?? 'node'));
  });

  it('without a shard option every file is kept', async () => {
    expect((await sequencer().shard(files)).length).toBe(files.length);
  });
});
