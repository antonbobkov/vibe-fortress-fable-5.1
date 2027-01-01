/**
 * 16 § Squads, standing by the wounded (T-1603): a squad that is out does not leave one of its own lying in the
 * open. One of it carries him home when 17 has him carried, and until then it stays by him, for one watch at most.
 */
import { C, type Squad } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import type { EntityStore } from '@core/entities';
import type { ReaderSetLike, TickContext } from '@core/system';
import type { Alert, EntityId, Tick } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import { WATCH_HOURS } from '@systems/dwarves/constants';
import { awaitsBandage, goesHome, liesUnderFire, roofTile } from '@systems/health/wounds';
import type { JobsReader } from '@systems/jobs';
import { bearsIn } from './carry-in';
import { STAND_BY_TILES } from './constants';
import type { TargetManager } from './targets';

type StandBy = NonNullable<Squad['standBy']>;

function outdoors({ entities, map }: ReaderSetLike, id: EntityId): boolean {
  const p = entities.get(id, C.Position);
  return p !== undefined && map.isOutdoor(map.index(p.x, p.y, p.z));
}

/** Whether two creatures are on one level within some tiles of each other. */
function within({ entities }: ReaderSetLike, a: EntityId, b: EntityId, tiles: number): boolean {
  const p = entities.get(a, C.Position);
  const q = entities.get(b, C.Position);
  return p !== undefined && q !== undefined && p.z === q.z && Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) <= tiles;
}

/** Whether a member lies hurt out in the open, and not in his bed: unconscious, or bleeding from a wound nobody has bandaged. */
function liesOut(view: ReaderSetLike, id: EntityId): boolean {
  const { entities, map } = view;
  const patient = entities.get(id, C.Patient);
  if (!entities.alive(id) || patient === undefined || !outdoors(view, id)) return false;
  const bed = patient.bedId !== 0 && view.has('14') ? view.of<BuildingsReader>('14').get(patient.bedId) : undefined;
  const p = entities.get(id, C.Position);
  if (p !== undefined && bed?.origin === map.index(p.x, p.y, p.z)) return false;
  const body = entities.get(id, C.Body);
  return body !== undefined && (!body.conscious || body.parts.some((p) => p.wounds.some((w) => w.bleed > 0 && !w.bandaged)));
}

/** Whether a member is fit to stay out: on duty in the open, on its feet, no patient, and not bitten by the cold since the squad began to stand by. */
function fit(view: ReaderSetLike, id: EntityId, since: Tick): boolean {
  const { entities } = view;
  const body = entities.get(id, C.Body);
  return entities.get(id, C.Soldier)?.onDuty === true && entities.alive(id) && body?.conscious === true && !entities.has(id, C.Patient) && outdoors(view, id) &&
    !body.parts.some((p) => p.wounds.some((w) => w.type === 'frost' && w.createdTick >= since));
}

/** Whether a member stands by its squad's wounded now: every one who is fit. */
export function standsBy(view: ReaderSetLike, squad: Pick<Squad, 'standBy'>, id: EntityId): boolean {
  const s = squad.standBy;
  return s !== undefined && s.over !== true && id !== s.memberId && fit(view, id, s.since);
}

/** Whether a member is off duty to carry the squad's wounded home: once 17 has made the carry its own, and until he is in his bed. */
export function carriesHome(readers: ReaderSetLike, squad: Pick<Squad, 'standBy'>, id: EntityId): boolean {
  if (!readers.has('11')) return false;
  const jobs = readers.of<JobsReader>('11');
  const s = squad.standBy;
  if (s?.bearerId === id && jobs.byKey(`carry_patient:${s.memberId}`)?.data['assignedWorker'] === id) return true;
  // § Squads, brought in: one of another squad, it may be.
  const borne = bearsIn(readers, id);
  const carry = borne === 0 ? undefined : jobs.byKey(`carry_patient:${borne}`);
  // He stays at his post till the doors stand open, and the carry can be taken up.
  if (carry?.data['assignedWorker'] === id && carry.state !== 'blocked') return true;
  const job = jobs.get(readers.entities.get(id, C.Worker)?.jobId ?? 0);
  return job?.data['assignedWorker'] === id && jobs.carrierOf(job.target.ref) === id;
}

