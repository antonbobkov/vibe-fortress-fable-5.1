/**
 * 16 § Squads, a medic leaves the drill (T-1629): a drill is not a fight, so a soldier that only trains goes to a
 * patient when no medic off duty is free for the treatment that waits, and is back at the drill once it is done.
 */
import { C, type Squad, type SquadOrder } from '@core/components';
import type { ReaderSetLike } from '@core/system';
import type { Alert, EntityId, Tick } from '@core/types';
import { bleedsOn } from '@systems/health/wounds';
import type { JobsReader } from '@systems/jobs';
import { estDistance } from '@systems/jobs/assign';
import { CALLED_FROM_POST_TICKS, PERCEPTION_RADIUS } from './constants';
import type { CombatReader } from './reader';
import { isOnStationShift } from './training';

const LABOR = 'medicine';
/** What a medic does for a patient (17 § Patients and hospitals), the most urgent first. */
const TREATMENTS: readonly string[] = ['stop_bleeding', 'set_bone', 'suture', 'clean_wound', 'dress_burn', 'wash_patient', 'diagnose', 'give_crutch'];
/** Behaviors in which a dwarf takes no job now. */
const AWAY: ReadonlySet<string> = new Set(['need', 'patient', 'flee', 'retreat']);
const NOBODY: ReadonlySet<EntityId> = new Set();

const unasked = (order: SquadOrder): boolean => order.kind === 'kill' && order.unasked === true;

/** The squad without the orders nobody gave it (§ Squads, a beast at one of ours): what it would be at. */
export function asOrdered<S extends Squad>(squad: S): S {
  return squad.orders.some(unasked) ? { ...squad, orders: squad.orders.filter((o) => !unasked(o)) } : squad;
}

/** Whether a member of the squad would now be on duty for its training alone: `train`, a calm alert, no order, no patrol, nobody to stand by, and no station shift. */
export function drillsOnly(squad: Squad, id: EntityId, alert: Alert, tick: Tick): boolean {
  return squad.mode === 'train' && alert === 'calm' && squad.modeBefore === undefined && squad.orders.length === 0 && squad.standBy === undefined &&
    (squad.patrol ?? []).length === 0 && !isOnStationShift(squad, id, tick);
}

/** Whether a foe inside the doors, or who fights one of his squad, wants him now: that is no drill, and he stays on duty for it. */
function wanted(readers: ReaderSetLike, id: EntityId): boolean {
  const call = readers.has('16') ? readers.of<Partial<CombatReader>>('16').foeWants?.(id) : undefined;
  return call === 'up' || call === 'near';
}

/**
 * Who of the drilling soldiers is off duty for a patient: each who has a treatment in hand, the Chief medic while a
 * diagnosis waits for her, and one more for each patient nobody treats beyond the medics off duty who are free for
 * them: the Chief medic first, then the others in the squads' order. One whom a foe wants ({@link wanted}) only for the treatment he has in hand.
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
  const medics = (s: Squad): EntityId[] => s.members.filter((id) => drillsOnly(s, id, alert, tick) && entities.alive(id) && jobs.laborEnabled(id, LABOR));
  const drilling = squads.flatMap(medics);
  // A squad that has left its drill for a beast by itself leaves her the treatment she has in hand, and calls her to no other.
  const out = squads.filter((s) => s.orders.some(unasked)).flatMap((s) => medics(asOrdered(s)));
  if (drilling.length === 0 && out.length === 0) return NOBODY;
  const called = new Set([...drilling, ...out].filter(inHand));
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
  const able = drilling.filter((id) => !called.has(id) && fit(id) && !wanted(readers, id));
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

/**
 * 16 § Squads, *A medic leaves the post* (T-1815): who of the soldiers at a post (`posted`), under any order or alert, is off
 * duty for one who bleeds to death with nobody to bind him: the nearest medic among them who fights nobody and sees no
 * foe, once the bandaging has waited `CALLED_FROM_POST_TICKS`, and until it is on.
 */
export function medicsFromPost(readers: ReaderSetLike, posted: readonly EntityId[]): ReadonlySet<EntityId> {
  if (posted.length === 0 || !readers.has('11') || !readers.has('16')) return NOBODY;
  const { entities, map } = readers;
  const patients = entities.with(C.Patient);
  if (patients.length === 0) return NOBODY;
  const jobs = readers.of<JobsReader>('11');
  const called = new Set<EntityId>();
  for (const patient of patients) {
    const state = jobs.stateByKey(`stop_bleeding:${patient}`);
    if (state === null || state === 'blocked' || state === 'done' || state === 'cancelled') continue;
    const job = jobs.byKey(`stop_bleeding:${patient}`);
    const pos = entities.get(patient, C.Position);
    if (job === undefined || pos === undefined) continue;
    // One of them who has it in hand goes on until it is on, or until a foe is in his sight.
    if (job.workerId !== 0) {
      if (posted.includes(job.workerId) && quietFor(readers, job.workerId)) called.add(job.workerId);
      continue;
    }
    if (readers.calendar.tick - job.createdTick < CALLED_FROM_POST_TICKS || jobs.partyByPatient(patient) > 0 || !quietFor(readers, patient)) continue;
    if (!bleedsOn(entities.get(patient, C.Body))) continue;
    let best: EntityId = 0;
    let bestD = Infinity;
    for (const id of posted) {
      const at = entities.get(id, C.Position);
      if (id === patient || called.has(id) || at === undefined || !entities.alive(id) || !jobs.laborEnabled(id, LABOR)) continue;
      if (entities.get(id, C.Body)?.conscious === false || entities.has(id, C.Patient) || AWAY.has(entities.get(id, C.Brain)?.behavior ?? '')) continue;
      const d = estDistance(at, pos);
      if (d >= bestD || (entities.get(id, C.Soldier)?.targetId ?? 0) !== 0 || !quietFor(readers, id)) continue;
      if (!readers.pathing.reachable(map.index(at.x, at.y, at.z), map.index(pos.x, pos.y, pos.z), 'walker')) continue;
      best = id;
      bestD = d;
    }
    if (best !== 0) called.add(best);
  }
  return called;
}

/** Whether no foe that is awake, and neither hidden nor caged, is within sight's reach of a dwarf. */
export function quietFor(readers: ReaderSetLike, id: EntityId): boolean {
  const { entities, map, spatial } = readers;
  const p = entities.get(id, C.Position);
  if (p === undefined) return false;
  const combat = readers.of<CombatReader>('16');
  return !spatial.inRadius(map.index(p.x, p.y, p.z), PERCEPTION_RADIUS, 'creature').some((foe) => {
    const q = entities.get(foe, C.Position);
    return foe !== id && q !== undefined && Math.abs(q.z - p.z) <= 2 && entities.alive(foe) && combat.isHostile(id, foe) && entities.get(foe, C.Body)?.conscious !== false &&
      entities.get(foe, C.Hostile)?.stealthed !== true && (entities.get(foe, C.Creature)?.cagedIn ?? 0) === 0;
  });
}
