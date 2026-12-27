/**
 * Who a bench job is kept for: `02-systems/11-jobs-and-labor.md` § Assignment, *A bench keeps its hand* (T-1814). Pure:
 * the board says who could come, and this says which of them is asked first.
 */

import type { EntityId } from '@core/types';

/** The job type of 12's work at a bench. */
export const BENCH_WORK = 'craft';

/** One who could come to a bench: his experience in its craft, whether that is his best craft, and how far he is. */
export interface Comer {
  readonly id: EntityId;
  readonly xp: number;
  readonly best: boolean;
  readonly distance: number;
}

/** The order they are asked in: the most experience, then the one whose best craft it is, then the nearest, then by id. Whoever has never done it is nobody's hand. */
export function inTurn(comers: readonly Comer[]): Comer[] {
  return comers.filter((c) => c.xp > 0)
    .sort((a, b) => b.xp - a.xp || Number(b.best) - Number(a.best) || a.distance - b.distance || a.id - b.id);
}
