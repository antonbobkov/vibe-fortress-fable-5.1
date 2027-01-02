/**
 * What is placed and waits behind other work (24 § Announcements and the log, Placed and waiting; T-1665): once in a
 * hall, when something placed has waited `PLACED_WAIT_DAYS` days for a builder who is busy elsewhere, the log says so
 * and how to have it sooner. A thing no one can build, or nobody has the labor for, is the Jobs panel's to tell.
 */

import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { ItemsReader } from '@systems/items';
import type { Job, JobsReader } from '@systems/jobs';
import { PLACED_WAIT_DAYS, PLACED_WAIT_KINDS } from './constants';
import { jobLabor, jobWait, type JobWaitReason } from './job-wait';
import { itemPlural, listText, type MessageEnv, withArticle } from './messages';

/** The waits that are only other work: more urgent, nearer, or in hand. */
const BEHIND: ReadonlySet<JobWaitReason> = new Set<JobWaitReason>(['ahead', 'nearer', 'busy', 'needs']);

export interface PlacedWait { readonly key: string; readonly text: string; readonly buildingId: EntityId }

/** The line, or null. Asked once a day while it is untold. */
export function placedWait(env: MessageEnv): PlacedWait | null {
  const { readers, strings } = env;
  if (!readers.has('11') || !readers.has('14')) return null;
  const now = readers.calendar.tick;
  const waiting = readers.of<JobsReader>('11').list('open')
    .filter((job) => job.workerId === 0 && job.target.kind === 'building' && now - job.createdTick >= PLACED_WAIT_DAYS * TICKS_PER_DAY && isBuild(env, job))
    .filter((job) => BEHIND.has(jobWait(env, job)?.reason ?? 'not_taken'))
    .sort((a, b) => a.createdTick - b.createdTick || a.id - b.id)
    .filter(inStock(readers));
  const first = waiting[0];
  if (first === undefined) return null;
  const kinds = new Map<string, number>();
  const table = env.registry.table<{ id: string; name: string }>('buildings');
  for (const job of waiting) {
    const building = readers.entities.get(job.target.ref, C.Building);
    const name = (table.byIndex(building?.type ?? 0)?.name ?? '').toLowerCase();
    if (name !== '') kinds.set(name, (kinds.get(name) ?? 0) + 1);
  }
  const top = Array.from(kinds).sort((a, b) => b[1] - a[1]).slice(0, PLACED_WAIT_KINDS);
  const things = top.map(([name, n]) => (n === 1 ? withArticle(strings, name) : `${n} ${itemPlural(name)}`));
  const work = busyWith(env, jobLabor(env, first));
  const one = top.reduce((sum, [, count]) => sum + count, 0) === 1;
  const key = `announce.placed_waits${work === '' ? '' : '.behind'}.${one ? 'one' : 'many'}`;
  const list = listText(strings, things, 'and');
  return { key, buildingId: first.target.ref, text: strings.get(key, { things: list.charAt(0).toUpperCase() + list.slice(1), days: Math.floor((now - first.createdTick) / TICKS_PER_DAY), work }) };
}

/**
 * Whether the thing to be placed is in stock for a job, the jobs asked in turn: one bed made opens the jobs of every bed
 * planned, and the others still wait for a bed.
 */
function inStock(readers: MessageEnv['readers']): (job: Job) => boolean {
  const left = new Map<string, number>();
  return (job) => !readers.has('13') || job.inputs.every((input) => {
    const types = input.filter.types;
    const need = input.count - input.delivered.length - input.reserved.length;
    if (types === undefined || need <= 0) return true;
    const key = types.join();
    const n = left.get(key) ?? types.reduce((sum, type) => sum + readers.of<ItemsReader>('13').available(type), 0);
    left.set(key, n - need);
    return n >= need;
  });
}

function isBuild(env: MessageEnv, job: Job): boolean {
  return env.registry.table<{ id: string }>('jobTypes').byIndex(job.type)?.id === 'build';
}

/** The labor most of the dwarves who could build it are at ("hauling"); '' when none is at a job of one. */
function busyWith(env: MessageEnv, labor: string): string {
  const jobs = env.readers.of<JobsReader>('11');
  const at = new Map<string, number>();
  for (const id of labor === '' ? [] : jobs.workersWithLabor(labor)) {
    const job = jobs.forWorker(id);
    const own = job === undefined ? '' : jobLabor(env, job);
    if (own !== '' && own !== labor) at.set(own, (at.get(own) ?? 0) + 1);
  }
  const top = Array.from(at).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  return top === undefined ? '' : (env.registry.table<{ id: string; name: string }>('labors').byId(top[0])?.name ?? '').toLowerCase();
}
