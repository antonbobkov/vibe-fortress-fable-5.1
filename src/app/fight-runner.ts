/**
 * Whole fights worked out beside the game (`01-architecture/architecture-overview.md` § Extension points,
 * Fights on other threads): a record goes in, its sealed result comes back some time later. The send screen's
 * trials use it (`trial-runner.ts`), and a tale that is to be shown again can: it asks for the fight of its
 * record and compares the digest before it shows anything.
 *
 * Each seat fights one fight at a time. A seat is a web worker; where the page can have none, or its file does
 * not load, there is one seat on the game's own thread, which works a few milliseconds of each frame. A fight
 * is a pure function of its record, so who worked it out makes no difference to it.
 */

import type { PocketInput, PocketResult } from '@core/pocket';
import type { TrialPatch } from '@core/reckoning';
import { FightBench, type FightAnswer, type FightOrder } from './fight-bench';

/** The most threads: `reports/audits/2026-12-25-raids-estimate.md` § Threads. */
export const FIGHT_SEATS_MAX = 3;
/** What a frame of the game gives to a fight where there are no other threads. */
export const FIGHT_FRAME_MS = 8;

/** What the runner uses of a web worker. */
export interface FightThread {
  onmessage: ((message: { data: FightAnswer }) => void) | null;
  onerror: ((error: unknown) => void) | null;
  postMessage(order: FightOrder): void;
  terminate(): void;
}

export interface FightRunnerOptions {
  /** One more thread; throws where there are none. */
  readonly thread?: () => FightThread;
  readonly seats?: number;
  /** For the game's own thread: runs a function at the next frame. */
  readonly nextFrame?: (run: () => void) => void;
  readonly now?: () => number;
}

/** A fight that was asked for. */
export interface FightAsked {
  /** Rejects when the record cannot be fought; never settles once dropped. */
  readonly result: Promise<PocketResult>;
  /** It is not wanted any more. */
  drop(): void;
}

interface Job {
  readonly id: number;
  readonly input: PocketInput;
  readonly patch: TrialPatch | null;
  readonly done: (result: PocketResult) => void;
  readonly failed: (why: Error) => void;
}

interface Seat {
  post(order: FightOrder): void;
  stop(): void;
  job: Job | null;
  /** The record it holds, by the number it knows it under. */
  record: { readonly id: number; readonly input: PocketInput } | null;
}

function seatsHere(): number {
  const cores = typeof navigator === 'undefined' ? 2 : (navigator.hardwareConcurrency ?? 2);
  // One core is the game's.
  return Math.max(1, Math.min(FIGHT_SEATS_MAX, cores - 1));
}

const aThread = (): FightThread => new Worker(new URL('./fight-worker.ts', import.meta.url), { type: 'module', name: 'fights' }) as unknown as FightThread;
const aFrame = (run: () => void): void => {
  if (typeof requestAnimationFrame === 'undefined') setTimeout(run, 0);
  else requestAnimationFrame(() => run());
};

export class FightRunner {
  private readonly seats: Seat[] = [];
  private readonly queue: Job[] = [];
  private readonly most: number;
  private threads = true;
  private lastId = 0;

  constructor(private readonly options: FightRunnerOptions = {}) {
    this.most = options.seats ?? seatsHere();
  }

  /** Whether fights run on threads of their own; false once that has failed. */
  get threaded(): boolean {
    return this.threads;
  }

  /** The fight of a record, or of a record with a patch of its own. Asked first, fought first. */
  ask(input: PocketInput, patch: TrialPatch | null = null): FightAsked {
    const id = (this.lastId += 1);
    let job: Job | null = null;
    const result = new Promise<PocketResult>((done, failed) => {
      job = { id, input, patch, done, failed };
      this.queue.push(job);
    });
    this.fill();
    return { result, drop: () => { if (job !== null) this.drop(job); } };
  }

  /** Stop every thread and forget every fight. The next one asked for starts again. */
  close(): void {
    this.queue.length = 0;
    for (const seat of this.seats.splice(0)) seat.stop();
  }

  private drop(job: Job): void {
    const at = this.queue.indexOf(job);
    if (at >= 0) this.queue.splice(at, 1);
    const seat = this.seats.find((s) => s.job === job);
    if (seat === undefined) return;
    seat.post({ type: 'drop', job: job.id });
    seat.job = null;
    this.fill();
  }

  /** Give the waiting fights to the free seats, and take on seats while there are more fights than those. */
  private fill(): void {
    while (this.queue.length > 0) {
      const seat = this.seats.find((s) => s.job === null) ?? (this.seats.length < (this.threads ? this.most : 1) ? this.sit() : undefined);
      if (seat === undefined) return;
      const job = this.queue.shift() as Job;
      if (seat.record?.input !== job.input) {
        if (seat.record !== null) seat.post({ type: 'forget', record: seat.record.id });
        seat.record = { id: job.id, input: job.input };
        seat.post({ type: 'record', record: job.id, input: job.input });
      }
      seat.job = job;
      seat.post({ type: 'fight', job: job.id, record: (seat.record as { id: number }).id, patch: job.patch });
    }
  }

  private sit(): Seat {
    let seat: Seat | null = null;
    if (this.threads) {
      try {
        const thread = (this.options.thread ?? aThread)();
        const made: Seat = { post: (order) => thread.postMessage(order), stop: () => thread.terminate(), job: null, record: null };
        thread.onmessage = ({ data }) => this.hear(made, data);
        thread.onerror = () => this.withoutThreads();
        seat = made;
      } catch {
        this.threads = false;
      }
    }
    if (seat === null) {
      let stopped = false;
      const bench: FightBench = new FightBench((answer) => { if (!stopped) this.hear(made, answer); }, (run) => (this.options.nextFrame ?? aFrame)(() => { if (!stopped) run(); }), FIGHT_FRAME_MS, this.options.now);
      const made: Seat = { post: (order) => bench.take(order), stop: () => { stopped = true; }, job: null, record: null };
      seat = made;
    }
    this.seats.push(seat);
    return seat;
  }

  /** The file of the threads did not load, or one of them broke: what they were at is fought here. */
  private withoutThreads(): void {
    if (!this.threads) return;
    this.threads = false;
    const undone = this.seats.flatMap((s) => (s.job === null ? [] : [s.job]));
    for (const seat of this.seats.splice(0)) seat.stop();
    this.queue.unshift(...undone.sort((a, b) => a.id - b.id));
    this.fill();
  }

  private hear(seat: Seat, answer: FightAnswer): void {
    const job = seat.job;
    // The answer to a fight dropped while it was on its way.
    if (job === null || job.id !== answer.job) return;
    seat.job = null;
    if (answer.type === 'end') job.done(answer.result);
    else job.failed(new Error(`a fight failed: ${answer.why}`));
    this.fill();
  }
}
