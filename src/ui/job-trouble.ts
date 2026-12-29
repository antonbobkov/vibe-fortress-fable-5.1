/**
 * Which waiting jobs a player would care about (`panels.md` § Jobs, *Order*): the Jobs panel's three
 * parts. A blocked job is **stuck** (first in the list) unless it will come right by itself or nobody
 * misses it:
 *
 * - a dig that the digs before it lead to, a job whose input is on its way, and a hunt with nobody's
 *   clear shot for now wait among the **work**;
 * - a job no dwarf has reached for `JOB_ASIDE_DAYS`, and that nothing else waits for, is **set aside**,
 *   and so is a hunt whose animal stands out of reach (the animal moves by itself).
 *
 * Since when a job has had no way to it is the hourly clock of `hint_no_path`
 * (`UiState.hintUnreachableSince`), which leaves out the digs that wait their turn.
 *
 * Presentation only: every function reads, none writes.
 */

import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { Tick } from '@core/types';
import type { Job, JobsReader } from '@systems/jobs';
import { HINT_CHECK_HOURS, JOB_ASIDE_DAYS } from './constants';
import type { PanelContext } from './panels/context';
import { buildings } from './panels/context';

/** The producers whose jobs nothing else in the hall waits for: designations, hunts, planting, hauls. */
const UNMISSED: ReadonlySet<string> = new Set(['terrain', 'foraging', 'plants', 'items']);

export type JobPart = 'stuck' | 'work' | 'aside';

export interface JobTrouble {
  readonly part: JobPart;
  /** Of a stuck job: 0 a patient waits for it, 1 a building, an order or the like does, 2 nothing does. */
  readonly rank: 0 | 1 | 2;
  /** Since when it has been blocked, as far as the panel knows. */
  readonly since: Tick;
  /** A dig out of reach only until the digs before it are done. */
  readonly inTurn: boolean;
}

/** The hourly clock of the jobs with no way to them (24 § Hints), by job id; null before its first check. */
export type NoPathClock = ReadonlyMap<number, Tick> | null;

/** The unfinished building a tree is to be felled for, or 0 (14 § Placement: its build waits for the trees on its site). */
export function siteOf(ctx: PanelContext, j: Pick<Job, 'type' | 'target'>): number {
  if (j.target.kind !== 'tile' || ctx.registry.table<{ id: string }>('jobTypes').byIndex(j.type)?.id !== 'chop') return 0;
  const reader = buildings(ctx);
  const id = reader?.at(j.target.ref) ?? 0;
  const state = id === 0 ? undefined : reader?.get(id)?.state;
  return state === 'planned' || state === 'constructing' ? id : 0;
}

/** Where a job stands in the panel; `coming` when its only want is an input on its way ({@link jobBlockText}). */
export function jobTrouble(ctx: PanelContext, j: Job, clock: NoPathClock, coming: boolean): JobTrouble {
  // 09 § Hunting: a hunt given up for want of a clear shot opens again by itself, and one that waits for a skilled hunter is no trouble.
  if (j.state !== 'blocked' || coming || j.blockedReason === 'no_clear_shot' || j.blockedReason === 'no_hunter') return { part: 'work', rank: 2, since: j.createdTick, inTurn: false };
  const now = ctx.readers.calendar.tick;
  const missed = !UNMISSED.has(j.producer) || (j.producer === 'terrain' && siteOf(ctx, j) !== 0);
  const rank = j.producer === 'health' ? 0 : missed ? 1 : 2;
  if (j.blockedReason !== 'unreachable') return { part: 'stuck', rank, since: j.createdTick, inTurn: false };
  const since = clock === null ? j.createdTick : clock.get(j.id);
  // The clock counts every job with no way to it within the hour but a dig that waits its turn.
  if (since === undefined && j.producer === 'terrain') {
    return { part: 'work', rank, since: now, inTurn: now - j.createdTick > HINT_CHECK_HOURS * TICKS_PER_HOUR };
  }
  const from = since ?? now;
  const hunt = !missed && ctx.readers.of<JobsReader>('11').typeOf(j.id) === 'hunt';
  const aside = hunt || (!missed && now - from >= JOB_ASIDE_DAYS * TICKS_PER_DAY);
  return { part: aside ? 'aside' : 'stuck', rank, since: from, inTurn: false };
}

/** The stuck jobs' order: what someone or something waits for first, then the newest day, then priority. */
export function byTrouble(a: { readonly job: Job; readonly trouble: JobTrouble }, b: { readonly job: Job; readonly trouble: JobTrouble }): number {
  const day = (t: JobTrouble): number => Math.floor(t.since / TICKS_PER_DAY);
  return a.trouble.rank - b.trouble.rank || day(b.trouble) - day(a.trouble) || a.job.priority - b.job.priority || a.job.id - b.job.id;
}
