/**
 * `readers.of('11')`: `02-systems/11-jobs-and-labor.md` § Interfaces › Reader. Arrays and jobs
 * returned are fresh copies.
 */

import type { EntityId, TileIndex } from '@core/types';
import type { JobBoard } from './board';
import type { DeathView } from './death-place';
import type { Job, JobState, Tool } from './state';

export interface JobCounts {
  readonly open: number;
  readonly claimed: number;
  readonly blocked: number;
  /** Blocked jobs by reason, for the summary line ("6 blocked (4 unreachable, 2 missing materials)"). */
  readonly byReason: Readonly<Record<string, number>>;
}

export interface JobsReader {
  list(state?: JobState, producer?: string): Job[];
  get(id: number): Job | undefined;
  /** The job with that id, or undefined, not copied: read only, and only within the call that asked (13's sweep of its reservations each items tick). */
  peek(id: number): Readonly<Job> | undefined;
  byKey(key: string): Job | undefined;
  /** The state of the job with that key, or null; no copy of the job (the map reads it each frame). */
  stateByKey(key: string): JobState | null;
  forWorker(dwarfId: EntityId): Job | undefined;
  blockedReason(id: number): string | null;
  /**
   * The index of the first input a job still needs whose units its blocked retry does not find from
   * the job's retry origin, its first stand tile a worker with its labor reaches (§ Blocked jobs: labels
   * only, no path search), or -1 when every one is
   * found or there is no such job. An input counted available but not found is out of reach.
   */
  unfoundInput(id: number): number;
  /** Whether a build of any material waits because what there is of its goods is left to builds that name their material (14 § Placement 2). */
  leftToNamed(id: number): boolean;
  /** Where the water lies that keeps everybody from a job, on its tool, its input or its stand tiles, when that is what does (§ Blocking and retry); else null. */
  underWater(id: number): { readonly tile: TileIndex; readonly what: 'stand' | 'input' | 'tool'; readonly item: EntityId } | null;
  /**
   * The tiles a worker may stand on for a job (§ The job record: its target, its walkable neighbours on
   * the target's level, its work tile, and its producer's own), a fresh array; empty when there are
   * none or no such job (T-1477: the Jobs line's "nothing to stand on beside it").
   */
  standTiles(id: number): TileIndex[];
  /** How many times `HAUL_WAIT_DAYS` a haul has waited (§ Assignment, *A haul that has waited*); undefined for a job whose wait does not count. */
  waited(id: number): number | undefined;
  /**
   * Those of `tiles` that a worker with the job type's labor can come to stand beside, for a job still to be made
   * (§ Blocked jobs' `unreachable`, asked beforehand: labels and forbidden pockets only, no path search).
   */
  reachedBeside(jobType: string, tiles: readonly TileIndex[]): TileIndex[];
  /** Whether forbidden tiles keep a dwarf at `from` from `to`, which the labels of 22 do not know. */
  shutOff(from: TileIndex, to: TileIndex): boolean;
  /** Which item places lie on the side of the forbidden tiles that `from` is on; null when they part nothing. */
  sideOf(from: TileIndex): ((tile: TileIndex) => boolean) | null;
  counts(): JobCounts;
  /** `labor` is a labor id or registry index. */
  laborEnabled(dwarfId: EntityId, labor: string | number): boolean;
  laborPriority(labor: string | number): number;
  workersWithLabor(labor: string | number): EntityId[];
  standingOrder(name: string): boolean;
  /** The jobs there are for a tool: under way, open, or blocked for want of the tool alone (16 § Equipment, *Tools and soldiers*). No copy. */
  toolWork(tool: Tool): number;
  /** 13's "wants hauling" set size; 0 without 13. */
  wantsHaulingCount(): number;
  /** The job type id of a job. */
  typeOf(id: number): string | null;
  /** True while a worker waits in the assignment queue. */
  isQueued(dwarfId: EntityId): boolean;
  /** Whether a dwarf in a cavern that is kept out of (18) could take up the care of a patient who lies there too. */
  careBelow(dwarfId: EntityId, holding?: EntityId): boolean;
  /** `jobs.hasUrgent(id, priority)` of the dwarf brain. */
  hasUrgent(dwarfId: EntityId, priority: number): boolean;
  /** True when an open job is available that this worker could take (F-11). */
  hasWork(dwarfId: EntityId): boolean;
  /** True while the dwarf holds a job for a patient (a health job whose target is a patient). */
  holdsPatientCare(dwarfId: EntityId): boolean;
  /** True while the dwarf has the bandage of a bleeding patient in hand, from the claim on (T-1815). */
  bandages(dwarfId: EntityId): boolean;
  /** § Blocking and retry, *Where one of us fell*: the places kept in mind, in the order of the deaths. */
  deathPlaces(): DeathView[];
  /** Whether a tile lies where the hall is kept from by such a place now; null while there is none. */
  deathGround(): ((tile: TileIndex) => boolean) | null;
  /** The one that keeps everybody from a job blocked `death_place`, or null. */
  deathPlaceOf(id: number): DeathView | null;
  /** How many jobs of a patient's care are open and wait for somebody. */
  careWaiting(): number;
  /** The dwarf that has this creature in its arms (17's `carry_patient`, from the lift to the bed), or 0. */
  carrierOf(creatureId: EntityId): EntityId;
  /** The ticks a creature lives with its unbandaged wounds as they bleed now; without end when they close by themselves. */
  bleedsFor(creatureId: EntityId): number;
  /** The creature this dwarf has in its arms, or 0. */
  carriedBy(dwarfId: EntityId): EntityId;
  /** The foes of a party that stand by this patient, enough of them that nobody sets out for it (17 § Patients and hospitals, *A party by the patient*); else 0. */
  partyByPatient(patientId: EntityId): number;
  /** § Assignment, a lever under the Hearth alert: how the sheltering stand to a `pull_lever` job: a way round every foe, none but past one, or none; null for any other job, and when nobody shelters. */
  leverWay(jobId: number): 'clear' | 'foe' | 'shut' | null;
  /** True while the dwarf holds a job a sheltering civilian works under a `hearth` alert: patient care, a pull of a lever, a wound it is sent to, or a job done wholly inside its shelter. */
  holdsShelterWork(dwarfId: EntityId): boolean;
  /** True while the dwarf holds a job that one of the sheltering is sent out to: a lever's pull, or the care of one who is hurt and no patient. */
  holdsErrand(dwarfId: EntityId): boolean;
  /** Whether the sheltering tend to a job of care under a `hearth` alert: a patient's, or that of a wound one of them has a way to under the roof (17 § Patients and hospitals, *Wounds under the alert*). */
  careUnderAlert(jobId: number): boolean;
  /** § Assignment, *The tile behind*: true while the dwarf has more to dig where it just dug, far from the hall. */
  digsOn(dwarfId: EntityId): boolean;
  /** True while the dwarf stands some eight hours' walk or more from the hearth hall. */
  farFromHall(dwarfId: EntityId): boolean;
  /** True when a claimed hunt job has this creature as its quarry after the quarry has died. */
  isHuntQuarry(creatureId: EntityId): boolean;
  /** True when the dwarf, without the job's tool, leaves it to another worker with the labor who carries one, no free one being in its reach (§ Assignment). */
  leavesForTool(jobId: number, dwarfId: EntityId): boolean;
  /** True when the job is done with a bow or a crossbow and the dwarf has another weapon in hand, a squad's (§ Assignment, step 5). */
  armedOtherwise(jobId: number, dwarfId: EntityId): boolean;
  /** True when the dwarf's remembered threat (10 `avoidedThreatTile`), or the hostile that drove it off lately (`fledFrom`), keeps it from the job (§ Assignment). */
  keptByThreat(jobId: number, dwarfId: EntityId): boolean;
}

