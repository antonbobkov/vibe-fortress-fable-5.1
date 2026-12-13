/**
 * T-1153: the reference fortress's ticks as the game at 4× runs them after a load — the average over ticks 100 to 800
 * after the load (T-1090's window) and after, and the worst tick of each 50 (an hour: the slow sweep of 13 items, the
 * hauls' turns), each tick's least time over `PASSES` loads (`measure-reference.ts`, T-393).
 */
import { describe, expect, it } from 'vitest';
import { worldHash } from '@app/headless';
import { ensureScriptedReference } from './scripted-reference';

const PASSES = 3;
/** The ticks timed after `SETTLE`; `REFERENCE_TICKS` overrides (3,000 reaches the hours where every stockpile is full). */
const TICKS = Number(process.env['REFERENCE_TICKS'] ?? 2_000);
/** The ticks run after the load before the first one timed. */
const SETTLE = 100;
/** T-1090's window: ticks 100 to 800 after the load. */
const WINDOW = 700;
const HOUR = 50;
/** A tick over this at 4× (80 ticks a second, beside a 60 Hz frame) drops a frame. */
const LONG_TICK_MS = 16;

async function timedPass(now: () => number): Promise<{ times: number[]; hash: string }> {
  const game = await ensureScriptedReference(now);
  game.step(SETTLE);
  const times = new Array<number>(TICKS);
  for (let k = 0; k < TICKS; k += 1) {
    const start = now();
    game.step(1);
    times[k] = now() - start;
  }
  return { times, hash: worldHash(game) };
}

const mean = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

describe('T-1153 perf: the reference fortress ticks at 4x', () => {
  it('reports the average tick and the worst tick of each hour after a load', async () => {
    const now = (): number => performance.now();
    const first = await timedPass(now);
    const least = first.times.slice();
    for (let pass = 1; pass < PASSES; pass += 1) {
      const { times, hash } = await timedPass(now);
      expect(hash, 'every pass plays the same ticks').toBe(first.hash);
      times.forEach((t, k) => { least[k] = Math.min(least[k] as number, t); });
    }
    const hourWorst: number[] = [];
    for (let k = 0; k + HOUR <= TICKS; k += HOUR) hourWorst.push(Math.max(...least.slice(k, k + HOUR)));
    const figures = {
      passes: PASSES, ticks: TICKS, hash: first.hash,
      windowAverageMs: mean(least.slice(0, WINDOW)),
      laterAverageMs: mean(least.slice(WINDOW)),
      averageMs: mean(least),
      hourWorstMeanMs: mean(hourWorst),
      hourWorstMaxMs: Math.max(...hourWorst),
      worstMs: Math.max(...least),
      longTicks: least.filter((t) => t > LONG_TICK_MS).length,
      singlePassWorstMs: Math.max(...first.times),
      slowest: least.map((ms, k) => [SETTLE + k + 1, Math.round(ms * 10) / 10] as const).sort((a, b) => b[1] - a[1]).slice(0, 10),
    };
    console.log(`reference_ticks: ${JSON.stringify(figures)}`);
    // performance-budget.md: the tick's 6 ms. Before T-1153 the hourly sweep's items tick took 40 to 220 ms.
    expect(figures.averageMs).toBeLessThanOrEqual(6);
    expect(figures.hourWorstMeanMs).toBeLessThanOrEqual(40);
  }, 600_000);
});
