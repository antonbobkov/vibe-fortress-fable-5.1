/**
 * Why nobody has taken an open job (`panels.md` § Jobs, `11` § Assignment): the line the Jobs panel
 * writes under the list for a job open more than a day, and the words any panel can give for a job
 * that waits (the Add order panel's placed workshop whose build nobody starts).
 *
 * It reads the dwarves who could take the job, as 11's assignment offers it: those with its labor
 * (or the one dwarf it is for), less the soldiers on duty, the hurt and those sheltering under the
 * Hearth alert. When none of the rest holds the tool the job needs, no tool of that kind is free, and
 * one who cannot use it now holds it, the job waits for that tool (11 § Assignment: a dwarf without
 * the tool leaves the job to one who carries it). So it does when every one of the rest without the
 * tool leaves the job to its holders (11's `jobs.leavesForTool`) and no holder is free to take it,
 * whatever the holders are doing (at a job, asleep, eating). Of the rest, priority is strict, so a job waits while more
 * urgent jobs are open to them, while jobs of its own priority lie nearer them (11 takes the nearest
 * first) or are hauls that have waited longer, or while every one of them is at another job. A free dwarf who has
 * not taken it is out of reach of it, at a need, or kept from it by something the panel does not see.
 *
 * Presentation only: every function reads, none writes.
 */

