/**
 * 17 § Player-facing behavior, Nobody goes to them: a dwarf of the hall who bleeds with a party standing by (17 § Patients and
 * hospitals, *A party by the patient*), said in the log while there is time to do something about it. Presentation only.
 */

import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import type { JobsReader } from '@systems/jobs';
import { bleedsOutTold } from './bleeds-out';
import { listText, type MessageEnv } from './messages';

const TOLD = 'care_kept:';
const JOB = 'stop_bleeding';

/** Whether the hall was told that nobody goes to him. */
export function careKeptTold(told: readonly string[], id: EntityId): boolean {
  return told.includes(`${TOLD}${id}`);
}

/** The hour's look: those not yet told of, in one line; `told` keeps who was, until the bleeding stops (`onceTold`). */
export function careKeptNews(env: Pick<MessageEnv, 'readers' | 'strings'>, told: string[]): { readonly text: string; readonly id: EntityId } | null {
  const { readers, strings } = env;
  if (!readers.has('11')) return null;
  const jobs = readers.of<JobsReader>('11');
  for (let k = told.length - 1; k >= 0; k -= 1) {
    const mark = told[k] as string;
    if (mark.startsWith(TOLD) && jobs.byKey(`${JOB}:${mark.slice(TOLD.length)}`) === undefined) told.splice(k, 1);
  }
  const duty = readers.has('16') ? readers.of<CombatReader>('16') : null;
  const names: string[] = [];
  let first = 0;
  let foes = 0;
  for (const job of jobs.list()) {
    if (job.workerId !== 0 || job.target.kind !== 'entity' || jobs.typeOf(job.id) !== JOB) continue;
    const id = job.target.ref;
    const by = careKeptTold(told, id) || bleedsOutTold(told, id) || jobs.carrierOf(id) !== 0 ? 0 : jobs.partyByPatient(id);
    // One who stands and fights is no one to be fetched.
    if (by === 0 || (readers.entities.get(id, C.Body)?.conscious !== false && duty?.onDuty(id) === true)) continue;
    told.push(`${TOLD}${id}`);
    names.push(readers.entities.get(id, C.Creature)?.name ?? strings.get('announce.unknown_dwarf'));
    foes = Math.max(foes, by);
    if (first === 0) first = id;
  }
  if (first === 0) return null;
  return { id: first, text: strings.get(names.length === 1 ? 'announce.care_kept' : 'announce.care_kept.many', { who: listText(strings, names, 'and'), n: foes }) };
}
