import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { TestSpecification, Vitest } from 'vitest/node';
import { DurationSequencer } from '../duration-sequencer';
import recorded from '../unit-durations.json';

// T-1396: ci.yml's unit shards are split and ordered by recorded duration, so the slowest job is
// as short as the split allows and the long files start first.
const ROOT = resolve('/repo');
const durations: Record<string, number> = recorded;
const LONG = ['test/scenarios/m8.test.ts', 'test/property/t184-paused-command-catalog.test.ts', 'test/scenarios/inventory.test.ts'];

function spec(path: string, project = path.includes('/unit/ui/') || path.includes('/unit/render/') ? 'jsdom' : 'node') {
  return { moduleId: `${ROOT}/${path}`, project: { name: project } } as unknown as TestSpecification;
}

function sequencer(shard?: { index: number; count: number }): DurationSequencer {
  return new DurationSequencer({ config: { root: ROOT, shard } } as unknown as Vitest);
}

const paths = [...Object.keys(durations), 'test/unit/t9999-not-yet-recorded.test.ts'];
const files = paths.map((p) => spec(p));
const rel = (s: TestSpecification) => s.moduleId.slice(ROOT.length + 1);

describe('T-1396 the unit suite is sharded and ordered by recorded duration', () => {
  const shards = [1, 2, 3, 4].map((index) => sequencer({ index, count: 4 }).shard([...files].reverse()));

  it('the four shards hold every file once, whatever order the files come in', async () => {
    const got = (await Promise.all(shards)).flat().map(rel);
    expect(got.length).toBe(paths.length);
    expect(new Set(got)).toEqual(new Set(paths));
    const again = await sequencer({ index: 2, count: 4 }).shard(files);
    expect(again.map(rel).sort()).toEqual((await shards[1]!).map(rel).sort());
  });

  it('the three longest files land in three different shards, and the shards carry even shares', async () => {
    const split = (await Promise.all(shards)).map((s) => s.map(rel));
    const homes = LONG.map((p) => split.findIndex((s) => s.includes(p)));
    expect(new Set(homes).size).toBe(3);
    const loads = split.map((s) => s.reduce((sum, p) => sum + (durations[p] ?? 2) + 1, 0));
    expect(Math.max(...loads) - Math.min(...loads)).toBeLessThan(0.02 * Math.max(...loads));
  });

  it('within a run the longest files come first, across projects, and a new file counts as short', async () => {
    const sorted = (await sequencer().sort(files)).map(rel);
    expect(sorted.slice(0, 3)).toEqual(LONG);
    const firstJsdom = sorted.findIndex((p) => p.includes('/unit/ui/') || p.includes('/unit/render/'));
    expect(firstJsdom).toBeLessThan(sorted.length / 10);
    expect(sorted.indexOf('test/unit/t9999-not-yet-recorded.test.ts')).toBeGreaterThan(sorted.length / 4);
  });

  it('without a shard option every file is kept', async () => {
    expect((await sequencer().shard(files)).length).toBe(files.length);
  });
});
