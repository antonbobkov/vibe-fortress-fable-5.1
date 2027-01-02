/**
 * 17 § Player-facing behavior, He will bleed to death (T-1948): a dwarf of the hall whose wound bleeds with no bandage, and whom no help will
 * reach while he has blood left, said in the log while there is still time. Presentation only: it writes nothing but the UI's own `onceTold`.
 */
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { CombatReader } from '@systems/combat';
import { wouldLeave } from '@systems/combat/called-back';
import { BANDAGE_TICKS } from '@systems/health/constants';
import { broughtIn } from '@systems/health/wounds';
import type { Job, JobsReader } from '@systems/jobs';
import { LET_GO_TICKS_PER_TILE } from '@systems/jobs/constants';
import type { LogLine } from './announcements';
import { careKeptTold } from './care-kept';
import { ticksToBleedOut } from '@systems/health/wounds';
import type { MessageEnv } from './messages';
import { shutBeforeHome } from './shut-out';

/** The key of the log's line of one who bleeds to death. */
export const BLEEDS_OUT = 'announce.bleeds_out';
const NONE: ReadonlyMap<LogLine, string> = new Map();
const TOLD = 'bleeds_out:';
const JOB = 'stop_bleeding';
/** With nobody on the way to him, so long before he is dead it is said. */
const LAST_TICKS = 8 * TICKS_PER_HOUR;
/** A walker's ticks a step: fewer than most need, so that it is not said of one who is reached in time. */
const WALK_TICKS = 5;

/** Whether the hall was told that he bleeds to death: 17's *Nobody goes to them* leaves him to that line. */
export function bleedsOutTold(told: readonly string[], id: EntityId): boolean {
  return told.includes(`${TOLD}${id}`);
}

export interface BleedsOut {
  readonly id: EntityId;
  readonly text: string;
}

/** The hour's look: who is to be told of now, whoever has longest to live first; `told` keeps who was, until the bleeding stops. */
export function bleedsOutNews(env: Pick<MessageEnv, 'readers' | 'strings'>, told: string[]): readonly BleedsOut[] {
  const { readers, strings } = env;
  if (!readers.has('11')) return [];
  const jobs = readers.of<JobsReader>('11');
  const { entities } = readers;
  for (let k = told.length - 1; k >= 0; k -= 1) {
    const mark = told[k] as string;
    if (mark.startsWith(TOLD) && ticksToBleedOut(readers, Number(mark.slice(TOLD.length))) === Infinity) told.splice(k, 1);
  }
  const out: { id: EntityId; ticks: number; why: string }[] = [];
  for (const id of entities.with(C.Patient)) {
    if (!entities.alive(id) || entities.get(id, C.Creature)?.faction !== 'fortress' || !entities.has(id, C.Brain) || bleedsOutTold(told, id) || careKeptTold(told, id)) continue;
    const ticks = ticksToBleedOut(readers, id);
    const job = jobs.byKey(`${JOB}:${id}`);
    const why = ticks === Infinity ? null : tooLate(env, id, job, ticks);
    if (why !== null) out.push({ id, ticks, why });
  }
  return out.sort((a, b) => b.ticks - a.ticks || a.id - b.id).map(({ id, ticks, why }) => {
    told.push(`${TOLD}${id}`);
    return { id, text: strings.get('announce.bleeds_out.go', { text: said(env, id, ticks, why) }) };
  });
}

function last(lines: readonly LogLine[], is: (line: LogLine) => boolean): LogLine | undefined {
  for (let k = lines.length - 1; k >= 0; k -= 1) if (is(lines[k] as LogLine)) return lines[k];
  return undefined;
}

function said({ readers, strings }: Pick<MessageEnv, 'readers' | 'strings'>, id: EntityId, ticks: number, why: string): string {
  const { entities } = readers;
  const dwarf = entities.get(id, C.Creature)?.name ?? strings.get('announce.unknown_dwarf');
  // The key only of a call that he would heed (16 § Squads, Called back).
  const squad = why === 'fights' && wouldLeave(readers, id) ? entities.get(entities.get(id, C.Soldier)?.squadId ?? 0, C.Squad)?.name : undefined;
  // Off stands a squad down but under Hearth, and the foes go on to the others: with no alarm yet, the alarm first.
  const call = squad === undefined ? '' : readers.of<CombatReader>('16').alert() === 'hearth' ? '.call' : '.alarm';
  return strings.get(`announce.bleeds_out.${why}${call}`, { dwarf, n: Math.max(1, Math.round(ticks / TICKS_PER_HOUR)), squad: squad ?? '' });
}