function copy(job: Job | undefined): Job | undefined {
  if (job === undefined) return undefined;
  return {
    ...job,
    target: { ...job.target },
    inputs: job.inputs.map((i) => ({ ...i, filter: { ...i.filter }, reserved: i.reserved.slice(), delivered: i.delivered.slice() })),
    data: { ...job.data },
  };
}

export function makeReader(board: JobBoard): JobsReader {
  const laborIdx = (labor: string | number): number => (typeof labor === 'number' ? labor : board.laborOf(labor));
  const claimedStates: readonly JobState[] = ['claimed', 'fetching', 'travelling', 'working', 'completing'];
  return {
    list: (state, producer) =>
      board.ids
        .map((id) => board.jobs.get(id) as Job)
        .filter((j) => (state === undefined || j.state === state) && (producer === undefined || j.producer === producer))
        .map((j) => copy(j) as Job),
    get: (id) => copy(board.jobs.get(id)),
    peek: (id) => board.jobs.get(id),
    byKey: (key) => copy(board.byKey(key) as Job | undefined),
    stateByKey: (key) => board.byKey(key)?.state ?? null,
    forWorker: (dwarfId) => {
      const jobId = board.workerOf(dwarfId).jobId;
      return jobId === 0 ? undefined : copy(board.jobs.get(jobId));
    },
    deathPlaces: () => board.deaths.list.map((p) => board.deaths.seen(p)),
    deathGround: () => board.deaths.shut(),
    deathPlaceOf: (id) => {
      const job = board.jobs.get(id);
      return job === undefined ? null : board.fellBy(job);
    },
    blockedReason: (id) => board.jobs.get(id)?.blockedReason ?? null,
    unfoundInput: (id) => {
      const job = board.jobs.get(id);
      return job === undefined ? -1 : board.unfoundInput(job);
    },
    leftToNamed: (id) => {
      const job = board.jobs.get(id);
      return job !== undefined && board.leftToNamed(job);
    },
    underWater: (id) => {
      const job = board.jobs.get(id);
      return job === undefined ? null : board.underWater(job);
    },
    waited: (id) => {
      const job = board.jobs.get(id);
      return job === undefined || !board.haulAges(job) ? undefined : board.haulWaited(job);
    },
    standTiles: (id) => {
      const job = board.jobs.get(id);
      return job === undefined ? [] : board.standTiles(job);
    },
    reachedBeside: (jobType, tiles) => board.reachedBeside(jobType, tiles),
    shutOff: (from, to) => board.shutOff(from, to),
    sideOf: (from) => board.sideOf(from),
    counts: () => {
      let open = 0;
      let claimed = 0;
      let blocked = 0;
      const byReason: Record<string, number> = {};
      for (const id of board.ids) {
        const j = board.jobs.get(id) as Job;
        if (j.state === 'open') open += 1;
        else if (claimedStates.includes(j.state)) claimed += 1;
        else if (j.state === 'blocked') {
          blocked += 1;
          const r = j.blockedReason ?? 'unknown';
          byReason[r] = (byReason[r] ?? 0) + 1;
        }
      }
      return { open, claimed, blocked, byReason };
    },
    laborEnabled: (dwarfId, labor) => board.laborEnabled(dwarfId, laborIdx(labor)),
    laborPriority: (labor) => board.laborPriorities[laborIdx(labor)] ?? 0,
    workersWithLabor: (labor) => board.workers().filter((w) => board.laborEnabled(w, laborIdx(labor))),
    standingOrder: (name) => board.standingOrders[name] === true,
    toolWork: (tool) => board.ids.reduce((n, id) => {
      const job = board.jobs.get(id) as Job;
      return n + (job.tool === tool && (job.state !== 'blocked' || job.blockedReason === 'no_tool') ? 1 : 0);
    }, 0),
    wantsHaulingCount: () => (board.readers.has('13') ? board.readers.of<{ wantsHaulingCount(): number }>('13').wantsHaulingCount() : 0),
    typeOf: (id) => {
      const j = board.jobs.get(id);
      return j === undefined ? null : board.typeId(j);
    },
    isQueued: (dwarfId) => board.isQueued(dwarfId),
    careBelow: (dwarfId, holding) => board.careBelow(dwarfId, holding),
    hasUrgent: (dwarfId, priority) => board.hasUrgent(dwarfId, priority),
    hasWork: (dwarfId) => board.hasWork(dwarfId),
    farFromHall: (dwarfId) => board.farFromHall(dwarfId),
    digsOn: (dwarfId) => board.digsOn(dwarfId),
    isHuntQuarry: (creatureId) => board.isHuntQuarry(creatureId),
    armedOtherwise: (jobId, dwarfId) => board.jobs.get(jobId)?.tool === 'ranged' && board.items.wieldsOtherWeapon?.(dwarfId) === true,
    leavesForTool: (jobId, dwarfId) => {
      const job = board.jobs.get(jobId);
      return job !== undefined && board.leavesForTool(job, dwarfId);
    },
    keptByThreat: (jobId, dwarfId) => {
      const job = board.jobs.get(jobId);
      const threat = board.avoidedThreatTileOf(dwarfId);
      return job !== undefined && ((threat >= 0 && board.avoidsThreat(job, threat, board.avoidedThreat(dwarfId))) || board.beginsByFoe(job, dwarfId));
    },
    carrierOf: (creatureId) => board.carrierOf(creatureId),
    bleedsFor: (creatureId) => board.bleedsFor(creatureId),
    carriedBy: (dwarfId) => board.carriedBy(dwarfId),
    partyByPatient: (patientId) => board.partyByPatient(patientId),
    careWaiting: () => board.careWaiting(),
    bandages: (dwarfId) => board.bandages(dwarfId),
    holdsPatientCare: (dwarfId) => {
      const job = board.jobs.get(board.workerOf(dwarfId).jobId);
      return job !== undefined && board.isPatientCare(job);
    },
    leverWay: (jobId) => board.leverWay(jobId),
    holdsShelterWork: (dwarfId) => {
      const job = board.jobs.get(board.workerOf(dwarfId).jobId);
      return job !== undefined && board.isShelterWork(job, dwarfId);
    },
    holdsErrand: (dwarfId) => {
      const job = board.jobs.get(board.workerOf(dwarfId).jobId);
      return job !== undefined && board.isErrand(job);
    },
    careUnderAlert: (jobId) => board.careUnderAlert(jobId),
  };
}