import { C } from '@core/components';
import { PRIORITY_DEFAULT, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { Designation } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import type { CombatReader } from '@systems/combat';
import type { DwarvesReader } from '@systems/dwarves';
import type { ForagingReader } from '@systems/foraging';
import type { HealthReader } from '@systems/health';
import type { ItemsReader } from '@systems/items';
import type { Job, JobsReader } from '@systems/jobs';
import { estDistance } from '@systems/jobs/assign';
import type { BuildingsReader } from '@systems/buildings';
import { DIGGING, FACE_STAY_TILES, FAR_FACE_STEPS, HAUL_WAIT_DAYS } from '@systems/jobs/constants';
import { jobKey } from '@systems/terrain';
import { JOB_THREAT_FLIGHTS, TOOL_LINE_DAYS, TOOL_LINE_FEW, TOOL_LINE_JOBS } from './constants';
import { capitalize, freesSoldier, jobBlockText, jobThreatText, listText, nothingToStandOn, noWayText, SURROUND, threatAtText, underWaterText, type MessageEnv } from './messages';
import { activityLabel } from './panels/units';

/** Why an open job waits, most decisive first. */
export type JobWaitReason = 'no_labor' | 'party' | 'on_duty' | 'hurt' | 'maimed' | 'armed' | 'sheltering' | 'lever' | 'away' | 'fled' | 'tool_held' | 'tool_short' | 'ahead' | 'nearer' | 'busy' | 'unreachable' | 'needs' | 'kept_by_threat' | 'hand' | 'not_taken';

export interface JobWait {
  readonly reason: JobWaitReason;
  /** `away`: some of them are in shelter under the Hearth alert. */
  readonly shut?: boolean;
  readonly text: string;
}

/** The labor a job needs: its own `labor` (a build names its building's), else its type's; '' for none (an inspired work's `none` too). */
export function jobLabor(env: Omit<MessageEnv, 'strings' | 'readers'>, job: Pick<Job, 'type' | 'data'>): string {
  const own = job.data['labor'];
  if (typeof own === 'string') return own;
  const labor = env.registry.table<{ id: string; labor?: string }>('jobTypes').byIndex(job.type)?.labor ?? '';
  return labor === 'none' ? '' : labor;
}

/**
 * Why a job waits, in words: an open job's {@link jobWait}, a blocked job's reason as the Jobs panel
 * gives it under the list; null for a job someone holds, or an open job with no labor.
 */
export function jobWaitText(env: MessageEnv, job: Job): string | null {
  if (job.state === 'open') {
    const wait = jobWait(env, job);
    const far = wait === null || isShut(wait) ? '' : farDigText(env, job);
    return wait === null || far === '' ? wait?.text ?? null : `${wait.text} ${far}`;
  }
  if (job.state === 'blocked' && job.blockedReason !== null) return jobBlockText(env, job).long;
  return null;
}

/** Whether it waits for the alert and for nothing else that could be done about it: how far it is says nothing then. */
const isShut = (wait: JobWait): boolean => wait.reason === 'sheltering' || (wait.reason === 'away' && wait.shut === true);

/** How many tiles a dwarf walks in an hour, on the ways of a hall. */
export const TILES_AN_HOUR = 8;

/** The last answer of {@link farDigText}, kept for its hour: Look asks at every frame. */
const farKept = new WeakMap<ReaderSet, { readonly key: string; readonly text: string }>();

/**
 * `panels.md` § Jobs, *Far to dig* (T-1808): of a tile to be dug that has waited more than a day, eight hours' walk
 * or more from the hall: how far it is, and what near it would keep its diggers below; else ''.
 */
export function farDigText(env: MessageEnv, job: Job): string {
  const { readers, strings: s } = env;
  if (readers.calendar.tick - job.createdTick < TICKS_PER_DAY || !readers.has('14') || !readers.has('pathing')) return '';
  if (!DIGGING.includes(env.registry.table<{ id: string }>('jobTypes').byIndex(job.type)?.id ?? '')) return '';
  const buildings = readers.of<BuildingsReader>('14');
  const hall = buildings.hearthHallTiles()[0];
  if (hall === undefined) return '';
  const key = `${job.id}|${Math.floor(readers.calendar.tick / TICKS_PER_HOUR)}|${readers.pathing.connectivityRevision()}`;
  const kept = farKept.get(readers);
  if (kept?.key === key) return kept.text;
  const say = (text: string): string => { farKept.set(readers, { key, text }); return text; };
  const stand = readers.of<JobsReader>('11').standTiles(job.id).find((t) => readers.pathing.reachable(t, hall, 'walker'));
  const steps = stand === undefined ? -1 : readers.pathing.wayLength(stand, hall, 'walker');
  if (stand === undefined || steps < FAR_FACE_STEPS) return say('');
  const { map } = readers;
  const at = map.unpack(jobTile(env, job));
  const near = (t: TileIndex): boolean => t >= 0 && estDistance(map.unpack(t), at) <= FACE_STAY_TILES;
  const built = (tag: string): boolean => buildings.byTag(tag).some((id) => { const b = buildings.get(id); return b?.state === 'built' && near(b.origin); });
  const items = readers.has('13') ? readers.of<ItemsReader>('13') : null;
  const drink = items?.findItem({ category: 'drink' }, stand) ?? 0;
  const lacks = [
    ...(drink !== 0 && near(items?.tileOf(drink) ?? -1) ? [] : ['drink']),
    ...(built('sleep') ? [] : ['beds']),
    ...(built('sit') ? [] : ['seats']),
  ].map((what) => s.get(`ui.far_dig.${what}`));
  const hours = Math.round(steps / TILES_AN_HOUR);
  return say(lacks.length === 0 ? s.get('ui.far_dig.far', { hours }) : s.get('ui.far_dig.camp', { hours, list: capitalize(listText(s, lacks, 'and')) }));
}

/**
 * What Look says under a designation nobody can work on yet (`11` § Player-facing behavior): why its
 * job is blocked, as the Jobs panel says it, that no free dwarf can reach it, that who would work on it
 * is in shelter under the Hearth alert or flees what is there, or how far it is to dig ({@link farDigText}); '' for any other.
 */
export function designationWait(env: MessageEnv, tile: TileIndex): string {
  const { readers, strings } = env;
  if (!readers.has('11') || !readers.has('pathing')) return '';
  const job = readers.of<JobsReader>('11').byKey(jobKey(readers.map.designationAt(tile), tile));
  if (job === undefined) return '';
  if (job.state === 'open') {
    const wet = underWaterText(env, job);
    if (wet !== null) return wet.long;
    const own = readers.of<JobsReader>('11').workersWithLabor(jobLabor(env, job));
    if (own.length === 0) return farDigText(env, job);
    const alert = readers.has('16') && readers.of<CombatReader>('16').alert() === 'hearth';
    const reached = own.some((id) => canReach(env, id, tile));
    if (reached && !alert) return fledText(env, job) ?? farDigText(env, job);
    const wait = jobWait(env, job);
    if (wait !== null && isShut(wait)) return wait.text;
    if (reached) return fledText(env, job) ?? farDigText(env, job);
    return wait?.reason === 'unreachable' ? wait.text : '';
  }
  if (job.state === 'claimed' || job.state === 'fetching' || job.state === 'travelling') return farDigText(env, job);
  if (job.state !== 'blocked' || job.blockedReason === null) return '';
  // A dig among others that are to be dug first, as the rows of a room are.
  if (job.blockedReason === 'unreachable' && nothingToStandOn(env, job)) {
    const { map } = readers;
    const { x, y, z } = map.unpack(tile);
    if (SURROUND.some(([dx, dy]) => (dx !== 0 || dy !== 0) && map.inBounds(x + dx, y + dy, z) && map.designationAt(map.index(x + dx, y + dy, z)) !== Designation.None)) return strings.get('ui.jobs.reason_long.in_turn');
  }
  return capitalize(jobBlockText(env, job).long);
}

/** The tile a job is done at or beside: its target tile, its anchor, its building's origin, or its creature's or item's tile. */
function jobTile(env: MessageEnv, job: Job): TileIndex {
  if (job.target.kind === 'tile') return job.target.ref;
  const anchor = job.data['anchorTile'];
  if (typeof anchor === 'number') return anchor;
  const building = env.readers.entities.get(job.target.ref, C.Building);
  if (building) return building.origin;
  const p = env.readers.entities.get(job.target.ref, C.Position);
  return p === undefined ? -1 : env.readers.map.index(p.x, p.y, p.z);
}

/** Whether the job can be worked from a tile of the hearth hall, where the Hearth alert lets them work. */
function inHall(env: MessageEnv, job: Job): boolean {
  if (!env.readers.has('14')) return false;
  const hall = new Set(env.readers.of<BuildingsReader>('14').hearthHallTiles());
  return env.readers.of<JobsReader>('11').standTiles(job.id).some((t) => hall.has(t));
}

/** 11 § Blocking and retry: every place to stand for it is under water, as why it waits; null otherwise. */
function underWaterWait(env: MessageEnv, job: Job): JobWait | null {
  const wet = underWaterText(env, job);
  return wet === null ? null : { reason: 'unreachable', text: wet.long };
}

/** Whether none of `workers` can walk to a tile the job is done from. */
function cutOff(env: MessageEnv, job: Job, workers: readonly EntityId[]): boolean {
  if (!env.readers.has('pathing')) return false;
  const { map, entities, pathing } = env.readers;
  const stands = env.readers.of<JobsReader>('11').standTiles(job.id);
  return !workers.some((id) => {
    const pos = entities.get(id, C.Position);
    return pos !== undefined && stands.some((t) => pathing.reachable(map.index(pos.x, pos.y, pos.z), t, 'walker'));
  });
}

/** Whether a dwarf can walk to the job's tile or beside it (a dig's rock, a build's footprint). */
function canReach(env: MessageEnv, from: EntityId, tile: TileIndex): boolean {
  if (!env.readers.has('pathing') || tile < 0) return true;
  const pos = env.readers.entities.get(from, C.Position);
  if (pos === undefined) return false;
  const map = env.readers.map;
  const start = map.index(pos.x, pos.y, pos.z);
  const tx = tile % map.w;
  const ty = Math.floor(tile / map.w) % map.h;
  const tz = Math.floor(tile / (map.w * map.h));
  for (let dz = -1; dz <= 1; dz += 1) {
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const x = tx + dx; const y = ty + dy; const z = tz + dz;
        if (x < 0 || y < 0 || z < 0 || x >= map.w || y >= map.h || z >= map.d) continue;
        if (dz !== 0 && (dx !== 0 || dy !== 0)) continue;
        if (env.readers.pathing.reachable(start, map.index(x, y, z), 'walker')) return true;
      }
    }
  }
  return false;
}

