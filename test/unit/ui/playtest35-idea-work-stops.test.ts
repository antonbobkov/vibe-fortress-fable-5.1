/**
 * `panels.md` § Units, Inspirations: the page of an idea at work says what stops its job. The page said
 * "The goods are on their way to the forge." for eight days while the Jobs panel said the logs were out of
 * reach, behind a door the player had locked.
 */
import { describe, expect, it } from 'vitest';
import type { ReaderSet } from '@core/readers';
import type { JobsReader } from '@systems/jobs';
import { lookIdeaRows, pageRows } from '@ui/panels/units-ideas';
import { ideaFixture } from './idea-fixture';
import { strings } from './ui-fixture';

/** The readers with one job in 11's list: the idea's, blocked because 2 of the logs in stock cannot be reached. */
function withJob(readers: ReaderSet, log: number, blocked: boolean): ReaderSet {
  const job = { id: 77, type: 0, state: 'blocked', blockedReason: 'missing_input', target: { kind: 'tile', ref: 0 }, data: { inspirationId: 1 },
    inputs: [{ filter: { type: log }, count: 2, reserved: [], delivered: [] }] };
  const jobs = { list: (state?: string) => (blocked && state === 'blocked' ? [job] : []), typeOf: () => 'inspired_work', unfoundInput: () => 0 };
  return new Proxy(readers, {
    get(target, key) {
      if (key === 'of') return (id: string) => (id === '11' ? { ...target.of<JobsReader>('11'), ...jobs } : target.of(id));
      const value = Reflect.get(target, key, target) as unknown;
      return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value;
    },
  });
}

describe('an idea at work whose goods cannot be reached', () => {
  it('says so on its page and in Look, and says the goods are on their way when nothing stops them', () => {
    const f = ideaFixture('pt35-idea-stops');
    f.have({ state: 'working' });
    const { registry } = f.w.game;
    const log = registry.table('items').index('log');
    const ctx = (blocked: boolean) => ({ readers: withJob(f.w.readers, log, blocked), registry, strings });
    const idea = f.inspirations.views()[0]!;
    const time = (blocked: boolean) => pageRows(ctx(blocked), idea)[2]?.[0];
    expect(time(false)?.text).toMatch(/^The goods are on their way to the /);
    expect(time(true)).toMatchObject({ tone: 'bad', text: expect.stringMatching(/^Waiting: 2 logs, out of reach/) });
    expect(lookIdeaRows(ctx(true), f.smith)[0]?.rows[0]?.text).toMatch(/^Waiting: 2 logs, out of reach/);
  });
});