/** The squad that a standing line tells the player to call back, of whoever has least to live; 0 for none. */
export function squadToCall({ readers }: Pick<MessageEnv, 'readers'>, told: readonly string[]): EntityId {
  const { entities } = readers;
  if (!readers.has('16')) return 0;
  const first = told.flatMap((mark) => (mark.startsWith(TOLD) ? [Number(mark.slice(TOLD.length))] : []))
    .filter((id) => entities.alive(id) && readers.of<CombatReader>('16').targetOf(id) !== 0 && wouldLeave(readers, id))
    .sort((a, b) => ticksToBleedOut(readers, a) - ticksToBleedOut(readers, b) || a - b)[0];
  return first === undefined ? 0 : entities.get(first, C.Soldier)?.squadId ?? 0;
}

/**
 * The lines that stand: of each dwarf the log said it of who still bleeds, his newest, with the hours he has now and why; whoever has least
 * to live first. The strip and the feed's cards show these words; the log keeps those it was told with.
 */
export function bleedsOutStanding(env: Pick<MessageEnv, 'readers' | 'strings'>, told: readonly string[], lines: readonly LogLine[]): ReadonlyMap<LogLine, string> {
  const { readers, strings } = env;
  const ids = told.flatMap((mark) => (mark.startsWith(TOLD) ? [Number(mark.slice(TOLD.length))] : []));
  if (ids.length === 0 || !readers.has('11')) return NONE;
  const jobs = readers.of<JobsReader>('11');
  const newest = last(lines, (line) => line.severity === 'danger' && line.focus !== undefined);
  return new Map(ids.flatMap((id) => {
    const ticks = readers.entities.alive(id) ? ticksToBleedOut(readers, id) : Infinity;
    const line = ticks === Infinity ? undefined : last(lines, (l) => l.key === BLEEDS_OUT && l.subject === id);
    return line === undefined ? [] : [{ id, ticks, line }];
  }).sort((a, b) => a.ticks - b.ticks || a.id - b.id).map(({ id, ticks, line }) => {
    const text = said(env, id, ticks, tooLate(env, id, jobs.byKey(`${JOB}:${id}`), ticks) ?? 'bleeds');
    // `End` goes to the newest danger.
    return [line, newest?.subject === id ? strings.get('announce.bleeds_out.go', { text }) : text] as const;
  }));
}

/** Why no help comes in time: nobody is on the way, or not soon enough; null when he is reached, or it is too early to say. */
function tooLate({ readers }: Pick<MessageEnv, 'readers'>, id: EntityId, job: Job | undefined, ticks: number): 'no_medic' | 'shut_out' | 'fights' | 'too_far' | null {
  const jobs = readers.of<JobsReader>('11');
  const { entities } = readers;
  const steps = (a: EntityId, b: EntityId): number => {
    const [p, q] = [entities.get(a, C.Position), entities.get(b, C.Position)];
    return p === undefined || q === undefined ? 0 : Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) + Math.abs(p.z - q.z);
  };
  if (job?.state === 'working') return null;
  const medic = job?.workerId ?? 0;
  const fights = entities.get(id, C.Body)?.conscious !== false && readers.has('16') && readers.of<CombatReader>('16').targetOf(id) !== 0;
  // One who fights is the sooner bandaged when he comes to meet him.
  if (medic !== 0) return steps(medic, id) * WALK_TICKS + BANDAGE_TICKS < ticks ? null : fights && wouldLeave(readers, id) ? 'fights' : 'too_far';
  if (ticks > LAST_TICKS) return null;
  // On the way to his bed, where the bandage is put on, or to be fetched (16 § Squads, brought in).
  const fetched = broughtIn(readers, id) !== undefined;
  const bed = entities.get(id, C.Patient)?.bedId ?? 0;
  const origin = bed === 0 || !readers.has('14') ? undefined : readers.of<BuildingsReader>('14').get(bed)?.origin;
  const at = entities.get(id, C.Position);
  const shut = shutBeforeHome(readers, id);
  if (origin !== undefined && at !== undefined && shut === null && (fetched || jobs.carrierOf(id) !== 0 || entities.get(id, C.Brain)?.behavior === 'patient')) {
    const to = readers.map.unpack(origin);
    const way = Math.max(Math.abs(to.x - at.x), Math.abs(to.y - at.y)) + Math.abs(to.z - at.z);
    if (way * (fetched || jobs.carrierOf(id) !== 0 ? LET_GO_TICKS_PER_TILE : WALK_TICKS) + BANDAGE_TICKS < ticks) return null;
  }
  // Somebody may still come for a wound that is fresh.
  if (job !== undefined && readers.calendar.tick - job.createdTick < TICKS_PER_HOUR && ticks > LAST_TICKS / 2) return null;
  if (shut !== null) return 'shut_out';
  return fights ? 'fights' : 'no_medic';
}