/**
 * Why nobody has taken an open job (`panels.md` § Jobs): no dwarf has its labor; every one who has it
 * is on duty, hurt or in shelter; more urgent jobs are open to them; every one is at another job;
 * no free one can reach it; the free ones are eating, drinking or asleep; or none of those (a skill,
 * a tool another holds, a danger near it). Null for a job that is not open or needs no labor.
 */
export function jobWait(env: MessageEnv, job: Job): JobWait | null {
  if (job.state !== 'open' || !env.readers.has('11')) return null;
  const s = env.strings;
  const jobs = env.readers.of<JobsReader>('11');
  const laborId = jobLabor(env, job);
  const laborRow = laborId === '' ? undefined : env.registry.table<{ id: string; name: string }>('labors').byId(laborId);
  if (laborRow === undefined) return null;
  const labor = laborRow.name.toLowerCase();
  const name = (id: EntityId): string => env.readers.entities.get(id, C.Creature)?.name ?? '';
  const assigned = typeof job.data['assignedWorker'] === 'number' ? job.data['assignedWorker'] : 0;
  const withLabor = jobs.workersWithLabor(laborId).filter((id) => env.readers.entities.alive(id));
  // 09 § Hunting, *What fights back*: a hunt is asked of those who may go on it (with none it is blocked `no_hunter` within the hour).
  const quarry = typeof job.data['animal'] === 'number' && laborId === 'hunting' && env.readers.has('09') ? job.data['animal'] : 0;
  const may = quarry === 0 ? withLabor : withLabor.filter((id) => env.readers.of<ForagingReader>('09').mayHunt(id, quarry));
  const workers = assigned !== 0 ? withLabor.filter((id) => id === assigned) : may.length > 0 ? may : withLabor;
  if (workers.length === 0) {
    return assigned !== 0 && env.readers.entities.alive(assigned)
      ? { reason: 'no_labor', text: s.get('ui.job_wait.no_labor_for', { name: name(assigned), labor }) }
      : { reason: 'no_labor', text: s.get('ui.job_wait.no_labor', { labor }) };
  }
  const one = workers.length === 1;
  const first = workers[0] as EntityId;
  const form = assigned !== 0 ? 'for' : one ? 'one' : 'many';
  const who = s.get(`ui.job_wait.who.${form}`, { name: name(first), n: workers.length, labor });
  const whom = s.get(`ui.job_wait.whom.${form}`, { name: name(first), n: workers.length, labor });
  const number = one ? 'one' : 'many';
  const say = (reason: JobWaitReason, params: Readonly<Record<string, string | number>> = {}): JobWait =>
    ({ reason, text: s.get(`ui.job_wait.${reason}.${number}`, { who, whom, labor, ...params }) });

  const combat = env.readers.has('16') ? env.readers.of<CombatReader>('16') : null;
  const health = env.readers.has('17') ? env.readers.of<HealthReader>('17') : null;
  const dwarves = env.readers.has('10') ? env.readers.of<DwarvesReader>('10') : null;
  // 17 § Patients and hospitals, *A party by the patient*: nobody sets out for it, sheltering or not.
  const foes = job.producer === 'health' && job.target.kind === 'entity' ? jobs.partyByPatient(job.target.ref) : 0;
  if (foes > 0) return { reason: 'party', text: s.get('ui.job_wait.party', { n: foes }) };
  const noWay = (among: readonly EntityId[]): JobWait => {
    const why = noWayText(env, job, among);
    return { reason: 'unreachable', text: why === null ? s.get('ui.job_wait.unreachable', { labor }) : s.get('ui.job_wait.unreachable_why', { labor, why }) };
  };
  // 11 § Assignment, a lever under the Hearth alert: somebody of the shelter goes out to it, or it says why nobody does.
  const lever = jobs.leverWay(job.id);
  if (lever === 'shut') return noWay(workers);
  if (lever !== null) return { reason: 'lever', text: s.get(`ui.job_wait.lever.${lever}`) };
  let duty = 0; let hurt = 0; let maimed = 0; let armed = 0; let sheltering = 0;
  // Under the Hearth alert whoever eats or sleeps in the shelter is in it as well, and what he does there comes to an end without this job.
  const alert = combat?.alert() === 'hearth';
  const tended = alert && jobs.careUnderAlert(job.id);
  const outside = alert && DIGGING.includes(jobs.typeOf(job.id) ?? '') && !inHall(env, job);
  const available: EntityId[] = [];
  for (const id of workers) {
    const behavior = dwarves?.behavior(id) ?? '';
    if (combat?.onDuty(id) === true) duty += 1;
    else if ((health !== null && (!health.isConscious(id) || health.isPatient(id))) || behavior === 'patient') hurt += 1;
    else if (health?.canWork(id) === false) maimed += 1;
    else if (jobs.armedOtherwise(job.id, id)) armed += 1;
    else if (!tended && (behavior === 'retreat' || (alert && (outside || jobs.forWorker(id) === undefined) && dwarves?.isUnsheltered(id) !== true))) sheltering += 1;
    else available.push(id);
  }
  if (available.length === 0) {
    if (duty === workers.length) return say('on_duty', { free: capitalize(freesSoldier(env, workers)) });
    if (hurt === workers.length) return say('hurt');
    if (maimed === workers.length) return assigned === 0 ? say('maimed') : { reason: 'maimed', text: s.get('ui.job_wait.maimed_for', { name: name(first) }) };
    if (armed > 0 && duty + armed === workers.length) return say('armed');
    if (sheltering === workers.length) return say('sheltering');
    return sheltering > 0
      ? { reason: 'away', shut: true, text: s.get('ui.job_wait.away_shelter', { whom }) }
      : { reason: 'away', text: s.get('ui.job_wait.away', { whom, labor }) };
  }

  // The way there was cut after the job was made: no work of theirs that comes first brings one of them to it.
  if (quarry === 0 && cutOff(env, job, available)) return underWaterWait(env, job) ?? noWay(available);

  // 11 § Assignment, A bench keeps its hand.
  const hand = Number(job.data['hand'] ?? 0);
  if (hand !== 0 && env.readers.calendar.tick < Number(job.data['handUntil'])) return { reason: 'hand', text: s.get('ui.job_wait.hand', { name: name(hand) }) };

  // 11 § Job steps: a job that threats interrupted `JOB_THREAT_FLIGHTS` times within the day, its hostile alive.
  const fled = fledText(env, job);
  if (fled !== null) return { reason: 'fled', text: fled };

  const held = toolHeld(env, job, workers, available) ?? (assigned === 0 ? toolShort(env, job, workers, available) : null);
  if (held !== null) return held;

  // Priority is strict (11 § Assignment): a job more urgent than this one, open to any of them, comes first.
  const effective = (j: Pick<Job, 'priority' | 'type' | 'data'>): number => {
    const l = jobLabor(env, j);
    return j.priority + (l === '' ? PRIORITY_DEFAULT : jobs.laborPriority(l)) - PRIORITY_DEFAULT;
  };
  const mine = effective(job);
  const openTo = new Map<string, boolean>();
  let ahead = 0;
  for (const other of jobs.list('open')) {
    if (other.id === job.id || effective(other) >= mine) continue;
    const l = jobLabor(env, other);
    if (l === '') continue;
    const only = typeof other.data['assignedWorker'] === 'number' ? other.data['assignedWorker'] : 0;
    if (only !== 0) { if (available.includes(only) && jobs.laborEnabled(only, l)) ahead += 1; continue; }
    let open = openTo.get(l);
    if (open === undefined) { open = available.some((id) => jobs.laborEnabled(id, l)); openTo.set(l, open); }
    if (open) ahead += 1;
  }
  if (ahead > 0) {
    const count = s.get(ahead === 1 ? 'ui.job_wait.jobs.one' : 'ui.job_wait.jobs.many', { n: ahead });
    return { reason: 'ahead', text: s.get('ui.job_wait.ahead', { jobs: count, whom }) };
  }
  const near = nearer(env, job, mine, effective, available);
  if (near > 0) {
    const days = jobs.waited(job.id) === undefined ? '' : 'haul.';
    return { reason: 'nearer', text: s.get(`ui.job_wait.nearer.${days}${near === 1 ? 'one' : 'many'}`, { n: near, whom, days: HAUL_WAIT_DAYS }) };
  }
  // 11 § Blocking and retry: every place to stand for it is under water.
  const wet = underWaterWait(env, job);
  if (wet !== null) return wet;
  const free = available.filter((id) => jobs.forWorker(id) === undefined);
  if (free.length === 0) return say('busy');
  const tile = jobTile(env, job);
  if (!free.some((id) => canReach(env, id, tile))) return noWay(free);
  if (free.every((id) => { const b = dwarves?.behavior(id) ?? ''; return b === 'need' || b === 'social'; })) {
    return { reason: 'needs', text: s.get(`ui.job_wait.needs.${free.length === available.length ? number : 'many'}`, { who, whom, labor }) };
  }
  // 11 § Assignment: every free one keeps clear of a remembered hostile near the job.
  if (dwarves !== null && free.every((id) => jobs.keptByThreat(job.id, id))) {
    const first = free[0] as EntityId;
    const hostile = dwarves.avoidedThreat(first) || dwarves.fledFrom(first);
    const at = env.readers.entities.get(hostile, C.Position);
    const last = dwarves.avoidedThreatTile(first);
    const tile = last >= 0 || at === undefined ? last : env.readers.map.index(at.x, at.y, at.z);
    if (hostile !== 0 && tile >= 0) {
      return { reason: 'kept_by_threat', text: s.get(`ui.job_wait.kept_by_threat.${free.length === 1 ? 'one' : 'many'}`, { name: name(first), n: free.length, labor, what: threatAtText(env, hostile, tile) }) };
    }
  }
  const idle = free.length === 1 ? 'one' : 'many';
  return { reason: 'not_taken', text: s.get(`ui.job_wait.not_taken.${idle}`, { name: name(free[0] as EntityId), n: free.length, labor }) };
}

