/**
 * The job board: `02-systems/11-jobs-and-labor.md` § The board, § Assignment, § Blocking and
 * retry, § Cancellation, and `algorithms/jobs-and-hauling.md` § Jobs tick, § Assignment.
 *
 * The board is the jobs API every tick context carries (D-049): producers create and cancel
 * through it, and 10 queues workers and steps them through it (`steps.ts`).
 */

import { C, ItemFlag, type Worker } from '@core/components';
import { PRIORITY_DEFAULT, PRIORITY_MAX, TICKS_PER_DAY, TICKS_PER_HOUR, TICKS_PER_YEAR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { mayMind } from '@core/keeper';
import { TileFlag } from '@core/map3d';
import { pow2 } from '@core/power';
import type { JobProducer, JobsApi, MovementApi, ReaderSetLike, TickContext, WorldLike } from '@core/system';
import type { Registry } from '@core/registry';
import type { EntityId, Priority, TileIndex } from '@core/types';
import { underWater } from '@core/wading';
import { isSenseless } from '@systems/combat/factions';
import { hostileReaches, walksTo } from '@systems/combat/threats';
import { ADULT_AGE_YEARS, THREAT_RADIUS } from '@systems/dwarves/constants';
import { burnsNear } from '@systems/dwarves/fire';
import { CRITICAL } from '@systems/dwarves/needs';
import { groundPast, keptGround, placesNotPast, SharedWays, supplyPlaces } from '@systems/dwarves/foe-ground';
import { shelterArea, type ShelterArea } from '@systems/dwarves/shelter';
import { AMMO_FETCH } from '@systems/foraging/constants';
import type { ForagingReader } from '@systems/foraging';
import { BANDAGE_TICKS, BLOOD_DEATH_PERCENT, CARE_PARTY_MIN, HEALTH_TICKS } from '@systems/health/constants';
import { wasKilled } from '@systems/health/tick';
import { bleedsOn, limbless, medicNear } from '@systems/health/wounds';
import { DeathPlaces, type DeathView } from './death-place';
import { choose, effectivePriority, estDistance, type Candidate, type Xyz } from './assign';
import {
  ARMFUL_JOBS,
  ARMFUL_TILES,
  ARMFUL_WEIGHT,
  ASSIGN_WORKERS_PER_TICK,
  HAUL_PRIORITY,
  HAUL_WAIT_DAYS,
  DIGGING,
  DIG_ON_TICKS,
  FACE_STAY_TILES,
  FAR_FACE_STEPS,
  GOODS_KEPT_DAYS,
  HAND_NEAR_TILES,
  HAND_SECOND_TICKS,
  HAND_WAIT_LONG_TICKS,
  HAND_WAIT_TICKS,
  BLOCKED_RETRIES_PER_TICK,
  BLOCKED_RETRY_TICKS,
  LET_GO_TICKS_PER_TILE,
  LIFELINE_RETRY_TICKS,
  FAILED_WALK_RETRY_TICKS,
  JOB_HOLD_BACK_TICKS,
  JOB_HOLD_TICKS,
  LEVER_LOOK_TICKS,
  PATIENT_SUMMON_PRIORITY,
  RESERVE_KEEP_TICKS,
  STANDING_ORDERS,
  STAND_POCKET_TILES,
  TURN_BACK_FORGET_TICKS,
  TURN_BACK_TIMES,
  TURN_BACK_WAIT_MAX_TICKS,
  TURN_BACK_WAIT_TICKS,
} from './constants';
import { BENCH_WORK, inTurn, type Comer } from './hands';
import { nearestTo } from './lever-way';
import { NO_ITEMS, type ItemSource, type JobSink, type JobSpec } from './producers';
import type { ItemFilter, Job, JobInput, JobsStateV1, Tool } from './state';
import { stepWorker } from './steps';
import { IRON_TOOL_PERMILLE, PACED_TOOLS, toolPaceOf } from './tool-pace';
import { applySetLabor } from './commands';
import { leaveTrades, takeUpTrades } from './trades';

export interface JobTypeRow {
  readonly id: string;
  readonly labor: string;
  readonly skill: string | null;
  readonly baseTicks: number | string;
  readonly tool: string | null;
  readonly xp: number;
  readonly producer: string;
  readonly interruptible: boolean;
}

interface LaborRow {
  readonly id: string;
  readonly children: boolean;
}

/** The reasons a blocked job retries on, and the events that retry them (`11` § Blocking and retry). */
export const RETRY_TRIGGERS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  no_worker: ['ImmigrantsArrived'],
  unreachable: ['TilesChanged', 'BuildingStateChanged', 'FluidsChanged'],
  missing_input: ['ItemCreated', 'ItemReleased', 'StocksChanged'],
  no_tool: ['ItemCreated', 'ToolDropped'],
  no_magma: ['FluidsChanged'],
});

const FORTRESS_WALKER = Object.freeze({ faction: 'fortress' });

