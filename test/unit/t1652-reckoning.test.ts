/** T-1652: the trial fights of the send screen (27 § The reckoning), without a browser: no thread but a stand-in for one. */

import { describe, expect, it } from 'vitest';
import { FightBench, type FightAnswer, type FightOrder } from '@app/fight-bench';
import { FightRunner, type FightThread } from '@app/fight-runner';
import { Pocket } from '@app/pocket';
import { TRIAL_PAUSE_MS, TrialRunner, type TrialSource } from '@app/trial-runner';
import type { PocketInput } from '@core/pocket';
import { fightSeed, lossAtMost, middleHaul, reckon, trialSeed, type TrialEnd } from '@core/reckoning';
import { FIGHTS, hallWith, inputFor } from '../scenarios/pocket-fights';

const WORST = { dwarves: 7, beasts: 0, marks: 100, stay: 9 };
const sending = hallWith(FIGHTS.cave.squads);
const record = inputFor(sending, 'cave', 0);
const seeds = (k: number): string => trialSeed('t1652', 'beast_cave:7', 1, k);
const alone = (input: PocketInput): string => new Pocket(input).seal().digest;

/** A thread that is none: it works when the test lets it, and what goes in and out is copied as a worker's is. */
class Stand implements FightThread {
  onmessage: ((message: { data: FightAnswer }) => void) | null = null;
  onerror: ((error: unknown) => void) | null = null;
  stopped = false;
  readonly heard: FightOrder[] = [];
  private readonly bench = new FightBench((data) => { if (!this.stopped) this.onmessage?.({ data: structuredClone(data) }); }, (run) => { setTimeout(run, 0); }, 1e9);
  postMessage(order: FightOrder): void { this.heard.push(order); this.bench.take(structuredClone(order)); }
  terminate(): void { this.stopped = true; }
}

const source = (records: { n: number }): TrialSource<string> => ({
  key: (order) => order,
  record: (order) => { records.n += 1; return { ...record, turnBack: order === 'never' ? 0 : 3 }; },
  patch: (_order, k) => ({ seed: seeds(k) }),
  about: () => false,
  worst: () => WORST,
});

const until = async (done: () => boolean): Promise<void> => { while (!done()) await new Promise((r) => { setTimeout(r, 5); }); };