/**
 * 11 § Assignment sorts the jobs of one priority by distance, so a job waits while jobs of its own
 * effective priority lie nearer the dwarves who could take it: the open jobs of that priority, open
 * to one of them by labor (or for one of them), whose tile is nearer that dwarf than this job's is,
 * by the assignment's own estimate (`estDistance`). A dwarf with no tile counts no job nearer. Among hauls the
 * one that has waited longer comes first, and only then the nearer (11 § Assignment, *A haul that has waited*).
 */
function nearer(env: MessageEnv, job: Job, mine: number, effective: (j: Pick<Job, 'priority' | 'type' | 'data'>) => number, available: readonly EntityId[]): number {
  const jobs = env.readers.of<JobsReader>('11');
  const map = env.readers.map;
  const at = (tile: TileIndex): { x: number; y: number; z: number } => ({ x: tile % map.w, y: Math.floor(tile / map.w) % map.h, z: Math.floor(tile / (map.w * map.h)) });
  const here = jobTile(env, job);
  if (here < 0) return 0;
  const origins: { id: EntityId; pos: { x: number; y: number; z: number }; far: number }[] = [];
  for (const id of available) {
    const pos = env.readers.entities.get(id, C.Position);
    if (pos === undefined) continue;
    origins.push({ id, pos, far: estDistance(pos, at(here)) });
  }
  if (origins.length === 0) return 0;
  let count = 0;
  const waited = jobs.waited(job.id) ?? 0;
  for (const other of jobs.list('open')) {
    if (other.id === job.id || effective(other) !== mine) continue;
    const longer = (jobs.waited(other.id) ?? 0) - waited;
    if (longer < 0) continue;
    const l = jobLabor(env, other);
    if (l === '') continue;
    const only = typeof other.data['assignedWorker'] === 'number' ? other.data['assignedWorker'] : 0;
    const tile = jobTile(env, other);
    if (tile < 0) continue;
    const there = at(tile);
    if (origins.some((o) => (only === 0 || only === o.id) && jobs.laborEnabled(o.id, l) && (longer > 0 || estDistance(o.pos, there) < o.far))) count += 1;
  }
  return count;
}