/** The first place in an ascending list whose value is not below `value`, found by halves. */
function ascendingFrom(list: readonly number[], value: number): number {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((list[mid] as number) < value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** The place of `value` in an ascending list; -1 when it is not there. */
function ascendingIndex(list: readonly number[], value: number): number {
  const at = ascendingFrom(list, value);
  return at < list.length && list[at] === value ? at : -1;
}

/** Jobs sharing a reachable connectivity label and labor. Only unusual worker rules need jobs. */
interface WorkAvailability {
  plain: boolean;
  tools: Job[];
  restricted: Job[];
}

/** Why work may be blocked while the goods brought to it serve nobody: nobody who does it or comes to it, or no tool for it. */
const LEFT_LYING: readonly string[] = ['no_worker', 'unreachable', 'no_tool'];

/** A key's head: up to and with its first colon; '' for a key with none. */
function headOf(key: string): string {
  return key.slice(0, key.indexOf(':') + 1);
}

export class JobBoard implements JobsApi, JobSink {
  readonly jobs = new Map<number, Job>();
  /** Every job id, ascending (creation order). */
  readonly ids: number[] = [];
  /**
   * T-1161: the ids of the jobs that may call a worker off its work (`summons`: one marked `summon`, or one of 15's,
   * which calls while its patient is one at `PATIENT_SUMMON_PRIORITY`), ascending, so the call reads those and not
   * every job each tick. Derived from the jobs; rebuilt on load, never saved.
   */
  private readonly mayCall: number[] = [];
  /** The ids of the jobs at a bench (12's `craft`), ascending, so that keeping them for their hands reads no other job. Derived; never saved. */
  private readonly bench: number[] = [];
  /** The skills the recipes are worked by, as skill indices: what a dwarf's best craft is looked for among. */
  private readonly benchSkills: number[] = [];
  /**
   * T-1467: a count of the board's writes that move what `hasUrgent` passes over by a job's anchor alone: a
   * job made, a job's anchor moved (`moveAnchor`), the board loaded. Derived; not saved.
   */
  private anchorWrites = 0;
  /**
   * T-1467: per shared shelter area (`ShelterArea.shared`; `null`: no shelter), at `anchorWrites`, the ids,
   * ascending, of the jobs a civilian sheltering there might be offered under the alert: every job but
   * those `mayBeWorkedInside` turns down by an anchor that only `anchorWrites` moves. Derived; not saved.
   */
  private readonly shelterCandidates = new Map<ShelterArea | null, { writes: number; ids: number[] }>();
  /**
   * By reason, the id of every job blocked for it, and perhaps some that have since left the state or
   * the reason (dropped when {@link trigger} meets them): what a trigger looks through, as an item
   * created triggers once a stack (T-1161). Derived from the jobs; rebuilt on load, never saved.
   */
  private readonly blockedBy = new Map<string, Set<number>>();
  /**
   * Counts every write to a blocked job's state, reason, retry tick or failed walk but a trigger's own; with the tick,
   * what a trigger of a reason for the whole map last met (`triggered`). A trigger is done at once when nothing it reads
   * has changed since one of the same reason this tick: every job it would touch already retries now. Derived.
   */
  private blockWrites = 0;
  private readonly triggered = new Map<string, { readonly now: number; readonly writes: number }>();
  private readonly byKeyMap = new Map<string, number>();
  /** The live keys by their head, the part up to and with the first colon (`give_draught:`). */
  private readonly keysByHead = new Map<string, Set<string>>();
  private readonly byEntityTarget = new Map<EntityId, Set<number>>();
  /**
   * Jobs a loaded save holds whose entity, building or zone target is gone (a save made before a
   * target's destruction cancelled its jobs): the board's first tick cancels them `target_gone`.
   * Derived on load, never saved; today's saves have none.
   */
  private readonly goneOnLoad: number[] = [];
  private readonly unsubscribeDestroyed: () => void;
  private readonly unsubscribeBeforeDestroyed: () => void;
  nextJobId = 1;
  readonly laborPriorities: number[];
  readonly standingOrders: Record<string, boolean> = {};
  readonly assignQueue: EntityId[] = [];
  blockedRetryCursor = 0;
  /**
   * T-661 (11 § Assignment, a tool held from the fortress): the first tick each holder of a pick, axe or
   * launcher was seen unable to use it (down or a patient), while it still is; saved.
   */
  readonly toolAway = new Map<EntityId, number>();
  /**
   * § Assignment, *The tile behind* (T-1808): who has just dug a tile and waits by it for the next: the tile, until
   * when, the digging jobs beside it, which nobody else is given meanwhile, and whether it is far from the hall; saved.
   */
  private readonly faces = new Map<EntityId, { readonly tile: TileIndex; until: number; next: readonly number[]; readonly far: boolean }>();
  /**
   * During one `retryBlocked` pass, whether some worker holds or can fetch each tool. Nothing in the
   * pass moves an item or a worker, so every `no_tool` job of the pass gets the same answer, and the
   * kit search over every worker runs once a pass instead of once a job.
   */
  private toolOnHandMemo: Map<Tool, boolean> | null = null;
  /** During one `retryBlocked` pass, {@link inputFound}'s answers by {@link foundKey} (T-1433). */
  private foundMemo: Map<string, boolean> | null = null;
  /** During one `retryBlocked` pass, {@link laborSeats} by labor (T-1433). */
  private seatsMemo: Map<number, ReadonlyMap<number, ReadonlySet<number>> | null> | null = null;
  /** The ways round the foe that the retries of one pass share ({@link clearComers}). */
  private sharedWays: SharedWays | null = null;
  /** T-530: the small pockets forbidden tiles close, per connectivity revision ({@link pocketOf}). */
  private pockets: { revision: number; of: Map<TileIndex, number>; parts: ((t: TileIndex) => number) | null; closed: boolean } = { revision: -1, of: new Map(), parts: null, closed: false };
  readonly producers: JobProducer[] = [];
  /** 13's item search and handling (the D-054 seam); the jobs system installs the real one. */
  items: ItemSource = NO_ITEMS;

  readonly registry: Registry;
  readonly world: WorldLike;
  readonly readers: ReaderSetLike;
  private readonly types: (JobTypeRow | undefined)[] = [];
  private readonly laborIndex = new Map<string, number>();
  private readonly laborChildren: boolean[] = [];
  private readonly skillIndex = new Map<string, number>();
  /** The context of the call in progress, for the events a sink call emits. */
  private emitter: ((event: GameEvent) => void) | null = null;
  private workAvailabilityTick = -1;
  private readonly workAvailability = new Map<number, Map<number, WorkAvailability>>();

  private invalidateWorkAvailability(): void {
    this.workAvailabilityTick = -1;
  }

  constructor(world: WorldLike, registry: Registry, readers: ReaderSetLike) {
    this.world = world;
    this.unsubscribeBeforeDestroyed = world.entities.onBeforeDestroy((target, kind) => {
      if (kind !== 'creature') return;
      const pos = world.entities.get(target, C.Position);
      if (pos === undefined) return;
      for (const id of Array.from(this.byEntityTarget.get(target) ?? []).sort((a, b) => a - b)) {
        const job = this.jobs.get(id);
        if (job === undefined || job.workerId === 0 || this.typeId(job) !== 'hunt') continue;
        // 09's successful hunt continues by waiting for its own corpse, not its dead quarry.
        this.unindexTarget(job);
        job.data['animal'] = target;
        // `HuntKill` names the quarry's species after the quarry is gone.
        job.data['preySpecies'] = world.entities.get(target, C.Creature)?.species ?? 0;
        this.moveAnchor(job, world.map.index(pos.x, pos.y, pos.z));
        job.target = { kind: 'tile', ref: job.data['anchorTile'] as TileIndex };
        this.invalidateWorkAvailability();
      }
    });
    this.unsubscribeDestroyed = world.entities.onDestroy((target) => {
      for (const id of Array.from(this.byEntityTarget.get(target) ?? []).sort((a, b) => a - b)) {
        const job = this.jobs.get(id);
        // A deconstruction's own completion destroys its target as part of success.
        if (job !== undefined && job.state !== 'completing') this.cancel(id, 'target_gone');
      }
    });
    this.registry = registry;
    this.readers = readers;
    this.deaths = new DeathPlaces({ world, readers, registry });
    const types = registry.table<JobTypeRow>('jobTypes');
    for (let t = 1; t <= types.size; t += 1) this.types[t] = types.byIndex(t);
    const labors = registry.table<LaborRow>('labors');
    this.laborPriorities = new Array<number>(labors.size + 1).fill(PRIORITY_DEFAULT);
    this.laborPriorities[0] = 0;
    for (let l = 1; l <= labors.size; l += 1) {
      const row = labors.byIndex(l) as LaborRow;
      this.laborIndex.set(row.id, l);
      this.laborChildren[l] = row.children;
    }
    const skills = registry.table('skills');
    for (let s = 1; s <= skills.size; s += 1) this.skillIndex.set(skills.idOf(s), s);
    const recipes = registry.hasTable('recipes') ? registry.table<{ id: string; skill?: string }>('recipes').where('jobs:bench-skills', (r) => r.skill !== undefined) : [];
    for (const { skill } of recipes) {
      const s = this.skillIndexOf(skill ?? null);
      if (s !== 0 && !this.benchSkills.includes(s)) this.benchSkills.push(s);
    }
    for (const name of STANDING_ORDERS) this.standingOrders[name] = true;
  }

  dispose(): void {
    this.unsubscribeDestroyed();
    this.unsubscribeBeforeDestroyed();
  }

  private indexTarget(job: Job): void {
    if (job.target.kind !== 'entity' && job.target.kind !== 'building' && job.target.kind !== 'zone') return;
    let bucket = this.byEntityTarget.get(job.target.ref);
    if (bucket === undefined) {
      bucket = new Set<number>();
      this.byEntityTarget.set(job.target.ref, bucket);
    }
    bucket.add(job.id);
  }

  private unindexTarget(job: Job): void {
    const bucket = this.byEntityTarget.get(job.target.ref);
    bucket?.delete(job.id);
    if (bucket?.size === 0) this.byEntityTarget.delete(job.target.ref);
  }

  // ---------- lookups ----------

  get now(): number {
    return this.world.calendar.tick;
  }

  get movement(): MovementApi | null {
    return this.world.services.movement;
  }

  typeRow(job: Job): JobTypeRow {
    const row = this.types[job.type];
    if (row === undefined) throw new RangeError(`jobs: unknown job type index ${job.type}`);
    return row;
  }

  typeId(job: Job): string {
    return this.typeRow(job).id;
  }

  laborOf(id: string): number {
    return this.laborIndex.get(id) ?? 0;
  }

  /** The labor index of a job; 0 for a job whose labor the producer decides (`build`: "by category"). */
  jobLabor(job: Job): number {
    const override = job.data['labor'];
    if (typeof override === 'string') return this.laborOf(override);
    let labor = this.typeLabors[job.type];
    if (labor === undefined) {
      labor = this.laborOf(this.typeRow(job).labor);
      this.typeLabors[job.type] = labor;
    }
    return labor;
  }

  /** Each job type's labor index, read once (`jobLabor` is asked per job per worker in the urgent check). */
  private readonly typeLabors: number[] = [];

  skillIndexOf(id: string | null): number {
    return id === null ? 0 : (this.skillIndex.get(id) ?? 0);
  }

  /** The worker's level in a job's skill (0 when the job type has none). */
  skillFor(workerId: EntityId, job: Job): number {
    const override = job.data['skill'];
    const s = this.skillIndexOf(typeof override === 'string' ? override : this.typeRow(job).skill);
    if (s === 0) return 0;
    const skills = this.world.entities.get(workerId, C.Skills);
    return skills?.level[s] ?? 0;
  }

  /**
   * Whether the worker holds the job's tool: `hasTool`, and, for a job that names its tool's
   * material (`toolMaterial`: 03's wardstone, which only a deepsilver pick cuts), one of that material.
   */
  holdsJobTool(workerId: EntityId, job: Job): boolean {
    const tool = job.tool;
    if (tool === null) return true;
    if (!this.items.hasTool(workerId, tool)) return false;
    const material = jobToolMaterial(job);
    if (material === undefined) return true;
    const item = this.items.heldTool?.(workerId, tool) ?? 0;
    return item !== 0 && this.world.entities.get(item, C.Item)?.material === material;
  }

  /**
   * T-828: the pace of the pick or axe the job needs, in thousandths: its metal's `toolMult` for the
   * one the worker holds; iron's 1000 for a job with no such tool or an item seam that cannot say.
   * An artifact's `tool_percent` is on top of it (25 § Enchantments in combat).
   */
  toolPermille(workerId: EntityId, job: Job): number {
    const tool = job.tool;
    if (tool === null || !PACED_TOOLS.has(tool) || this.items.heldTool === undefined) return IRON_TOOL_PERMILLE;
    const item = this.items.heldTool(workerId, tool);
    const material = item === 0 ? undefined : this.world.entities.get(item, C.Item)?.material;
    if (material === undefined) return IRON_TOOL_PERMILLE;
    return toolPaceOf(this.world.entities, this.registry, item, material);
  }

  /** `dwarves.productivity(id)` (15 × 17) when 10 is present; 100 otherwise. */
  productivity(workerId: EntityId): number {
    if (!this.readers.has('10')) return 100;
    const r = this.readers.of<{ productivity(id: EntityId): number }>('10');
    return r.productivity(workerId);
  }

  /** `JobsApi.setLabor`: `SetLabor`'s rule, for another system's command (25's apprentices). */
  setLabor(workerId: EntityId, labor: string, on: boolean): boolean {
    return applySetLabor(this, { type: 'SetLabor', dwarfId: workerId, labor, on }).ok;
  }

  leaveTrades(workerId: EntityId, labors: readonly string[]): void {
    leaveTrades(this, workerId, labors);
  }

  isChild(workerId: EntityId): boolean {
    if (this.readers.has('10')) return this.readers.of<{ isChild(id: EntityId): boolean }>('10').isChild(workerId);
    const creature = this.world.entities.get(workerId, C.Creature);
    return creature !== undefined && creature.ageTicks < ADULT_AGE_YEARS * TICKS_PER_YEAR;
  }

  /** `11` § Labors: children have `hauling` only, fixed. */
  laborEnabled(workerId: EntityId, labor: number): boolean {
    if (labor <= 0) return false;
    if (this.isChild(workerId)) return this.laborChildren[labor] === true;
    const labors = this.world.entities.get(workerId, C.Labors);
    if (labors === undefined) return false;
    return (((labors.enabled[labor >> 3] ?? 0) as number) & (1 << (labor & 7))) !== 0;
  }

  /** Every living entity with `Labors`, ascending. */
  workers(): EntityId[] {
    return this.world.entities.with(C.Labors).filter((id) => this.world.entities.alive(id));
  }

  workerTile(workerId: EntityId): TileIndex {
    const p = this.world.entities.get(workerId, C.Position);
    if (p === undefined) return -1;
    return this.world.map.index(p.x, p.y, p.z);
  }

  /**
   * `11` § Job steps, interruptions: a worker is down when it is unconscious (17: wounds, blood loss, a
   * stun) or has no tile (a dwarf a cage trap caught, 19). A worker that is down holds no job and is
   * offered none.
   */
  isDown(workerId: EntityId): boolean {
    return this.world.entities.get(workerId, C.Body)?.conscious === false || this.workerTile(workerId) < 0;
  }

  /** Whether a worker neither down nor a patient can do no work all the same: both its arms are lost, or both its legs (17 `canWork`). It does not come back to work. */
  maimed(workerId: EntityId): boolean {
    if (!this.readers.has('17') || this.isDown(workerId)) return false;
    const health = this.readers.of<{ canWork?(id: EntityId): boolean; isPatient?(id: EntityId): boolean }>('17');
    return health.canWork?.(workerId) === false && health.isPatient?.(workerId) !== true;
  }

  /**
   * A worker that is down, or has just lost its last arm or leg (no hand would ever finish the work), gives its job
   * back as an interruption does, progress kept; true when it held one. `knockedOut` says it is going down in this dispatch (a stun) though its body does not say so yet.
   */
  releaseDown(workerId: EntityId, knockedOut = false): boolean {
    if (this.workerOf(workerId).jobId === 0 || (!knockedOut && !this.isDown(workerId) && !limbless(this.world.entities.get(workerId, C.Body)))) return false;
    this.interrupt(workerId, true);
    return true;
  }

  workerOf(workerId: EntityId): Worker {
    return this.world.entities.get(workerId, C.Worker) ?? { jobId: 0, phase: 0, carrying: 0, toolId: 0 };
  }

  setWorker(workerId: EntityId, patch: Partial<Worker>): void {
    this.world.entities.add(workerId, C.Worker, { ...this.workerOf(workerId), ...patch });
  }

  /**
   * The tiles a worker may stand on for a job: `at` the target, `adjacent` the walkable
   * 8-neighbours on the target's level, or the given tile (`jobs.md` workTile column), and for `at`
   * and `adjacent` the tiles the job's producer adds (`extraStandTiles`). T-489: a
   * fortress walker must be able to enter each, so a forbidden tile is no stand tile, whichever kind.
   */
  standTiles(job: Job): TileIndex[] {
    const map = this.world.map;
    const wt = job.workTile;
    if (typeof wt === 'number') return this.standable(job, wt) ? [wt] : [];
    if (isLifted(job)) {
      const bed = this.carryBed(job);
      return this.enterable(bed) ? [bed] : [];
    }
    const target = this.anchorTile(job);
    if (!map.validIndex(target)) return [];
    const out: TileIndex[] = [];
    if (wt === 'at') {
      if (this.standable(job, target)) out.push(target);
    } else {
      for (const n of map.neighbors8(target)) {
        if (this.standable(job, n)) out.push(n);
      }
    }
    // A producer may add stand tiles its rules allow (03: the stairs above or below a stairwell tile).
    const producer = this.producers.find((p) => p.id === job.producer);
    for (const extra of producer?.extraStandTiles?.(job) ?? []) {
      if (!out.includes(extra) && this.standable(job, extra)) out.push(extra);
    }
    return out.sort((a, b) => a - b);
  }

  /** 09 § Hunting: where a hunter walks for a shot: the quarry's tile, or where nobody can walk to it the nearest stand tile of the hunt that he can come to. */
  huntGoal(job: Job, workerId: EntityId, quarry: TileIndex): TileIndex {
    if (!this.labelsApart(workerId, quarry)) return quarry;
    const { map } = this.world;
    const at = this.workerTile(workerId);
    const far = (t: TileIndex): number => Math.max(Math.abs(map.xOf(t) - map.xOf(at)), Math.abs(map.yOf(t) - map.yOf(at)));
    const near = this.standTiles(job).filter((t) => !this.labelsApart(workerId, t)).sort((a, b) => far(a) - far(b) || a - b);
    return near[0] ?? quarry;
  }

  // ---------- the carry of a patient (17 § Patients and hospitals) ----------

  /** The bed a `carry_patient` job brings its patient to (the producer keeps it the patient's own), or -1 for any other job. */
  carryBed(job: Job): TileIndex {
    const bed = job.data['bedTile'];
    return typeof bed === 'number' && this.typeId(job) === CARRY_PATIENT ? bed : -1;
  }

  /** The job whose worker has this creature in its arms, or undefined. */
  private carryOf(patientId: EntityId): Job | undefined {
    const job = this.byKey(`${CARRY_PATIENT}:${patientId}`) as Job | undefined;
    return job !== undefined && isLifted(job) ? job : undefined;
  }

  /** The dwarf that has this creature in its arms, or 0. */
  carrierOf(patientId: EntityId): EntityId {
    return this.carryOf(patientId)?.workerId ?? 0;
  }

  /** The creature a dwarf has in its arms, or 0. */
  carriedBy(workerId: EntityId): EntityId {
    const jobId = this.world.entities.get(workerId, C.Worker)?.jobId ?? 0;
    const job = jobId === 0 ? undefined : this.jobs.get(jobId);
    return job !== undefined && job.workerId === workerId && isLifted(job) ? job.target.ref : 0;
  }

  /** Whether somebody is at the patient's bandage this moment, or almost there with it: a carrier waits for it, before it lifts and on the way. */
  beingBandaged(patientId: EntityId): boolean {
    return this.byKey(`stop_bleeding:${patientId}`)?.state === 'working' || medicNear(this.readers, patientId);
  }

  /** The carrier takes the patient up: it is on the carrier's tile from now on, and the treatments under way on it follow it. */
  lift(job: Job): void {
    job.data['lifted'] = true;
    delete job.data['standTile'];
    for (const id of this.byEntityTarget.get(job.target.ref) ?? []) {
      const other = this.jobs.get(id);
      if (other === undefined || other === job || other.state !== 'working' || other.producer !== job.producer) continue;
      other.state = 'travelling';
      delete other.data['standTile'];
    }
    this.bringAlong(job);
  }

  /** A carried patient is where its carrier is. */
  bringAlong(job: Job): void {
    const at = this.workerTile(job.workerId);
    if (isLifted(job) && at >= 0) this.movement?.teleport(job.target.ref, at);
  }

  /** T-1467: a job's `data.anchorTile` is moved here only, so `hasUrgent`'s kept candidates know of it. */
  moveAnchor(job: Job, tile: TileIndex): void {
    job.data['anchorTile'] = tile;
    this.anchorWrites += 1;
  }

  /**
   * The tile a job is anchored at, for stand tiles and distances: `data.anchorTile` when a producer
   * gives one (a building job targets the building's id), a numeric work tile, else the target.
   */
  anchorTile(job: Job): TileIndex {
    const a = job.data['anchorTile'];
    if (typeof a === 'number') return a;
    if (typeof job.workTile === 'number') return job.workTile;
    if (job.target.kind === 'entity') {
      const pos = this.world.entities.get(job.target.ref, C.Position);
      if (pos) return this.world.map.index(pos.x, pos.y, pos.z);
    }
    return job.target.ref;
  }

  /**
   * Where a worker stands to take an item: the item's tile, or, when nobody can stand there (what
   * lies in a built chest), the nearest walkable tile beside it that the worker reaches (by
   * estimated distance, ties by tile index).
   */
  fetchTile(itemTile: TileIndex, workerId: EntityId): TileIndex {
    const map = this.world.map;
    const pathing = this.readers.pathing;
    if (!map.validIndex(itemTile) || pathing.labelOf(itemTile, 'walker') !== 0) return itemTile;
    const from = this.workerTile(workerId);
    if (from < 0) return itemTile;
    const label = pathing.labelOf(from, 'walker');
    const at = map.unpack(from);
    let best = itemTile;
    let bestD = Number.POSITIVE_INFINITY;
    for (const n of map.neighbors8(itemTile).sort((a, b) => a - b)) {
      if (pathing.labelOf(n, 'walker') !== label || !pathing.passable(n, 'walker', FORTRESS_WALKER)) continue;
      const d = estDistance(at, map.unpack(n));
      if (d < bestD) {
        best = n;
        bestD = d;
      }
    }
    return best;
  }

  /**
   * A fortress walker may enter the tile. The labels know the terrain only (22), so a tile they join to
   * the worker can still be forbidden traffic (03), which the pathfinder keeps every dwarf out of.
   */
  private enterable(t: TileIndex): boolean {
    return this.world.map.validIndex(t) && this.readers.pathing.passable(t, 'walker', FORTRESS_WALKER);
  }

  /** Whether a tile lies under water too deep to stop in (`underWater`): no stand tile, and nothing on it is fetched. */
  sunk(t: TileIndex): boolean {
    return this.world.map.validIndex(t) && underWater(this.world.map, t);
  }

  /**
   * A tile a worker may stand on for the job: one a fortress walker may enter, and not under water, where
   * nobody stops (10 § Behavior selection). A fallen dwarf is taken up out of it without a stop.
   */
  private standable(job: Job, t: TileIndex): boolean {
    return this.enterable(t) && (!this.sunk(t) || this.typeId(job) === CARRY_PATIENT);
  }

  /** The first tile, in index order, that the job could be done from were it not under water, and that a worker with its labor walks to; -1 for none. */
  sunkStand(job: Job): TileIndex {
    const seats = this.laborSeats(this.jobLabor(job));
    const target = this.anchorTile(job);
    if (seats === null || !this.world.map.validIndex(target) || this.typeId(job) === CARRY_PATIENT) return -1;
    const at = typeof job.workTile === 'number' ? [job.workTile] : job.workTile === 'at' ? [target] : this.world.map.neighbors8(target);
    const extra = this.producers.find((p) => p.id === job.producer)?.extraStandTiles?.(job) ?? [];
    return [...at, ...extra].filter((t) => this.sunk(t) && this.seated(seats, t)).sort((a, b) => a - b)[0] ?? -1;
  }

  /**
   * `jobs.underWater(id)` (§ Blocking and retry): where the water lies that keeps everybody from a job, when that is
   * what does: on the tool or the input it waits for, or on every tile it could be done from. Reads only.
   */
  underWater(job: Job): { readonly tile: TileIndex; readonly what: 'stand' | 'input' | 'tool'; readonly item: EntityId } | null {
    const reason = job.blockedReason;
    if (reason === 'missing_input' || reason === 'no_tool') {
      const from = this.retryOrigin(job);
      if (from < 0) return null;
      const input = reason === 'no_tool' ? undefined : job.inputs[this.unfoundInput(job)];
      const item = reason === 'no_tool' ? (job.tool === null ? 0 : this.items.sunkTool?.(job.tool, from, jobToolMaterial(job)) ?? 0)
        : input === undefined ? 0 : this.items.sunkItem?.({ ...input.filter, excludeIds: [...(input.filter.excludeIds ?? []), ...input.reserved, ...input.delivered] }, from) ?? 0;
      return item === 0 ? null : { tile: this.items.tileOf(item), what: reason === 'no_tool' ? 'tool' : 'input', item };
    }
    if ((job.state !== 'open' && reason !== 'unreachable') || this.reachedStand(job, this.standTiles(job)) !== undefined) return null;
    const tile = this.sunkStand(job);
    return tile < 0 ? null : { tile, what: 'stand', item: 0 };
  }

  /**
   * T-530: the pocket a tile lies in, 0 outside every pocket. A pocket is a walk region of a fortress
   * walker, the forbidden set (03) honoured, that borders a forbidden tile and closes within
   * `STAND_POCKET_TILES` tiles (a workshop site whose forbidden corners and the walls beside it shut
   * its footprint in, a room behind a forbidden doorway). The labels know the terrain only (22) and
   * join such a pocket to the region around it; only two tiles in the same pocket, or both outside
   * every pocket, are joined for a fortress walker. Computed from the forbidden tiles once per relabel.
   * Where they cut larger ground in two (the only way in, forbidden), each part but the hearth hall's is a pocket too.
   */
  pocketOf(t: TileIndex): number {
    const pathing = this.readers.pathing;
    const revision = pathing.connectivityRevision();
    if (this.pockets.revision !== revision) this.pockets = { revision, ...this.findPockets() };
    const pocket = this.pockets.of.get(t) ?? 0;
    return pocket !== 0 || this.pockets.parts === null ? pocket : this.pockets.parts(t);
  }

  /**
   * Every closed pocket beside a forbidden tile: tile to pocket id (an open region's tiles map to 0), the parts of larger
   * ground (negative ids, 0 for the hearth hall's; null when it is whole), and whether anything is shut off.
   */
  private findPockets(): { of: Map<TileIndex, number>; parts: ((t: TileIndex) => number) | null; closed: boolean } {
    const of = new Map<TileIndex, number>();
    if (!this.readers.has('03')) return { of, parts: null, closed: false };
    const forbidden = this.readers.of<{ forbiddenTiles(): readonly TileIndex[] }>('03').forbiddenTiles();
    if (forbidden.length === 0) return { of, parts: null, closed: false };
    const map = this.world.map;
    const pathing = this.readers.pathing;
    let next = 1;
    for (const f of forbidden) {
      for (const start of [...map.neighbors8(f), map.above(f), map.below(f)]) {
        if (start < 0 || of.has(start) || !map.validIndex(start) || !pathing.passable(start, 'walker', FORTRESS_WALKER)) continue;
        // A breadth-first walk from the tile until it closes, grows past the limit, or meets an open region.
        const seen = [start];
        const inSeen = new Set<TileIndex>(seen);
        let open = false;
        for (let k = 0; k < seen.length && !open; k += 1) {
          for (const [n] of pathing.edges(seen[k] as TileIndex, 'walker', FORTRESS_WALKER)) {
            if (inSeen.has(n)) continue;
            if (of.get(n) === 0 || seen.length >= STAND_POCKET_TILES) { open = true; break; }
            inSeen.add(n);
            seen.push(n);
          }
        }
        const id = open ? 0 : next;
        if (!open) next += 1;
        for (const t of seen) of.set(t, id);
      }
    }
    const part = pathing.partsBeside(forbidden, 'walker', FORTRESS_WALKER);
    if (part === null) return { of, parts: null, closed: next > 1 };
    const hall = this.hallTile();
    let home = hall === undefined ? 0 : part(hall);
    // With no hall on ground that is cut: the first open ground beside a forbidden tile.
    if (home === 0) for (const [t, id] of of) if (id === 0 && home === 0) home = part(t);
    return { of, parts: (t) => { const p = part(t); return p === 0 || p === home ? 0 : -p; }, closed: true };
  }

  /** Whether forbidden tiles keep a fortress walker at `from` from `to`: `to` is one, or a pocket of theirs parts the two. No label is asked. */
  shutOff(from: TileIndex, to: TileIndex): boolean {
    return this.pocketOf(from) !== this.pocketOf(to) || (from !== to && !this.readers.pathing.passable(to, 'walker', FORTRESS_WALKER));
  }

  /** What lies on the side of the forbidden tiles that `from` is on, for a search for an item; null when they part nothing. */
  sideOf(from: TileIndex): ((tile: TileIndex) => boolean) | null {
    return this.searchAllowed(from, null);
  }

  /** The two tiles share a connectivity label, and a pocket of the forbidden set does not part them. */
  private joined(from: TileIndex, label: number, t: TileIndex): boolean {
    return this.readers.pathing.labelOf(t, 'walker') === label && this.pocketOf(t) === this.pocketOf(from);
  }

  /**
   * T-859: the item locations an input search from `from` may take (`11` § Assignment step 4): those
   * `inside` allows (null: every one) that lie in the pocket of the forbidden set `from` lies in, or
   * outside every pocket when `from` does. An item no fortress walker stands on (in a built chest) lies
   * in the pocket of an enterable tile beside it. Null, the search unchanged, when no forbidden tile
   * closes a pocket. The pockets are already found once per relabel, so each candidate costs a map read.
   */
  private searchAllowed(from: TileIndex, inside: ((tile: TileIndex) => boolean) | null): ((tile: TileIndex) => boolean) | null {
    if (from < 0 || !this.world.map.validIndex(from)) return inside;
    const pocket = this.pocketOf(from);
    if (!this.pockets.closed) return inside;
    const pathing = this.readers.pathing;
    const map = this.world.map;
    const reached = (t: TileIndex): boolean => {
      if (pathing.labelOf(t, 'walker') !== 0) return this.pocketOf(t) === pocket;
      return map.neighbors8(t).some((n) => n >= 0 && map.validIndex(n) && pathing.labelOf(n, 'walker') !== 0 && pathing.passable(n, 'walker', FORTRESS_WALKER) && this.pocketOf(n) === pocket);
    };
    return inside === null ? reached : (t) => inside(t) && reached(t);
  }

  /**
   * Where a claim searches for the job's inputs (`11` § Assignment step 4): the tile they are delivered
   * to, or else a stand tile of the job, when the worker reaches it; else the worker's own tile. The
   * inputs nearest the job, not the worker: a worker that claimed its workshop's job at the dining hall
   * fetched what lay nearest the dining hall and carried it, heavy, the whole way back (T-655).
   */
  inputOrigin(job: Job, workerId: EntityId): TileIndex {
    const from = this.workerTile(workerId);
    if (from < 0) return from;
    const label = this.readers.pathing.labelOf(from, 'walker');
    const delivery = job.data['deliveryTile'];
    if (typeof delivery === 'number' && this.world.map.validIndex(delivery) && this.joined(from, label, delivery)) return delivery;
    return this.reachableStands(job, workerId)[0] ?? from;
  }

  /** The stand tiles that share the worker's connectivity label (and pocket). */
  reachableStands(job: Job, workerId: EntityId): TileIndex[] {
    const from = this.workerTile(workerId);
    if (from < 0) return [];
    const label = this.readers.pathing.labelOf(from, 'walker');
    return this.standTiles(job).filter((t) => this.joined(from, label, t));
  }

  /** The stand tiles the job is to be finished from, that this worker reaches, when its producer minds which (`finishingStands`); null: any. */
  finishingStands(job: Job, workerId: EntityId): readonly TileIndex[] | null {
    const producer = this.producers.find((p) => p.id === job.producer);
    if (producer?.finishingStands === undefined) return null;
    const from = this.workerTile(workerId);
    if (from < 0) return null;
    const label = this.readers.pathing.labelOf(from, 'walker');
    const reached = producer.finishingStands(job, this.reachableStands(job, workerId))?.filter((t) => this.enterable(t) && this.joined(from, label, t)) ?? [];
    return reached.length > 0 ? reached : null;
  }

  /** True when at least one stand tile of the job shares the worker's connectivity label without allocating arrays. */
  hasReachableStand(job: Job, workerId: EntityId): boolean {
    const from = this.workerTile(workerId);
    if (from < 0) return false;
    const label = this.readers.pathing.labelOf(from, 'walker');
    // A carry ends at the bed: its carrier must reach the patient and the bed.
    const bed = this.carryBed(job);
    if (bed >= 0 && !(this.joined(from, label, bed) && this.enterable(bed))) return false;
    const wt = job.workTile;
    if (typeof wt === 'number') return this.joined(from, label, wt) && this.standable(job, wt);
    const target = this.anchorTile(job);
    const map = this.world.map;
    if (!map.validIndex(target)) return false;
    if (wt === 'at') {
      if (this.joined(from, label, target) && this.standable(job, target)) return true;
    } else {
      for (const n of map.neighbors8(target)) {
        if (this.standable(job, n) && this.joined(from, label, n)) {
          return true;
        }
      }
    }
    const producer = this.producers.find((p) => p.id === job.producer);
    for (const extra of producer?.extraStandTiles?.(job) ?? []) {
      if (this.standable(job, extra) && this.joined(from, label, extra)) {
        return true;
      }
    }
    return false;
  }

  private emit(event: GameEvent): void {
    if (this.emitter !== null) this.emitter(event);
    else this.world.emit(event);
  }

  /** Run `fn` with a context's emit as the sink for the events it causes. */
  withContext<T>(emit: (event: GameEvent) => void, fn: () => T): T {
    const before = this.emitter;
    this.emitter = emit;
    try {
      return fn();
    } finally {
      this.emitter = before;
    }
  }

  private notify(job: Job, event: GameEvent): void {
    this.emit(event);
    const producer = this.producers.find((p) => p.id === job.producer);
    producer?.onJobEvent?.(event);
  }

  // ---------- the sink ----------

  exists(key: string): boolean {
    return this.byKeyMap.has(key);
  }

  targeted(ref: EntityId): boolean {
    return this.byEntityTarget.has(ref);
  }

  private setKey(key: string, id: number): void {
    this.byKeyMap.set(key, id);
    const head = headOf(key);
    const keys = this.keysByHead.get(head);
    if (keys === undefined) this.keysByHead.set(head, new Set([key]));
    else keys.add(key);
  }

  keysWithPrefix(prefix: string): string[] {
    // (Asked every tick, for a head: the other jobs of the hall are not looked at.)
    return Array.from(prefix.endsWith(':') && prefix.indexOf(':') === prefix.length - 1 ? this.keysByHead.get(prefix) ?? [] : this.byKeyMap.keys()).filter((key) => key.startsWith(prefix)).sort();
  }

  byKey(key: string): Readonly<Job> | undefined {
    const id = this.byKeyMap.get(key);
    return id === undefined ? undefined : this.jobs.get(id);
  }

  create(key: string, specIn: Readonly<Record<string, unknown>> | JobSpec): number {
    const existing = this.byKeyMap.get(key);
    if (existing !== undefined) return existing;
    const spec = specIn as JobSpec;
    const types = this.registry.table<JobTypeRow>('jobTypes');
    const type = types.index(spec.type);
    const row = types.byIndex(type) as JobTypeRow;
    const priority = spec.priority ?? PRIORITY_DEFAULT;
    const id = this.nextJobId;
    this.nextJobId += 1;
    const job: Job = {
      id,
      key,
      type,
      producer: row.producer,
      priority: priority as Priority,
      target: { ...spec.target },
      workTile: spec.workTile,
      inputs: (spec.inputs ?? []).map((i) => ({
        filter: { ...i.filter },
        count: i.count,
        ...(i.wholeItem ? { wholeItem: true as const } : {}),
        reserved: [],
        delivered: [],
      })),
      tool: spec.tool !== undefined ? spec.tool : ((row.tool as Job['tool']) ?? null),
      state: 'open',
      blockedReason: null,
      retryTick: 0,
      workerId: 0,
      progress: 0,
      createdTick: this.now,
      claimedTick: 0,
      data: { ...(spec.data ?? {}) },
    };
    this.jobs.set(id, job);
    this.indexTarget(job);
    this.invalidateWorkAvailability();
    this.ids.push(id);
    this.anchorWrites += 1;
    if (this.mayCallOf(job)) this.mayCall.push(id);
    if (row.id === BENCH_WORK) this.bench.push(id);
    this.setKey(key, id);
    this.notify(job, { type: 'JobCreated', jobId: id, jobType: row.id, target: job.target.ref });
    const reason = this.openProblem(job);
    if (reason !== null) this.block(job, reason);
    return id;
  }

  cancelKey(key: string, reason: string): void {
    const id = this.byKeyMap.get(key);
    if (id !== undefined) this.cancel(id, reason);
  }

  /** `11` § Cancellation: reservations release; the worker is freed; the job is removed. */
  cancel(jobId: number, reason: string): void {
    const job = this.jobs.get(jobId);
    if (job === undefined || job.state === 'done' || job.state === 'cancelled') return;
    this.releaseReservations(job);
    this.freeWorker(job, true);
    job.state = 'cancelled';
    this.remove(job);
    this.notify(job, { type: 'JobCancelled', jobId: job.id, jobType: this.typeId(job), reason, target: job.target.ref });
  }

  setPriority(jobId: number, priority: Priority): void {
    const job = this.jobs.get(jobId);
    if (job !== undefined) job.priority = priority;
  }

  /** A done job leaves the board. */
  finish(job: Job): void {
    this.remove(job);
  }

  private remove(job: Job): void {
    this.invalidateWorkAvailability();
    this.unindexTarget(job);
    this.jobs.delete(job.id);
    this.byKeyMap.delete(job.key);
    this.keysByHead.get(headOf(job.key))?.delete(job.key);
    // (Ascending: found by halves.)
    const at = ascendingIndex(this.ids, job.id);
    if (at >= 0) this.ids.splice(at, 1);
    const call = ascendingIndex(this.mayCall, job.id);
    if (call >= 0) this.mayCall.splice(call, 1);
    const bench = ascendingIndex(this.bench, job.id);
    if (bench >= 0) this.bench.splice(bench, 1);
  }

  /** Whether a job may ever call a worker (`summons`): its producer and its `summon` mark are set when it is made. */
  private mayCallOf(job: Job): boolean {
    return job.data['summon'] === true || job.producer === 'health';
  }

  // ---------- blocking ----------

  /**
   * Why an open job cannot be worked by anyone right now: `no_worker` when no dwarf has its labor,
   * `unreachable` when no dwarf with the labor shares a label with a stand tile, `kept_out` when it lies in a
   * cavern that nobody goes to now ({@link keptOut}), `no_hunter` when it is the hunt of a beast that nobody with
   * the labor may go after now ({@link standsUp}); null otherwise.
   */
  openProblem(job: Job): string | null {
    if (this.keptOut(job)) return this.keptReason(job);
    const labor = this.jobLabor(job);
    if (labor === 0) return null;
    let seats = this.laborSeats(labor);
    if (seats === null) return 'no_worker';
    if (this.fierceHunt(job) !== null) {
      seats = this.seatsOf((w) => this.laborEnabled(w, labor) && this.standsUp(job, w));
      if (seats === null) return 'no_hunter';
    }
    // Some worker with the labor reaches a stand tile (`reachableStands` non-empty): a stand tile in its label and pocket.
    const bed = this.carryBed(job);
    if (bed >= 0 && !(this.enterable(bed) && this.seated(seats, bed))) return 'unreachable';
    return this.standTiles(job).some((t) => this.seated(seats, t) && (bed < 0 || this.joined(t, this.readers.pathing.labelOf(t, 'walker'), bed))) ? null : 'unreachable';
  }

  /**
   * T-1433: where the living workers who have the labor stand (every worker for labor 0), as label to the pockets
   * of the forbidden set they stand in, those with no tile left out; null when no worker has the labor. A stand tile
   * is reached by one of them (`joined`) when its label and pocket are among these. Kept for one `retryBlocked` pass,
   * in which nothing moves a worker or changes a labor: twenty retried jobs of one labor ask the workers once.
   */
  private laborSeats(labor: number): ReadonlyMap<number, ReadonlySet<number>> | null {
    const kept = this.seatsMemo?.get(labor);
    if (kept !== undefined) return kept;
    const out = this.seatsOf((w) => labor === 0 || this.laborEnabled(w, labor));
    this.seatsMemo?.set(labor, out);
    return out;
  }

  /** Where the living workers that `takes` names stand, as {@link laborSeats} gives them; null when it names none. */
  private seatsOf(takes: (workerId: EntityId) => boolean): ReadonlyMap<number, ReadonlySet<number>> | null {
    let any = false;
    const seats = new Map<number, Set<number>>();
    for (const w of this.workers()) {
      if (!takes(w)) continue;
      any = true;
      const at = this.workerTile(w);
      if (at < 0) continue;
      const label = this.readers.pathing.labelOf(at, 'walker');
      let pockets = seats.get(label);
      if (pockets === undefined) {
        pockets = new Set();
        seats.set(label, pockets);
      }
      pockets.add(this.pocketOf(at));
    }
    return any ? seats : null;
  }

  /** 09's reader, for the hunt of a living beast that fights back; null for any other job. */
  private fierceHunt(job: Job): ForagingReader | null {
    if (this.typeId(job) !== 'hunt' || !this.readers.has('09')) return null;
    const quarry = Number(job.data['animal'] ?? job.target.ref);
    // One that is dead is a carcass to bring in.
    if (!this.world.entities.alive(quarry) || typeof job.data['diedTick'] === 'number') return null;
    const hunts = this.readers.of<ForagingReader>('09');
    return hunts.huntSkill(this.world.entities.get(quarry, C.Creature)?.species ?? 0) > 0 ? hunts : null;
  }

  /** 09 § Hunting, *What fights back*: whether the worker may go on this hunt; true for any other job. */
  private standsUp(job: Job, workerId: EntityId): boolean {
    return this.fierceHunt(job)?.mayHunt(workerId, Number(job.data['animal'] ?? job.target.ref)) ?? true;
  }

  /** An open hunt that nobody may go on any more says so (`no_hunter`). */
  private setHuntsAside(): void {
    for (const id of [...this.ids]) {
      const job = this.jobs.get(id);
      if (job?.state === 'open' && this.fierceHunt(job) !== null && this.openProblem(job) === 'no_hunter') this.block(job, 'no_hunter');
    }
  }

  /**
   * § Blocking and retry, *Cut off* (T-1867): an open job that nobody has, and that nobody can come to or do any more, is
   * blocked and says why. Each is looked at once an hour, at a tick of its own, a few of a hall's hundreds each tick.
   * Not a hunt, whose quarry walks, nor a job open to some only, which is looked at again of itself.
   */
  private setCutOffAside(): void {
    const turn = this.now % TICKS_PER_HOUR;
    const due: Job[] = [];
    for (const id of this.ids) {
      if (id % TICKS_PER_HOUR !== turn) continue;
      const job = this.jobs.get(id) as Job;
      if (job.state !== 'open' || this.now - job.createdTick < TICKS_PER_HOUR || job.data['clearFor'] !== undefined || this.typeId(job) === 'hunt') continue;
      due.push(job);
    }
    if (due.length === 0) return;
    this.seatsMemo = new Map();
    try {
      // (Asked of all before any is blocked: a producer may answer an event by making or dropping jobs.)
      const cut = due.map((job) => [job, this.openProblem(job)] as const).filter(([, reason]) => reason !== null && reason !== 'no_hunter');
      for (const [job, reason] of cut) {
        if (this.jobs.get(job.id) !== job || job.state !== 'open') continue;
        // One made, or freed by its foe, while its ground is kept out of holds nothing meanwhile, as those set aside with the word.
        if (reason === 'kept_out' || reason === 'death_place') this.releaseReservations(job, true);
        this.block(job, reason as string);
      }
    } finally {
      this.seatsMemo = null;
    }
  }

  /** Whether a tile shares the label and pocket of one of `laborSeats`'s workers. */
  private seated(seats: ReadonlyMap<number, ReadonlySet<number>>, t: TileIndex): boolean {
    return seats.get(this.readers.pathing.labelOf(t, 'walker'))?.has(this.pocketOf(t)) === true;
  }

  /** `jobs.reachedBeside`: the tiles with a neighbour on their level that a worker with the job type's labor shares a label and pocket with. */
  reachedBeside(jobType: string, tiles: readonly TileIndex[]): TileIndex[] {
    const type = this.registry.table<JobTypeRow>('jobTypes').byId(jobType);
    const seats = type === undefined || tiles.length === 0 ? null : this.laborSeats(this.laborOf(type.labor));
    if (seats === null) return [];
    return tiles.filter((tile) => this.world.map.neighbors8(tile).some((n) => this.enterable(n) && !this.sunk(n) && this.seated(seats, n)));
  }

  private noteBlocked(id: number, reason: string): void {
    this.blockWrites += 1;
    let ids = this.blockedBy.get(reason);
    if (ids === undefined) {
      ids = new Set();
      this.blockedBy.set(reason, ids);
    }
    ids.add(id);
  }

  block(job: Job, reason: string): void {
    this.blockWrites += 1;
    this.invalidateWorkAvailability();
    job.state = 'blocked';
    job.blockedReason = reason;
    this.noteBlocked(job.id, reason);
    job.retryTick = this.now + this.retryWait(job);
    this.notify(job, { type: 'JobBlocked', jobId: job.id, jobType: this.typeId(job), reason, target: job.target.ref });
  }

  /**
   * `unclaim(job, reason)`: release undelivered inputs, free the worker, block. A walk that found no route
   * (`reason` unreachable) waits for a reachability trigger, or `FAILED_WALK_RETRY_TICKS` when none comes. A walk that failed to reach `walkedTo` while
   * the labels no longer connect the worker to it did not fail despite connected labels (a door locked
   * on its way): it retries on the timer. A walk bound for an item (`fetched`, the item's id) is no failure
   * of the job's stand tiles: it retries on the timer, and the next input search passes that item by.
   * A worker turned back with no walk tried (`walkedTo` null: no stand tile of the job is joined to it
   * and a fortress walker may enter, T-537) failed no walk either: it retries on the timer.
   */
  unclaim(job: Job, reason: string, walkedTo: TileIndex | null = -1, fetched: EntityId = 0): void {
    const worker = job.workerId;
    this.releaseReservations(job, true);
    this.freeWorker(job, true);
    if (reason === 'unreachable' && fetched === 0 && walkedTo !== null && !this.labelsApart(worker, walkedTo)) job.failedWalk = true;
    else delete job.failedWalk;
    if (reason === 'unreachable' && fetched !== 0) job.data['unreachableItem'] = fetched;
    this.block(job, reason);
    if (job.failedWalk === true) job.retryTick = this.now + FAILED_WALK_RETRY_TICKS;
    this.blockWrites += 1;
  }

  /** Whether the labels, or a pocket of the forbidden set (T-530), now keep a worker from a tile its walk was bound for. */
  private labelsApart(workerId: EntityId, tile: TileIndex): boolean {
    const from = this.workerTile(workerId);
    if (tile < 0 || from < 0 || !this.world.map.validIndex(tile)) return false;
    const pathing = this.readers.pathing;
    return pathing.labelOf(from, 'walker') !== pathing.labelOf(tile, 'walker') || this.pocketOf(from) !== this.pocketOf(tile);
  }

  /** A trigger fired: blocked jobs with this reason (and, for tiles, in a changed chunk) retry now. */
  trigger(reason: string, chunks: ReadonlySet<number> | null = null): void {
    const map = this.world.map;
    const ids = this.blockedBy.get(reason);
    if (ids === undefined) return;
    // Each item created triggers `missing_input` and `no_tool`: a caravan's goods or a raid's gear, hundreds in one tick.
    if (chunks === null) {
      const last = this.triggered.get(reason);
      if (last !== undefined && last.now === this.now && last.writes === this.blockWrites) return;
      this.triggered.set(reason, { now: this.now, writes: this.blockWrites });
    }
    // Each blocked job is touched alone, so the order the set gives does not matter.
    for (const id of ids) {
      const job = this.jobs.get(id);
      if (job === undefined || job.state !== 'blocked' || job.blockedReason !== reason) {
        ids.delete(id);
        continue;
      }
      if (chunks !== null && job.target.kind === 'tile' && map.validIndex(job.target.ref) && !chunks.has(map.chunkOf(job.target.ref))) {
        continue;
      }
      delete job.failedWalk;
      job.retryTick = Math.min(job.retryTick, this.now);
    }
  }

  /**
   * `retryBlocked(n)`: blocked jobs whose retry is due, in creation order from the cursor, at most
   * `BLOCKED_RETRIES_PER_TICK` of them. A blocked job opens only once its reason is gone: `no_worker`
   * and `unreachable` (D-054), and `missing_input` and `no_tool` (Decision F-01a, D-153).
   */
  retryBlocked(): void {
    const due: number[] = [];
    for (const id of this.ids) {
      const job = this.jobs.get(id) as Job;
      if (job.retryTick > this.now) continue;
      if (job.state === 'blocked' || (job.state === 'open' && job.data['clearFor'] !== undefined)) due.push(id);
    }
    if (due.length === 0) return;
    this.toolOnHandMemo = new Map();
    this.seatsMemo = new Map();
    this.foundMemo = new Map();
    this.sharedWays = new SharedWays();
    try {
      this.retryDue(due);
    } finally {
      this.toolOnHandMemo = null;
      this.seatsMemo = null;
      this.foundMemo = null;
      this.sharedWays = null;
    }
  }

  private retryDue(due: readonly number[]): void {
    let start = due.findIndex((id) => id > this.blockedRetryCursor);
    if (start < 0) start = 0;
    const n = Math.min(BLOCKED_RETRIES_PER_TICK, due.length);
    for (let k = 0; k < n; k += 1) {
      const id = due[(start + k) % due.length] as number;
      const job = this.jobs.get(id) as Job;
      this.blockWrites += 1;
      this.blockedRetryCursor = id;
      if (job.state === 'open') {
        this.lookAgain(job);
        continue;
      }
      // A failed walk that no trigger cleared is retried as any other block once its longer wait is over.
      delete job.failedWalk;
      if (this.keptOut(job)) {
        this.heldKeptOut(job);
        continue;
      }
      const reason = job.blockedReason;
      if (reason === 'no_magma' && job.producer === 'workshops' && this.readers.has('12') &&
        !this.readers.of<{ isMagmaPowered(id: EntityId): boolean }>('12').isMagmaPowered(job.target.ref)) {
        job.retryTick = this.now + this.retryWait(job);
        continue;
      }
      if (reason === 'no_worker' || reason === 'unreachable' || reason === 'turned_back' || reason === 'kept_out' || reason === 'death_place' || reason === 'no_hunter') {
        const kept = reason === 'kept_out' || reason === 'death_place';
        const still = this.openProblem(job) ?? (kept && this.wantsKept(job) ? this.keptReason(job) : null);
        if (kept && still !== 'kept_out' && still !== 'death_place') delete job.data['keptInput'];
        if (still !== null) {
          job.blockedReason = still;
          this.noteBlocked(job.id, still);
          job.retryTick = this.now + this.retryWait(job);
          continue;
        }
      }
      if (reason === 'threatened') {
        if (this.threatHolds(job)) {
          job.retryTick = this.now + this.retryWait(job);
          continue;
        }
        if (!this.opensToSome(job)) {
          job.retryTick = this.nextLook(job);
          continue;
        }
        delete job.data['threatInput'];
      }
      // T-1156: a reason of the producer's bounded wait (`completeWait`) holds while the producer says so.
      if (reason !== null && this.producers.find((p) => p.id === job.producer)?.completeWait?.(job)?.reason === reason &&
        this.producers.find((p) => p.id === job.producer)?.blockHolds?.(job) === true) {
        job.retryTick = this.now + this.retryWait(job);
        continue;
      }
      if (reason === 'missing_input' && this.standsApart(job)) {
        if (!this.opensToWhoFinds(job)) {
          job.retryTick = this.now + this.retryWait(job);
          continue;
        }
      } else if (reason === 'missing_input' || reason === 'no_tool') {
        if (!this.inputsAvailable(job)) {
          job.retryTick = this.now + this.retryWait(job);
          continue;
        }
      }
      job.state = 'open';
      this.invalidateWorkAvailability();
      job.blockedReason = null;
      this.notify(job, { type: 'JobUnblocked', jobId: job.id, jobType: this.typeId(job), target: job.target.ref });
    }
  }

  /**
   * Where a blocked job's retry searches for its inputs and tool: its first stand tile, in index order,
   * that shares a connectivity label (and pocket) with a worker who has the job's labor (any worker for a
   * job whose labor its producer decides), one that the thing the job names can be brought to before any other; else its first stand tile; else its anchor; -1 when none is on
   * the map. A first stand tile no worker reaches (a sealed vault's chamber, an unbreached cavern's floor)
   * finds nothing the workers could fetch.
   */
  private retryOrigin(job: Job): TileIndex {
    const stands = this.standTiles(job);
    // T-1845: one from which the thing the job names can be fetched, before one that a dwarf shut in stands by.
    const from = stands.length > 0 ? (this.reachedStand(job, stands.filter((t) => this.namedPast(job, t) < 0)) ?? this.reachedStand(job, stands) ?? (stands[0] as TileIndex)) : this.anchorTile(job);
    return from < 0 || !this.world.map.validIndex(from) ? -1 : from;
  }

  /** The first of `stands` joined to a worker who has the job's labor (any worker when its labor is 0), or undefined. */
  private reachedStand(job: Job, stands: readonly TileIndex[]): TileIndex | undefined {
    const seats = this.laborSeats(this.jobLabor(job));
    return seats === null ? undefined : stands.find((t) => this.seated(seats, t));
  }

  /** Whether the units an input still needs are found from `from`, as a blocked job's retry searches (labels only, nothing reserved), on the tiles `clear` allows. */
  private inputFound(job: Job, input: JobInput, from: TileIndex, clear: ((tile: TileIndex) => boolean) | null = null, filter: ItemFilter = this.askedFor(job, input)): boolean {
    const units = job.data['inputUnits'] === true && input.wholeItem !== true;
    const count = (id: EntityId): number => (units ? (this.items.countOf?.(id) ?? 1) : 1);
    const needed = this.inputNeeded(job, input);
    if (needed <= 0) return true;
    if (from < 0) return false;
    if (this.inputUnbounded(job, input)) return false;
    // T-1433: whether the search finds the units depends on where it starts only through the label and the pocket (it
    // takes every item it accepts before it fails, and accepts by those): within a retry pass, which moves nothing, the
    // retries of one input from one region search once.
    const memo = clear === null ? this.foundMemo : null;
    const key = memo === null ? '' : this.foundKey(filter, needed, units, from);
    const known = memo?.get(key);
    if (known !== undefined) return known;
    // An item a worker reaches only through forbidden tiles is not found, as the claim's search does not find it.
    const allowed = this.searchAllowed(from, clear) ?? undefined;
    const found =
      units && this.items.findUnits !== undefined
        ? this.items.findUnits(filter, needed, from, false, allowed)
        : this.items.findItems(filter, needed, from, allowed);
    const ok = found.reduce((sum, id) => sum + count(id), 0) >= needed;
    memo?.set(key, ok);
    return ok;
  }

  /** Whether an input is of a build that takes any material for it (14 § Placement 2). */
  private ofAnyMaterial(job: Job, input: JobInput): boolean {
    return this.typeId(job) === 'build' && this.items.takesAny?.(input.filter) === true;
  }

  /** What an input is searched for with: its filter, without what it has already; and of any material, without what is left to the builds that name theirs. */
  private askedFor(job: Job, input: JobInput): ItemFilter {
    const filter = this.stillAsked(input);
    return this.ofAnyMaterial(job, input) ? this.leaveToNamed(job, filter) : filter;
  }

  private stillAsked(input: JobInput): ItemFilter {
    return { ...input.filter, excludeIds: [...(input.filter.excludeIds ?? []), ...input.reserved, ...input.delivered] };
  }

  /**
   * 14 § Placement 2, *Any material*: a filter without the pieces other builds are to be made of by name, and without a material
   * of which there is no more than such builds still wait for. One that nobody can come to has no claim on them. Only finished
   * pieces are left: of stone, logs, blocks and bars each build takes what it finds.
   */
  private leaveToNamed(job: Job, filter: ItemFilter): ItemFilter {
    if (this.items.asksForPiece?.(filter) !== true) return filter;
    const pieces: EntityId[] = [];
    const owed = new Map<string, { readonly types: readonly number[]; readonly materialId: number; units: number }>();
    const leave = ({ itemId, materialId, types }: ItemFilter, units: number): void => {
      if (units <= 0 || types?.some((t) => filter.types?.includes(t)) !== true) return;
      if (itemId !== undefined) pieces.push(itemId);
      else if (materialId !== undefined) {
        const key = `${materialId}|${types.join()}`;
        const known = owed.get(key);
        if (known === undefined) owed.set(key, { types, materialId, units });
        else known.units += units;
      }
    };
    // Those that wait for a tree to be felled have no job yet.
    const unready = this.readers.has('14') ? this.readers.of<{ unreadyInputs?(): readonly { filter: ItemFilter; count: number }[] }>('14').unreadyInputs?.() ?? [] : [];
    for (const input of unready) leave(input.filter, input.count);
    for (const id of this.ids) {
      const other = this.jobs.get(id) as Job;
      if (id === job.id || this.typeId(other) !== 'build' || (other.state === 'blocked' && other.blockedReason === 'unreachable')) continue;
      for (const input of other.inputs) {
        if (input.filter.itemId !== undefined || input.filter.materialId !== undefined) leave(input.filter, this.inputNeeded(other, input));
      }
    }
    const materials = Array.from(owed.values()).filter((o) => (this.items.reservableUnits?.({ types: o.types.slice(), materialId: o.materialId }) ?? Number.POSITIVE_INFINITY) <= o.units).map((o) => o.materialId);
    return pieces.length === 0 && materials.length === 0 ? filter
      : { ...filter, excludeIds: [...(filter.excludeIds ?? []), ...pieces], excludeMaterialIds: [...(filter.excludeMaterialIds ?? []), ...materials] };
  }

  /** `jobs.leftToNamed(id)`: whether a build of any material waits only because what is there is left to builds that name it. */
  leftToNamed(job: Job): boolean {
    return job.inputs.some((input) => {
      if (!this.ofAnyMaterial(job, input) || this.inputUnbounded(job, input) || this.inputNeeded(job, input) <= 0) return false;
      const from = this.retryOrigin(job);
      // But for the named builds it would have its piece: one that lies out of reach is left to nobody.
      return !this.inputFound(job, input, from) && this.inputFound(job, input, from, null, this.stillAsked(input));
    });
  }

  /** The units (or items) of an input a job still needs: its count less what is delivered and what is reserved. */
  private inputNeeded(job: Job, input: JobInput): number {
    const units = job.data['inputUnits'] === true && input.wholeItem !== true;
    const count = (id: EntityId): number => (units ? (this.items.countOf?.(id) ?? 1) : 1);
    return input.count -
      input.delivered.reduce((sum, id) => sum + count(id), 0) -
      input.reserved.filter((id) => !input.delivered.includes(id)).reduce((sum, id) => sum + count(id), 0);
  }

  /**
   * T-1433: an input still needed of which the kept counts hold fewer units of its types and materials, uncarried and
   * free of every flag that keeps an item from a search, than it needs: no search finds it (each item found counts one
   * unit or more), so {@link inputFound} does not search.
   */
  private inputUnbounded(job: Job, input: JobInput): boolean {
    const needed = this.inputNeeded(job, input);
    return needed > 0 && (this.items.reservableUnits?.(input.filter) ?? Number.POSITIVE_INFINITY) < needed;
  }

  /**
   * {@link inputFound}'s memo key: the filter, the units, and the label and pocket the search starts in; and the item
   * revisions, so that a reservation a retry makes (`revalidateDelivered`) is not looked past.
   */
  private foundKey(filter: ItemFilter, needed: number, units: boolean, from: TileIndex): string {
    const e = this.world.entities;
    const pocket = this.searchAllowed(from, null) === null ? -1 : this.pocketOf(from);
    return `${e.revision(C.Item)}|${e.revision(C.Container)}|${e.revision(C.Position)}|${this.readers.pathing.labelOf(from, 'walker')}|${pocket}|${units ? 1 : 0}|${needed}|${JSON.stringify(filter)}`;
  }

  /**
   * `jobs.unfoundInput(id)` (§ Blocked jobs): the index of the first input a job still needs whose
   * units its retry does not find from the job's retry origin, or -1 when every one is found.
   * The retry's own search, so the Jobs panel says "out of reach" exactly when the retry would leave
   * the job blocked; labels only, no path search, and nothing is reserved or changed.
   */
  unfoundInput(job: Job): number {
    const from = this.retryOrigin(job);
    return job.inputs.findIndex((input) => !this.inputFound(job, input, from));
  }

  private inputsAvailable(job: Job): boolean {
    const from = this.retryOrigin(job);
    if (from < 0) return false;

    if (job.blockedReason === 'missing_input') {
      this.revalidateDelivered(job);
      // Every input must be found: one the counts already rule out answers before another is searched for (T-1433).
      if (job.inputs.some((input) => this.inputUnbounded(job, input))) return false;
      return job.inputs.every((input) => this.inputFound(job, input, from));
    }

    if (job.blockedReason === 'no_tool') {
      const tool = job.tool;
      if (tool !== null && job.data['toolToFetch'] === undefined) {
        const material = jobToolMaterial(job);
        if (material !== undefined ? !this.workers().some((w) => this.holdsJobTool(w, job)) && this.items.findTool(tool, from, material) === 0
          : !this.toolOnHand(tool) && this.items.findTool(tool, from) === 0) {
          return false;
        }
      }
      return true;
    }

    return true;
  }

  /** Whether some worker holds the tool, or, for a launcher, holds one or can fetch a kit for itself. */
  private toolOnHand(tool: Tool): boolean {
    const known = this.toolOnHandMemo?.get(tool);
    if (known !== undefined) return known;
    const carried = this.workers().some((w) => this.items.hasTool(w, tool));
    // A worker that holds a launcher may need only its ammunition.
    const kit = !carried && tool === 'ranged' && this.items.findRangedKit !== undefined &&
      this.workers().some((w) => (this.items.findRangedKit?.(w, this.workerTile(w)) ?? null) !== null);
    const onHand = carried || kit;
    this.toolOnHandMemo?.set(tool, onHand);
    return onHand;
  }

  // ---------- reservations ----------

  /**
   * F-17b (`11` § Job steps, `12` § Operation): a delivered input counts only while it exists,
   * is unconsumed and is reserved to this job. Delivered build and workshop inputs retain that
   * reservation through interruptions and blocks, but an external release, destruction or changed
   * holder still invalidates them. Whatever this job no longer holds leaves `delivered` and is
   * fetched again: an item that
   * is still free is reserved again first (it is usually still lying at the workshop), one that is
   * gone or another job's is replaced by `reserveInputs`. True when nothing was dropped.
   */
  revalidateDelivered(job: Job): boolean {
    const reservedFor = this.items.reservedFor;
    if (reservedFor === undefined) return true;
    // ItemDestroyed already pruned its ids on dispatch; completion must still refetch.
    let intact = job.data['inputsInvalidated'] !== true;
    delete job.data['inputsInvalidated'];
    for (const input of job.inputs) {
      for (let k = input.delivered.length - 1; k >= 0; k -= 1) {
        const it = input.delivered[k] as EntityId;
        const holder = reservedFor(it);
        if (holder === job.id) {
          if (!input.reserved.includes(it)) input.reserved.push(it);
          continue;
        }
        input.delivered.splice(k, 1);
        const at = input.reserved.indexOf(it);
        if (at >= 0) input.reserved.splice(at, 1);
        if (holder === 0) {
          this.items.reserve(it, job.id);
          input.reserved.push(it);
          this.emit({ type: 'ItemReserved', itemId: it, jobId: job.id });
        }
        intact = false;
      }
    }
    return intact;
  }

  /**
   * Reserve what a job still lacks, nearest to `from` (`11` § Assignment step 4). False, with
   * nothing more reserved for the short input, when an input cannot be found. The item a failed fetch
   * walk was bound for (`data.unreachableItem`) is passed by in this one search.
   */
  private reserveInputs(job: Job, from: TileIndex, inside: ((tile: TileIndex) => boolean) | null = null, threatened: ((tile: TileIndex) => boolean) | null = null,
    places: readonly (((tile: TileIndex) => boolean) | null)[] = [null]): boolean {
    const avoid = job.data['unreachableItem'];
    delete job.data['unreachableItem'];
    for (const input of job.inputs) {
      const units = job.data['inputUnits'] === true && input.wholeItem !== true;
      const count = (id: EntityId): number => units ? (this.items.countOf?.(id) ?? 1) : 1;
      const needed = input.count - input.delivered.reduce((sum, id) => sum + count(id), 0)
        - input.reserved.filter((id) => !input.delivered.includes(id)).reduce((sum, id) => sum + count(id), 0);
      if (needed <= 0) continue;
      const asked = this.askedFor(job, input);
      const filter = typeof avoid === 'number' ? { ...asked, excludeIds: [...(asked.excludeIds ?? []), avoid] } : asked;
      // A sheltering civilian looks only at items inside its shelter, so it finds what `workedInside` saw;
      // nobody takes an item it reaches only through forbidden tiles (T-859).
      // Nor an item by a hostile, unless the job is for that very item (T-1504): then nobody was offered it.
      const clear = threatened === null || input.filter.itemId !== undefined ? inside : (t: TileIndex): boolean => !threatened(t) && inside?.(t) !== false;
      let found: EntityId[] = [];
      const searches = this.ofAnyMaterial(job, input) ? this.items.cheapestFirst?.(filter) ?? [filter] : [filter];
      // 17 § Patients and hospitals, *Supplies in a raid* (T-1556): place after place, until one has enough.
      for (const place of input.filter.itemId === undefined ? places : [null]) {
        const allowed = this.searchAllowed(from, place === null ? clear : (t: TileIndex): boolean => clear?.(t) !== false && place(t)) ?? undefined;
        // 14 § Placement 2, *Any material*: search after search, until one finds enough.
        for (const search of searches) {
          // A partial stack is split, for a build as for a workshop (T-568): seven pallets share one stack of cloth.
          found = units && this.items.findUnits !== undefined
            ? this.items.findUnits(search, needed, from, true, allowed)
            : this.items.findItems(search, needed, from, allowed);
          if (found.reduce((sum, id) => sum + count(id), 0) >= needed) break;
        }
        if (found.reduce((sum, id) => sum + count(id), 0) >= needed) break;
      }
      if (found.reduce((sum, id) => sum + count(id), 0) < needed) return false;
      for (const it of found) {
        this.items.reserve(it, job.id);
        input.reserved.push(it);
        this.emit({ type: 'ItemReserved', itemId: it, jobId: job.id });
      }
    }
    return true;
  }

  /**
   * F-17b: a claimed job found, before consuming, that it no longer holds a delivered input. It
   * reserves a replacement and goes back to `fetching` with its progress kept, or blocks
   * `missing_input`; it never completes without its inputs.
   */
  refetch(job: Job, workerId: EntityId): void {
    if (!this.reserveInputs(job, this.inputOrigin(job, workerId))) {
      this.unclaim(job, 'missing_input');
      return;
    }
    job.state = 'fetching';
  }

  releaseReservations(job: Job, keepDelivered = false): void {
    const siteInputs = this.typeId(job) === 'build' || this.typeId(job) === 'inspired_work' || job.producer === 'workshops';
    const retain = keepDelivered && siteInputs;
    if (retain) this.revalidateDelivered(job);
    for (const input of job.inputs) {
      const retained: EntityId[] = [];
      for (const it of input.reserved) {
        const holder = siteInputs ? this.items.reservedFor?.(it) : undefined;
        if (holder !== undefined && holder !== job.id) continue;
        if (retain && input.delivered.includes(it)) retained.push(it);
        else this.releaseItem(it, job.id);
      }
      input.reserved = retained;
      // T-687: a job that stays (an interruption's timeout, an unclaim) delivers only what it still holds.
      // A planting job's seed whose reservation lapsed is an ordinary item again: a hauler may carry it off
      // and merge it into a stack, which ends it with no `ItemDestroyed`. The job fetches anew when taken.
      if (keepDelivered) input.delivered = input.delivered.filter((it) => retained.includes(it));
    }
    for (const key of ['toolToFetch', 'ammoToFetch']) {
      const tool = job.data[key];
      if (typeof tool === 'number' && tool !== 0) this.releaseItem(tool, job.id);
      delete job.data[key];
    }
    delete job.data['reserveUntil'];
  }

  /**
   * Release one reservation; `ItemReleased { itemId, jobId }` (11's event, `event-catalog.md`) for
   * an item that still exists (a consumed input is gone).
   */
  releaseItem(itemId: EntityId, jobId: number): void {
    this.items.release(itemId);
    if (this.world.entities.alive(itemId)) this.emit({ type: 'ItemReleased', itemId, jobId });
  }

  /** Undelivered reservations of a job that nobody has lapse; delivered build/workshop inputs stay with the job. */
  private lapseReservations(): void {
    for (const id of this.ids) {
      const job = this.jobs.get(id) as Job;
      if (job.state !== 'open' && job.state !== 'blocked') continue;
      const until = job.data['reserveUntil'];
      if (typeof until !== 'number' || until > this.now) continue;
      this.releaseReservations(job, true);
    }
  }

  /**
   * `11` § Job steps, *Goods kept for work* (T-1847): once a day, the building sites and benches whose work nobody has
   * had in hand for a day are counted (`data.keptDays`); at the `GOODS_KEPT_DAYS`-th such morning in a row what was
   * brought to them goes free, and the work asks for it anew. Not work that waits for its next material or for a foe or
   * a danger to go, which will be taken up as soon as that is over, and nobody under a `hearth` alert.
   */
  private freeKeptGoods(): void {
    if (this.readers.has('16') && this.readers.of<{ alert?(): string }>('16').alert?.() === 'hearth') return;
    for (const id of this.ids) {
      const job = this.jobs.get(id) as Job;
      if (this.typeId(job) !== 'build' && job.producer !== 'workshops') continue;
      const left = job.state === 'open' || (job.state === 'blocked' && LEFT_LYING.includes(job.blockedReason ?? ''));
      if (!left || this.now - Math.max(job.claimedTick, job.createdTick) < TICKS_PER_DAY || !job.inputs.some((input) => input.delivered.length > 0)) {
        delete job.data['keptDays'];
        continue;
      }
      const days = Number(job.data['keptDays'] ?? 0) + 1;
      if (days < GOODS_KEPT_DAYS) {
        job.data['keptDays'] = days;
        continue;
      }
      delete job.data['keptDays'];
      this.releaseReservations(job);
      for (const input of job.inputs) input.delivered = [];
    }
  }

  private freeWorker(job: Job, dropCarried: boolean): void {
    const w = job.workerId;
    if (w === 0) return;
    if (this.takenAlong(job)) {
      this.leaveAlong(job);
      return;
    }
    for (const other of this.armful(job)) this.leaveAlong(other);
    // A patient in its arms is laid down where it stands.
    this.bringAlong(job);
    delete job.data['lifted'];
    const worker = this.world.entities.get(w, C.Worker);
    if (worker !== undefined && worker.jobId === job.id) {
      if (dropCarried && worker.carrying !== 0) this.items.dropAt(worker.carrying, this.workerTile(w));
      this.setWorker(w, { jobId: 0, carrying: 0, phase: 0 });
    }
    this.movement?.stopWalking(w);
    job.workerId = 0;
    delete job.data['awaySince'];
    delete job.data['awayBack'];
    delete job.data['interruptOnDelivery'];
  }

  // ---------- an armful (11 § Hauling, *An armful for the depot*) ----------

  /** The hauls whose goods the worker of this one brings along; each is a job of its own, held by the same worker. */
  armful(job: Job): Job[] {
    const ids = job.data['armful'];
    return Array.isArray(ids) ? (ids as number[]).map((id) => this.jobs.get(id)).filter((o): o is Job => o !== undefined) : [];
  }

  /** Whether a haul's good goes along with the load of another haul. */
  takenAlong(job: Job): boolean {
    return job.data['along'] !== undefined;
  }

  /**
   * The worker has picked up the good of a depot haul: with room left in his arms (`ARMFUL_WEIGHT`) he takes along the goods of
   * other open hauls to the same place that lie on that tile or within `ARMFUL_TILES` of it, the nearest first, then by job.
   */
  takeAlong(job: Job, workerId: EntityId, from: TileIndex): void {
    const loadOf = (id: EntityId): number => this.items.loadOf?.(id) ?? Infinity;
    if (!ARMFUL_JOBS.includes(this.typeId(job)) || from < 0) return;
    let room = ARMFUL_WEIGHT - loadOf(job.target.ref);
    if (room <= 0) return;
    const { map } = this.world;
    const at = map.unpack(from);
    const near: { other: Job; d: number }[] = [];
    for (const id of this.ids) {
      const other = this.jobs.get(id) as Job;
      if (other.state !== 'open' || other.type !== job.type || other.workTile !== job.workTile) continue;
      const tile = this.items.tileOf(other.target.ref);
      if (tile < 0) continue;
      const to = map.unpack(tile);
      const d = to.z === at.z ? estDistance(at, to) : Infinity;
      if (d <= ARMFUL_TILES && this.items.free?.(other.target.ref) === true && this.eligible(other, workerId)) near.push({ other, d });
    }
    const along: number[] = [];
    for (const { other } of near.sort((a, b) => a.d - b.d || a.other.id - b.other.id)) {
      const load = loadOf(other.target.ref);
      const input = other.inputs[0];
      if (load > room || input === undefined) continue;
      room -= load;
      this.items.reserve(other.target.ref, other.id);
      input.reserved = [other.target.ref];
      other.state = 'fetching';
      other.workerId = workerId;
      other.claimedTick = this.now;
      other.data['along'] = job.id;
      delete other.data['reserveUntil'];
      along.push(other.id);
    }
    if (along.length === 0) return;
    job.data['armful'] = along;
    this.invalidateWorkAvailability();
  }

  /** The haul's good is laid down where the worker stands, if he has it already, and the haul waits for anybody again. */
  leaveAlong(job: Job): void {
    const w = job.workerId;
    const item = job.target.ref;
    this.releaseReservations(job);
    if (this.world.entities.get(item, C.Item)?.carriedBy === w) this.items.dropAt(item, this.workerTile(w));
    const lead = this.jobs.get(Number(job.data['along']));
    if (lead !== undefined) lead.data['armful'] = this.armful(lead).filter((o) => o !== job).map((o) => o.id);
    delete job.data['along'];
    job.workerId = 0;
    job.state = 'open';
    this.invalidateWorkAvailability();
  }

  // ---------- the tile behind (11 § Assignment, T-1808) ----------

  /** A digging job is done: its digger is asked first for what is to be dug beside it. */
  dug(job: Job, workerId: EntityId): void {
    if (!DIGGING.includes(this.typeId(job))) return;
    const next = this.toDigBeside(job.target.ref, workerId);
    if (next.length === 0) return;
    this.faces.set(workerId, { tile: job.target.ref, until: this.now + DIG_ON_TICKS, next, far: this.farFromHall(workerId) });
    this.invalidateWorkAvailability();
  }

  /** A tile of the hearth hall, if there is one. */
  private hallTile(): TileIndex | undefined {
    return this.readers.has('14') ? this.readers.of<{ hearthHallTiles(): TileIndex[] }>('14').hearthHallTiles()[0] : undefined;
  }

  /** `jobs.farFromHall`: whether a dwarf stands `FAR_FACE_STEPS` steps of the way or more from the hearth hall. */
  farFromHall(workerId: EntityId): boolean {
    const hall = this.hallTile();
    const from = this.workerTile(workerId);
    return hall !== undefined && from >= 0 && this.readers.pathing.wayLength(from, hall, 'walker') >= FAR_FACE_STEPS;
  }

  /** `jobs.digsOn`: whether a dwarf has more to dig where he just dug, far from the hall. */
  digsOn(workerId: EntityId): boolean {
    const face = this.faces.get(workerId);
    return face !== undefined && face.far && face.next.length > 0;
  }

  /** Whether a far digger eats, drinks or sleeps near his face, or is on the way to where he will. */
  private staysBy(workerId: EntityId, tile: TileIndex): boolean {
    const brain = this.world.entities.get(workerId, C.Brain);
    if (brain?.behavior !== 'need' || !STAY_NEEDS.includes(brain.activity)) return false;
    const { map } = this.world;
    const near = (t: TileIndex): boolean => t >= 0 && estDistance(map.unpack(t), map.unpack(tile)) <= FACE_STAY_TILES;
    return near(this.workerTile(workerId)) && (brain.targetTile < 0 || near(brain.targetTile));
  }

  /** The digging jobs of the tiles round `tile`, on its level and the ones over and under it, that nobody has and this worker may take, ascending. */
  private toDigBeside(tile: TileIndex, workerId: EntityId): number[] {
    const out: number[] = [];
    for (const t of this.world.map.neighbors26(tile)) {
      for (const type of DIGGING) {
        const id = this.byKeyMap.get(`${type}:${t}`);
        const job = id === undefined ? undefined : this.jobs.get(id);
        if (job === undefined || job.workerId !== 0 || !(job.state === 'open' || (job.state === 'blocked' && job.blockedReason === 'unreachable'))) continue;
        if (this.meantFor(job, workerId)) out.push(job.id);
      }
    }
    return out.sort((a, b) => a - b);
  }

  /**
   * Before the blocked jobs are tried again: who no longer waits (a need or a danger took him, the time is up, nothing is
   * left to dig there) is forgotten; for the others, what the dug tile has just laid open is tried at once.
   */
  private stepFaces(): void {
    if (this.faces.size === 0) return;
    for (const id of Array.from(this.faces.keys()).sort((a, b) => a - b)) {
      const face = this.faces.get(id);
      if (face === undefined) continue;
      const stays = face.far && this.staysBy(id, face.tile);
      if (stays) face.until = this.now + DIG_ON_TICKS;
      const waits = stays || (this.now < face.until && this.assignQueue.includes(id) && this.workerOf(id).jobId === 0);
      const next = waits ? this.toDigBeside(face.tile, id) : [];
      if (next.length !== face.next.length || next.some((jobId, k) => jobId !== face.next[k])) this.invalidateWorkAvailability();
      face.next = next;
      if (next.length === 0) this.faces.delete(id);
      for (const jobId of next) {
        const job = this.jobs.get(jobId) as Job;
        if (stays || job.state !== 'blocked') continue;
        delete job.failedWalk;
        job.retryTick = Math.min(job.retryTick, this.now);
        this.blockWrites += 1;
      }
    }
  }

  /** Whether a job is kept for another who waits beside it. */
  private keptForDigger(jobId: number, workerId: EntityId): boolean {
    if (this.faces.size === 0) return false;
    let kept = false;
    this.faces.forEach((face, id) => { if (id !== workerId && face.next.includes(jobId)) kept = true; });
    return kept && this.faces.get(workerId)?.next.includes(jobId) !== true;
  }

  /** Whether a worker in the queue goes on waiting: he has just dug, and what lies behind is not laid open yet. */
  private waitsToDig(workerId: EntityId): boolean {
    const face = this.faces.get(workerId);
    return face !== undefined && !face.next.some((id) => {
      const job = this.jobs.get(id);
      return job?.state === 'open' && this.mayTake(job, workerId);
    });
  }

  // ---------- a bench keeps its hand (11 § Assignment, T-1814) ----------

  /** Who an open bench job is kept for just now, or 0: anybody may take it. */
  handOf(job: Job): EntityId {
    const hand = job.data['hand'];
    return job.state === 'open' && typeof hand === 'number' && this.now < Number(job.data['handUntil']) ? hand : 0;
  }

  /**
   * Before the queue is answered: each open job at a bench that is nobody's by order is kept for the best hand who could
   * come, for a while from the tick it opened, and then for the next best for a shorter one. Who can come no longer gives
   * his place to the next. A job that is in no hurry (12) waits longer, for one who sleeps too.
   */
  private keepForHands(): void {
    let taken: Set<EntityId> | null = null;
    for (const id of this.bench) {
      const job = this.jobs.get(id) as Job;
      if (job.state !== 'open') {
        if (job.state === 'blocked') forgetHand(job);
        continue;
      }
      const assigned = job.data['assignedWorker'];
      const had = job.data['hand'];
      if (had === 0 || (typeof assigned === 'number' && assigned !== 0)) continue;
      const patient = job.data['noHurry'] === true;
      const over = this.now >= Number(job.data['handUntil'] ?? Infinity);
      taken ??= new Set();
      if (!over && typeof had === 'number' && this.mayCome(had, patient) && !taken.has(had)) {
        taken.add(had);
        continue;
      }
      const second = over && job.data['handSecond'] !== true;
      const hand = over && !second ? 0 : this.bestHand(job, taken, second ? Number(had) : 0, patient && !second);
      if (hand !== 0) taken.add(hand);
      job.data['hand'] = hand;
      if (second) job.data['handSecond'] = true;
      if (second) job.data['handUntil'] = this.now + HAND_SECOND_TICKS;
      else job.data['handUntil'] ??= this.now + (patient ? HAND_WAIT_LONG_TICKS : HAND_WAIT_TICKS);
      this.invalidateWorkAvailability();
    }
  }

  /** Whether a worker may soon be free for a bench: on his feet and off duty, at some other work, idle, or at a want; asleep only for a job that waits so long. One at a bench already stays there. */
  private mayCome(workerId: EntityId, asleep: boolean): boolean {
    if (!this.world.entities.alive(workerId) || this.isDown(workerId) || this.maimed(workerId)) return false;
    const brain = this.world.entities.get(workerId, C.Brain);
    if (brain !== undefined && (!HAND_COMES.includes(brain.behavior) || (!asleep && brain.behavior === 'need' && brain.activity === 'sleep'))) return false;
    if (this.readers.has('16') && this.readers.of<{ onDuty(id: EntityId): boolean }>('16').onDuty(workerId)) return false;
    const at = this.jobs.get(this.workerOf(workerId).jobId);
    return at === undefined || (this.typeId(at) !== BENCH_WORK && at.data['assignedWorker'] !== workerId);
  }

  /** The best hand for a bench job among those who may come, are near enough and could take it, and are not asked for another; not `but`, who was asked before; 0 for none. */
  private bestHand(job: Job, taken: ReadonlySet<EntityId>, but: EntityId, asleep: boolean): EntityId {
    const override = job.data['skill'];
    const skill = this.skillIndexOf(typeof override === 'string' ? override : this.typeRow(job).skill);
    if (skill === 0) return 0;
    const map = this.world.map;
    const at = map.unpack(this.anchorTile(job));
    const labor = this.jobLabor(job);
    const comers: Comer[] = [];
    for (const id of this.workers()) {
      const xp = this.world.entities.get(id, C.Skills)?.xp;
      const mine = xp?.[skill] ?? 0;
      if (mine === 0 || id === but || taken.has(id) || !this.laborEnabled(id, labor) || !this.mayCome(id, asleep)) continue;
      const distance = estDistance(map.unpack(this.workerTile(id)), at);
      if (distance <= HAND_NEAR_TILES) comers.push({ id, xp: mine, best: this.benchSkills.every((s) => (xp?.[s] ?? 0) <= mine), distance });
    }
    delete job.data['hand'];
    return inTurn(comers).find((c) => this.mayTake(job, c.id))?.id ?? 0;
  }

  // ---------- the worker side ----------

  assign(workerId: EntityId): void {
    if (!this.assignQueue.includes(workerId)) this.assignQueue.push(workerId);
  }

  isQueued(workerId: EntityId): boolean {
    return this.assignQueue.includes(workerId);
  }

  stepWorker(workerId: EntityId, ctx: TickContext): void {
    this.withContext(
      (e) => ctx.emit(e),
      () => stepWorker(this, workerId, ctx),
    );
  }

  /**
   * `interrupt(w, keepProgress)`: the job returns to `open`, progress kept; reservations stay for
   * `RESERVE_KEEP_TICKS` for undelivered inputs; delivered build/workshop inputs stay held until
   * completion or cancellation. A carried item is dropped where the worker stands.
   */
  interrupt(workerId: EntityId, keepProgress: boolean): void {
    const worker = this.world.entities.get(workerId, C.Worker);
    if (worker === undefined || worker.jobId === 0) return;
    const job = this.jobs.get(worker.jobId);
    if (job === undefined) {
      this.setWorker(workerId, { jobId: 0 });
      return;
    }
    if (!keepProgress) {
      job.progress = 0;
      job.data['effort'] = 0;
    }
    this.freeWorker(job, true);
    job.state = 'open';
    this.invalidateWorkAvailability();
    job.data['reserveUntil'] = this.now + RESERVE_KEEP_TICKS;
    delete job.data['standTile'];
    // 11 § Job steps, interruptions: a dressing job (17's `releaseOnInterrupt`) lets its undelivered inputs go at once,
    // for any free carer to take: a bleeding wound cannot wait `RESERVE_KEEP_TICKS` for the same one.
    if (job.data['releaseOnInterrupt'] === true) this.releaseReservations(job, true);
  }

  /**
   * `11` § Job steps, *Turned back*: a danger of the place drove the worker off its job. The job is given back as by any
   * interruption, without what lies under water, and the flights are counted ({@link countTurn}).
   */
  turnBack(workerId: EntityId, danger: TurnDanger): void {
    const jobId = this.workerOf(workerId).jobId;
    const job = jobId === 0 ? undefined : this.jobs.get(jobId);
    const at = this.workerTile(workerId);
    this.interrupt(workerId, true);
    if (job === undefined || job.state !== 'open') return;
    this.releaseSunk(job);
    this.countTurn(job, danger, at);
  }

  /**
   * One more flight off a job. From the `TURN_BACK_TIMES`-th, nobody is sent for a while, twice as long each time, so
   * that no job is taken and given back without end, whatever drives them off; and the player is told, once a day for
   * each danger. Care of a patient, a lever and a job that calls its worker are never held.
   */
  private countTurn(job: Job, danger: TurnDanger, tile: TileIndex): void {
    if (job.producer === 'health' || this.typeId(job) === 'pull_lever' || job.data['summon'] === true) return;
    const last = job.data['turnTick'];
    const times = typeof last !== 'number' || this.now - last >= TURN_BACK_FORGET_TICKS ? 1 : Number(job.data['turns'] ?? 0) + 1;
    job.data['turns'] = times;
    job.data['turnTick'] = this.now;
    job.data['turnFrom'] = danger;
    job.data['turnTile'] = tile;
    if (times < TURN_BACK_TIMES) return;
    this.releaseReservations(job, true);
    this.block(job, 'turned_back');
    job.retryTick = this.now + Math.min(TURN_BACK_WAIT_MAX_TICKS, TURN_BACK_WAIT_TICKS * pow2(Math.min(times - TURN_BACK_TIMES, 30)));
    const told = this.turnsTold.get(danger);
    // Of a party on the map the player knows: its flights fill the log already.
    if (danger === 'foe' && (this.world.entities.get(Number(job.data['threatHostile'] ?? 0), C.Hostile)?.partyId ?? 0) !== 0) return;
    if (times !== TURN_BACK_TIMES || (told !== undefined && this.now - told < TICKS_PER_DAY)) return;
    this.turnsTold.set(danger, this.now);
    this.emit({ type: 'JobTurnedBack', jobId: job.id, jobType: this.typeId(job), danger, times, tile, target: job.target.ref, ...(danger === 'foe' ? { hostileId: Number(job.data['threatHostile'] ?? 0) } : {}) });
  }

  /** The tick of the last `JobTurnedBack` of each danger; saved. */
  private readonly turnsTold = new Map<string, number>();

  /** Let go the inputs, tool and ammunition a job holds for it that the water has covered, so the next claim looks for others. */
  private releaseSunk(job: Job): void {
    this.releaseLying(job, (tile) => this.sunk(tile));
  }

  /** The same for what lies in a cavern that nobody goes to now (18 § Cavern monsters, Keep out). */
  private releaseKept(job: Job): void {
    const shut = this.isPatientCare(job) ? null : this.keptTiles();
    if (shut !== null) this.releaseLying(job, shut);
  }

  /** Let go the inputs not yet delivered, the tool and the ammunition a job holds that lie where `there` says. */
  private releaseLying(job: Job, there: (tile: TileIndex) => boolean): void {
    const lost = (id: EntityId): boolean => there(this.items.tileOf(id));
    for (const input of job.inputs) {
      input.reserved = input.reserved.filter((id) => {
        if (input.delivered.includes(id) || !lost(id)) return true;
        this.releaseItem(id, job.id);
        return false;
      });
    }
    for (const key of ['toolToFetch', 'ammoToFetch']) {
      const id = job.data[key];
      if (typeof id !== 'number' || id === 0 || !lost(id)) continue;
      this.releaseItem(id, job.id);
      delete job.data[key];
    }
  }

  /**
   * `11` § Job steps, interruptions (T-660): the worker is fetching for a job at a building (a
   * workshop's craft, a construction) and carries one of its inputs, which a critical need lets it
   * deliver before the job is interrupted.
   */
  carriesInput(job: Job, workerId: EntityId): boolean {
    const carrying = this.workerOf(workerId).carrying;
    return carrying !== 0 && job.workerId === workerId && job.state === 'fetching' && job.target.kind === 'building' &&
      job.inputs.some((input) => input.reserved.includes(carrying) && !input.delivered.includes(carrying));
  }

  /** `jobs.hasUrgent(id, p)`: an open job of priority ≤ p the worker could take. */
  hasUrgent(workerId: EntityId, priority: number): boolean {
    // T-1434: a civilian sheltering under the `hearth` alert is offered patient care and the work inside its
    // shelter only (`shelteredFrom`). The alert, duty and no-shelter facts are the worker's, so they are read
    // once here, and a job that lies nowhere near the shelter is passed over without `eligible`, which would
    // turn it down at its first test. The shelter is asked at the first job that is not patient care, as
    // `eligible` asks it, and every job that may pass still goes through `eligible`, in the same order.
    // T-1467: from there, with a shelter area shared by many civilians (the hearth hall), only the jobs kept
    // for that area are read (`shelterCandidatesOf`), in the same order, with the same tests.
    const sheltering = this.sheltersWorker(workerId);
    let inside: ShelterArea | null | undefined;
    const ids = this.ids;
    for (let k = 0; k < ids.length; k += 1) {
      const id = ids[k] as number;
      const job = this.jobs.get(id) as Job;
      if (job.state !== 'open') continue;
      const eff = effectivePriority(job.priority, this.laborPriorities[this.jobLabor(job)] ?? PRIORITY_DEFAULT);
      if (eff > priority) continue;
      if (sheltering && !this.isPatientCare(job)) {
        if (inside === undefined) {
          inside = this.shelterInside(workerId);
          if (inside === null || inside.shared === true) return this.hasUrgentAmong(this.shelterCandidatesOf(inside), id, workerId, priority, inside);
        }
        if (inside === null || !this.mayBeWorkedInside(job, inside) || this.notForSheltered(job, workerId)) continue;
      }
      if (this.mayTake(job, workerId)) return true;
    }
    return false;
  }

  /** T-1467: `hasUrgent`'s walk for a sheltering civilian, over `candidates` from the job `from` on. */
  private hasUrgentAmong(candidates: readonly number[], from: number, workerId: EntityId, priority: number, inside: ShelterArea | null): boolean {
    for (let k = ascendingFrom(candidates, from); k < candidates.length; k += 1) {
      const job = this.jobs.get(candidates[k] as number);
      if (job === undefined || job.state !== 'open') continue;
      const eff = effectivePriority(job.priority, this.laborPriorities[this.jobLabor(job)] ?? PRIORITY_DEFAULT);
      if (eff > priority) continue;
      if (!this.isPatientCare(job) && (inside === null || !this.mayBeWorkedInside(job, inside) || this.notForSheltered(job, workerId))) continue;
      if (this.mayTake(job, workerId)) return true;
    }
    return false;
  }

  /**
   * T-1796: whether `eligible` turns a sheltering civilian's job down by {@link meantFor}, asked before the costly tests
   * of what lies inside the shelter. Not of a lever: who goes to it is worked out once a tick, at the first that asks.
   */
  private notForSheltered(job: Job, workerId: EntityId): boolean {
    return this.typeId(job) !== 'pull_lever' && !this.meantFor(job, workerId);
  }

  /**
   * T-1467: the jobs `hasUrgent` reads for a civilian sheltering in `inside` (null: none), ascending, kept
   * while `anchorWrites` stands. A job is left out only when `mayBeWorkedInside` turns it down by an anchor
   * fixed by the job's own fields (`data.anchorTile`, a numeric work tile, a target that is no creature or
   * item) and it may not be patient care. State, priority and patient status are read in the walk.
   */
  private shelterCandidatesOf(inside: ShelterArea | null): number[] {
    const kept = this.shelterCandidates.get(inside);
    if (kept !== undefined && kept.writes === this.anchorWrites) return kept.ids;
    if (kept === undefined && this.shelterCandidates.size >= 8) this.shelterCandidates.clear();
    const ids: number[] = [];
    for (const id of this.ids) {
      const job = this.jobs.get(id) as Job;
      const entity = job.target.kind === 'entity';
      const mayBePatient = entity && job.producer === 'health';
      const moving = entity && typeof job.data['anchorTile'] !== 'number' && typeof job.workTile !== 'number';
      if (mayBePatient || moving || (inside !== null && this.mayBeWorkedInside(job, inside))) ids.push(id);
    }
    this.shelterCandidates.set(inside, { writes: this.anchorWrites, ids });
    return ids;
  }

  /** `shelteredFrom`'s facts of the worker alone: the `hearth` alert, the worker off duty and given a shelter. */
  private sheltersWorker(workerId: EntityId): boolean {
    if (!this.readers.has('16')) return false;
    const combat = this.readers.of<{ alert(): string; onDuty(id: EntityId): boolean }>('16');
    return combat.alert() === 'hearth' && !combat.onDuty(workerId) && !this.unsheltered(workerId);
  }

  /**
   * False only when `isShelterWork` is false for a job that is not patient care, by its anchor alone: it is neither
   * inside the shelter nor beside it. A lever or a wound may be anywhere.
   */
  private mayBeWorkedInside(job: Job, inside: (tile: TileIndex) => boolean): boolean {
    const map = this.world.map;
    const anchor = this.anchorTile(job);
    if (!map.validIndex(anchor)) return false;
    if (inside(anchor)) return true;
    if (this.isErrand(job)) return true;
    // The eight neighbours on the anchor's level, for adjacent work.
    if (job.workTile !== 'adjacent') return false;
    const x = map.xOf(anchor);
    const y = map.yOf(anchor);
    const z = map.zOf(anchor);
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (dx === 0 && dy === 0) continue;
        if (map.inBounds(x + dx, y + dy, z) && inside(map.index(x + dx, y + dy, z))) return true;
      }
    }
    return false;
  }

  /** True when an open job is available that this worker could take (F-11). */
  hasWork(workerId: EntityId): boolean {
    const from = this.workerTile(workerId);
    // One who minds a foe, fled a fire lately or stands behind forbidden tiles: each job is asked about.
    if (this.avoidedThreatTile(workerId) >= 0 || this.fledFrom(workerId) !== 0 || this.avoidsFire(workerId) || (from >= 0 && this.pocketOf(from) !== 0)) {
      return this.ids.some((id) => {
        const job = this.jobs.get(id) as Job;
        return job.state === 'open' && this.mayTake(job, workerId);
      });
    }
    // One who shelters takes little of what lies open.
    if (this.sheltersWorker(workerId)) return this.hasUrgent(workerId, PRIORITY_MAX);
    if (this.workAvailabilityTick !== this.now) this.rebuildWorkAvailability();
    if (from < 0) return false;
    const label = this.readers.pathing.labelOf(from, 'walker');
    const byLabor = this.workAvailability.get(label);
    if (byLabor === undefined) return false;
    // Labor 0: the jobs of no labor, each its assigned worker's.
    for (let labor = 0; labor < this.laborChildren.length; labor += 1) {
      const available = byLabor.get(labor);
      if (available === undefined) continue;
      if (labor !== 0 && !this.laborEnabled(workerId, labor)) continue;
      if (available.plain) return true;
      for (const job of available.tools) {
        if (job.tool === 'ranged' && this.items.wieldsOtherWeapon?.(workerId) === true) continue;
        if (!this.toolHeldElsewhere(job, workerId, labor)) return true;
      }
      for (const job of available.restricted) {
        if (this.mayTake(job, workerId)) return true;
      }
    }
    return false;
  }

  /**
   * Whether something of the place keeps some workers from an open job, or all of them, that the summary of `hasWork` does not
   * see: a shooter's line of fire, a party of foes by the patient, a cavern kept out of between him and a carer, or
   * forbidden tiles that part the job from others of its area. Such a job is asked about with each worker's own test: one
   * told that there is work and given none stands where he is, tick after tick, and goes for no rest or talk meanwhile.
   */
  private heldFromSome(job: Job, stands: readonly TileIndex[]): boolean {
    if (this.underFire(job, 0, stands)) return true;
    if (this.isPatientCare(job) && (this.cavernTiles() !== null || (!isLifted(job) && this.partyFoesBy(this.workerTile(job.target.ref)) >= CARE_PARTY_MIN))) return true;
    return stands.some((t) => this.pocketOf(t) !== 0);
  }

  /** One pass over open jobs per tick, grouping by facts shared by workers in a connected area. */
  private rebuildWorkAvailability(): void {
    this.workAvailability.clear();
    for (const id of this.ids) {
      const job = this.jobs.get(id) as Job;
      if (job.state !== 'open' || this.keptForDigger(id, 0)) continue;
      const labor = this.jobLabor(job);
      if ((labor === 0 && job.data['assignedWorker'] === undefined) || this.keptOut(job)) continue;
      const labels: number[] = [];
      const stands = this.standTiles(job);
      for (const tile of stands) {
        const label = this.readers.pathing.labelOf(tile, 'walker');
        if (!labels.includes(label)) labels.push(label);
      }
      // Where any worker of the labor has work already, one job more changes no answer: what would hold this one is not asked.
      const told = labels.filter((label) => this.workAvailability.get(label)?.get(labor)?.plain !== true);
      const held = told.length > 0 && this.heldFromSome(job, stands);
      for (const label of told) {
        let byLabor = this.workAvailability.get(label);
        if (byLabor === undefined) {
          byLabor = new Map();
          this.workAvailability.set(label, byLabor);
        }
        let availability = byLabor.get(labor);
        if (availability === undefined) {
          availability = { plain: false, tools: [], restricted: [] };
          byLabor.set(labor, availability);
        }
        if (this.typeId(job) === CARRY_PATIENT || job.data['assignedWorker'] !== undefined || job.data['minSkill'] !== undefined || job.data['toolMaterial'] !== undefined || this.handOf(job) !== 0 || job.data['clearFor'] !== undefined || this.fierceHunt(job) !== null || held || (labels.length > 1 && this.namedApart(job, label))) {
          availability.restricted.push(job);
        } else if (job.tool === null) {
          availability.plain = true;
        } else {
          if (!availability.tools.some((candidate) => candidate.tool === job.tool)) availability.tools.push(job);
        }
      }
    }
    this.workAvailabilityTick = this.now;
  }

  /**
   * A job for a patient: a health job whose target is a dwarf with a `Patient` component (not
   * `bandage_animal`). Medical work continues under a `hearth` alert (10 § Behavior selection).
   */
  isPatientCare(job: Job): boolean {
    return job.producer === 'health' && job.target.kind === 'entity' && this.world.entities.has(job.target.ref, C.Patient);
  }

  /**
   * 17 § Patients and hospitals, *Wounds under the alert*: the treatment of a dwarf who has a wound to clean or dress and is
   * no patient: on its feet, in shelter like the rest.
   */
  isWoundCare(job: Job): boolean {
    return job.producer === 'health' && job.target.kind === 'entity' && this.world.entities.has(job.target.ref, C.Attributes) && !this.world.entities.has(job.target.ref, C.Patient);
  }

  /** The jobs that one of the sheltering is sent out to ({@link goerTo}): a lever, a wound. */
  isErrand(job: Job): boolean {
    return this.typeId(job) === 'pull_lever' || this.isWoundCare(job);
  }

  /** A patient's job at `PATIENT_SUMMON_PRIORITY`: its bandage while it bleeds, or its carry. */
  private isLifeline(job: Job): boolean {
    return job.priority <= PATIENT_SUMMON_PRIORITY && this.isPatientCare(job);
  }

  /** How long a blocked job waits before it is looked at again (`11` § Blocking and retry): a bleeding dwarf has no `BLOCKED_RETRY_TICKS` to lose when the foe has gone (T-1815). */
  private retryWait(job: Job): number {
    return this.isLifeline(job) ? LIFELINE_RETRY_TICKS : BLOCKED_RETRY_TICKS;
  }

  /** `jobs.bandages`: whether this dwarf has the bandage of a bleeding patient in hand, from the claim on: it finishes that before a need of its own (T-1815). */
  bandages(workerId: EntityId): boolean {
    const job = this.jobs.get(this.workerOf(workerId).jobId);
    return job !== undefined && job.workerId === workerId && this.isLifeline(job) && this.typeId(job) === 'stop_bleeding';
  }

  /** `jobs.careWaiting()`: the open jobs of patients' care. */
  careWaiting(): number {
    if (this.world.entities.with(C.Patient).length === 0) return 0;
    let n = 0;
    for (const id of this.ids) {
      const job = this.jobs.get(id) as Job;
      if (job.state === 'open' && this.isPatientCare(job)) n += 1;
    }
    return n;
  }

  /**
   * A job that calls a worker off its work (`11` § Assignment): a patient's at `PATIENT_SUMMON_PRIORITY`,
   * or one its producer marks `summon` (20's `trade` job, which exists only while its caravan is at the depot).
   */
  private summons(job: Job): boolean {
    return job.data['summon'] === true || (job.priority === PATIENT_SUMMON_PRIORITY && this.isPatientCare(job));
  }

  /**
   * `11` § Assignment: an open job that calls a worker (a patient's at `PATIENT_SUMMON_PRIORITY`, or
   * one marked `summon`) does not wait for a worker to finish what it is doing. When no free worker
   * in the queue could take it, the nearest worker to the patient (else to the job's anchor) at
   * interruptible work that is not itself such a call of a patient, and, for a call that is not for a patient,
   * less urgent than the calling job, is interrupted, progress kept, and claims the job at
   * once (queued for this tick if the claim fails). A bandage is brought by {@link callForBandage}.
   */
  private summonForPatients(): void {
    const map = this.world.map;
    const entities = this.world.entities;
    const onDuty = this.readers.has('16') ? this.readers.of<{ onDuty(id: EntityId): boolean }>('16') : null;
    let workers: EntityId[] | null = null;
    // Only a job that may call can (`mayCall`). They are read as a walk over every job in id order reads them: `next` is
    // that walk's place in `ids`, which a job ended on the way (a hauled item dropped by an interrupted worker) shifts.
    let next = 0;
    while (next < this.ids.length) {
      const k = ascendingFrom(this.mayCall, this.ids[next] as number);
      if (k >= this.mayCall.length) break;
      const id = this.mayCall[k] as number;
      next = ascendingIndex(this.ids, id) + 1;
      const job = this.jobs.get(id);
      if (job === undefined || job.state !== 'open' || !this.summons(job)) continue;
      workers ??= this.workers();
      if (this.typeId(job) === 'stop_bleeding') {
        // With no dressing to be found, it is called for as any other care, and blocks for want of one.
        const dressing = this.dressingTile(job);
        if (dressing >= 0) {
          this.callForBandage(job, dressing, workers, (w) => onDuty?.onDuty(w) === true);
          continue;
        }
      }
      if (this.assignQueue.some((w) => this.workerOf(w).jobId === 0 && !this.isDown(w) && this.mayTake(job, w))) continue;
      const patient = this.isPatientCare(job);
      // Nearest to the patient itself; a call's nearest to its anchor.
      const patientTile = patient && job.target.kind === 'entity' ? this.workerTile(job.target.ref) : -1;
      const anchor = map.unpack(patientTile >= 0 ? patientTile : this.anchorTile(job));
      let best: EntityId = 0;
      let bestD = Number.POSITIVE_INFINITY;
      for (const w of workers) {
        const held = this.jobs.get(this.workerOf(w).jobId);
        if (held === undefined || held.workerId !== w || this.isLifeline(held)) continue;
        // T-1815: other care waits for the carry; a bandage there is no dressing for, and another call, take no carer off it.
        if (this.isPatientCare(held) ? this.typeId(job) !== CARRY_PATIENT : !this.typeRow(held).interruptible) continue;
        // A call that is not for a patient takes no worker off work as urgent as itself.
        if (!patient && held.priority <= job.priority) continue;
        if (entities.get(w, C.Brain)?.behavior !== 'work' || entities.has(w, C.Patient) || onDuty?.onDuty(w) === true) continue;
        if (!this.mayTake(job, w)) continue;
        const d = estDistance(map.unpack(this.workerTile(w)), anchor);
        if (d < bestD) {
          best = w;
          bestD = d;
        }
      }
      if (best === 0) continue;
      this.interrupt(best, true);
      // The called worker takes the patient's job now: queued, it could choose its own job back by
      // labor priority, and a long queue would not answer it this tick.
      if (!this.claim(best, job)) this.assign(best);
    }
  }

  /**
   * `11` § Assignment, *Who brings the bandage* (T-1815): the one who has the shortest way to the dressing takes it, as every
   * carer walks the same way from there to the patient. The nearest to the patient, down in the mine beside him, went up for
   * the cloth and down again, twice the way of one in the hall. First whoever is free, or at work a call takes him from; when
   * there is nobody, and the wound does not close by itself, whoever eats, sleeps or sits; and last a carer on the way to
   * one who can wait.
   */
  private callForBandage(job: Job, dressing: TileIndex, workers: readonly EntityId[], onDuty: (w: EntityId) => boolean): void {
    const map = this.world.map;
    const start = map.unpack(dressing);
    for (const comes of [(w: EntityId) => this.comesFor(w), (w: EntityId) => this.risesFor(job, w), (w: EntityId) => this.turnsFrom(job, w, start)]) {
      let best: EntityId = 0;
      let bestD = Number.POSITIVE_INFINITY;
      for (const w of workers) {
        if (this.world.entities.has(w, C.Patient) || this.isDown(w) || !comes(w) || onDuty(w)) continue;
        const d = estDistance(map.unpack(this.workerTile(w)), start);
        if (d >= bestD || !this.mayTake(job, w)) continue;
        best = w;
        bestD = d;
      }
      if (best === 0) continue;
      const called = this.workerOf(best).jobId !== 0;
      if (called) this.interrupt(best, true);
      if (!this.claim(best, job) && called) this.assign(best);
      return;
    }
  }

  /** Where the dressing lies that a carer would fetch for this job: the nearest to its patient (step 4's search), or -1. */
  private dressingTile(job: Job): TileIndex {
    const input = job.inputs.find((i) => i.delivered.length === 0);
    if (input === undefined) return -1;
    const from = this.workerTile(job.target.ref);
    const item = input.reserved[0] ?? this.items.findItems(input.filter, 1, from, this.searchAllowed(from, null) ?? undefined)[0];
    return item === undefined ? -1 : this.items.tileOf(item);
  }

  /** Whether a dwarf is free for a call, waiting for work or idle, or at work that a patient's call takes it from. */
  private comesFor(w: EntityId): boolean {
    const brain = this.world.entities.get(w, C.Brain);
    const held = this.jobs.get(this.workerOf(w).jobId);
    if (held === undefined) return this.assignQueue.includes(w) || (brain?.behavior === 'idle' && brain.activity !== 'Fighting' && this.mayHelp(w));
    return held.workerId === w && brain?.behavior === 'work' && !this.isLifeline(held) && (this.isPatientCare(held) || this.typeRow(held).interruptible);
  }

  /** Whether a dwarf at a need or a talk of its own leaves it for a wound that bleeds until it is bandaged (T-1815): one that no critical need holds. One who sleeps or eats on a raid's way to the edge of the map is not called back (27 § The muster). */
  private risesFor(job: Job, w: EntityId): boolean {
    const entities = this.world.entities;
    const behavior = entities.get(w, C.Brain)?.behavior;
    if ((behavior !== 'need' && behavior !== 'social') || this.workerOf(w).jobId !== 0 || !this.mayHelp(w)) return false;
    if (this.readers.has('27') && this.readers.of<{ setOut?(id: EntityId): boolean }>('27').setOut?.(w) === true) return false;
    return bleedsOn(entities.get(job.target.ref, C.Body));
  }

  /**
   * Whether a carer who still fetches or brings the bandage of another turns to this one (T-1815): this one dies before he
   * is done there and comes, lives if he comes now, and the other lives till he is back.
   */
  private turnsFrom(job: Job, w: EntityId, dressing: Xyz): boolean {
    const held = this.jobs.get(this.workerOf(w).jobId);
    if (held === undefined || held.workerId !== w || held.state === 'working' || !this.isLifeline(held) || this.typeId(held) !== 'stop_bleeding') return false;
    if (this.world.entities.get(w, C.Brain)?.behavior !== 'work') return false;
    const at = (id: EntityId): Xyz => this.world.map.unpack(this.workerTile(id));
    const [me, his, its] = [at(w), at(job.target.ref), at(held.target.ref)];
    const between = estDistance(his, its) * LET_GO_TICKS_PER_TILE + BANDAGE_TICKS;
    // What he has in hand he lays down at his feet, and takes up again.
    const from = this.workerOf(w).carrying !== 0 ? me : dressing;
    const now = (estDistance(me, from) + estDistance(from, his)) * LET_GO_TICKS_PER_TILE;
    const lives = this.bleedsFor(job.target.ref);
    return now < lives && lives <= estDistance(me, its) * LET_GO_TICKS_PER_TILE + between && now + between < this.bleedsFor(held.target.ref);
  }

  /** The ticks a creature lives with its unbandaged wounds as they bleed now; without end when they close by themselves. */
  bleedsFor(id: EntityId): number {
    const body = this.world.entities.get(id, C.Body);
    if (body === undefined) return Infinity;
    let loss = 0;
    for (const p of body.parts) for (const w of p.wounds) if (!w.bandaged && w.severity !== 'light') loss += w.bleed;
    return loss === 0 ? Infinity : Math.max(0, body.blood - (body.maxBlood * BLOOD_DEATH_PERCENT) / 100) / loss * HEALTH_TICKS;
  }

  /** What 10 asks of a dwarf before it offers it work, for one 11 calls itself: no critical need, no day off, and hands to work with. */
  private mayHelp(w: EntityId): boolean {
    const n = this.world.entities.get(w, C.Needs);
    if (n === undefined || (Object.keys(CRITICAL) as (keyof typeof CRITICAL)[]).some((need) => n[need] >= (CRITICAL[need] ?? Infinity))) return false;
    if (this.readers.has('15') && this.readers.of<{ dayOff(id: EntityId): boolean }>('15').dayOff(w)) return false;
    return !this.readers.has('17') || this.readers.of<{ canWork(id: EntityId): boolean }>('17').canWork(w);
  }

  /** Whether a claimed hunt job has this creature as its quarry after the quarry has died (the job's `animal` is set then). */
  isHuntQuarry(creatureId: EntityId): boolean {
    return Array.from(this.jobs.values()).some((job) => job.workerId !== 0 && job.data['animal'] === creatureId && this.typeId(job) === 'hunt');
  }

  /** Whether the job is one a civilian takes under a `hearth` alert only because it is done inside the shelter. */
  private sheltersWork(workerId: EntityId, job: Job): boolean {
    if (!this.readers.has('16') || this.isPatientCare(job) || this.isErrand(job)) return false;
    const combat = this.readers.of<{ alert(): string; onDuty(id: EntityId): boolean }>('16');
    return combat.alert() === 'hearth' && !combat.onDuty(workerId) && !this.unsheltered(workerId);
  }

  /**
   * Under a `hearth` alert a sheltering civilian takes patient care, the pulls of levers inside its shelter, the
   * wounds and levers it is sent to ({@link goerTo}), and jobs done wholly inside its shelter only. A civilian the alert finds no shelter for (10's `dwarves.unsheltered()`) is
   * offered every job, as under a `watchful` alert: holding it from work would leave it in the open for nothing.
   */
  shelteredFrom(job: Job, workerId: EntityId): boolean {
    if (!this.readers.has('16')) return false;
    const combat = this.readers.of<{ alert(): string; onDuty(id: EntityId): boolean }>('16');
    return combat.alert() === 'hearth' && !combat.onDuty(workerId) && !this.unsheltered(workerId) && !this.isShelterWork(job, workerId);
  }

  /** Whether 10 found the civilian no shelter under the `hearth` alert (19 `retreatTile` gave none at its last ask). */
  private unsheltered(workerId: EntityId): boolean {
    return this.readers.has('10') && this.readers.of<{ isUnsheltered?(id: EntityId): boolean }>('10').isUnsheltered?.(workerId) === true;
  }

  private shelterMemo = { tick: -1, byWorker: new Map<EntityId, ShelterArea | null>() };

  /** The area a civilian shelters in under the alert (19 `retreatTile`, 10's `shelterArea`), or null with no shelter. */
  private shelterInside(workerId: EntityId): ShelterArea | null {
    if (!this.readers.has('19')) return null;
    const memo = this.shelterMemo;
    if (memo.tick !== this.now) {
      memo.tick = this.now;
      memo.byWorker.clear();
    }
    const known = memo.byWorker.get(workerId);
    if (known !== undefined) return known;
    // A civilian with no shelter is looked at again after `BLOCKED_RETRY_TICKS` only: the search for one
    // is the costly part, and the map rebuilds its connectivity every few ticks in a busy fortress.
    const none = this.noShelter.get(workerId);
    if (none !== undefined && this.now - none < BLOCKED_RETRY_TICKS) {
      memo.byWorker.set(workerId, null);
      return null;
    }
    const shelter = this.readers.of<{ retreatTile(id: EntityId): TileIndex }>('19').retreatTile(workerId);
    const inside = shelter < 0 ? null : shelterArea(this.world.map, this.readers, shelter);
    if (inside === null) this.noShelter.set(workerId, this.now);
    else this.noShelter.delete(workerId);
    memo.byWorker.set(workerId, inside);
    return inside;
  }

  /** Workers last found to have no shelter under the alert, with the tick of that look. Derived; not saved. */
  private readonly noShelter = new Map<EntityId, number>();

  /**
   * The jobs a sheltering civilian works under a `hearth` alert (10 § Behavior selection, 11 § The
   * alert): patient care; the `pull_lever` job of a lever inside the civilian's shelter (the area 10
   * shelters it in around its retreat tile, 19 `retreatTile`, read by the same helper), or of one outside
   * it to which this one goes ({@link goerTo}); the care of a wound that it goes to so; and a job done wholly inside that shelter: every tile it can be worked from, every input it still needs
   * and every item it holds, and the tool it works with, inside it or in the worker's hands.
   */
  isShelterWork(job: Job, workerId: EntityId): boolean {
    if (this.isPatientCare(job)) return true;
    const inside = this.shelterInside(workerId);
    if (inside === null) return false;
    const map = this.world.map;
    if (this.typeId(job) === 'pull_lever') {
      const lever = this.anchorTile(job);
      if (!map.validIndex(lever)) return false;
      return inside(lever) || map.neighbors(lever).some((t) => map.zOf(t) === map.zOf(lever) && inside(t)) ||
        this.goesTo(job, workerId);
    }
    if (this.isWoundCare(job)) return this.goesTo(job, workerId);
    return this.workedInside(job, workerId, inside);
  }

  private goerMemo = { tick: -1, byJob: new Map<number, EntityId>() };

  /** Whether this one is on its way to the errand and still has a way there, or is the one who is sent. */
  private goesTo(job: Job, workerId: EntityId): boolean {
    return (job.workerId === workerId && this.nearestToErrand(job, [workerId], true) !== 0) || (job.state === 'open' && this.goerTo(job) === workerId);
  }

  /**
   * § Assignment, a lever under the Hearth alert, and 17 § Patients and hospitals, *Wounds under the alert*: the free one of the
   * sheltering the fewest steps from the lever, or the wounded, by a way that leads over no foe's ground (and, to a wound, under no
   * open sky), looked for every `LEVER_LOOK_TICKS`; 0 between, and when there is none.
   */
  private goerTo(job: Job): EntityId {
    if (this.now % LEVER_LOOK_TICKS !== 0) return 0;
    if (this.goerMemo.tick !== this.now) this.goerMemo = { tick: this.now, byJob: new Map() };
    const known = this.goerMemo.byJob.get(job.id);
    if (known !== undefined) return known;
    const labor = this.jobLabor(job);
    const wound = this.isWoundCare(job);
    const free = this.workers().filter((id) => {
      if (this.workerOf(id).jobId !== 0 || this.isDown(id) || !this.sheltersWorker(id) || !this.laborEnabled(id, labor) || this.world.entities.has(id, C.Patient)) return false;
      const behavior = this.world.entities.get(id, C.Brain)?.behavior;
      if (behavior === 'need' || behavior === 'social' || behavior === 'flee' || behavior === 'march') return false;
      if (wound && (!this.meantFor(job, id) || this.toolHeldElsewhere(job, id, labor) || !this.findsUnderRoof(job, id))) return false;
      const threat = this.avoidedThreatTile(id);
      return !(threat >= 0 && this.avoidsThreat(job, threat, this.avoidedThreat(id))) && !this.beginsByFoe(job, id);
    });
    const goer = this.nearestToErrand(job, free, true);
    this.goerMemo.byJob.set(job.id, goer);
    return goer;
  }

  /** Whether all that a wound's care still lacks, its bucket too, is found under a roof and off the foe's ground. */
  private findsUnderRoof(job: Job, workerId: EntityId): boolean {
    const from = this.workerTile(workerId);
    if (from < 0) return false;
    const place = supplyPlaces({ world: this.world, readers: this.readers }, workerId, from)?.[0];
    if (job.tool !== null && !this.holdsJobTool(workerId, job)) {
      const tool = this.items.findTool(job.tool, from, jobToolMaterial(job));
      if (tool === 0 || place?.(this.items.tileOf(tool)) === false) return false;
    }
    return job.inputs.every((input) => this.inputFound(job, input, from, place ?? null));
  }

  /** The tiles that nobody of the sheltering goes over to a wound: the foe's ground and what lies under the open sky, a hearth hall's own tiles not. */
  private openSky(): { has(tile: TileIndex): boolean } {
    const ground = keptGround({ world: this.world, readers: this.readers });
    const hall = new Set(this.readers.has('14') ? this.readers.of<{ hearthHallTiles(): readonly TileIndex[] }>('14').hearthHallTiles() : []);
    return { has: (t) => ground?.has(t) === true || (this.world.map.hasFlag(t, TileFlag.Outdoor) && !hall.has(t)) };
  }

  private nearestToErrand(job: Job, from: readonly EntityId[], round: boolean): EntityId {
    const view = { world: this.world, readers: this.readers };
    const shut = !round ? null : this.isWoundCare(job) ? this.openSky() : keptGround(view);
    return nearestTo(view, this.standTiles(job), new Map(from.map((id) => [id, this.workerTile(id)])), shut ?? new Set());
  }

  /** `jobs.careUnderAlert(jobId)`: whether the sheltering tend to it under the `hearth` alert: a patient, or a wound that one of them has a way to. */
  careUnderAlert(jobId: number): boolean {
    const job = this.jobs.get(jobId);
    if (job === undefined || (!this.isPatientCare(job) && !this.isWoundCare(job))) return false;
    if (this.isPatientCare(job)) return true;
    return this.nearestToErrand(job, this.workers().filter((id) => !this.isDown(id) && this.sheltersWorker(id) && this.meantFor(job, id) && this.findsUnderRoof(job, id)), true) !== 0;
  }

  /**
   * `jobs.leverWay(jobId)`: how the sheltering stand to a lever that is to be pulled: a way round every foe (`clear`), none but
   * over a foe's ground (`foe`), or none at all (`shut`); null for any other job, and when nobody shelters.
   */
  leverWay(jobId: number): 'clear' | 'foe' | 'shut' | null {
    const job = this.jobs.get(jobId);
    if (job === undefined || this.typeId(job) !== 'pull_lever') return null;
    const labor = this.jobLabor(job);
    const inside = this.workers().filter((id) => !this.isDown(id) && this.sheltersWorker(id) && this.laborEnabled(id, labor));
    if (inside.length === 0) return null;
    return this.nearestToErrand(job, inside, true) !== 0 ? 'clear' : this.nearestToErrand(job, inside, false) !== 0 ? 'foe' : 'shut';
  }

  private workedInside(job: Job, workerId: EntityId, inside: ShelterArea): boolean {
    if (job.workTile === 'ranged') return false;
    const map = this.world.map;
    const anchor = this.anchorTile(job);
    if (!map.validIndex(anchor)) return false;
    // The cheap test first: most open jobs lie nowhere near the shelter.
    if (!inside(anchor) && !(job.workTile === 'adjacent' && map.neighbors8(anchor).some((t) => map.zOf(t) === map.zOf(anchor) && inside(t)))) return false;
    const stands = this.standTiles(job);
    if (stands.length === 0 || !stands.every(inside)) return false;
    if (job.tool !== null && !this.holdsJobTool(workerId, job)) return false;
    for (const input of job.inputs) {
      for (const id of input.reserved) {
        if (input.delivered.includes(id)) continue;
        const at = this.items.tileOf(id);
        if (at < 0 || !inside(at)) return false;
      }
      if (!this.inputFoundInside(job, input, workerId, inside)) return false;
    }
    return true;
  }

  /**
   * Whether what an input still lacks is found inside the shelter by the search a claim makes: from the
   * worker's tile, the same filter, the shelter as the only place allowed. Splitting a stack changes which
   * ids come back, not which stacks, so this search does not split.
   */
  private inputFoundInside(job: Job, input: Job['inputs'][number], workerId: EntityId, inside: ShelterArea): boolean {
    const units = job.data['inputUnits'] === true && input.wholeItem !== true;
    const count = (id: EntityId): number => (units ? (this.items.countOf?.(id) ?? 1) : 1);
    const needed = input.count - input.delivered.reduce((sum, id) => sum + count(id), 0) -
      input.reserved.filter((id) => !input.delivered.includes(id)).reduce((sum, id) => sum + count(id), 0);
    if (needed <= 0) return true;
    const filter = this.askedFor(job, input);
    const from = this.workerTile(workerId);
    const allowed = this.searchAllowed(from, inside) ?? inside;
    // T-1796: only whether it is found is asked, so only what lies inside the shelter is looked at.
    if (inside.tiles !== undefined && this.items.foundWithin !== undefined) {
      return this.items.foundWithin(filter, needed, units, from, inside.tiles, allowed === inside ? undefined : allowed);
    }
    const found = units && this.items.findUnits !== undefined
      ? this.items.findUnits(filter, needed, from, false, allowed)
      : this.items.findItems(filter, needed, from, allowed);
    return found.reduce((sum, id) => sum + count(id), 0) >= needed;
  }

  /** § Blocking and retry, *Where one of us fell*. */
  readonly deaths: DeathPlaces;

  /** What the hall is kept from now, a cavern kept out of (18) or a place where a beast killed one of us; null while there is neither. */
  private keeper(): { keptOut(tile: TileIndex): boolean } | null {
    const cavern = this.cavernKeeper();
    const fell = this.deaths.shut();
    if (fell === null) return cavern;
    return { keptOut: (tile) => fell(tile) || cavern?.keptOut(tile) === true };
  }

  /** Why a job that is kept back is so, for its block: for the cavern first. */
  private keptReason(job: Job): 'kept_out' | 'death_place' {
    const cavern = this.cavernKeeper();
    if (cavern === null) return 'death_place';
    return this.deaths.shut() === null || job.data['keptInput'] === true || this.keptOut(job, cavern) ? 'kept_out' : 'death_place';
  }

  /** The place where one of us fell that keeps everybody from a job, by what it names, where it is worked, or what it needs; null when none does. */
  fellBy(job: Job): DeathView | null {
    if (this.deaths.shut() === null || job.blockedReason !== 'death_place') return null;
    const at = this.deaths.over([...this.namedInputTiles(job, 0), ...this.standTiles(job), this.anchorTile(job)]);
    if (at !== null) return at;
    const waiting = this.deaths.list.map((p) => this.deaths.seen(p)).filter((p) => p.beast !== 0);
    return waiting[0] ?? null;
  }

  /** 18, when it keeps out of a cavern now; else null. */
  private cavernKeeper(): { keptOut(tile: TileIndex): boolean } | null {
    if (!this.readers.has('18')) return null;
    const threats = this.readers.of<{ keptOutOf?(): readonly number[]; keptOut(tile: TileIndex): boolean }>('18');
    return (threats.keptOutOf?.().length ?? 0) === 0 ? null : threats;
  }

  /**
   * 18 § Cavern monsters, Keep out: whether a patient lies in such a cavern with every way there past a beast: nobody
   * sets out to it then, nor to carry it up. Whoever is below already still cares for it, with what is down there: he
   * goes for nothing past the beast.
   */
  private careCutOff(job: Job, workerId: EntityId): boolean {
    const shut = this.isPatientCare(job) ? this.cavernTiles() : null;
    if (shut === null) return false;
    const threats = this.keptWays();
    const lies = this.workerTile(job.target.ref);
    const at = this.workerTile(workerId);
    if (at >= 0 && shut(at)) {
      if (threats.wayClear(at)) return false;
      if (lies < 0 || !shut(lies) || this.typeId(job) === CARRY_PATIENT) return true;
      const ground = threats.keptBeastGround();
      const here = (t: TileIndex): boolean => shut(t) && ground?.has(t) !== true;
      return (job.tool !== null && !this.holdsJobTool(workerId, job)) || this.fetchesFrom(job, (t) => !here(t)) || !job.inputs.every((input) => this.inputFound(job, input, at, here));
    }
    return lies >= 0 && shut(lies) && !threats.wayClear(lies);
  }

  /** 18's answers about the ways up, while it keeps out of a cavern. */
  private keptWays(): { wayClear(tile: TileIndex): boolean; keptBeastGround(): ReadonlySet<TileIndex> | null } {
    return this.readers.of('18');
  }

  /** Whether a job's worker is still to fetch something that lies on such a tile: an input it holds, its tool or its ammunition. */
  private fetchesFrom(job: Job, on: (tile: TileIndex) => boolean): boolean {
    const carried = job.workerId === 0 ? 0 : this.workerOf(job.workerId).carrying;
    const lies = (id: unknown): boolean => typeof id === 'number' && id !== 0 && id !== carried && on(this.items.tileOf(id));
    return lies(job.data['toolToFetch']) || lies(job.data['ammoToFetch']) || job.inputs.some((input) => input.reserved.some((id) => !input.delivered.includes(id) && lies(id)));
  }

  /**
   * 18 § Cavern monsters, Keep out: whoever is in such a cavern at work that takes him up out of it, with a load or a
   * fallen friend in his arms or for a thing that lies up there, and has every way up past a beast, lets it be, lays down
   * what he carries and waits. Looked at as the word is given and each hour after; one within a beast's reach already goes on.
   */
  setDownBelow(): void {
    const shut = this.cavernTiles();
    if (shut === null) return;
    const threats = this.keptWays();
    const onDuty = this.readers.has('16') ? this.readers.of<{ onDuty(id: EntityId): boolean }>('16') : null;
    for (const id of [...this.ids]) {
      const job = this.jobs.get(id);
      if (job === undefined || job.workerId === 0 || onDuty?.onDuty(job.workerId) === true) continue;
      const at = this.workerTile(job.workerId);
      if (at < 0 || !shut(at) || threats.wayClear(at) || threats.keptBeastGround()?.has(at) === true) continue;
      // The care of one who lies there too goes on, with what is at hand.
      if (this.isPatientCare(job) && !isLifted(job) && shut(this.workerTile(job.target.ref)) && !this.fetchesFrom(job, (t) => !shut(t))) continue;
      this.interrupt(job.workerId, true);
      this.releaseReservations(job, true);
    }
  }

  /**
   * Whether a dwarf below, in a cavern that nobody goes to now, could take up the care of a patient who lies there too: it does that before it comes up.
   * One that holds the wound of `holding` lets go of it for the bandage only when that is there and back in time (T-1815).
   */
  careBelow(workerId: EntityId, holding: EntityId = 0): boolean {
    const shut = this.cavernTiles();
    if (shut === null || !shut(this.workerTile(workerId)) || this.world.entities.with(C.Patient).length === 0) return false;
    return this.ids.some((id) => {
      const job = this.jobs.get(id) as Job;
      // Of one who bleeds only the bandage or the carry: a hand on the wound comes before any other care of it (T-1815).
      if (job.state !== 'open' || !this.isPatientCare(job) || (!this.isLifeline(job) && bleedsOn(this.world.entities.get(job.target.ref, C.Body)))) return false;
      if (holding !== 0 && job.target.ref === holding && this.typeId(job) === 'stop_bleeding') {
        const map = this.world.map;
        const dressing = this.dressingTile(job);
        const way = dressing < 0 ? Infinity : 2 * estDistance(map.unpack(this.workerTile(workerId)), map.unpack(dressing));
        if (way * LET_GO_TICKS_PER_TILE >= this.bleedsFor(holding)) return false;
      }
      return shut(this.workerTile(job.target.ref)) && this.mayTake(job, workerId);
    });
  }

  /** Whether a tile lies in, or beyond, a cavern that nobody goes to now; null while there is none. */
  private cavernTiles(): ((tile: TileIndex) => boolean) | null {
    const keeper = this.cavernKeeper();
    return keeper === null ? null : (tile) => keeper.keptOut(tile);
  }

  /** The same, or by a place where one of us fell to a beast that is still about. */
  keptTiles(): ((tile: TileIndex) => boolean) | null {
    const keeper = this.keeper();
    return keeper === null ? null : (tile) => keeper.keptOut(tile);
  }

  /** Whether a job's worker is still to fetch something from a cavern that is kept out of: an input it holds, its tool or its ammunition. */
  private fetchesKept(job: Job): boolean {
    const shut = this.isPatientCare(job) ? null : this.keptTiles();
    if (shut === null) return false;
    return this.fetchesFrom(job, shut);
  }

  /** Whether the tool of a job is found nowhere but in a cavern that is kept out of; for a claim, by its worker. */
  private toolKept(job: Job, from: TileIndex, workerId: EntityId = 0): boolean {
    if (job.tool === null || this.keeper() === null || from < 0) return false;
    const found = (below: boolean): boolean => (job.tool === 'ranged' && workerId !== 0 && this.items.findRangedKit !== undefined
      ? this.items.findRangedKit(workerId, from, below) !== null
      : this.items.findTool(job.tool as Tool, from, jobToolMaterial(job), below) !== 0);
    return !found(false) && found(true);
  }

  /**
   * 18 § Cavern monsters, Keep out: whether a job lies in, or beyond, a cavern that nobody goes to now, or by a place
   * where one of us fell (§ Blocking and retry): what it names and has not fetched, or every tile it is worked from (its anchor
   * when it has none). A wounded dwarf is fetched and cared for wherever it lies, and a hunt of the beast itself goes on.
   */
  keptOut(job: Job, keeper: { keptOut(tile: TileIndex): boolean } | null = this.huntsKiller(job) ? this.cavernKeeper() : this.keeper()): boolean {
    if (keeper === null || this.isPatientCare(job)) return false;
    const carried = job.workerId === 0 ? 0 : this.workerOf(job.workerId).carrying;
    // Whoever has it on the shoulder already brings it home; a hunter's kill is no input of his job.
    if (carried !== 0 && job.data['corpseId'] === carried) return false;
    if (!(carried !== 0 && job.inputs.some((i) => i.filter.itemId === carried)) && this.namedInputTiles(job, 0).some((t) => keeper.keptOut(t))) return true;
    const map = this.world.map;
    const anchor = this.anchorTile(job);
    if (!map.validIndex(anchor)) return false;
    // Stand tiles lie on the anchor, beside it or one level over it: nothing farther can be shut off.
    const over = anchor + map.w * map.h;
    if (job.workTile !== 'ranged' && ![anchor, ...map.neighbors(anchor), ...map.neighbors8(anchor), ...(map.validIndex(over) ? [over, ...map.neighbors8(over)] : [])].some((t) => keeper.keptOut(t))) return false;
    const stands = this.standTiles(job);
    return (stands.length > 0 ? stands : [anchor]).every((t) => keeper.keptOut(t));
  }

  /** Whether a job is the hunt of a beast like one that killed a dwarf of ours. */
  private huntsKiller(job: Job): boolean {
    if (this.deaths.list.length === 0 || this.typeId(job) !== 'hunt') return false;
    const species = this.world.entities.get(Number(job.data['animal'] ?? job.target.ref), C.Creature)?.species;
    return this.deaths.list.some((p) => p.species === species);
  }

  /** Whether a job blocked for what lies in a cavern that is kept out of (`data.keptInput`), its tool among it, still finds none of it elsewhere. */
  private wantsKept(job: Job): boolean {
    const keeper = this.keeper();
    if (keeper === null || job.data['keptInput'] !== true) return false;
    const from = this.retryOrigin(job);
    return !job.inputs.every((input) => this.inputFound(job, input, from, (t) => !keeper.keptOut(t))) ||
      (job.tool !== null && !this.workers().some((w) => this.holdsJobTool(w, job)) && this.toolKept(job, from));
  }

  /** 18's `CavernKeptOut`: the work of the cavern is set aside at once, and whoever is at it, or on the way to it, leaves it. */
  setAsideKeptOut(): void {
    this.freeToolCache.tick = -1;
    const onDuty = this.readers.has('16') ? this.readers.of<{ onDuty(id: EntityId): boolean }>('16') : null;
    for (const id of [...this.ids]) {
      const job = this.jobs.get(id);
      if (job === undefined) continue;
      if (!this.keptOut(job)) {
        // Work of the hall's that fetches from down there: it is let go, and taken again with what lies elsewhere.
        if (!this.fetchesKept(job) || (job.workerId !== 0 && onDuty?.onDuty(job.workerId) === true)) continue;
        if (job.workerId !== 0) this.interrupt(job.workerId, true);
        this.releaseReservations(job, true);
        continue;
      }
      if (job.state === 'blocked') {
        this.heldKeptOut(job);
        continue;
      }
      if (job.workerId !== 0) {
        if (onDuty?.onDuty(job.workerId) === true) continue;
        this.interrupt(job.workerId, true);
        if ((this.jobs.get(id)?.state ?? 'done') !== 'open') continue;
      }
      this.releaseReservations(job, true);
      this.block(job, this.keptReason(job));
    }
    this.setDownBelow();
  }

  /** A job blocked for any reason waits for the cavern first. */
  private heldKeptOut(job: Job): void {
    const reason = this.keptReason(job);
    job.blockedReason = reason;
    this.noteBlocked(job.id, reason);
    job.retryTick = this.now + this.retryWait(job);
  }

  /** 18's `CavernFreed`: what was set aside is looked at again at once. */
  takeUpKeptOut(): void {
    this.freeToolCache.tick = -1;
    for (const id of this.ids) {
      const job = this.jobs.get(id) as Job;
      if (job.state === 'blocked' && (job.blockedReason === 'kept_out' || job.blockedReason === 'death_place')) job.retryTick = this.now;
    }
  }

  private eligible(job: Job, workerId: EntityId): boolean {
    if (this.keptOut(job) || this.careCutOff(job, workerId) || this.pastCarryDoor(job, workerId) || this.bearsInstead(job, workerId)) return false;
    if (this.keptForDigger(job.id, workerId)) return false;
    const clearFor = job.data['clearFor'];
    if (Array.isArray(clearFor) && !clearFor.includes(workerId)) return false;
    const hand = this.handOf(job);
    if (hand !== 0 && hand !== workerId) return false;
    if (this.shelteredFrom(job, workerId)) return false;
    const threat = this.avoidedThreatTile(workerId);
    if (threat >= 0 && this.avoidsThreat(job, threat, this.avoidedThreat(workerId))) return false;
    if (this.beginsByFoe(job, workerId)) return false;
    if (this.heldByParty(job, workerId)) return false;
    if (this.nearFire(job, workerId)) return false;
    if (this.underFire(job, workerId)) return false;
    if (!this.meantFor(job, workerId) || !this.standsUp(job, workerId)) return false;
    if (this.toolHeldElsewhere(job, workerId, this.jobLabor(job))) return false;
    // A soldier with an axe in hand would fetch a launcher it cannot shoot (11 § Assignment, step 5).
    if (job.tool === 'ranged' && this.items.wieldsOtherWeapon?.(workerId) === true) return false;
    return this.hasReachableStand(job, workerId);
  }

  /** Whether the worker would take the job when he is given it: `eligible`, and not {@link leftToWhoFetches}, which is asked last, of a job that passed. */
  private mayTake(job: Job, workerId: EntityId): boolean {
    return this.eligible(job, workerId) && !this.leftToWhoFetches(job, workerId);
  }

  /**
   * `11` § Assignment step 1 (T-1845): a thing the job names and has not fetched lies where this worker cannot walk, and
   * another with the labor walks both to it and to the job: it is left to him. With nobody who does, it is claimed as
   * ever and blocks for want of the thing. Labels and pockets only; who else there is, is asked only then.
   */
  private leftToWhoFetches(job: Job, workerId: EntityId): boolean {
    const past = this.namedPast(job, this.workerTile(workerId));
    if (past < 0) return false;
    const labor = this.jobLabor(job);
    const assigned = job.data['assignedWorker'];
    if (labor === 0 || (typeof assigned === 'number' && assigned !== 0)) return false;
    const seats = this.seatsOf((w) => w !== workerId && job.data['excludeWorker'] !== w && !this.isDown(w) && this.laborEnabled(w, labor));
    return seats !== null && this.standTiles(job).some((t) => this.seated(seats, t) && this.namedPast(job, t) < 0);
  }

  /** The tile of the first thing a job names and has not fetched that no walk from `from` comes to, or beside (in a built chest); -1 when there is none. */
  private namedPast(job: Job, from: TileIndex): TileIndex {
    for (const input of job.inputs) {
      const id = input.filter.itemId;
      if (id === undefined || input.delivered.includes(id)) continue;
      const at = this.items.tileOf(id);
      if (this.world.map.validIndex(at) && !this.comesTo(from, at)) return at;
    }
    return -1;
  }

  /** Whether a thing the job names lies in another walk region than `label`, for the pass that groups the open jobs. */
  private namedApart(job: Job, label: number): boolean {
    const { pathing } = this.readers;
    return job.inputs.some((input) => {
      const at = input.filter.itemId === undefined || input.delivered.includes(input.filter.itemId) ? -1 : this.items.tileOf(input.filter.itemId);
      return this.world.map.validIndex(at) && pathing.labelOf(at, 'walker') !== label;
    });
  }

  /** Whether a tile, or for one nobody stands on a tile beside it, is joined to `from`. */
  private comesTo(from: TileIndex, at: TileIndex): boolean {
    const pathing = this.readers.pathing;
    const label = pathing.labelOf(from, 'walker');
    if (pathing.labelOf(at, 'walker') !== 0) return this.joined(from, label, at);
    return this.world.map.neighbors8(at).some((n) => n >= 0 && this.world.map.validIndex(n) && this.joined(from, label, n));
  }

  /** `eligible`'s tests of the job's own fields and the worker's labors and skill alone: whose job it is. They read nothing else and change nothing. */
  private meantFor(job: Job, workerId: EntityId): boolean {
    const assigned = job.data['assignedWorker'];
    if (typeof assigned === 'number' && assigned !== 0 && assigned !== workerId) return false;
    // A job may name a worker it is not for (a patient's own treatment, 17 § Patients and hospitals).
    if (job.data['excludeWorker'] === workerId) return false;
    const labor = this.jobLabor(job);
    // A job of no labor is its assigned worker's alone, whatever labors that one has on (`inspired_work`).
    if (labor === 0 ? assigned !== workerId : !this.laborEnabled(workerId, labor)) return false;
    const minSkill = job.data['minSkill'];
    return typeof minSkill !== 'number' || this.skillFor(workerId, job) >= minSkill;
  }

  /**
   * `11` § Assignment: a civilian with a remembered threat skips a job whose anchor, or every one of whose
   * stand tiles, lies on the threat's level within `THREAT_RADIUS` of its last seen tile. The stand tiles
   * count because a stair is cut from the level above it. So does the tile of an input it names and has not
   * fetched (T-1504): a haul or a burial begins there, though its anchor is safe at home. `hostile` is the
   * creature remembered, for the bearer's truce ({@link underTruce}).
   */
  avoidsThreat(job: Job, threat: TileIndex, hostile: EntityId = 0): boolean {
    if (this.namedInputTiles(job, hostile).some((t) => this.nearTile(t, threat))) return true;
    if (this.underTruce(job, hostile)) return false;
    const anchor = this.anchorTile(job);
    if (this.nearTile(anchor, threat)) return true;
    // Stand tiles lie beside the anchor or one level above it (a stair's): nothing farther can be near.
    const map = this.world.map;
    if (!map.validIndex(anchor) || !map.validIndex(threat) || Math.abs(map.zOf(anchor) - map.zOf(threat)) > 1 ||
      Math.max(Math.abs(map.xOf(anchor) - map.xOf(threat)), Math.abs(map.yOf(anchor) - map.yOf(threat))) > THREAT_RADIUS + 1) return false;
    const stands = this.standTiles(job);
    return stands.length > 0 && stands.every((t) => this.nearTile(t, threat));
  }

  /**
   * The tiles of the inputs a job names one by one (a haul's item, a burial's body) and has not fetched, where
   * `hostile` would mind who fetches them: a keeper lets by who comes by order for a good to put back in its barrow.
   * A carry goes to its patient's tile and to the bed.
   */
  private namedInputTiles(job: Job, hostile: EntityId): TileIndex[] {
    const out: TileIndex[] = [];
    const bed = this.carryBed(job);
    if (bed >= 0) out.push(...[this.workerTile(job.target.ref), bed].filter((t) => this.world.map.validIndex(t)));
    if (this.typeId(job) === 'return_grave_good' && this.underTruce(job, hostile)) return out;
    for (const input of job.inputs) {
      const id = input.filter.itemId;
      if (id === undefined || input.delivered.includes(id)) continue;
      const at = this.items.tileOf(id);
      if (this.world.map.validIndex(at)) out.push(at);
    }
    return out;
  }

  /** 18 § The keeper of a barrow, the bearer's truce: by day, a job that brings a good of a barrow back to its keeper may end beside it. */
  private underTruce(job: Job, hostile: EntityId): boolean {
    const barrow = hostile === 0 ? undefined : this.world.entities.get(hostile, C.Hostile)?.keeper?.barrow;
    if (barrow === undefined) return false;
    return this.readers.calendar.isDaylight && job.inputs.some((i) => i.filter.itemId !== undefined && this.world.entities.get(i.filter.itemId, C.Item)?.graveOf === barrow);
  }

  /**
   * `11` § Assignment step 1 (T-1531): whether a job begins within reach of the hostile that drove the worker off
   * lately (10's `fledFrom`), wherever that has gone since: an input it names and has not fetched, or every stand
   * tile, is one that the hostile threatens from where it stands now or from its home ({@link threatOf}).
   */
  beginsByFoe(job: Job, workerId: EntityId): boolean {
    const foe = this.fledFrom(workerId);
    const under = foe === 0 ? null : this.threatOf(foe);
    if (under === null) return false;
    if (this.namedInputTiles(job, foe).some(under)) return true;
    if (this.underTruce(job, foe)) return false;
    const stands = this.standTiles(job);
    return (stands.length > 0 ? stands : [this.anchorTile(job)]).every(under);
  }

  /** Whether two tiles share a level and lie within `THREAT_RADIUS` of each other horizontally. */
  private nearTile(a: TileIndex, b: TileIndex): boolean {
    const map = this.world.map;
    if (!map.validIndex(a) || !map.validIndex(b) || map.zOf(a) !== map.zOf(b)) return false;
    return Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b))) <= THREAT_RADIUS;
  }

  /**
   * `11` § Job steps, interruptions: a worker flees a hostile (`ThreatNearby`, 16). The job is interrupted
   * with its progress kept, and remembers the hostile, where it stood and how many threats interrupted it
   * within the day (the Jobs panel's "Interrupted: dwarves flee …"). When the hostile threatens every
   * tile the job can be worked from ({@link threatHolds}), the job is blocked `threatened` and offered to
   * nobody until the hostile is gone or no longer threatens it.
   */
  threatInterrupt(workerId: EntityId, hostileId: EntityId): void {
    const jobId = this.workerOf(workerId).jobId;
    const job = jobId === 0 ? undefined : this.jobs.get(jobId);
    const at = this.workerTile(workerId);
    this.interrupt(workerId, true);
    if (job === undefined || job.state !== 'open') return;
    const since = job.data['threatSince'];
    const fresh = typeof since !== 'number' || this.now - since >= TICKS_PER_DAY;
    if (fresh) job.data['threatSince'] = this.now;
    job.data['threatHits'] = (fresh ? 0 : Number(job.data['threatHits'] ?? 0)) + 1;
    job.data['threatHostile'] = hostileId;
    const pos = this.world.entities.get(hostileId, C.Position);
    if (pos !== undefined) job.data['threatTile'] = this.world.map.index(pos.x, pos.y, pos.z);
    this.releaseThreatened(job);
    if (this.threatHolds(job)) this.holdThreatened(job);
    else this.countTurn(job, 'foe', at);
  }

  /** Blocks an open job `threatened`. As an unclaim: undelivered inputs go back to the fortress while the job waits; site inputs stay. */
  private holdThreatened(job: Job): void {
    this.releaseReservations(job, true);
    this.block(job, 'threatened');
  }

  /**
   * Whether the hostile a job remembers (`data.threatHostile`) still threatens it: it lives, and an input the
   * job names and has not fetched, or every stand tile of the job (its anchor when it has none), lies on its
   * level within `THREAT_RADIUS` and is one it can come at (16 § Threat detection); or the job was blocked for
   * want of any other input than those beside it (`data.threatInput`), and still finds none.
   */
  threatHolds(job: Job): boolean {
    const under = this.jobThreat(job);
    if (under === null) return false;
    const hostile = Number(job.data['threatHostile']);
    if (this.namedInputTiles(job, hostile).some(under)) return true;
    if (!this.underTruce(job, hostile)) {
      const stands = this.standTiles(job);
      if ((stands.length > 0 ? stands : [this.anchorTile(job)]).every(under)) return true;
    }
    if (job.data['threatInput'] !== true) return false;
    const from = this.retryOrigin(job);
    return !job.inputs.every((input) => this.inputFound(job, input, from, (t) => !under(t)));
  }

  /** The test of the tiles the hostile a job remembers threatens now, or null when it is gone. */
  private jobThreat(job: Job): ((tile: TileIndex) => boolean) | null {
    const hostile = job.data['threatHostile'];
    return typeof hostile === 'number' ? this.threatOf(hostile) : null;
  }

  /**
   * The tiles a hostile threatens: those on its level within `THREAT_RADIUS` that it can come at, and, for one with a
   * home it goes back to (a barrow's keeper, a restless dead where it rose), as many round that home while it is away
   * from it (T-1531). None while it lies senseless (16 § Threat detection).
   */
  private threatOf(hostile: EntityId): ((tile: TileIndex) => boolean) | null {
    if (hostile === 0 || !this.world.entities.alive(hostile) || isSenseless(this.world.entities, hostile)) return null;
    const pos = this.world.entities.get(hostile, C.Position);
    if (pos === undefined) return null;
    const map = this.world.map;
    const at = map.index(pos.x, pos.y, pos.z);
    const minds = this.world.entities.get(hostile, C.Hostile);
    const home = minds?.rose ?? (minds?.keeper === undefined ? undefined : minds.home);
    const from = home === undefined || home === at || !map.validIndex(home) ? [at] : [at, home];
    return (t) => from.some((by) => this.nearTile(t, by) && mayMind(map, minds, 0, t) && hostileReaches(this.readers, this.world.entities, this.registry, hostile, by, t));
  }

  /**
   * `11` § Assignment step 4 (T-1504): the tiles a claim takes no unnamed input from, those by the hostile
   * the worker remembers and by the one that last drove a worker off the job; null when there is neither.
   */
  private threatenedInputs(job: Job, workerId: EntityId): ((tile: TileIndex) => boolean) | null {
    const under = this.jobThreat(job);
    const remembered = this.avoidedThreatTile(workerId);
    const foe = this.fledFrom(workerId);
    const fled = foe === 0 ? null : this.threatOf(foe);
    const keeper = this.isPatientCare(job) ? null : this.keeper();
    if (under === null && remembered < 0 && fled === null && keeper === null) return null;
    return (t) => under?.(t) === true || keeper?.keptOut(t) === true || (remembered >= 0 && this.nearTile(t, remembered)) || fled?.(t) === true;
  }

  /**
   * `17` § Patients and hospitals, *Supplies in a raid* (T-1556): the places a claim of a job of care looks for its
   * inputs in, one after another. Last comes any place, but for a job that a hostile drove a carer from: then only
   * one that hostile, or a party, does not stand before.
   */
  private supplyPlacesOf(job: Job, workerId: EntityId, shared?: SharedWays): (((tile: TileIndex) => boolean) | null)[] {
    if (job.producer !== 'health' || !this.readers.has('pathing') || !job.inputs.some((i) => i.filter.itemId === undefined)) return [null];
    const view = { world: this.world, readers: this.readers };
    const from = this.workerTile(workerId);
    const remembered = from < 0 || this.jobThreat(job) === null ? 0 : Number(job.data['threatHostile']);
    // *Wounds under the alert*: nobody leaves the roof for one who is on his feet.
    if (this.isWoundCare(job) && this.sheltersWorker(workerId)) {
      const [indoors] = supplyPlaces(view, workerId, from, shared) ?? [];
      return [indoors ?? null];
    }
    return [...(supplyPlaces(view, workerId, from, shared) ?? []), remembered === 0 ? null : placesNotPast(view, workerId, from, remembered, shared)];
  }

  /**
   * `11` § Blocking and retry (T-1846): a job blocked `threatened` for want of an input clear of a hostile opens only to
   * those whose claim would find one now, and to nobody else (`data.clearFor`), so that no claim that must fail takes it
   * from them. False while there is no such worker. Any other job blocked `threatened` opens to all.
   */
  private opensToSome(job: Job): boolean {
    delete job.data['clearFor'];
    if (job.data['threatInput'] !== true || this.jobThreat(job) === null) return true;
    const clear = this.clearComers(job);
    if (clear.length === 0) return false;
    job.data['clearFor'] = clear;
    // Looked at again while nobody has taken it: the foe moves on, and so do they.
    job.retryTick = this.nextLook(job);
    return true;
  }

  /** Whether the tiles a job is worked from lie in more than one walk region or pocket: on both sides of a locked door. */
  private standsApart(job: Job): boolean {
    const [first, ...others] = this.standTiles(job);
    return first !== undefined && others.some((t) => !this.joined(first, this.readers.pathing.labelOf(first, 'walker'), t));
  }

  /**
   * {@link opensToSome} for a job blocked for want of an input that is worked from both sides of what parts them (T-1845): it
   * opens to those on a side where the input is to be had, whichever that is, and not to one shut in on the other.
   */
  private opensToWhoFinds(job: Job): boolean {
    delete job.data['clearFor'];
    delete job.data['apart'];
    this.revalidateDelivered(job);
    const clear = this.clearComers(job);
    if (clear.length === 0) return false;
    job.data['clearFor'] = clear;
    job.data['apart'] = true;
    job.retryTick = this.now + this.retryWait(job);
    return true;
  }

  /** A job open to some only, that nobody has taken up: to whom it is open now; with the hostile gone to all, and with nobody left blocked again. */
  private lookAgain(job: Job): void {
    this.invalidateWorkAvailability();
    if (job.data['apart'] === true) {
      if (!this.standsApart(job)) {
        delete job.data['apart'];
        delete job.data['clearFor'];
      } else if (!this.opensToWhoFinds(job)) this.block(job, 'missing_input');
      return;
    }
    job.data['threatInput'] = true;
    if (this.threatHolds(job) || !this.opensToSome(job)) {
      delete job.data['clearFor'];
      this.block(job, 'threatened');
    } else delete job.data['threatInput'];
  }

  /** When a job that waits for a hostile is looked at again: all of them in the same ticks, so that they share the ways they ask for. */
  private nextLook(job: Job): number {
    const wait = this.retryWait(job);
    return (Math.floor(this.now / wait) + 1) * wait;
  }

  /** The workers who could take a job and whose claim would find all it still needs, as {@link claim} searches; ascending. */
  private clearComers(job: Job): EntityId[] {
    const view = { world: this.world, readers: this.readers };
    const shared = this.sharedWays ?? undefined;
    const care = job.producer === 'health' && this.readers.has('pathing');
    const foe = care && shared !== undefined ? groundPast(view, Number(job.data['threatHostile'] ?? 0), shared) : null;
    const kept = foe === null ? null : keptGround(view);
    // Who starts from the same place, minds the same foe and has the same ways finds the same.
    const known = new Map<string, boolean>();
    return this.workers().filter((w) => {
      if (this.isDown(w) || !this.meantFor(job, w) || !this.hasReachableStand(job, w)) return false;
      const from = this.workerTile(w);
      // On the foe's ground he is not kept from crossing it; but one who minds a foe there is on the run, and when he comes to take the work he is off it.
      if (foe?.has(from) === true && (this.avoidedThreat(w) !== 0 || this.fledFrom(w) !== 0)) return false;
      const sheltered = this.sheltersWork(w, job);
      const origin = sheltered ? from : this.inputOrigin(job, w);
      const ways = foe === null || shared === undefined ? '' : `${shared.keyOf(view, w, from, foe)}|${kept === null || kept === foe ? '' : shared.keyOf(view, w, from, kept)}`;
      const key = `${origin}|${this.avoidedThreatTile(w)}|${this.fledFrom(w)}|${ways}`;
      if (sheltered) return this.findsClear(job, w, origin, this.shelterInside(w), shared);
      let finds = known.get(key);
      if (finds === undefined) known.set(key, finds = this.findsClear(job, w, origin, null, shared));
      return finds;
    });
  }

  /** What {@link reserveInputs} would answer this worker's claim, with nothing reserved. */
  private findsClear(job: Job, workerId: EntityId, origin: TileIndex, inside: ShelterArea | null, shared: SharedWays | undefined): boolean {
    const threatened = this.threatenedInputs(job, workerId);
    const places = this.supplyPlacesOf(job, workerId, shared);
    return job.inputs.every((input) => {
      if (input.filter.itemId !== undefined) return this.inputFound(job, input, origin, inside);
      const clear = (t: TileIndex): boolean => threatened?.(t) !== true && inside?.(t) !== false;
      return places.some((place) => this.inputFound(job, input, origin, place === null ? clear : (t) => clear(t) && place(t)));
    });
  }

  /** Let go the unnamed inputs a job holds beside the hostile it remembers, so the next claim looks for others. */
  private releaseThreatened(job: Job): void {
    const under = this.jobThreat(job);
    if (under === null) return;
    for (const input of job.inputs) {
      if (input.filter.itemId !== undefined) continue;
      input.reserved = input.reserved.filter((id) => {
        if (input.delivered.includes(id) || !under(this.items.tileOf(id))) return true;
        this.releaseItem(id, job.id);
        return false;
      });
    }
  }

  /**
   * `11` § Assignment (19 § Hearth alert retreat, the line of fire): a civilian is offered no job whose
   * stand tiles all lie in a hostile shooter's line of fire, or whose delivery tile does, or an input it
   * names and has not fetched (a haul's item, a burial's body); it waits, as a job on a forbidden tile waits.
   * A soldier on duty is not held back.
   */
  private underFire(job: Job, workerId: EntityId, known?: readonly TileIndex[]): boolean {
    if (!this.readers.has('19')) return false;
    const defense = this.readers.of<{ underFire?(tile: TileIndex): boolean; heavyFire?(tile: TileIndex): boolean; fireLine?(): readonly TileIndex[] }>('19');
    if (defense.underFire === undefined || defense.fireLine === undefined || defense.fireLine().length === 0) return false;
    if (this.readers.has('16') && this.readers.of<{ onDuty(id: EntityId): boolean }>('16').onDuty(workerId)) return false;
    // A rescue: a fallen dwarf is carried out of the fire unless it lies under heavy fire.
    const bed = this.carryBed(job);
    if (bed >= 0) return defense.heavyFire?.(this.workerTile(job.target.ref)) === true || defense.underFire(bed);
    const delivery = job.data['deliveryTile'];
    if (typeof delivery === 'number' && defense.underFire(delivery)) return true;
    if (this.namedInputTiles(job, 0).some((t) => defense.underFire?.(t) === true)) return true;
    const stands = known ?? this.standTiles(job);
    return stands.length > 0 ? stands.every((t) => defense.underFire?.(t) === true) : defense.underFire(this.anchorTile(job));
  }

  /** Whether the job's work lies on the ground of a great beast let be, for a civilian (18 § Great beasts, The ground a beast keeps); a rescue goes on. */
  private onBeastGround(job: Job): boolean {
    if (!this.readers.has('19') || this.carryBed(job) >= 0) return false;
    const defense = this.readers.of<{ beastGround?(tile: TileIndex): boolean; fireLine?(): readonly TileIndex[] }>('19');
    if (defense.beastGround === undefined || (defense.fireLine?.().length ?? 0) === 0) return false;
    if (this.readers.has('16') && this.readers.of<{ onDuty(id: EntityId): boolean }>('16').onDuty(job.workerId)) return false;
    const stands = this.standTiles(job);
    return stands.length > 0 ? stands.every((t) => defense.beastGround?.(t) === true) : defense.beastGround(this.anchorTile(job));
  }

  /**
   * `17` § Patients and hospitals, *A party by the patient* (T-1547): whether nobody sets out for this patient's job, as
   * `CARE_PARTY_MIN` foes or more stand by the patient. A soldier on duty goes where it is sent, one who stands
   * among them already is left to its own flight, and a patient in its carrier's arms is brought on.
   */
  private heldByParty(job: Job, workerId: EntityId): boolean {
    if (!this.isPatientCare(job) || isLifted(job)) return false;
    if (this.partyFoesBy(this.workerTile(job.target.ref)) < CARE_PARTY_MIN) return false;
    if (this.readers.has('16') && this.readers.of<{ onDuty(id: EntityId): boolean }>('16').onDuty(workerId)) return false;
    return this.partyFoesBy(this.workerTile(workerId)) < CARE_PARTY_MIN;
  }

  /**
   * `16` § Squads, brought in: whether the patient lies beyond a door that stands open only for him and his bearer, and the worker is
   * behind it: no medic runs out through it, and is shut out.
   */
  private pastCarryDoor(job: Job, workerId: EntityId): boolean {
    if (!this.isPatientCare(job) || job.data['assignedWorker'] === workerId || !this.readers.has('14')) return false;
    const { entities } = this.world;
    for (const squadId of entities.with(C.Squad)) {
      const carryIn = entities.get(squadId, C.Squad)?.carryIn;
      if (carryIn === undefined || carryIn.doors.length === 0) continue;
      const buildings = this.readers.of<{ withinDoor(id: EntityId, tile: TileIndex): boolean }>('14');
      if (carryIn.doors.some((door) => buildings.withinDoor(door, this.workerTile(workerId)) && !buildings.withinDoor(door, this.workerTile(job.target.ref)))) return true;
    }
    return false;
  }

  /** `16` § Squads, brought in: whether the worker is named to carry somebody in, and the job is another: he was let off duty for that alone. */
  private bearsInstead(job: Job, workerId: EntityId): boolean {
    const { entities } = this.world;
    if (entities.get(workerId, C.Soldier) === undefined || job.data['assignedWorker'] === workerId) return false;
    return entities.with(C.Squad).some((squadId) => {
      const carryIn = entities.get(squadId, C.Squad)?.carryIn;
      return carryIn?.bearerId === workerId && carryIn.over !== true;
    });
  }

  private partyMemo = { tick: -1, moves: -1, byTile: new Map<TileIndex, number>() };

  /** {@link countPartyFoes}, kept for the tick while nothing moves. Derived; not saved. */
  private partyFoesBy(tile: TileIndex): number {
    const memo = this.partyMemo;
    const moves = this.world.entities.revision(C.Position);
    if (memo.tick !== this.now || memo.moves !== moves) {
      memo.tick = this.now;
      memo.moves = moves;
      memo.byTile.clear();
    }
    let n = memo.byTile.get(tile);
    if (n === undefined) {
      n = this.countPartyFoes(tile);
      memo.byTile.set(tile, n);
    }
    return n;
  }

  /** How many hostiles of parties, not hidden, caged or senseless, stand within `THREAT_RADIUS` of a tile on its level and can walk to it (the foe's ground of 10 § Eating and drinking). */
  countPartyFoes(tile: TileIndex): number {
    const { entities, map } = this.world;
    if (!map.validIndex(tile)) return 0;
    let n = 0;
    for (const id of entities.with(C.Hostile)) {
      const h = entities.get(id, C.Hostile);
      const p = entities.get(id, C.Position);
      if (h === undefined || h.partyId === 0 || h.stealthed || h.quiet === true || p === undefined || (entities.get(id, C.Creature)?.cagedIn ?? 0) !== 0 || isSenseless(entities, id)) continue;
      const at = map.index(p.x, p.y, p.z);
      if (this.nearTile(at, tile) && walksTo(this.readers, entities, id, at, tile)) n += 1;
    }
    return n;
  }

  /** `jobs.partyByPatient`: the foes by a patient, when they are enough to keep everyone from it ({@link heldByParty}), or 0. Read between ticks too, so it touches no memo. */
  partyByPatient(patientId: EntityId): number {
    if (!this.world.entities.has(patientId, C.Patient)) return 0;
    const n = this.countPartyFoes(this.workerTile(patientId));
    return n >= CARE_PARTY_MIN ? n : 0;
  }

  /** A dwarf that fled a fire lately is offered no job whose tile lies within `FIRE_AVOID_RADIUS` of a burning tile (10 § Behavior selection, step 1). */
  private nearFire(job: Job, workerId: EntityId): boolean {
    return this.avoidsFire(workerId) && burnsNear(this.world.map, this.anchorTile(job));
  }

  /** 10's `avoidsFire` for a worker: he fled a fire lately. */
  private avoidsFire(workerId: EntityId): boolean {
    return this.readers.has('10') && this.readers.of<{ avoidsFire?(id: EntityId): boolean }>('10').avoidsFire?.(workerId) === true;
  }

  /** 10's `avoidedThreatTile` for a worker, or -1 (the jobs reader's `keptByThreat`). */
  avoidedThreatTileOf(workerId: EntityId): TileIndex {
    return this.avoidedThreatTile(workerId);
  }

  /** 10's `avoidedThreat` for a worker: the hostile it keeps clear of, or 0. */
  avoidedThreat(workerId: EntityId): EntityId {
    return this.readers.has('10') ? this.readers.of<{ avoidedThreat?(id: EntityId): EntityId }>('10').avoidedThreat?.(workerId) ?? 0 : 0;
  }

  /** 10's `fledFrom` for a worker: the hostile that drove it off lately, wherever that is now, or 0. */
  private fledFrom(workerId: EntityId): EntityId {
    return this.readers.has('10') ? this.readers.of<{ fledFrom?(id: EntityId): EntityId }>('10').fledFrom?.(workerId) ?? 0 : 0;
  }

  private avoidedThreatTile(workerId: EntityId): TileIndex {
    return this.readers.has('10') ? this.readers.of<{ avoidedThreatTile?(id: EntityId): TileIndex }>('10').avoidedThreatTile?.(workerId) ?? -1 : -1;
  }

  private freeToolCache = { tick: -1, sunk: '', found: new Map<string, boolean>(), byRegion: new Map<string, boolean>() };

  /**
   * `no_tool` is "no free pick, axe or ranged weapon" (11 § Blocking and retry): while no free tool
   * of the kind is within the worker's reach and some other worker with the labor carries one, a
   * worker without it leaves the job to them rather than blocking it (D-076).
   */
  private toolHeldElsewhere(job: Job, workerId: EntityId, labor: number, cached = true): boolean {
    const tool = job.tool;
    if (tool === null || this.holdsJobTool(workerId, job)) return false;
    const holders = this.workers().some((o) => o !== workerId && this.laborEnabled(o, labor) && this.holdsJobTool(o, job));
    if (!holders) return false;
    const material = jobToolMaterial(job);
    if (!cached) {
      const from = this.workerTile(workerId);
      return !(from >= 0 && this.items.findTool(tool, from, material) !== 0);
    }
    const cache = this.freeToolCache;
    if (cache.tick !== this.now) {
      cache.tick = this.now;
      cache.found.clear();
      cache.byRegion.clear();
      cache.sunk = this.items.sunkTools?.() ?? '';
    }
    const key = `${workerId}:${String(tool)}:${material ?? ''}`;
    let free = cache.found.get(key);
    if (free === undefined) {
      const from = this.workerTile(workerId);
      if (from < 0) free = false;
      else {
        // T-1433: whether a free one is found depends on where the search starts only through its connectivity label
        // (it takes the first it accepts, and accepts by the label): while no item changes, the workers of one region
        // that ask in a tick search once. T-1434: an item moves only by 13's placements (`placeNotices`), so a
        // creature's step, which writes a `Position`, no longer sends every worker after it to search again; the
        // buildings stand in for the passability of the items' tiles, as 13's own kept reach has them.
        const e = this.world.entities;
        const pathing = this.readers.pathing;
        const moved = this.items.placeNotices === undefined ? `p${e.revision(C.Position)}` : `n${this.items.placeNotices()}|${e.revision(C.Building)}`;
        const region = `${cache.sunk}|${e.revision(C.Item)}|${e.revision(C.Container)}|${moved}|${pathing.connectivityRevision()}|${pathing.labelOf(from, 'walker')}:${String(tool)}:${material ?? ''}`;
        free = cache.byRegion.get(region);
        if (free === undefined) {
          free = this.items.findTool(tool, from, material) !== 0;
          cache.byRegion.set(region, free);
        }
      }
      cache.found.set(key, free);
    }
    return !free;
  }

  /**
   * `jobs.leavesForTool`: the worker, without the job's tool, leaves the job to another worker with
   * its labor who carries one, as no free one is within its reach (11 § Assignment). Read between
   * ticks by the Jobs panel, so it does not touch the per-tick cache.
   */
  leavesForTool(job: Job, workerId: EntityId): boolean {
    return this.toolHeldElsewhere(job, workerId, this.jobLabor(job), false);
  }

  /** Whether a job's wait counts at all: a haul, no more urgent than hauls are by themselves. */
  haulAges(job: Job): boolean {
    return job.priority >= HAUL_PRIORITY && this.jobLabor(job) === this.laborOf('hauling');
  }

  /**
   * § Assignment, *A haul that has waited*: how many times `HAUL_WAIT_DAYS` a haul at `HAUL_PRIORITY` or less urgent has
   * waited since it was made.
   */
  haulWaited(job: Job): number {
    return job.priority < HAUL_PRIORITY ? 0 : Math.floor((this.now - job.createdTick) / (HAUL_WAIT_DAYS * TICKS_PER_DAY));
  }

  /**
   * `assign(w)` of the algorithm: candidates, score, claim. When a claim fails, falls through to the
   * next candidate (Decision F-01b, D-153). Returns the claimed job id or 0.
   */
  assignOne(workerId: EntityId): number {
    if (!this.world.entities.alive(workerId)) return 0;
    if (this.workerOf(workerId).jobId !== 0) return 0;
    if (this.isDown(workerId)) return 0;
    const from = this.workerTile(workerId);
    const map = this.world.map;
    const at = map.unpack(from);
    const hauling = this.laborOf('hauling');
    const candidates: Candidate[] = [];
    for (const id of this.ids) {
      const job = this.jobs.get(id) as Job;
      if (job.state !== 'open') continue;
      if (!this.eligible(job, workerId)) continue;
      const labor = this.jobLabor(job);
      candidates.push({
        jobId: job.id,
        eff: effectivePriority(job.priority, this.laborPriorities[labor] ?? PRIORITY_DEFAULT),
        distance: estDistance(at, map.unpack(this.anchorTile(job))),
        skill: this.skillFor(workerId, job),
        workshopWorker: job.data['workshopWorker'] === workerId || job.data['hand'] === workerId,
        waited: labor === hauling ? this.haulWaited(job) : 0,
      });
    }
    const pool = candidates;
    while (pool.length > 0) {
      const chosen = choose(pool);
      if (chosen === 0) return 0;
      const job = this.jobs.get(chosen);
      if (!job) {
        const idx = pool.findIndex((c) => c.jobId === chosen);
        if (idx >= 0) pool.splice(idx, 1);
        continue;
      }
      if (!this.leftToWhoFetches(job, workerId) && this.claim(workerId, job)) return job.id;
      const idx = pool.findIndex((c) => c.jobId === chosen);
      if (idx >= 0) pool.splice(idx, 1);
    }
    return 0;
  }

  /** `claim(w, job)`: reserve inputs and the tool; `missing_input` / `no_tool` block the job. */
  claim(workerId: EntityId, job: Job): boolean {
    this.invalidateWorkAvailability();
    if (this.threatHolds(job) || this.knownThreat(job)) {
      this.holdThreatened(job);
      return false;
    }
    job.state = 'claimed';
    job.workerId = workerId;
    job.claimedTick = this.now;
    delete job.data['reserveUntil'];
    this.setWorker(workerId, { jobId: job.id, phase: 0 });
    const from = this.workerTile(workerId);
    this.revalidateDelivered(job);
    this.releaseSunk(job);
    this.releaseKept(job);
    const sheltered = this.sheltersWork(workerId, job);
    const origin = sheltered ? from : this.inputOrigin(job, workerId);
    const inside = sheltered ? this.shelterInside(workerId) : null;
    const threatened = this.threatenedInputs(job, workerId);
    delete job.data['clearFor'];
    delete job.data['apart'];
    if (!this.reserveInputs(job, origin, inside, threatened, this.supplyPlacesOf(job, workerId))) {
      const held = threatened !== null && this.onlyByThreat(job, workerId, origin, inside);
      this.unclaim(job, !held ? 'missing_input' : job.data['keptInput'] === true ? this.keptReason(job) : 'threatened');
      return false;
    }
    if (job.tool === 'ranged' && this.items.findRangedKit !== undefined) {
      // A launcher and its own ammunition together, or the job is not taken (11 § Assignment).
      if (!this.items.hasTool(workerId, 'ranged') && job.data['toolToFetch'] === undefined && job.data['ammoToFetch'] === undefined) {
        const kit = this.items.findRangedKit(workerId, from);
        if (kit === null) {
          this.unclaimNoTool(job, workerId, from);
          return false;
        }
        if (kit.launcher !== 0) {
          this.items.reserve(kit.launcher, job.id);
          job.data['toolToFetch'] = kit.launcher;
        }
        if (kit.ammo !== 0) {
          const ammo = this.items.limitStack?.(kit.ammo, AMMO_FETCH) ?? kit.ammo;
          this.items.reserve(ammo, job.id);
          job.data['ammoToFetch'] = ammo;
        }
      }
    } else if (job.tool !== null && !this.holdsJobTool(workerId, job) && job.data['toolToFetch'] === undefined) {
      const tool = this.items.findTool(job.tool, from, jobToolMaterial(job));
      if (tool === 0) {
        this.unclaimNoTool(job, workerId, from);
        return false;
      }
      this.items.reserve(tool, job.id);
      job.data['toolToFetch'] = tool;
    }
    forgetHand(job);
    this.notify(job, { type: 'JobClaimed', jobId: job.id, jobType: this.typeId(job), workerId, target: job.target.ref });
    return true;
  }

  /** A claim that found no tool gives the job back: there is none, or only one in a cavern that nobody goes to now (18). */
  private unclaimNoTool(job: Job, workerId: EntityId, from: TileIndex): void {
    const kept = this.toolKept(job, from, workerId);
    if (kept) job.data['keptInput'] = true;
    this.unclaim(job, kept ? this.keptReason(job) : 'no_tool');
  }

  /**
   * T-1504: an input the job names lies beside a hostile that holds another job blocked `threatened` (a dead
   * dwarf's gear is a haul for each piece): one flight from it is enough for them all. The job then remembers it.
   */
  private knownThreat(job: Job): boolean {
    const others = this.blockedBy.get('threatened');
    if (others === undefined || others.size === 0 || !job.inputs.some((i) => i.filter.itemId !== undefined)) return false;
    const known = new Set<EntityId>();
    for (const id of others) {
      const other = this.jobs.get(id);
      if (other?.state === 'blocked' && other.blockedReason === 'threatened') known.add(Number(other.data['threatHostile'] ?? 0));
    }
    for (const hostile of [...known].sort((a, b) => a - b)) {
      const under = this.threatOf(hostile);
      if (under === null || !this.namedInputTiles(job, hostile).some(under)) continue;
      const pos = this.world.entities.get(hostile, C.Position);
      job.data['threatHostile'] = hostile;
      if (pos !== undefined) job.data['threatTile'] = this.world.map.index(pos.x, pos.y, pos.z);
      return true;
    }
    return false;
  }

  /**
   * A claim found no input clear of a hostile: whether there is one beside it, so that the job waits for the
   * hostile to go (`threatened`) and not for goods. The job then remembers the worker's, if it had none.
   */
  private onlyByThreat(job: Job, workerId: EntityId, from: TileIndex, inside: ((tile: TileIndex) => boolean) | null): boolean {
    if (!job.inputs.every((input) => this.inputFound(job, input, from, inside))) return false;
    job.data['threatInput'] = true;
    if (!this.threatHolds(job)) {
      const foe = this.avoidedThreat(workerId) || this.fledFrom(workerId);
      // 18 § Cavern monsters, Keep out: what it needs lies in the cavern.
      if (foe === 0 && this.jobThreat(job) === null) {
        delete job.data['threatInput'];
        job.data['keptInput'] = true;
        return true;
      }
      // T-1556: what it needs lies past the hostile it remembers already, not beside it.
      if (foe === 0 && this.jobThreat(job) !== null) return true;
      const pos = this.world.entities.get(foe, C.Position);
      const seen = this.avoidedThreatTile(workerId);
      job.data['threatHostile'] = foe;
      job.data['threatTile'] = seen >= 0 || pos === undefined ? seen : this.world.map.index(pos.x, pos.y, pos.z);
    }
    return true;
  }

  /**
   * `jobs.itemTaken(itemId)` (§ Job steps): a creature not of the fortress carried the item off (18's
   * thief or raider took it as loot). A job that lists it as an input lets it go at once, as on
   * `ItemDestroyed`, and its reservation is released: the job fetches another and never works an
   * input in a thief's hands, nor holds the id until the thief leaves the map with it.
   */
  itemTaken(itemId: EntityId): void {
    let held = false;
    for (const id of this.ids) {
      const job = this.jobs.get(id);
      if (job === undefined) continue;
      for (const input of job.inputs) {
        if (!input.reserved.includes(itemId) && !input.delivered.includes(itemId)) continue;
        input.reserved = input.reserved.filter((it) => it !== itemId);
        input.delivered = input.delivered.filter((it) => it !== itemId);
        job.data['inputsInvalidated'] = true;
        held = true;
        if (this.items.reservedFor?.(itemId) === job.id) this.releaseItem(itemId, job.id);
      }
    }
    if (held) this.trigger('missing_input');
  }

  /** § Job steps: an item brought to a bench has rotted there (13). The work lets it go, and asks for a good one. */
  itemRotted(itemId: EntityId): void {
    const job = this.jobs.get(this.items.reservedFor?.(itemId) ?? 0);
    if (job?.producer === 'workshops' && job.state !== 'completing' && job.inputs.some((input) => input.delivered.includes(itemId))) this.itemTaken(itemId);
  }

  /**
   * `jobs.itemDestroyed(itemId)` (§ Job steps): 13 destroyed the item. Every job that lists it lets it go
   * in this call, as `ItemDestroyed` does at its dispatch, so an item destroyed while a system handles an
   * event (13 melts an item, or destroys escaped loot) is in no job's lists at the end of the tick, though
   * its `ItemDestroyed` waits for the next dispatch. A job whose own completion consumes the item keeps
   * its lists until it is finished: its producer may read them after consuming.
   */
  itemDestroyed(itemId: EntityId): void {
    const { together } = this.world.entities;
    if (together !== 0 && this.listedBy.together !== together) this.listedBy = { together, items: this.listedItems() };
    if (together === 0 || this.listedBy.items.has(itemId)) this.letGo(itemId, false);
  }

  /** What the jobs listed at the first item destroyed in a `destroyTogether` (its number). Not saved. */
  private listedBy: { readonly together: number; readonly items: ReadonlySet<EntityId> } = { together: 0, items: new Set() };

  /** Every item that some job lists. */
  listedItems(): ReadonlySet<EntityId> {
    const listed = new Set<EntityId>();
    for (const id of this.ids) for (const input of this.jobs.get(id)?.inputs ?? []) {
      for (const itemId of input.reserved) listed.add(itemId);
      for (const itemId of input.delivered) listed.add(itemId);
    }
    return listed;
  }

  /** Every job lets go of an item that is gone; one that is `completing` too, when asked. */
  letGo(itemId: EntityId, completing: boolean): void {
    for (let i = 0; i < this.ids.length; i += 1) {
      const job = this.jobs.get(this.ids[i] as number);
      if (job === undefined || (!completing && job.state === 'completing')) continue;
      for (let k = 0; k < job.inputs.length; k += 1) {
        const input = job.inputs[k] as (typeof job.inputs)[number];
        if (!input.reserved.includes(itemId) && !input.delivered.includes(itemId)) continue;
        input.reserved = input.reserved.filter((it) => it !== itemId);
        input.delivered = input.delivered.filter((it) => it !== itemId);
        job.data['inputsInvalidated'] = true;
      }
    }
  }

  /** Called before worker removal; the later death event repeats this idempotently. */
  workerDied(workerId: EntityId, deathTile = this.workerTile(workerId)): void {
    const taken = takeUpTrades(this, workerId, (id) => wasKilled(this.world.entities, id));
    if (taken !== null) this.emit({ type: 'TradesTakenUp', id: workerId, name: this.world.entities.get(workerId, C.Creature)?.name ?? '', labors: taken.labors, ids: taken.ids });
    const worker = this.world.entities.get(workerId, C.Worker);
    const equipment = this.world.entities.get(workerId, C.Equipment);
    const worn = new Set(equipment === undefined ? [] : [equipment.weapon, equipment.shield,
      ...Object.values(equipment.armor), ...Object.values(equipment.clothing), equipment.quiver]);
    const api = this.world.services.items;
    const dropped = new Set<EntityId>();
    if (worker !== undefined && api !== null && this.world.map.validIndex(deathTile)) {
      for (const itemId of [worker.toolId, worker.carrying]) {
        if (itemId !== 0 && !worn.has(itemId) && this.world.entities.get(itemId, C.Item)?.carriedBy === workerId) {
          dropped.add(itemId);
        }
      }
      for (const id of this.ids) {
        const along = this.jobs.get(id) as Job;
        if (along.workerId === workerId && this.takenAlong(along) && this.world.entities.get(along.target.ref, C.Item)?.carriedBy === workerId) dropped.add(along.target.ref);
      }
    }
    for (const id of this.ids) {
      const job = this.jobs.get(id) as Job;
      if (job.workerId !== workerId) continue;
      for (const input of job.inputs) {
        input.reserved = input.reserved.filter((itemId) => !dropped.has(itemId));
        input.delivered = input.delivered.filter((itemId) => !dropped.has(itemId));
      }
      if (dropped.has(job.data['toolToFetch'] as EntityId)) delete job.data['toolToFetch'];
      if (dropped.has(job.data['ammoToFetch'] as EntityId)) delete job.data['ammoToFetch'];
      job.workerId = 0;
      job.state = 'open';
      this.invalidateWorkAvailability();
      // A patient in its arms lies where the carrier's last step brought it.
      delete job.data['lifted'];
      delete job.data['along'];
      delete job.data['armful'];
      delete job.data['awaySince'];
      delete job.data['awayBack'];
      delete job.data['interruptOnDelivery'];
      delete job.data['standTile'];
      // What it was still to fetch is kept as after any interruption, and no longer: nobody else may ever take the job up.
      job.data['reserveUntil'] = this.now + RESERVE_KEEP_TICKS;
      if (job.data['releaseOnInterrupt'] === true) this.releaseReservations(job, true);
    }
    const at = this.assignQueue.indexOf(workerId);
    if (at >= 0) this.assignQueue.splice(at, 1);
    if (worker === undefined) return;
    if (api !== null && this.world.map.validIndex(deathTile)) {
      for (const itemId of dropped) {
        const item = this.world.entities.get(itemId, C.Item);
        if (item?.carriedBy !== workerId) continue;
        if (item.reservedBy !== 0 || (item.flags & ItemFlag.Reserved) !== 0) {
          api.release(itemId);
          this.emit({ type: 'ItemReleased', itemId, jobId: item.reservedBy });
        }
        api.setOwner(itemId, 0);
        api.setFlag(itemId, ItemFlag.Forbidden, false);
        api.dropAt(itemId, deathTile);
        if (itemId === worker.toolId) this.emit({ type: 'ToolDropped', itemId });
      }
    }
    this.setWorker(workerId, { jobId: 0, phase: 0, toolId: 0, carrying: 0 });
  }

  // ---------- the tick ----------

  /**
   * `11` § Job steps, interruptions: a worker that the brain has moved aside (flight, shelter, a
   * patient's bed, a need) while it holds a job (in practice one that is not interruptible) keeps the job,
   * and the job resumes; once the absence has lasted `JOB_HOLD_TICKS` the job goes back to the board as an
   * interrupted job does. The absence starts at the first tick it is seen (`data.awaySince`) and ends when
   * the worker has been back at work for `JOB_HOLD_BACK_TICKS` (`data.awayBack` is the tick it came back):
   * a worker bouncing in and out for a think at a time does not restart the count.
   */
  private releaseAbsentHolders(): void {
    for (const id of this.ids) {
      const job = this.jobs.get(id) as Job;
      if (job.workerId === 0) continue;
      // A worker that went down by a path that told 11 nothing (an older save, a cage) gives the job back now.
      if (this.workerOf(job.workerId).jobId === job.id && this.releaseDown(job.workerId)) continue;
      // T-1547: a party has come to the patient while its carer was on the way: the carer turns back.
      if (this.workerOf(job.workerId).jobId === job.id && this.heldByParty(job, job.workerId)) {
        delete job.data['awaySince'];
        delete job.data['awayBack'];
        this.interrupt(job.workerId, true);
        continue;
      }
      // 18 § Great beasts, The ground a beast keeps: a beast has come where the work is, and the worker leaves it for now.
      if (this.workerOf(job.workerId).jobId === job.id && this.onBeastGround(job)) {
        this.interrupt(job.workerId, true);
        continue;
      }
      const behavior = this.world.entities.get(job.workerId, C.Brain)?.behavior;
      // A civilian that a shelter takes in under the `hearth` alert (one appeared after it was found to have none)
      // gives back an interruptible job outside the shelter at once, as the alert's start does.
      if (behavior === 'retreat' && this.workerOf(job.workerId).jobId === job.id && this.typeRow(job).interruptible && this.shelteredFrom(job, job.workerId)) {
        delete job.data['awaySince'];
        delete job.data['awayBack'];
        this.interrupt(job.workerId, true);
        continue;
      }
      if (behavior === undefined || behavior === 'work') {
        if (job.data['awaySince'] === undefined) continue;
        const back = job.data['awayBack'];
        // T-1531: a worker back from its bed looks again before it sets out: the hostile that drove it off may stand there.
        if (typeof back !== 'number' && this.workerOf(job.workerId).jobId === job.id && this.threatHolds(job)) {
          delete job.data['awaySince'];
          this.interrupt(job.workerId, true);
          if (job.state === 'open') this.holdThreatened(job);
          continue;
        }
        if (typeof back !== 'number') job.data['awayBack'] = this.now;
        else if (this.now - back >= JOB_HOLD_BACK_TICKS) {
          delete job.data['awaySince'];
          delete job.data['awayBack'];
        }
        continue;
      }
      delete job.data['awayBack'];
      const since = job.data['awaySince'];
      // T-576: a patient's priority-1 job (its bandage, its carry) is not held for an absent worker:
      // it goes back to the board on the first think it is seen away, for another medic to take.
      const lifeline = this.isLifeline(job);
      if (typeof since !== 'number' && !lifeline) {
        job.data['awaySince'] = this.now;
        continue;
      }
      if (!lifeline && this.now - (since as number) < JOB_HOLD_TICKS) continue;
      delete job.data['awaySince'];
      delete job.data['awayBack'];
      if (this.workerOf(job.workerId).jobId === job.id) this.interrupt(job.workerId, true);
    }
  }

  /**
   * `tick(ctx)` of the algorithm: producers, `retryBlocked`, then up to `ASSIGN_WORKERS_PER_TICK`
   * queued workers in id order.
   */
  tick(ctx: TickContext): void {
    this.withContext(
      (e) => ctx.emit(e),
      () => {
        // § Cancellation: a loaded job whose target is gone goes before anything is produced or assigned.
        if (this.goneOnLoad.length > 0) {
          for (const id of this.goneOnLoad.splice(0).sort((a, b) => a - b)) this.cancel(id, 'target_gone');
        }
        for (const producer of this.producers) producer.produce(ctx, this);
        this.lapseReservations();
        if (ctx.tick % TICKS_PER_DAY === 0) this.freeKeptGoods();
        this.releaseAbsentHolders();
        this.stepFaces();
        if (ctx.tick % TICKS_PER_HOUR === 0) {
          this.setHuntsAside();
          for (const p of this.deaths.look()) ctx.emit({ type: 'DeadAwaited', id: p.id, name: p.name, tile: p.tile, beast: p.beast, how: 'over' });
          if (this.deaths.shut() !== null) this.setAsideKeptOut();
          else this.setDownBelow();
        }
        this.setCutOffAside();
        this.retryBlocked();
        this.keepForHands();
        this.summonForPatients();
        this.assignQueue.sort((a, b) => a - b);
        let served = 0;
        const waiting: EntityId[] = [];
        while (this.assignQueue.length > 0 && served < ASSIGN_WORKERS_PER_TICK) {
          const w = this.assignQueue.shift() as EntityId;
          if (this.waitsToDig(w)) {
            waiting.push(w);
            continue;
          }
          this.assignOne(w);
          if (this.faces.delete(w)) this.invalidateWorkAvailability();
          served += 1;
        }
        this.assignQueue.push(...waiting);
      },
    );
  }

  // ---------- persistence ----------

  serialize(): JobsStateV1 {
    return {
      stateVersion: 1,
      jobs: this.ids.map((id) => structuredCopy(this.jobs.get(id) as Job)),
      nextJobId: this.nextJobId,
      laborPriorities: this.laborPriorities.slice(),
      standingOrders: { ...this.standingOrders },
      assignQueue: this.assignQueue.slice(),
      blockedRetryCursor: this.blockedRetryCursor,
      ...(this.faces.size > 0 ? { faces: Array.from(this.faces.entries()).sort((a, b) => a[0] - b[0]).map(([id, f]) => [id, f.tile, f.until, f.next.slice(), f.far] as [EntityId, TileIndex, number, number[], boolean]) } : {}),
      ...(this.turnsTold.size > 0 ? { turnsTold: Array.from(this.turnsTold.entries()).sort((a, b) => (a[0] < b[0] ? -1 : 1)) } : {}),
      ...(this.deaths.list.length > 0 ? { deaths: this.deaths.list.map((p) => ({ ...p })) } : {}),
      ...(this.toolAway.size > 0 ? { toolAway: Array.from(this.toolAway.entries()).sort((a, b) => a[0] - b[0]) } : {}),
    };
  }

  deserialize(state: JobsStateV1): void {
    this.deaths.load(state.deaths ?? []);
    this.invalidateWorkAvailability();
    this.workAvailability.clear();
    this.jobs.clear();
    this.byKeyMap.clear();
    this.keysByHead.clear();
    this.byEntityTarget.clear();
    this.blockedBy.clear();
    this.triggered.clear();
    this.ids.length = 0;
    this.mayCall.length = 0;
    this.bench.length = 0;
    this.goneOnLoad.length = 0;
    for (const j of state.jobs) {
      const job = structuredCopy(j);
      this.jobs.set(job.id, job);
      if (job.state === 'blocked' && job.blockedReason !== null) this.noteBlocked(job.id, job.blockedReason);
      this.indexTarget(job);
      this.ids.push(job.id);
      if (this.mayCallOf(job)) this.mayCall.push(job.id);
      if (this.typeId(job) === BENCH_WORK) this.bench.push(job.id);
      if ((job.target.kind === 'entity' || job.target.kind === 'building' || job.target.kind === 'zone') &&
        !this.world.entities.alive(job.target.ref)) this.goneOnLoad.push(job.id);
      this.setKey(job.key, job.id);
    }
    this.ids.sort((a, b) => a - b);
    this.mayCall.sort((a, b) => a - b);
    this.bench.sort((a, b) => a - b);
    this.anchorWrites += 1;
    this.shelterCandidates.clear();
    this.nextJobId = state.nextJobId;
    for (let k = 0; k < state.laborPriorities.length; k += 1) this.laborPriorities[k] = state.laborPriorities[k] as number;
    Object.assign(this.standingOrders, state.standingOrders);
    this.assignQueue.length = 0;
    this.assignQueue.push(...state.assignQueue);
    this.blockedRetryCursor = state.blockedRetryCursor;
    this.turnsTold.clear();
    for (const [danger, at] of state.turnsTold ?? []) this.turnsTold.set(danger, at);
    this.faces.clear();
    for (const [id, tile, until, next, far] of state.faces ?? []) this.faces.set(id, { tile, until, next: next.slice(), far });
    this.toolAway.clear();
    for (const [id, since] of state.toolAway ?? []) this.toolAway.set(id, since);
  }
}