describe('T-1652 the trial fights', () => {
  it('gives the same fight on a thread, in slices of the game\'s own, and whole', async () => {
    const wanted = [1, 2, 3].map((k) => alone({ ...record, seed: seeds(k) }));
    const hash = sending.hall.hash();
    const threads: Stand[] = [];
    const threaded = new FightRunner({ seats: 2, thread: () => { const t = new Stand(); threads.push(t); return t; } });
    const here = new FightRunner({ thread: () => { throw new Error('no threads'); }, nextFrame: (run) => { setTimeout(run, 0); } });
    for (const runner of [threaded, here]) {
      const results = await Promise.all([1, 2, 3].map((k) => runner.ask(record, { seed: seeds(k) }).result));
      expect(results.map((r) => r.digest)).toEqual(wanted);
      runner.close();
    }
    expect(threads).toHaveLength(2);
    // One record is sent once to a thread, however many fights it is.
    expect(threads.flatMap((t) => t.heard.filter((o) => o.type === 'record'))).toHaveLength(2);
    expect(here.threaded).toBe(false);
    expect(sending.hall.hash()).toBe(hash);
  });

  it('fights on here what a broken thread was at', async () => {
    const thread = new Stand();
    const runner = new FightRunner({ seats: 1, thread: () => thread, nextFrame: (run) => { setTimeout(run, 0); } });
    const asked = runner.ask(record, { seed: seeds(1) });
    thread.onerror?.(new Error('its file is not there'));
    expect((await asked.result).digest).toBe(alone({ ...record, seed: seeds(1) }));
    expect(thread.stopped).toBe(true);
    runner.close();
  });

  it('T-1715: has its threads ready before a fight is asked for, and lets them go after a while', async () => {
    const threads: Stand[] = [];
    const runner = new FightRunner({ seats: 2, restMs: 20, thread: () => { const t = new Stand(); threads.push(t); return t; } });
    runner.ready({ input: record, patch: { seed: seeds(9) } });
    runner.ready({ input: record, patch: { seed: seeds(9) } });
    expect(threads.map((t) => t.heard.map((o) => o.type))).toEqual([['ready', 'record', 'fight'], ['ready', 'record', 'fight']]);
    // The first real fight does not wait for the practice.
    expect((await runner.ask(record, { seed: seeds(1) }).result).digest).toBe(alone({ ...record, seed: seeds(1) }));
    expect(threads).toHaveLength(2);
    expect(threads.every((t) => t.heard.some((o) => o.type === 'drop'))).toBe(true);
    await until(() => threads.every((t) => t.stopped));
  });

  it('drops the trials of an order that changed, after a pause starts the new one\'s, and keeps the old', async () => {
    const waits: { run: () => void; ms: number; off: boolean }[] = [];
    const records = { n: 0 };
    const threads: Stand[] = [];
    const fights = new FightRunner({ seats: 1, thread: () => { const t = new Stand(); threads.push(t); return t; } });
    const runner = new TrialRunner(source(records), fights, { trials: 3, wait: (run, ms) => { const w = { run, ms, off: false }; waits.push(w); return () => { w.off = true; }; } });
    expect(runner.look('third')).toMatchObject({ run: 0, of: 3, ends: [null, null, null], enough: false, worst: WORST });
    runner.look('third');
    expect(waits).toHaveLength(1);
    expect(waits[0]).toMatchObject({ ms: 0, off: false });
    runner.look('never');
    expect(waits[0]?.off).toBe(true);
    expect(waits[1]?.ms).toBe(TRIAL_PAUSE_MS);
    expect(records.n).toBe(0);
    waits[1]?.run();
    await until(() => runner.look('never').run === 1);
    const one = runner.look('never').ends[0];
    runner.look('third');
    expect(threads[0]?.heard.some((o) => o.type === 'drop')).toBe(true);
    waits[2]?.run();
    await until(() => runner.look('third').run === 3);
    expect(runner.look('never')).toMatchObject({ run: 1, ends: [one, null, null] });
    waits[3]?.run();
    await until(() => runner.look('never').run === 3);
    expect(runner.look('never').enough).toBe(true);
    expect(runner.look('third').run).toBe(3);
    runner.close();
    expect(threads[0]?.stopped).toBe(true);
    expect(runner.look('third').run).toBe(0);
    runner.close();
  });

  it('counts what the trials came to, and says what they cannot tell', () => {
    const end = (outcome: TrialEnd['outcome'], down: number, brimstone: number): TrialEnd =>
      ({ outcome, ticks: 500, down, gone: outcome === 'lost' ? 7 : 0, taken: 0, takings: brimstone === 0 ? [] : [{ what: 'item', good: 'brimstone', count: brimstone }] });
    const r = reckon([end('won', 0, 12), end('slipped_out', 1, 8), null, end('turned_back', 3, 0), end('lost', 7, 0)], true, WORST);
    expect(r).toMatchObject({ run: 4, of: 5, won: 2, turnedBack: 1, lost: 1, down: { usual: 3, most: 7 }, gone: { usual: 0, most: 7 }, about: true, askOdds: false });
    expect(r.takings).toEqual([{ what: 'item', good: 'brimstone', count: 12 }]);
    const clean = (n: number): number => reckon(new Array(n).fill(end('won', 0, 0)), false, WORST).mayLoseOneIn;
    expect([0, 1, 12, 48].map(clean)).toEqual([1, 1, 4, 16]);
    expect(lossAtMost(1, 12)).toBeCloseTo(0.339, 3);
    expect(reckon([end('won', 0, 0), end('won', 0, 0), end('lost', 7, 0)], false, WORST).askOdds).toBe(true);
  });

  it('T-1694: weighs the middle one of the trials that brought anything, where no one good comes home in half of them', () => {
    const end = (good: string, count: number): TrialEnd => ({ outcome: 'won', ticks: 1, down: 0, gone: 0, taken: 0, takings: count === 0 ? [] : [{ what: 'item', good, count }] });
    const r = reckon([end('a', 300), end('b', 340), end('c', 400), end('d', 0), null], false, WORST);
    expect(r.takings).toEqual([]);
    expect(r.hauls).toHaveLength(3);
    expect(middleHaul(r, (haul) => haul.takings.reduce((sum, t) => sum + t.count, 0))).toBe(340);
    expect(middleHaul({ hauls: [] }, () => 1)).toBe(0);
  });

  it('adds up a good that one trial took of several graves or in several qualities, and counts that trial once', () => {
    const end = (...takings: TrialEnd['takings']): TrialEnd => ({ outcome: 'won', ticks: 1, down: 0, gone: 0, taken: 0, takings });
    const ring = (count: number, grave: number) => ({ what: 'item', good: 'ring', material: 'silver', count, grave });
    // Each of three mounds has two rings in it, and every try opens all three.
    expect(reckon(Array.from({ length: 12 }, () => end(ring(2, 0), ring(2, 1), ring(2, 2))), false, WORST).takings).toMatchObject([{ good: 'ring', count: 6 }]);
    // A fifth of the tries brought axes, of three qualities: not half of them.
    const axes = end(...[0, 1, 2].map((quality) => ({ what: 'item', good: 'axe', material: 'iron', count: 1, quality })));
    expect(reckon([axes, axes, ...Array.from({ length: 8 }, () => end())], false, WORST).takings).toEqual([]);
  });

  it('never gives a trial the seed of a real fight', () => {
    const real = new Set<string>();
    for (const place of ['beast_cave:7', 'beast_cave:71']) for (let visit = 1; visit <= 20; visit += 1) real.add(fightSeed('w', place, visit));
    for (const place of ['beast_cave:7', 'beast_cave:71']) for (let visit = 1; visit <= 20; visit += 1) for (let k = 1; k <= 48; k += 1) expect(real.has(trialSeed('w', place, visit, k))).toBe(false);
  });
});
