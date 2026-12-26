/**
 * Fights one after another, in slices, from orders that are plain data: the half of
 * `fight-runner.ts` that works. It is the same on a thread of its own (`fight-worker.ts`) and, where a
 * page has none, on the game's.
 */

import { contentRegistry } from '@content/loader';
import type { PocketInput, PocketResult } from '@core/pocket';
import type { TrialPatch } from '@core/reckoning';
import { Pocket } from './pocket';

/** A record is sent once and named after that: twelve trials of one order are one record and twelve patches. */
export type FightOrder =
  /** A fight may be asked for soon: make ready what every fight needs. */
  | { readonly type: 'ready' }
  | { readonly type: 'record'; readonly record: number; readonly input: PocketInput }
  | { readonly type: 'forget'; readonly record: number }
  | { readonly type: 'fight'; readonly job: number; readonly record: number; readonly patch: TrialPatch | null }
  | { readonly type: 'drop'; readonly job: number };

export type FightAnswer =
  /** `ms`: how long it took to work out, less what ran between its slices. */
  | { readonly type: 'end'; readonly job: number; readonly result: PocketResult; readonly ms: number }
  | { readonly type: 'failed'; readonly job: number; readonly why: string };

/** Ticks worked out between two looks at the clock. */
const TICKS_A_LOOK = 4;

export class FightBench {
  private readonly records = new Map<number, PocketInput>();
  private readonly queue: { job: number; record: number; patch: TrialPatch | null }[] = [];
  private current: { job: number; pocket: Pocket | null; input: PocketInput; ms: number } | null = null;
  private waiting = false;

  /**
   * @param later runs a function soon, after whatever else waits
   * @param sliceMs how long to work before giving way
   */
  constructor(private readonly answer: (answer: FightAnswer) => void, private readonly later: (run: () => void) => void, private readonly sliceMs: number, private readonly now: () => number = () => performance.now()) {}

  take(order: FightOrder): void {
    switch (order.type) {
      case 'ready': contentRegistry(); break;
      case 'record': this.records.set(order.record, order.input); break;
      case 'forget': this.records.delete(order.record); break;
      case 'fight': this.queue.push(order); this.wait(); break;
      case 'drop': {
        const at = this.queue.findIndex((q) => q.job === order.job);
        if (at >= 0) this.queue.splice(at, 1);
        if (this.current?.job === order.job) this.current = null;
        break;
      }
    }
  }

  private wait(): void {
    if (this.waiting || (this.current === null && this.queue.length === 0)) return;
    this.waiting = true;
    this.later(() => {
      this.waiting = false;
      this.slice();
      this.wait();
    });
  }

  private slice(): void {
    const start = this.now();
    if (this.current === null) {
      const order = this.queue.shift();
      if (order === undefined) return;
      const input = this.records.get(order.record);
      if (input === undefined) { this.answer({ type: 'failed', job: order.job, why: 'no_record' }); return; }
      this.current = { job: order.job, pocket: null, input: order.patch === null ? input : { ...input, ...order.patch }, ms: 0 };
    }
    const at = this.current;
    try {
      // The making of the small map is the longest single piece of work, so it has a slice to itself.
      if (at.pocket === null) at.pocket = new Pocket(at.input, contentRegistry());
      else while (!at.pocket.done && this.now() - start < this.sliceMs) at.pocket.runTo(at.pocket.ticks + TICKS_A_LOOK);
      at.ms += this.now() - start;
      if (!at.pocket.done) return;
      this.current = null;
      this.answer({ type: 'end', job: at.job, result: at.pocket.result(), ms: at.ms });
    } catch (error) {
      this.current = null;
      this.answer({ type: 'failed', job: at.job, why: error instanceof Error ? error.message : String(error) });
    }
  }
}