/** What drives workers off a job (`11` § Job steps, *Turned back*). */
export type TurnDanger = 'water' | 'fire' | 'foe';

/** What (10's behaviors) a worker is at who may come to a bench when he is done. */
const HAND_COMES: readonly string[] = ['work', 'idle', 'social', 'need'];

/** A bench job that is taken or blocked is asked for anew when it opens again. */
function forgetHand(job: Job): void {
  delete job.data['hand'];
  delete job.data['handUntil'];
  delete job.data['handSecond'];
}

/** The errands (10's activities) a far digger comes back to his face from. */
const STAY_NEEDS: readonly string[] = ['sleep', 'thirst', 'hunger'];

/** The job type of 17's carry of a fallen dwarf to its bed. */
export const CARRY_PATIENT = 'carry_patient';

/** Whether a job's worker has its target in its arms (`data.lifted`: a `carry_patient` job from the lift to the bed). */
export function isLifted(job: Readonly<Job>): boolean {
  return job.data['lifted'] === true && job.workerId !== 0;
}

function structuredCopy(job: Job): Job {
  return {
    ...job,
    target: { ...job.target },
    inputs: job.inputs.map((i) => ({ filter: { ...i.filter }, count: i.count, ...(i.wholeItem === true ? { wholeItem: true as const } : {}), reserved: i.reserved.slice(), delivered: i.delivered.slice() })),
    data: { ...job.data },
  };
}

/** The material a job's tool must be of (`job.data.toolMaterial`, 03's wardstone: a deepsilver pick), or undefined for any. */
export function jobToolMaterial(job: Job): number | undefined {
  const m = job.data['toolMaterial'];
  return typeof m === 'number' && m > 0 ? m : undefined;
}