/** The item category of a job's tool, as 11 searches for it; absent for no tool or one the panel does not name. */
export const TOOL_CATEGORY: Readonly<Record<string, string>> = { pick: 'tool/pick', axe: 'tool/axe', ranged: 'weapon/ranged', bucket: 'container/bucket' };

/** Whether a dwarf holds a tool of that category: its `Worker.toolId` or its weapon slot, in its hands. */
export function holdsTool(env: Pick<MessageEnv, 'readers'>, items: ItemsReader, id: EntityId, category: string): boolean {
  for (const itemId of [env.readers.entities.get(id, C.Worker)?.toolId ?? 0, env.readers.entities.get(id, C.Equipment)?.weapon ?? 0]) {
    const item = itemId === 0 ? undefined : items.get(itemId);
    if (item !== undefined && item.carriedBy === id && items.categoryOf(item.type) === category) return true;
  }
  return false;
}

/** Those out on a raid who took a tool of that category with them: they have no labors while they are away. */
function awayWith(env: MessageEnv, items: ItemsReader, category: string): EntityId[] {
  const away = env.readers.has('10') ? env.readers.of<DwarvesReader>('10').away() : [];
  return away.filter((id) => items.carriedItems(id).some((itemId) => { const item = items.get(itemId); return item !== undefined && items.categoryOf(item.type) === category; }));
}

