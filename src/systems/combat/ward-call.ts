/**
 * 16 § Squads, a medic leaves the drill (T-1629): a drill is not a fight, so a soldier that only trains goes to a
 * patient when no medic off duty is free for the treatment that waits, and is back at the drill once it is done.
 */
import { C, type Squad } from '@core/components';
import type { ReaderSetLike } from '@core/system';
import type { Alert, EntityId, Tick } from '@core/types';
import type { JobsReader } from '@systems/jobs';
import { isOnStationShift } from './training';

const LABOR = 'medicine';
/** What a medic does for a patient (17 § Patients and hospitals), the most urgent first. */
const TREATMENTS: readonly string[] = ['stop_bleeding', 'set_bone', 'suture', 'clean_wound', 'dress_burn', 'wash_patient', 'diagnose', 'give_crutch'];
/** Behaviors in which a dwarf takes no job now. */
const AWAY: ReadonlySet<string> = new Set(['need', 'patient', 'flee', 'retreat']);
const NOBODY: ReadonlySet<EntityId> = new Set();

/** Whether a member of the squad would now be on duty for its training alone: `train`, a calm alert, no order, no patrol, nobody to stand by, and no station shift. */
export function drillsOnly(squad: Squad, id: EntityId, alert: Alert, tick: Tick): boolean {
  return squad.mode === 'train' && alert === 'calm' && squad.orders.length === 0 && squad.standBy === undefined &&
    (squad.patrol ?? []).length === 0 && !isOnStationShift(squad, id, tick);
}

/**
 * Who of the drilling soldiers is off duty for a patient: each who has a treatment in hand, the Chief medic while a
 * diagnosis waits for her, and one more for each patient nobody treats beyond the medics off duty who are free for
 * them: the Chief medic first, then the others in the squads' order.
 */
export function medicsCalled(readers: ReaderSetLike, squads: readonly Squad[], alert: Alert): ReadonlySet<EntityId> {
  if (alert !== 'calm' || !readers.has('11') || !squads.some((s) => s.mode === 'train')) return NOBODY;
  const jobs = readers.of<JobsReader>('11');
  const { entities } = readers;
  const inHand = (id: EntityId): boolean => {
    const job = jobs.peek(entities.get(id, C.Worker)?.jobId ?? 0);
    return job !== undefined && job.workerId === id && TREATMENTS.includes(jobs.typeOf(job.id) ?? '');
  };
  const tick = readers.calendar.tick;
  const drilling = squads.flatMap((s) => s.members.filter((id) => drillsOnly(s, id, alert, tick) && entities.alive(id) && jobs.laborEnabled(id, LABOR)));
  if (drilling.length === 0) return NOBODY;
  const called = new Set(drilling.filter(inHand));
  // The patients nobody treats, and whom a treatment that waits is for: a diagnosis is the Chief medic's alone.
  const waiting: EntityId[] = [];
  const named: EntityId[] = [];
  for (const patient of entities.with(C.Patient)) {
    let waits = false;
    let treated = false;
    for (const kind of TREATMENTS) {
      const state = jobs.stateByKey(`${kind}:${patient}`);
      if (state === null || state === 'blocked' || state === 'done' || state === 'cancelled') continue;
      if (state !== 'open') { treated = true; continue; }
      const one = kind === 'diagnose' ? jobs.byKey(`${kind}:${patient}`)?.data['assignedWorker'] : undefined;
      if (typeof one === 'number' && one !== 0) named.push(one);
      else waits = true;
    }
    if (waits && !treated && jobs.partyByPatient(patient) === 0) waiting.push(patient);
  }
  if (waiting.length === 0 && named.length === 0) return called;
  const fit = (id: EntityId): boolean => entities.get(id, C.Body)?.conscious !== false && !entities.has(id, C.Patient) &&
    !AWAY.has(entities.get(id, C.Brain)?.behavior ?? '');
  const able = drilling.filter((id) => !called.has(id) && fit(id));
  for (const id of able) if (named.includes(id)) called.add(id);
  if (waiting.length === 0) return called;
  const soldier = (id: EntityId): boolean => drilling.includes(id) || entities.get(id, C.Soldier)?.onDuty === true;
  let more = waiting.length - jobs.workersWithLabor(LABOR).filter((id) => !soldier(id) && fit(id) && !inHand(id)).length;
  const chief = (id: EntityId): number => (entities.get(id, C.Title)?.title === 'chief_medic' ? 0 : 1);
  for (const id of able.filter((m) => !called.has(m)).sort((m, n) => chief(m) - chief(n))) {
    if (more <= 0) break;
    called.add(id);
    more -= 1;
  }
  return called;
}