/** Whether every squad belongs at its post: a `hearth` alert, or a raider about who is neither hidden, caged nor a great beast let be. */
function calledHome(entities: EntityStore, alert: Alert): boolean {
  if (alert === 'hearth') return true;
  for (const id of entities.with(C.Hostile)) {
    const h = entities.get(id, C.Hostile);
    if (h !== undefined && h.partyId !== 0 && !h.stealthed && h.quiet !== true && entities.has(id, C.Position) &&
      (entities.get(id, C.Creature)?.cagedIn ?? 0) === 0) return true;
  }
  return false;
}

/**
 * One tick of a squad's standing by: whom it stands by, since when, and who of it is to carry him home. In somebody's
 * arms he lies out no more, and the squad is free, or stands by the next.
 */
export function stepStandBy(ctx: TickContext, squad: Squad, alert: Alert, targets: TargetManager): void {
  const entities = ctx.world.entities as EntityStore;
  const view = ctx.readers;
  const was = squad.standBy;
  if (was === undefined && !squad.members.some((m) => entities.has(m, C.Patient))) return;
  const jobs = view.has('11') ? view.of<JobsReader>('11') : null;
  const lies = (m: EntityId): boolean => liesOut(view, m) && (jobs?.carrierOf(m) ?? 0) === 0;
  const mine = squad.members.filter((m) => (was !== undefined || entities.get(m, C.Soldier)?.onDuty === true) && lies(m));
  // T-1606: with two down, the one who lies still comes before the one on his way home.
  const still = (m: EntityId): boolean => entities.get(m, C.Body)?.conscious === false || !goesHome(view, m, ctx.tick);
  const kept = was !== undefined && lies(was.memberId) ? was.memberId : undefined;
  const who = kept !== undefined && (was?.over === true || still(kept)) ? kept : mine.find(still) ?? kept ?? mine[0];
  // Nobody stands still in a line of fire: he is fetched out of it by 17's rules, and the squad fights or goes to its post.
  if (who === undefined || calledHome(entities, alert) || liesUnderFire(view, who)) {
    delete squad.standBy;
    return;
  }
  const same = was?.memberId === who;
  // One watch for both of them: from the one who walks to the one who lies, it goes on.
  const since = was !== undefined && kept !== undefined ? was.since : ctx.tick;
  if (was === undefined && !squad.members.some((m) => m !== who && fit(view, m, since))) return;
  const over = same && (was.over === true || ctx.tick - since >= WATCH_HOURS * TICKS_PER_HOUR);
  const next: StandBy = { memberId: who, since, ...(over ? { over } : {}) };
  const bearerId = over || jobs === null ? undefined : bearerFor(ctx, view, squad, next, same ? was.bearerId : undefined, jobs, targets);
  if (bearerId !== undefined) next.bearerId = bearerId;
  if (!same || was.over !== next.over || was.bearerId !== bearerId) squad.standBy = next;
}

/** Who of the squad carries its fallen home (17 § Patients and hospitals, *The carry*): the first beside him who can, once the carry may begin and no fight is on. */
function bearerFor(ctx: TickContext, view: ReaderSetLike, squad: Squad, s: StandBy, now: EntityId | undefined, jobs: JobsReader, targets: TargetManager): EntityId | undefined {
  const { entities } = view;
  const who = s.memberId;
  if (entities.get(who, C.Body)?.conscious !== false || ((entities.get(who, C.Patient)?.bedId ?? 0) === 0 && roofTile(ctx.readers, who) < 0) || awaitsBandage(ctx.readers, who, ctx.tick)) return undefined;
  const job = jobs.byKey(`carry_patient:${who}`);
  if (job?.state === 'blocked') return undefined;
  if (now !== undefined) {
    const behavior = entities.get(now, C.Brain)?.behavior;
    if (squad.members.includes(now) && entities.alive(now) && !entities.has(now, C.Patient) && (behavior === 'duty' || behavior === 'work') && within(view, now, who, STAND_BY_TILES + 1)) return now;
  }
  // Somebody else has come for him already.
  if (job !== undefined && job.workerId !== 0 && within(view, job.workerId, who, STAND_BY_TILES)) return undefined;
  if (squad.members.some((m) => m !== who && targets.targetOf(m) !== 0)) return undefined;
  const canWork = ctx.readers.has('17') ? ctx.readers.of<{ canWork(id: EntityId): boolean }>('17') : null;
  return squad.members.find((m) => m !== who && m !== now && fit(view, m, s.since) && entities.get(m, C.Brain)?.behavior === 'duty' &&
    within(view, m, who, STAND_BY_TILES) && jobs.laborEnabled(m, 'hauling') && canWork?.canWork(m) !== false);
}