/** Whether a dwarf is in a squad that drills or stands ready: it takes no job, whatever it does at this moment. */
function drafted(env: MessageEnv, id: EntityId): boolean {
  return env.readers.has('16') && (env.readers.of<CombatReader>('16').squadOf(id)?.mode ?? 'off') !== 'off';
}

/**
 * T-661: a job that needs a tool waits on it when none of the dwarves who could take it holds one, none
 * is free in stock, and a dwarf with its labor who cannot use it now (in the hospital, hurt, on duty, in a
 * squad that drills, in shelter), or one out on a raid, holds one: "the only axe is with Urist, in the hospital". 11 puts such a tool down for the
 * fortress after a while (§ Assignment), except a soldier's only weapon.
 */
function toolHeld(env: MessageEnv, job: Job, workers: readonly EntityId[], available: readonly EntityId[]): JobWait | null {
  const category = job.tool === null ? undefined : TOOL_CATEGORY[job.tool];
  if (category === undefined || job.tool === null || !env.readers.has('13')) return null;
  const items = env.readers.of<ItemsReader>('13');
  const able = available.filter((id) => !drafted(env, id));
  if (able.some((id) => holdsTool(env, items, id, category))) return null;
  if (items.countAvailable({ category }) > 0) return null;
  const holders = [...workers.filter((id) => !able.includes(id) && holdsTool(env, items, id, category)), ...awayWith(env, items, category)];
  const first = holders[0];
  if (first === undefined) return null;
  const s = env.strings;
  const params = {
    name: env.readers.entities.get(first, C.Creature)?.name ?? '',
    where: whereAway(env, first),
    tool: s.get(`ui.job_wait.tool.${job.tool}.one`),
    tools: s.get(`ui.job_wait.tool.${job.tool}.many`),
    n: holders.length,
  };
  return { reason: 'tool_held', text: s.get(`ui.job_wait.tool_held.${holders.length === 1 ? 'one' : 'many'}`, params) };
}

/** Where a dwarf who cannot use its tool now is, in words: out on a raid, on duty, in the hospital, hurt, or in shelter. */
function whereAway(env: MessageEnv, id: EntityId): string {
  const combat = env.readers.has('16') ? env.readers.of<CombatReader>('16') : null;
  const health = env.readers.has('17') ? env.readers.of<HealthReader>('17') : null;
  const patient = env.readers.entities.get(id, C.Patient);
  const where = env.readers.entities.has(id, C.Away) ? 'raid' : combat?.onDuty(id) === true || drafted(env, id) ? 'duty'
    : patient !== undefined && patient.hospitalZoneId !== 0 ? 'hospital'
      : patient !== undefined || (health !== null && !health.isConscious(id)) ? 'hurt' : 'shelter';
  return env.strings.get(`ui.job_wait.tool_where.${where}`);
}

