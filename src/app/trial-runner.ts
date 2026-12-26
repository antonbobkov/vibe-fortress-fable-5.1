/**
 * The reckoning behind the send screen (`02-systems/27-sorties.md` § The reckoning): it has the trial fights
 * of the order the screen shows run beside the game, and counts them as they end. What a trial is made from
 * comes from a {@link TrialSource}; who works it out is `fight-runner.ts`; what is said of it is `core/reckoning.ts`.
 *
 * It lives as long as the screen. Nothing of it reaches the hall, its streams or its save.
 */

import type { PocketInput } from '@core/pocket';
import { reckon, trialEnd, TRIAL_FIGHTS_MOST, type Reckoner, type Reckoning, type TrialEnd, type TrialPatch, type WorstCase } from '@core/reckoning';
import { FightRunner, type FightAsked } from './fight-runner';

/** An order must stand still this long before its trials start, so that stepping through choices starts none. The one the screen opens with does not wait. */
export const TRIAL_PAUSE_MS = 250;

/** Where an order's trials come from. */
export interface TrialSource<Order> {
  /** Two orders of one key are the same fight. It must hold all that the record is made from. */
  key(order: Order): string;
  /** The record of the raid's fight as it would be if they went now; null where nothing can be fought. */
  record(order: Order): PocketInput | null;
  /** What trial `k`, from 1, has of its own. */
  patch(order: Order, k: number): TrialPatch;
  /** The hall only guesses at who holds the place. */
  about(order: Order): boolean;
  worst(order: Order): WorstCase;
  /** How many trials at most, where it is not `TRIAL_FIGHTS_MOST`. */
  most?(order: Order): number;
}

export interface TrialRunnerOptions {
  readonly trials?: number;
  /** Runs a function after a wait; gives back what calls it off. */
  readonly wait?: (run: () => void, ms: number) => () => void;
  /** The threads are not this screen's own: leave them for the next one. */
  readonly shared?: boolean;
}

interface Kept<Order> {
  readonly order: Order;
  readonly about: boolean;
  readonly worst: WorstCase;
  readonly trials: (TrialEnd | null)[];
  view: Reckoning;
}

const aWait = (run: () => void, ms: number): (() => void) => {
  const timer = setTimeout(run, ms);
  return () => clearTimeout(timer);
};

export class TrialRunner<Order> implements Reckoner<Order> {
  /** Every order looked at since the screen opened, by its key. */
  private readonly kept = new Map<string, Kept<Order>>();
  private readonly listeners = new Set<() => void>();
  private shown: string | null = null;
  private running: FightAsked[] = [];
  private callOff: (() => void) | null = null;

  constructor(private readonly source: TrialSource<Order>, private readonly fights: FightRunner = new FightRunner(), private readonly options: TrialRunnerOptions = {}) {}

  look(order: Order): Reckoning {
    const key = this.source.key(order);
    let kept = this.kept.get(key);
    if (kept === undefined) {
      const about = this.source.about(order);
      const worst = this.source.worst(order);
      const trials = new Array<TrialEnd | null>(this.options.trials ?? this.source.most?.(order) ?? TRIAL_FIGHTS_MOST).fill(null);
      kept = { order, about, worst, trials, view: reckon(trials, about, worst) };
      this.kept.set(key, kept);
    }
    if (key !== this.shown) {
      const pause = this.shown === null ? 0 : TRIAL_PAUSE_MS;
      this.stop();
      this.shown = key;
      const at = kept;
      if (at.view.run < at.view.of) this.callOff = (this.options.wait ?? aWait)(() => this.start(at), pause);
    }
    return kept.view;
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  close(): void {
    this.stop();
    this.kept.clear();
    if (this.options.shared !== true) this.fights.close();
  }

  private stop(): void {
    this.callOff?.();
    this.callOff = null;
    for (const fight of this.running.splice(0)) fight.drop();
    this.shown = null;
  }

  private start(at: Kept<Order>): void {
    this.callOff = null;
    const record = this.source.record(at.order);
    if (record === null) return;
    at.trials.forEach((done, k) => {
      if (done !== null) return;
      const fight = this.fights.ask(record, this.source.patch(at.order, k + 1));
      this.running.push(fight);
      fight.result.then((result) => {
        at.trials[k] = trialEnd(result);
        at.view = reckon(at.trials, at.about, at.worst);
        for (const listener of this.listeners) listener();
      }, (error: unknown) => console.error(error));
    });
  }
}