/**
 * What a tool's holder is doing, in the Units panel's words with a small first letter: at a job that
 * needs the same tool, its verb ("chopping"); at another job, "at work: craft: barrel"; else its
 * activity ("sleeping", "eating"). A holder who cannot use it now is where {@link whereAway} says.
 */
function holderDoing(env: MessageEnv, job: Job, id: EntityId, available: readonly EntityId[]): string {
  if (!available.includes(id)) return whereAway(env, id);
  const own = env.readers.of<JobsReader>('11').forWorker(id);
  if (own !== undefined && own.tool !== null && own.tool === job.tool) return env.strings.get(`ui.job_wait.doing.${job.tool}`);
  const words = activityLabel(env, id);
  const lower = `${words.charAt(0).toLowerCase()}${words.slice(1)}`;
  return own === undefined ? lower : env.strings.get('ui.job_wait.doing.job', { job: lower });
}

/**
 * A job that needs a tool waits on its holders, whatever they are doing, when none of them is free to
 * take it (no job, not at a need) and every other dwarf who could take it leaves it to them as 11 §
 * Assignment does (`jobs.leavesForTool`: no free tool of the kind within its reach): "the only axe is
 * with Dis, chopping. The other 6 woodcutting dwarves have none: make or buy another axe."
 */
function toolShort(env: MessageEnv, job: Job, workers: readonly EntityId[], available: readonly EntityId[]): JobWait | null {
  const category = job.tool === null ? undefined : TOOL_CATEGORY[job.tool];
  if (category === undefined || job.tool === null || !env.readers.has('13')) return null;
  const jobs = env.readers.of<JobsReader>('11');
  const dwarves = env.readers.has('10') ? env.readers.of<DwarvesReader>('10') : null;
  // Every holder counts, one with the labor off too: "the only pick" is the hall's only one (T-1848).
  const all = holdersOf(env, category);
  const holders = [...all.filter((id) => workers.includes(id)), ...all.filter((id) => !workers.includes(id))];
  const first = holders[0];
  if (first === undefined) return null;
  const atNeed = (id: EntityId): boolean => { const b = dwarves?.behavior(id) ?? ''; return b === 'need' || b === 'social'; };
  if (holders.some((id) => workers.includes(id) && available.includes(id) && !drafted(env, id) && jobs.forWorker(id) === undefined && !atNeed(id))) return null;
  const others = available.filter((id) => !holders.includes(id));
  if (others.length === 0 || !others.every((id) => jobs.leavesForTool(job.id, id))) return null;
  const s = env.strings;
  const laborId = jobLabor(env, job);
  const labor = (env.registry.table<{ id: string; name: string }>('labors').byId(laborId)?.name ?? laborId).toLowerCase();
  const n = workers.filter((id) => !holders.includes(id)).length;
  const params = {
    name: env.readers.entities.get(first, C.Creature)?.name ?? '',
    doing: holderDoing(env, job, first, available),
    tool: s.get(`ui.job_wait.tool.${job.tool}.one`),
    tools: s.get(`ui.job_wait.tool.${job.tool}.many`),
    k: holders.length,
    others: s.get(`ui.job_wait.tool_others.${n === 1 ? 'one' : 'many'}`, { n, labor }),
  };
  return { reason: 'tool_short', text: s.get(`ui.job_wait.tool_short.${holders.length === 1 ? 'one' : 'many'}`, params) };
}

/** The two tools the hall's work stands or falls with, and the labor each is for. */
export const WORK_TOOLS = [['pick', 'mining'], ['axe', 'woodcutting']] as const;

/** Who holds the hall's picks or axes, those out on a raid among them. */
export function holdersOf(env: MessageEnv, category: string): EntityId[] {
  const items = env.readers.of<ItemsReader>('13');
  const here = env.readers.has('10') ? env.readers.of<DwarvesReader>('10').list().filter((id) => holdsTool(env, items, id, category)) : [];
  return [...here, ...awayWith(env, items, category).filter((id) => !here.includes(id))];
}

/**
 * Who has the picks (or the axes) while many jobs that need one have waited for days and some of the
 * tools are at no such job: "160 digs wait. 3 picks: Hrolf Runebrook has one, on duty; 2 are with dwarves
 * at other work (hauling). Put mining first in Labors, or make another pick." No
 * single job's reason says that sum (`panels.md` § Jobs). A holder who digs or rests is at its work. What
 * `tool-out.ts` says of a tool (`gone`) is not said again.
 */
export function toolLines(env: MessageEnv, all: readonly Pick<Job, 'state' | 'tool' | 'createdTick'>[], gone: readonly string[] = []): string[] {
  if (!env.readers.has('13') || !env.readers.has('11')) return [];
  const s = env.strings;
  const jobs = env.readers.of<JobsReader>('11');
  const items = env.readers.of<ItemsReader>('13');
  const name = (id: EntityId): string => env.readers.entities.get(id, C.Creature)?.name ?? '';
  const out: string[] = [];
  for (const [tool, laborId] of WORK_TOOLS) {
    if (gone.includes(tool)) continue;
    const category = TOOL_CATEGORY[tool] as string;
    const waiting = all.filter((j) => j.tool === tool && (j.state === 'open' || j.state === 'blocked'));
    const old = waiting.filter((j) => j.state === 'open' && env.readers.calendar.tick - j.createdTick >= TOOL_LINE_DAYS * TICKS_PER_DAY);
    if (old.length < TOOL_LINE_JOBS) continue;
    const holders = holdersOf(env, category);
    const free = items.countAvailable({ category });
    const kept: EntityId[] = [];
    const other: { id: EntityId; labor: string }[] = [];
    for (const id of holders) {
      const job = jobs.forWorker(id);
      if (env.readers.entities.has(id, C.Away) || drafted(env, id) || env.readers.entities.get(id, C.Patient) !== undefined) kept.push(id);
      else if (job !== undefined && job.tool !== tool) other.push({ id, labor: jobLabor(env, job) });
    }
    // Those who may still take one up: with fewer of them than free tools, another tool alone helps nobody (T-1848).
    const dwarves = env.readers.has('10') ? env.readers.of<DwarvesReader>('10') : null;
    const hands = (dwarves?.list() ?? []).filter((id) => !holders.includes(id) && dwarves?.isChild(id) !== true && jobs.laborEnabled(id, laborId)).length;
    if (kept.length + other.length === 0 && (free === 0 || hands > 0)) continue;
    const labors = env.registry.table<{ id: string; name: string }>('labors');
    const work = [...new Set(other.map((o) => labors.byId(o.labor)?.name.toLowerCase() ?? s.get('ui.jobs.tools.chores')))].slice(0, 2).join(', ');
    const parts = [
      ...kept.map((id) => s.get('ui.jobs.tools.kept', { name: name(id), where: whereAway(env, id) })),
      ...(other.length === 0 ? [] : [other.length === 1 ? s.get('ui.jobs.tools.other_one', { name: name((other[0] as { id: EntityId }).id), work }) : s.get('ui.jobs.tools.other', { n: other.length, work })]),
    ];
    if (free > 0) parts.push(s.get(`ui.jobs.tools.free.${free === 1 ? 'one' : 'many'}`, { n: free }));
    const n = holders.length + free;
    out.push(s.get(hands > 0 ? 'ui.jobs.tools' : free > 0 ? 'ui.jobs.tools.hands' : 'ui.jobs.tools.both', {
      jobs: s.get(`ui.jobs.tools.${tool}`, { n: waiting.length }), n, tool: s.get(`ui.job_wait.tool.${tool}.${n === 1 ? 'one' : 'many'}`),
      parts: parts.join('; '), labor: labors.byId(laborId)?.name.toLowerCase() ?? laborId, one: s.get(`ui.job_wait.tool.${tool}.one`),
    }));
  }
  return out;
}

/** "Hrolf Runebrook keeps one of our 3 picks.": the soldiers who hold one of the hall's last few picks or axes, which digs and fells nothing with them. */
export function squadToolsText(env: MessageEnv, members: readonly EntityId[]): string {
  if (!env.readers.has('13')) return '';
  const items = env.readers.of<ItemsReader>('13');
  const s = env.strings;
  return WORK_TOOLS.flatMap(([tool]) => {
    const category = TOOL_CATEGORY[tool] as string;
    const keep = members.filter((id) => holdsTool(env, items, id, category));
    if (keep.length === 0) return [];
    const n = holdersOf(env, category).length + items.countAvailable({ category });
    if (n > TOOL_LINE_FEW) return [];
    return keep.map((id) => s.get(n === 1 ? 'ui.military.keeps_only_tool' : 'ui.military.keeps_tool', {
      name: env.readers.entities.get(id, C.Creature)?.name ?? '', n, tools: s.get(`ui.job_wait.tool.${tool}.${n === 1 ? 'one' : 'many'}`),
    }));
  }).join(' ');
}

/** "Interrupted: dwarves flee a cave crawler at (18,29,z21)." for a job threats interrupted often today; null otherwise. */
function fledText(env: MessageEnv, job: Job): string | null {
  const hits = job.data['threatHits'];
  const since = job.data['threatSince'];
  const hostile = job.data['threatHostile'];
  if (typeof hits !== 'number' || hits < JOB_THREAT_FLIGHTS || typeof since !== 'number') return null;
  if (env.readers.calendar.tick - since >= TICKS_PER_DAY) return null;
  if (typeof hostile !== 'number' || !env.readers.entities.alive(hostile)) return null;
  const what = jobThreatText(env, job.data);
  return what === '' ? null : env.strings.get('ui.job_wait.fled', { what });
}
