/**
 * The dwarf brain: `algorithms/creature-brains.md` Â§ Dwarf brain and `10-dwarves.md` Â§ Behavior
 * selection and civilian activities (T-M4-06). Combat and patient controllers arrive in M6.
 *
 * ```
 * work:  jobs.stepWorker(id); when the worker is free again â†’ select
 *        (a worker still in 11's assignment queue waits; one 11 answered with nothing goes idle)
 * idle:  walk to the hearth hall, or the wagon tile, and wait IDLE_TICKS â†’ select
 * select: jobs.assign(id) â†’ work (answered by 11 later this tick), else idle
 * ```
 */

import { C, type Brain, type Needs } from '@core/components';
import { shelterArea, type ShelterArea } from './shelter';
import { moverOf, shutAway } from './shut-away';
import { TileFlag } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { hourOf } from '@core/calendar';
import { ADULT_AGE_YEARS, CIVILIAN_COMBAT_TIMEOUT_TICKS, CIVILIAN_FLEE_NODE_LIMIT, COLD_WORK_HOURS, HIDE_LOOK_TICKS, IDLE_TICKS, NEED_DEFER_PRIORITY, SLEEP_NEED_MIN, STATION_SHARE, THREAT_RADIUS, WATCH_FOE_TILES, WATCH_HOURS, WAY_UP_LOOK_TICKS, WOUND_LOOK_TICKS } from './constants';
import { CRITICAL, NEED_NAMES, pastHoldMark, WANT, type NeedName } from './needs';
import { Activities, isMiserable, leisureMark } from './activities';
import { avoidsFire, BLAST_FLEE_ACTIVITY, burnsNear, DREAD_FLEE_ACTIVITY, FIRE_FLEE_ACTIVITY, findFireRefuge, findWaterRefuge, fireDanger, WATER_FLEE_ACTIVITY, waterDanger } from './fire';
import { PRIORITY_MAX, TICKS_PER_DAY, TICKS_PER_HOUR, TICKS_PER_YEAR } from '@core/constants';
import { liesAsleep } from '@core/movement';
import { atArmsLength } from '@core/pathfinding';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { HealthReader } from '@systems/health/reader';
import { WayRoundFoe } from './foe-ground';
import { awaitsBandage, bedridden, bleedsOn, foeClose, roofTile } from '@systems/health/wounds';
import type { JobsReader } from '@systems/jobs';
import { PATIENT_SUMMON_PRIORITY } from '@systems/jobs/constants';
import type { CombatReader } from '@systems/combat/reader';
import type { ThreatsReader } from '@systems/threats/reader';
import type { InsideCall } from '@systems/combat/foe-inside';
import type { RaidCall } from '@systems/combat/raid-watch';
import { cavernOver } from '@systems/terrain/api';
import { HARMLESS_FIGHT_TICKS, PERCEPTION_RADIUS } from '@systems/combat/constants';
import { foeAtBay } from '@systems/combat/at-bay';
import { fleeSource, stepFled } from '@systems/combat/fled';
import { leftFight, wayBack } from '@systems/combat/called-back';
import { standsBy } from '@systems/combat/stand-by';
import { hasShotToHand, hostileReaches, soldierReaches, walksTo } from '@systems/combat/threats';

/** "Idle dwarves are shown as 'No job' in the units panel." */
export const NO_JOB = 'No job';
/** 10 § Player-facing behavior: the activity text of a dwarf 17 holds unconscious, whatever its brain last said. */
export const UNCONSCIOUS_ACTIVITY = 'Unconscious';
/** The activity text of an unconscious dwarf in the arms of its `carry_patient` job's worker. */
export const CARRIED_ACTIVITY = 'Carried to the hospital';
/** The activity text of a civilian fighting a threat (10 § Behavior selection), which Look names the foe of. */
export const FIGHTING_ACTIVITY = 'Fighting';
/** The activity text of a civilian running from a threat (10 § Behavior selection), which Look names the threat of. */
export const FLEEING_ACTIVITY = 'Fleeing';
/** The activity text of a civilian waiting where a threat cannot come at it (10 § Behavior selection), which Look names the threat of. */
export const HIDING_ACTIVITY = 'Hiding';
/** A civilian's activity under the hearth alert, on the way to its shelter and in it; the panels tell the two apart. */
export const RETREAT_ACTIVITY = 'Retreating';
/** Called by 27: to the muster, to the map's edge, or home from it. */
export const MARCHING_ACTIVITY = 'Marching';
/** § Behavior selection step 6: on the way up out of a cavern that is kept out of, and waiting below while a beast stands on every way. */
export const COMING_UP_ACTIVITY = 'Coming up';
export const WAITING_BELOW_ACTIVITY = 'Waiting below';
/** The same, for whoever holds the wound of one who lies down there, or is on the way to it (`Brain.holds`). */
export const HOLDING_WOUND_ACTIVITY = 'Holding a wound';
/** The activity text of a civilian gone under a roof from the cold (10 § Behavior selection, step 7). */
export const WARMING_ACTIVITY = 'Warming up';
/**
 * 10 § Player-facing behavior: where a conscious patient rests (step 3). "Resting in hospital" only on
 * its bed in a hospital zone, "Resting in bed" on another bed, "Going to …" on the walk to either, and
 * "Resting where it lies" with no bed or while 17 bandages it where it lies.
 */
export const PATIENT_ACTIVITY = Object.freeze({
  hospital: 'Resting in hospital',
  bed: 'Resting in bed',
  toHospital: 'Going to the hospital',
  toBed: 'Going to a bed',
  toHall: 'Going to the hearth hall',
  lies: 'Resting where it lies',
});

export interface BrainHost {
  /** True when 11 is present to ask for work. */
  readonly hasJobs: boolean;
  /** `hearthHallTile(id) or wagonTile`; -1 to idle in place. */
  idleGoal(id: EntityId): TileIndex;
  /** Step 9's stand tile: a hall tile of the dwarf's own, off the doors (10 § Behavior selection); -1 for `idleGoal`. */
  idleStand?(id: EntityId): TileIndex;
  /** The display name of the dwarf's current job, or ''. */
  jobName(id: EntityId): string;
  activities: Activities;
  /** Step 8: sets out to watch a pyre that burns (§ Social, comfort, joy, At the pyre); whether it did. */
  watchPyre?(ctx: TickContext, id: EntityId, b: Brain, safeTarget: ((tile: TileIndex) => boolean) | undefined): boolean;
  /** § Mourning: sets out to sit with a dead friend it has not sat with yet; whether it did. */
  visitGrave?(ctx: TickContext, id: EntityId, b: Brain, safeTarget: ((tile: TileIndex) => boolean) | undefined): boolean;
  /** § The lingering: sets out for the lingerer whose wish waits for this dwarf; whether it did. */
  sitWithLingerer?(ctx: TickContext, id: EntityId, b: Brain, safeTarget: ((tile: TileIndex) => boolean) | undefined): boolean;
  /** § The midwinter feast: sets out for the feast that is on, unless the dwarf has been there or is needed elsewhere; whether it did. */
  feast?(ctx: TickContext, id: EntityId, b: Brain): boolean;
  dayOff(id: EntityId): boolean;
  takeInterrupt(id: EntityId): boolean;
  dwarfIds(): EntityId[];
  idleAnnounced(id: EntityId): boolean;
  markIdle(id: EntityId): void;
  clearIdle(id: EntityId): void;
  threatOf(id: EntityId): EntityId;
  threatTile?(id: EntityId): TileIndex;
  clearThreat(id: EntityId): void;
  /** Whether the remembered threat caught the dwarf as it fled (`10` § Behavior selection). */
  caught?(id: EntityId): boolean;
  /** Forget that the dwarf was caught; the threat itself stays remembered. */
  release?(id: EntityId): void;
  /** § *Let it lie*: whether the dwarf, about to hide from what it remembers, has hidden long enough from a beast that sleeps, and goes about instead. */
  letLie?(ctx: TickContext, id: EntityId): boolean;
  /** The dwarf gives up a fight it cannot win: it ignores that hostile for `GIVE_UP_TICKS` (`10` § Behavior selection). */
  giveUp?(id: EntityId, hostileId: EntityId, tick: number): void;
  setCombatTarget(id: EntityId, targetId: EntityId): void;
  watchShelter?(id: EntityId, shutOut: boolean): void;
}

function write(ctx: TickContext, id: EntityId, brain: Brain): void {
  if (brain.behavior !== 'march') delete brain.holds;
  ctx.world.entities.add(id, C.Brain, brain);
}

function jobIdOf(ctx: TickContext, id: EntityId): number {
  return ctx.world.entities.get(id, C.Worker)?.jobId ?? 0;
}

/** Step 9: "go to the hearth hall and wait `IDLE_TICKS`, then re-evaluate"; `DwarfIdle` on entry. */
function startIdle(host: BrainHost, ctx: TickContext, id: EntityId, b: Brain): void {
  // Throttled: once per stretch without a job (asking 11 again keeps the activity text).
  const wasIdle = host.idleAnnounced(id);
  b.behavior = 'idle';
  b.behaviorUntil = ctx.tick + IDLE_TICKS;
  const stand = host.idleStand?.(id) ?? -1;
  b.targetTile = stand >= 0 ? stand : host.idleGoal(id);
  if (b.targetTile < 0) b.targetTile = ctx.world.services.movement?.tileOf(id) ?? -1;
  b.activity = NO_JOB;
  if (!wasIdle) { ctx.emit({ type: 'DwarfIdle', id }); host.markIdle(id); }
}

/** Whether the dwarf has been out in the cold long enough to break off and warm up (step 7), a soldier's duty aside. */
export function chilled(b: Brain): boolean {
  return (b.coldHours ?? 0) >= COLD_WORK_HOURS;
}

/**
 * Step 7, *Warming up*: a civilian that has been out in a biting cold for `COLD_WORK_HOURS` goes to its
 * idle place, when that is under a roof, before it takes or goes on with work; the first hour that finds
 * it under a roof ends that. It leaves only a job it is at work on: one it still walks or fetches for it
 * reaches first, so that far work is not turned back from for ever, and a job for a patient it keeps, or
 * takes when one calls. Returns whether it goes; with no such place it works on.
 */
function warmUp(host: BrainHost, ctx: TickContext, id: EntityId, b: Brain): boolean {
  if (!chilled(b)) return false;
  const jobs = host.hasJobs ? ctx.readers.of<JobsReader>('11') : null;
  const holds = jobIdOf(ctx, id) !== 0;
  if (jobs !== null && holds) {
    const job = jobs.forWorker(id);
    const type = job === undefined ? undefined : ctx.registry.table<{ id: string; interruptible: boolean }>('jobTypes').byIndex(job.type);
    if (job?.state !== 'working' || type?.interruptible !== true || jobs.holdsPatientCare(id)) return false;
  } else if (jobs?.hasUrgent(id, PATIENT_SUMMON_PRIORITY) === true) return false;
  const map = ctx.world.map;
  const here = ctx.world.services.movement?.tileOf(id) ?? -1;
  const warm = (tile: TileIndex): boolean => tile >= 0 && !map.hasFlag(tile, TileFlag.Outdoor) && ctx.readers.pathing.reachable(here, tile, 'walker');
  const stand = host.idleStand?.(id) ?? -1;
  const goal = warm(stand) ? stand : host.idleGoal(id);
  if (!warm(goal)) return false;
  if (holds) ctx.jobs.interrupt(id, true);
  ctx.world.services.movement?.stopWalking(id);
  b.behavior = 'idle';
  b.behaviorUntil = ctx.tick + IDLE_TICKS;
  b.targetTile = goal;
  b.activity = WARMING_ACTIVITY;
  return true;
}

/** Hunger, thirst and rest are served at step 6; social, comfort and joy at step 8. */
const LEISURE: readonly NeedName[] = ['social', 'comfort', 'joy'];

/** Hunger, thirst and rest are the needs a sheltering dwarf serves from inside its shelter. */
const SHELTER_WANTS: readonly NeedName[] = ['hunger', 'thirst', 'rest'];

/** The tiles a retreating civilian is sheltered by (`shelter.ts`, shared with 11). */
function shelterAreaOf(ctx: TickContext, shelter: TileIndex): ShelterArea {
  return shelterArea(ctx.world.map, ctx.readers, shelter);
}

/** A shelter's area without the ground that is {@link shunned}: an errand to it for a want would be called off on the next tick, and begun again. */
function offGround(area: ShelterArea, shut: ((tile: TileIndex) => boolean) | null): ShelterArea {
  if (shut === null) return area;
  const inside: ShelterArea = (tile) => area(tile) && !shut(tile);
  if (area.tiles !== undefined) inside.tiles = area.tiles;
  return inside;
}

/** Where a dwarf sleeps on the floor, looked for (over the whole hall) only for a need that may end there: no other errand reads it. */
const floorFor = (host: BrainHost, id: EntityId, need: NeedName): TileIndex => (need === 'rest' ? host.idleGoal(id) : -1);

/**
 * Step 2 of `10` § Behavior selection: a critical need overrides the retreat, a critical hunger or
 * thirst served from a target that is not outdoors first (T-905) and else by the usual rules; a
 * want-level hunger, thirst or rest is served only from a target inside the shelter and off the ground
 * that is {@link shunned}, except that a
 * hunger or thirst past its hold mark that nothing inside serves is served as a critical one is
 * (T-1178), outside the remembered danger of step 1 (`safeTarget`). At the end of a stretch in
 * shelter (`stretchOut`, T-1178) a rest over its want sleeps on the shelter's floor, and the dwarf,
 * when `turn`, takes a turn inside its shelter (`shelterTurn`).
 * Returns whether the dwarf started a need activity (it returns to `retreat` when it ends).
 */
function leaveShelterForNeed(host: BrainHost, ctx: TickContext, id: EntityId, b: Brain, shelter: TileIndex,
  safeTarget: ((tile: TileIndex) => boolean) | undefined, stretchOut: boolean, turn: boolean): boolean {
  const n = ctx.world.entities.get(id, C.Needs);
  if (n === undefined) return false;
  const indoors = (tile: TileIndex): boolean => !ctx.world.map.hasFlag(tile, TileFlag.Outdoor);
  const away = shunned(ctx, id);
  for (const critical of ranked(n, true)) {
    // With a party on the map every search for food and drink looks indoors first, and round the foe (`sourceInRaid`).
    const eats = critical === 'hunger' || critical === 'thirst';
    const goes = (test?: (tile: TileIndex) => boolean, clear = false): boolean => host.activities.start(ctx, id, critical, b, floorFor(host, id, critical), host.dwarfIds(), test, clear);
    const serves = (off: ((tile: TileIndex) => boolean) | null): boolean =>
      (eats && !host.activities.partyAbout(ctx) && goes((tile) => indoors(tile) && off?.(tile) !== true, off !== null)) || goes(off === null ? undefined : (tile) => tile >= 0 && !off(tile), off !== null);
    // Off the ground nobody goes to first, with a way clear of the beasts, as at step 4.
    if ((away !== null && serves(away)) || serves(null)) {
      host.setCombatTarget(id, 0);
      if (eats && keptOutOf(ctx, id) !== null && host.activities.goesPast(ctx, id)) tellPast(ctx, id, b, critical);
      return true;
    }
  }
  const wants = ranked(n, false).filter((want) => SHELTER_WANTS.includes(want));
  if (wants.length === 0 && !(stretchOut && turn)) return false;
  const inside = offGround(shelterAreaOf(ctx, shelter), away);
  const indoorsSafe = (tile: TileIndex): boolean => indoors(tile) && (safeTarget === undefined || safeTarget(tile));
  for (const want of wants) {
    const before = { ...b };
    if (!host.activities.start(ctx, id, want, b, floorFor(host, id, want), host.dwarfIds(), inside)) continue;
    // Rest falls back to the floor where no bed is free; the floor is not a thing the shelter lacks.
    // Past its hold mark, or at the end of a stretch, the dwarf sleeps on the shelter's floor rather than
    // wait in it, awake, until its rest is critical and sends it out to a bed wherever one is.
    const restPlan = host.activities.plans.get(id);
    if (want === 'rest' && (restPlan?.itemId ?? 0) === 0 && !(restPlan !== undefined && (pastHoldMark(n, 'rest') || stretchOut) && inside(restPlan.target))) {
      host.activities.cancel(ctx, id);
      Object.assign(b, before);
      continue;
    }
    host.setCombatTarget(id, 0);
    return true;
  }
  // T-1178: the shelter holds a hunger or thirst only to its hold mark. Past it, with nothing inside to
  // serve it, the dwarf goes for food or drink as for a critical need, indoors first, and comes back;
  // a dwarf whose shelter had nothing waited two days for the need to turn critical.
  for (const want of wants) {
    if ((want !== 'hunger' && want !== 'thirst') || !pastHoldMark(n, want)) continue;
    if (host.activities.start(ctx, id, want, b, floorFor(host, id, want), host.dwarfIds(), indoorsSafe)
      || host.activities.start(ctx, id, want, b, floorFor(host, id, want), host.dwarfIds(), safeTarget)) {
      host.setCombatTarget(id, 0);
      return true;
    }
  }
  // T-1178: a stretch in shelter has a length, as a soldier's watch does (T-1176). At its end the dwarf takes
  // a turn inside its shelter; the hold mark alone left a dwarf that drank just before the alert standing
  // two days in the hall with its thirst short of the mark. The turn does not leave the shelter: what the
  // shelter lacks waits for the hold mark, so the stretch adds no walk past the alert's party.
  if (stretchOut && turn && shelterTurn(host, ctx, id, b, n, inside, safeTarget)) {
    host.setCombatTarget(id, 0);
    return true;
  }
  return false;
}

/**
 * T-1178: a sheltering civilian at the end of its stretch takes a turn, as a relieved soldier does
 * (`reliefTurn`), without leaving its shelter: a drink or a meal from a target inside the shelter,
 * whichever need stands nearer its want threshold (thirst first on a tie), else a sit in the hearth
 * hall inside its shelter.
 */
function shelterTurn(host: BrainHost, ctx: TickContext, id: EntityId, b: Brain, n: Needs, inside: (tile: TileIndex) => boolean,
  safeTarget: ((tile: TileIndex) => boolean) | undefined): boolean {
  const here = (tile: TileIndex): boolean => inside(tile) && (safeTarget === undefined || safeTarget(tile));
  const order: NeedName[] = n.thirst - WANT.thirst >= n.hunger - WANT.hunger ? ['thirst', 'hunger'] : ['hunger', 'thirst'];
  for (const need of order) {
    if (host.activities.start(ctx, id, need, b, floorFor(host, id, need), host.dwarfIds(), here)) return true;
  }
  return host.activities.startHallErrand(ctx, id, b, here);
}

/**
 * Use only the bed this patient holds; otherwise wait where it is for allocation by 17. A patient
 * that 17 has bandaged where it lies first waits where it is for the bandage.
 */
function patientBedTile(ctx: TickContext, id: EntityId): TileIndex {
  const bedId = ctx.world.entities.get(id, C.Patient)?.bedId ?? 0;
  if (bedId !== 0 && ctx.readers.has('14') && !awaitsBandage(ctx.readers, id, ctx.tick)) {
    const buildings = ctx.readers.of<BuildingsReader>('14');
    const bed = buildings.get(bedId);
    if (bed?.state === 'built' && buildings.bedHolder(bedId) === id) return bed.origin;
  } else if (bedId === 0 && !awaitsBandage(ctx.readers, id, ctx.tick)) {
    // T-1606: a soldier with no bed for him goes under the hall's roof, and rests there.
    const at = ctx.world.services.movement?.tileOf(id) ?? -1;
    const roof = at >= 0 && (ctx.readers.map.isOutdoor(at) || ctx.world.entities.get(id, C.Brain)?.activity === PATIENT_ACTIVITY.toHall) ? roofTile(ctx.readers, id) : -1;
    if (roof >= 0) return roof;
  }
  return offDoor(ctx, id, ctx.world.services.movement?.tileOf(id) ?? -1);
}

/** The words of a conscious patient resting at, or walking to, `target` ({@link PATIENT_ACTIVITY}). */
function patientActivity(ctx: TickContext, id: EntityId, target: TileIndex): string {
  const bedId = ctx.world.entities.get(id, C.Patient)?.bedId ?? 0;
  // One without legs waits to be carried.
  if (target !== ctx.world.services.movement?.tileOf(id) && bedridden(ctx.world.entities.get(id, C.Body))) return PATIENT_ACTIVITY.lies;
  if (bedId === 0 && target >= 0 && target !== ctx.world.services.movement?.tileOf(id) && !ctx.readers.map.isOutdoor(target)) return PATIENT_ACTIVITY.toHall;
  if (bedId === 0 || target < 0 || !ctx.readers.has('14')) return PATIENT_ACTIVITY.lies;
  const buildings = ctx.readers.of<BuildingsReader>('14');
  if (buildings.get(bedId)?.origin !== target) return PATIENT_ACTIVITY.lies;
  const hospitals = buildings.zonesOfType('hospital');
  const hospital = buildings.zonesAt(target).some((zone) => hospitals.includes(zone));
  const there = ctx.world.services.movement?.tileOf(id) === target;
  return hospital ? (there ? PATIENT_ACTIVITY.hospital : PATIENT_ACTIVITY.toHospital) : (there ? PATIENT_ACTIVITY.bed : PATIENT_ACTIVITY.toBed);
}

/**
 * Step 3: a conscious patient whose hunger or thirst is critical eats or drinks for itself, as step 4
 * does, and rests again when it has (care jobs feed it from 60, so this is the patient nobody feeds).
 * Not while 17 holds it where it lies for a bandage. Returns whether it set off.
 */
function patientServesNeed(host: BrainHost, ctx: TickContext, id: EntityId, b: Brain): boolean {
  if (!patientNeedsServing(ctx, id)) return false;
  const n = ctx.world.entities.get(id, C.Needs) as Needs;
  for (const need of ranked(n, true)) {
    if (need !== 'hunger' && need !== 'thirst') continue;
    if (host.activities.start(ctx, id, need, b, host.idleGoal(id), host.dwarfIds())) {
      host.setCombatTarget(id, 0);
      return true;
    }
  }
  return false;
}

/** Whether a patient's hunger or thirst is critical and 17 does not hold it where it lies for a bandage; one without legs goes nowhere for it. */
function patientNeedsServing(ctx: TickContext, id: EntityId): boolean {
  const n = ctx.world.entities.get(id, C.Needs);
  if (n === undefined || bedridden(ctx.world.entities.get(id, C.Body))) return false;
  const critical = n.hunger >= (CRITICAL.hunger as number) || n.thirst >= (CRITICAL.thirst as number);
  return critical && !awaitsBandage(ctx.readers, id, ctx.tick);
}

/**
 * A dwarf that rests where it stands does not rest on a door's tile, where the door will not lock on
 * it (14): it takes the lowest-index tile beside it on its level that it can stand on,
 * holds no door and shares its walker label. With none, it stays.
 */
function offDoor(ctx: TickContext, id: EntityId, at: TileIndex): TileIndex {
  if (at < 0 || !ctx.readers.has('14')) return at;
  const buildings = ctx.readers.of<BuildingsReader>('14');
  if (!buildings.doorAt(at)) return at;
  const pathing = ctx.readers.pathing;
  const label = pathing.labelOf(at, 'walker');
  const mover = { faction: ctx.world.entities.get(id, C.Creature)?.faction };
  for (const n of ctx.world.map.neighbors8(at).sort((a, b) => a - b)) {
    if (!buildings.doorAt(n) && pathing.passable(n, 'walker', mover) && pathing.labelOf(n, 'walker') === label) return n;
  }
  return at;
}

/**
 * Step 1: a hostile attacks the dwarf while it holds the dwarf as its combat target. A dwarf under
 * attack flees, or fights when cornered, even with a critical need, and so never rests as a patient
 * within the attacker's reach (T-425).
 */
function attackedBy(ctx: TickContext, hostile: EntityId, id: EntityId): boolean {
  return hostile !== 0 && ctx.readers.has('16') && ctx.readers.of<CombatReader>('16').targetOf(hostile) === id;
}

/**
 * Steps 1 and 2 (T-447): a civilian sheltering under the hearth alert whose shelter a hostile of a
 * party has entered, and who that hostile attacks, fights back as if cornered instead of backing
 * away inside the shelter. Both stand inside the shelter area of step 2. A cavern monster is fled
 * there as anywhere (T-876): one at least as fast as the dwarf catches it and is fought then, and a
 * slower one is outrun.
 */
function holdsShelter(ctx: TickContext, id: EntityId, hostile: EntityId): boolean {
  const role = ctx.world.entities.get(hostile, C.Hostile)?.role;
  if (role === undefined || role === 'cavern_monster' || !attackedBy(ctx, hostile, id)) return false;
  const alert = ctx.readers.has('16') ? ctx.readers.of<{ alert(): string }>('16').alert() : ctx.world.fortress.alert;
  if (alert !== 'hearth' || !ctx.readers.has('19')) return false;
  const shelter = ctx.readers.of<{ retreatTile(id: EntityId): TileIndex }>('19').retreatTile(id);
  if (shelter < 0) return false;
  const mine = ctx.world.services.movement?.tileOf(id) ?? -1;
  const theirs = ctx.world.entities.get(hostile, C.Position);
  if (mine < 0 || theirs === undefined) return false;
  const inside = shelterAreaOf(ctx, shelter);
  return inside(mine) && inside(ctx.world.map.index(theirs.x, theirs.y, theirs.z));
}

/** Whether a dwarf that is no patient itself has a fallen dwarf in its arms (17's `carry_patient`). */
function bringsPatient(ctx: TickContext, id: EntityId): boolean {
  return ctx.readers.of<JobsReader>('11').carriedBy(id) !== 0 && !(ctx.readers.has('17') && ctx.readers.of<HealthReader>('17').isPatient(id));
}

/** Whether a dwarf that is no patient itself has the bandage of one who bleeds in hand (17's `stop_bleeding`, from the claim on): that comes before a need of its own (T-1815). */
function bandages(ctx: TickContext, id: EntityId): boolean {
  return ctx.readers.of<JobsReader>('11').bandages(id) && !(ctx.readers.has('17') && ctx.readers.of<HealthReader>('17').isPatient(id));
}

/** A conscious patient goes to its hospital bed under any alert (step 3); an unconscious one is carried. */
function walksToHospital(ctx: TickContext, id: EntityId): boolean {
  if (!ctx.readers.has('17')) return false;
  const health = ctx.readers.of<HealthReader>('17');
  return health.isPatient(id) && health.isConscious(id);
}

/**
 * Medical work and levers under a `hearth` alert (step 2): a sheltering civilian that holds a job
 * for a patient, the pull of a lever inside its shelter or a wound it is sent to keeps working it, and one that could claim
 * such a job (the only jobs 11 offers it under the alert) asks for it. Returns whether the dwarf is on a patient-care job or waiting for one;
 * it is back in `retreat` when the job ends.
 */
function patientCareUnderAlert(host: BrainHost, ctx: TickContext, id: EntityId, b: Brain): boolean {
  if (!host.hasJobs) return false;
  const jobs = ctx.readers.of<JobsReader>('11');
  if (jobIdOf(ctx, id) !== 0) {
    if (!jobs.holdsShelterWork(id)) {
      // A lever or a wound it cannot go to is let go at once: another may have a way to it (11 § Assignment, a lever under the Hearth alert).
      if (jobs.holdsErrand(id)) ctx.jobs.interrupt(id, true);
      return false;
    }
    host.clearIdle(id);
    b.behavior = 'work';
    b.activity = host.jobName(id);
    return true;
  }
  const canWork = !ctx.readers.has('17') || ctx.readers.of<{ canWork(id: EntityId): boolean }>('17').canWork(id);
  if (!canWork || host.dayOff(id) || !jobs.hasUrgent(id, PRIORITY_MAX)) return false;
  ctx.jobs.assign(id);
  b.behavior = 'work';
  b.behaviorUntil = ctx.tick;
  return true;
}

/**
 * 18 § Cavern monsters, Keep out: whether a tile lies in a cavern that nobody goes to now; null while there is none, and
 * for one on duty, whom the word does not hold.
 */
function keptOutOf(ctx: TickContext, id: EntityId): ((tile: TileIndex) => boolean) | null {
  if (!ctx.readers.has('18')) return null;
  const threats = ctx.readers.of<ThreatsReader>('18');
  if (threats.keptOutOf().length === 0) return null;
  if (ctx.readers.has('16') && ctx.readers.of<{ onDuty(id: EntityId): boolean }>('16').onDuty(id)) return null;
  return (tile) => threats.keptOut(tile);
}

/**
 * 18 § Cavern monsters, Keep out: the tile whoever is in a cavern that is kept out of walks to on the way home to the
 * hearth, so that nobody turns round at its mouth; its own while every way leads by a beast; -1 for anyone else.
 * Looked for as a leg is walked, and every `WAY_UP_LOOK_TICKS`.
 */
function upCall(ctx: TickContext, id: EntityId, b: Brain): TileIndex {
  const shut = keptOutOf(ctx, id);
  if (shut === null) return -1;
  const at = ctx.world.services.movement?.tileOf(id) ?? -1;
  const comes = b.behavior === 'march' && ofBelow(b);
  const onTheWay = comes && b.activity === COMING_UP_ACTIVITY;
  if (at < 0 || !(shut(at) || onTheWay) || ctx.world.entities.has(id, C.Patient)) return -1;
  // His own cavern is free again, though another is not: he goes back to what he does.
  const cavern = shut(at) ? 0 : cavernOver(ctx.world.map, at);
  if (cavern !== 0 && !ctx.readers.of<ThreatsReader>('18').keptOutOf().includes(cavern)) return -1;
  const stays = comes && b.targetTile >= 0 && (b.targetTile !== at || b.activity !== COMING_UP_ACTIVITY);
  if (stays && ctx.tick % WOUND_LOOK_TICKS !== 0) return b.targetTile;
  // A wounded friend beside him first: the bandage, unless he holds the wound and another down there can bring it, and else the hand.
  if (shut(at) && ctx.readers.has('11') && canWorkNow(ctx, id) && ctx.world.entities.with(C.Patient).length > 0) {
    const jobs = ctx.readers.of<JobsReader>('11');
    if (jobs.careBelow(id, comes ? b.holds : undefined) && !(comes && b.holds !== undefined && handsBelow(ctx, shut).some((w) => w !== id && jobs.careBelow(w)))) return -1;
    const beside = woundToHold(ctx, id, b, at, shut);
    if (beside >= 0) return beside;
  }
  const held = b.holds !== undefined;
  delete b.holds;
  if (stays && !held && ctx.tick % WAY_UP_LOOK_TICKS !== 0) return b.targetTile;
  const leg = ctx.readers.of<ThreatsReader>('18').wayUp(at);
  return leg >= 0 ? leg : shut(at) ? at : -1;
}

/** Whether a march is one of those of {@link upCall}: on the way up, waiting, or at a wound. */
function ofBelow(b: Brain): boolean {
  return b.activity === COMING_UP_ACTIVITY || b.activity === WAITING_BELOW_ACTIVITY || b.activity === HOLDING_WOUND_ACTIVITY;
}

/** What one called by {@link upCall} to `tile` is at. */
function belowActivity(b: Brain, waits: boolean): string {
  return b.holds !== undefined ? HOLDING_WOUND_ACTIVITY : waits ? WAITING_BELOW_ACTIVITY : COMING_UP_ACTIVITY;
}

/** Those down in a cavern that is kept out of with nothing to do there: who wait or come up, or are about to look for work, and hold no wound. */
function handsBelow(ctx: TickContext, shut: (tile: TileIndex) => boolean): EntityId[] {
  const { entities, services } = ctx.world;
  return entities.with(C.Brain).filter((w) => {
    const b = entities.get(w, C.Brain);
    return b !== undefined && ((b.behavior === 'march' && ofBelow(b)) || ((b.behavior === 'idle' || b.behavior === 'work') && b.activity !== FIGHTING_ACTIVITY)) && b.holds === undefined && jobIdOf(ctx, w) === 0 && entities.alive(w) && !entities.has(w, C.Patient) && canWorkNow(ctx, w) && shut(services.movement?.tileOf(w) ?? -1);
  });
}

/**
 * 18 § Cavern monsters, Keep out, *The wounded* (T-1815): the tile from which this dwarf holds the wound of one who lies in
 * the cavern too and bleeds until it is bound, and `Brain.holds` with it; -1 for none. The nearest of those below goes, by
 * the ways that keep clear of the beasts, one to each; it is left as soon as somebody binds it.
 */
function woundToHold(ctx: TickContext, id: EntityId, b: Brain, at: TileIndex, shut: (tile: TileIndex) => boolean): TileIndex {
  const { entities, map, services } = ctx.world;
  const jobs = ctx.readers.of<JobsReader>('11');
  const foe = ctx.readers.of<ThreatsReader>('18').keptBeastGround() ?? new Set<TileIndex>();
  if (foe.has(at)) return -1;
  const tileOf = (w: EntityId): TileIndex => services.movement?.tileOf(w) ?? -1;
  const open = (p: EntityId): boolean => {
    const t = tileOf(p);
    if (t < 0 || !shut(t) || foe.has(t) || jobs.carrierOf(p) !== 0 || jobs.stateByKey(`stop_bleeding:${p}`) === 'working') return false;
    const goes = entities.get(p, C.Brain);
    if (entities.get(p, C.Body)?.conscious === true && goes !== undefined && goes.targetTile >= 0 && goes.targetTile !== t) return false;
    return bleedsOn(entities.get(p, C.Body));
  };
  for (const p of [...(b.holds === undefined ? [] : [b.holds]), ...entities.with(C.Patient, C.Brain)]) {
    if (p === id || !open(p)) continue;
    const lies = tileOf(p);
    if (b.holds !== p) {
      if (entities.with(C.Brain).some((w) => w !== id && entities.get(w, C.Brain)?.holds === p)) continue;
      const free = [id, ...handsBelow(ctx, shut).filter((w) => w !== id && !foe.has(tileOf(w)))].sort((x, y) => x - y);
      if (free[new WayRoundFoe(ctx, id, lies, foe).nearest(free.map(tileOf))] !== id) continue;
    }
    const near = map.neighbors8(lies).filter((t) => t >= 0 && !foe.has(t) && ctx.readers.pathing.labelOf(t, 'walker') !== 0);
    const beside = at === lies || near.includes(at) ? at : near[new WayRoundFoe(ctx, id, at, foe).nearest(near)] ?? -1;
    if (beside < 0) continue;
    b.holds = p;
    return beside;
  }
  return -1;
}

/** 18 § Cavern monsters, Keep out: a dwarf who can wait no longer goes for food or drink past the beast, and the player is told, once a day for each. */
function tellPast(ctx: TickContext, id: EntityId, b: Brain, need: 'hunger' | 'thirst'): void {
  if (b.wentPast !== undefined && ctx.tick - b.wentPast < TICKS_PER_DAY) return;
  b.wentPast = ctx.tick;
  ctx.emit({ type: 'WentPastBeast', dwarfId: id, need });
}

/** Whether 17 lets a dwarf work. */
function canWorkNow(ctx: TickContext, id: EntityId): boolean {
  return !ctx.readers.has('17') || ctx.readers.of<{ canWork(id: EntityId): boolean }>('17').canWork(id);
}

/** 18 § Cavern monsters, Keep out: where a patient on its feet goes: its bed, or, while every way up from a cavern that is kept out of leads past a beast, nowhere. Looked at as {@link upCall} is. */
function patientGoal(ctx: TickContext, id: EntityId, b: Brain): TileIndex {
  const back = leftFight(ctx.world.entities, id) && foeClose(ctx.readers, id) ? wayBack(ctx.readers, id) : -1;
  const bed = back >= 0 ? back : patientBedTile(ctx, id);
  const shut = keptOutOf(ctx, id);
  const at = ctx.world.services.movement?.tileOf(id) ?? -1;
  if (shut === null || at < 0 || bed < 0 || !shut(at) || shut(bed)) return bed;
  if (b.behavior === 'patient' && (b.targetTile === at || b.targetTile === bed) && ctx.tick % WAY_UP_LOOK_TICKS !== 0) return b.targetTile;
  return ctx.readers.of<ThreatsReader>('18').wayClear(at) || ctx.readers.of<ThreatsReader>('18').keptBeastGround()?.has(at) === true ? bed : offDoor(ctx, id, at);
}

/** Starts or goes on with the way up to `tile`; the dwarf's own tile is a wait. */
function comeUp(host: BrainHost, ctx: TickContext, id: EntityId, b: Brain, tile: TileIndex): void {
  const holds = b.holds;
  startMarch(host, ctx, id, b, tile);
  if (holds !== undefined) b.holds = holds;
  const waits = tile === ctx.world.services.movement?.tileOf(id);
  b.activity = belowActivity(b, waits);
}

/** The tiles no errand of a dwarf's own is made to, for one on duty none: a cavern kept out of (18), and where a beast that is still about killed one of ours (11 § Blocking and retry, *Where one of us fell*). */
function shunned(ctx: TickContext, id: EntityId): ((tile: TileIndex) => boolean) | null {
  const shut = keptOutOf(ctx, id);
  const fell = ctx.readers.has('11') ? ctx.readers.of<JobsReader>('11').deathGround?.() ?? null : null;
  if (fell === null || (ctx.readers.has('16') && ctx.readers.of<{ onDuty(id: EntityId): boolean }>('16').onDuty(id))) return shut;
  return shut === null ? fell : (tile) => fell(tile) || shut(tile);
}

/** Noncritical targets stay outside the remembered danger around `avoidTile`, and off the ground that is {@link shunned}. */
function safeTargetOf(ctx: TickContext, avoidTile: TileIndex, id: EntityId = 0): ((tile: TileIndex) => boolean) | undefined {
  const near = safeOfDanger(ctx, avoidTile, id);
  const shut = id === 0 ? null : shunned(ctx, id);
  if (shut === null) return near;
  return (tile: TileIndex): boolean => tile >= 0 && !shut(tile) && near?.(tile) !== false;
}

function safeOfDanger(ctx: TickContext, avoidTile: TileIndex, id: EntityId = 0): ((tile: TileIndex) => boolean) | undefined {
  const map = ctx.world.map;
  // A dwarf that fled a fire lately starts no want near one (10 § Behavior selection, step 1).
  const fire = id !== 0 && avoidsFire(ctx.world.entities.get(id, C.Brain)?.fireFlight, ctx.tick);
  if (avoidTile < 0) return fire ? (tile: TileIndex): boolean => tile >= 0 && !burnsNear(map, tile) : undefined;
  return (tile: TileIndex): boolean => tile >= 0 && (map.zOf(tile) !== map.zOf(avoidTile) ||
    Math.max(Math.abs(map.xOf(tile) - map.xOf(avoidTile)), Math.abs(map.yOf(tile) - map.yOf(avoidTile))) > THREAT_RADIUS) &&
    (!fire || !burnsNear(map, tile));
}

/** 16 § Squads, brought in: whether he is let off duty to carry a wounded soldier in, and sees to no want before it. */
function bringsIn(ctx: TickContext, id: EntityId): boolean {
  return ctx.world.entities.get(id, C.Soldier) !== undefined && ctx.readers.has('16') && ctx.readers.of<{ bringsIn?(id: EntityId): boolean }>('16').bringsIn?.(id) === true;
}

/** § Behavior selection step 2: whether the `hearth` alert holds the dwarf, a civilian, in a shelter it has. */
function sheltersNow(ctx: TickContext, id: EntityId): boolean {
  if (!ctx.readers.has('10') || !ctx.readers.has('16') || !ctx.readers.has('19')) return false;
  const combat = ctx.readers.of<CombatReader>('16');
  return combat.alert() === 'hearth' && !combat.onDuty(id) && !walksToHospital(ctx, id) && !ctx.readers.of<{ isUnsheltered(id: EntityId): boolean }>('10').isUnsheltered(id);
}

/**
 * Steps 8 and 9, for a dwarf with no work: finish a talk in passing, else serve the highest of
 * social, comfort and joy over its want threshold, else idle. `workOpen` is false when the dwarf
 * cannot or may not work, so that an open job it will never take does not keep it from its wants.
 */
function leisureOrIdle(host: BrainHost, ctx: TickContext, id: EntityId, b: Brain, safeTarget: ((tile: TileIndex) => boolean) | undefined, workOpen: boolean): void {
  // 18 § Cavern monsters, Keep out: whose work below was just set aside comes up before any want.
  const up = upCall(ctx, id, b);
  if (up >= 0) {
    comeUp(host, ctx, id, b, up);
    return;
  }
  const n = ctx.world.entities.get(id, C.Needs);
  if (n !== undefined && !workOpen) {
    if (host.activities.linger(ctx, id, b)) return;
    if (host.visitGrave?.(ctx, id, b, safeTarget) === true || host.watchPyre?.(ctx, id, b, safeTarget) === true) return;
    for (const want of ranked(n, false)) {
      if (LEISURE.includes(want) && host.activities.start(ctx, id, want, b, host.idleGoal(id), host.dwarfIds(), safeTarget)) return;
    }
  }
  startIdle(host, ctx, id, b);
}

/**
 * Legal edges make the escape search obey stairs, ramps, corners, hatches and traffic.
 *
 * With `sealed`, the search is a caught civilian's (`10` § Behavior selection): it returns the
 * first tile, in the same breadth-first order, that the civilian reaches through a tile the threat
 * cannot enter (a door it cannot pass), or -1. No hall or distance preference applies.
 */
export function findFleeTile(ctx: TickContext, id: EntityId, threatId: EntityId, sealed = false): TileIndex {
  // 19 § Hearth alert retreat, the line of fire: the goal is a tile out of every hostile shooter's fire
  // when one is found, else the nearest as before.
  const fire = fireTest(ctx);
  if (fire !== null && !sealed) {
    const safe = fleeTileAvoiding(ctx, id, threatId, false, fire);
    if (safe >= 0) return safe;
  }
  return fleeTileAvoiding(ctx, id, threatId, sealed, null);
}

/** 19's `underFire` while some tile is in a hostile shooter's line of fire, else null. */
export function fireTest(ctx: TickContext): ((tile: TileIndex) => boolean) | null {
  if (!ctx.readers.has('19')) return null;
  const defense = ctx.readers.of<{ underFire?(tile: TileIndex): boolean; fireLine?(): readonly TileIndex[] }>('19');
  if (defense.underFire === undefined || defense.fireLine === undefined || defense.fireLine().length === 0) return null;
  return (tile) => defense.underFire?.(tile) === true;
}

function fleeTileAvoiding(ctx: TickContext, id: EntityId, threatId: EntityId, sealed: boolean, fire: ((tile: TileIndex) => boolean) | null,
  inside: ((tile: TileIndex) => boolean) | null = null): TileIndex {
  const map = ctx.world.map;
  const posA = ctx.world.entities.get(id, C.Position);
  const posT = ctx.world.entities.get(threatId, C.Position);
  if (!posA || !posT) return -1;
  const from = map.index(posA.x, posA.y, posA.z);
  const currentDist = Math.max(Math.abs(posA.x - posT.x), Math.abs(posA.y - posT.y));
  const creature = ctx.world.entities.get(id, C.Creature);
  const mover = { faction: creature?.faction, size: creature?.sizeClass };
  const combat = ctx.readers.has('16') ? ctx.readers.of<CombatReader>('16') : undefined;
  const occupied = (tile: TileIndex): boolean => ctx.readers.entities.at(tile)
    .some((other) => other === threatId || (combat?.isHostile(id, other) ?? false));
  const safer = (tile: TileIndex): boolean => (fire === null || !fire(tile)) && (map.zOf(tile) !== posT.z ||
    Math.max(Math.abs(map.xOf(tile) - posT.x), Math.abs(map.yOf(tile) - posT.y)) > currentDist);
  const hallTiles = !sealed && inside === null && ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14').hearthHallTiles() : [];
  const hall = new Set(hallTiles.filter((tile) => tile !== from && safer(tile) && !occupied(tile) &&
    ctx.readers.pathing.passable(tile, 'walker', mover) && ctx.readers.pathing.reachable(from, tile, 'walker')));
  // Breadth first by legal step count, then tile index within a frontier.
  let frontier = [from];
  const seen = new Set([from]);
  let visited = 0;
  let fallback = -1;
  const pursuer = sealed ? moverOf(ctx, threatId) : null;
  const behindBarrier = new Set<TileIndex>();
  // T-1395: the steps of `pathing.edges`, in its order, with each tile's answers asked once a search.
  const steps = ctx.readers.pathing.searchEdges('walker', mover);
  let next: TileIndex[] = [];
  let barrier = false;
  const visit = (to: TileIndex): void => {
    if (seen.has(to) || occupied(to) || inside?.(to) === false) return;
    seen.add(to);
    if (barrier) behindBarrier.add(to);
    next.push(to);
  };
  while (frontier.length > 0 && visited < CIVILIAN_FLEE_NODE_LIMIT) {
    next = [];
    for (const tile of frontier) {
      if (visited >= CIVILIAN_FLEE_NODE_LIMIT) break;
      visited += 1;
      if (pursuer !== null) {
        if (behindBarrier.has(tile)) return tile;
        barrier = tile !== from && !ctx.readers.pathing.passable(tile, pursuer.cls, pursuer.mover);
        steps(tile, visit);
        continue;
      }
      if (hall.has(tile)) return tile;
      if (fallback < 0 && tile !== from && safer(tile)) {
        fallback = tile;
        if (hall.size === 0) return tile;
      }
      steps(tile, visit);
    }
    frontier = next.sort((a, b) => a - b);
  }
  if (pursuer !== null) return -1;
  if (hall.size > 0) {
    // A reachable hall remains the goal even when the bounded fallback cannot visit it.
    return [...hall].sort((a, b) => a - b)[0] as TileIndex;
  }
  return fallback;
}

/** Step 1 (T-1531): the dwarf keeps in mind which hostile drove it off, wherever that goes, for its choice of work (11 § Assignment). */
function drivenOff(ctx: TickContext, b: Brain, hostile: EntityId): void {
  b.fledFrom = hostile;
  b.fledTick = ctx.tick;
}

/**
 * Step 1, *Shut away from the foe* (T-1516): a civilian no hostile near it can come at runs only over the
 * tiles shut away with it, to the nearest one farther from the threat, and with none it hides where it stands.
 */
function hide(ctx: TickContext, id: EntityId, threatId: EntityId, b: Brain, inside: (tile: TileIndex) => boolean): void {
  const farther = fleeTileAvoiding(ctx, id, threatId, false, null, inside);
  drivenOff(ctx, b, threatId);
  ctx.world.services.movement?.stopWalking(id);
  b.behavior = 'flee';
  b.targetTile = farther >= 0 ? farther : ctx.world.services.movement?.tileOf(id) ?? -1;
  b.activity = farther >= 0 ? FLEEING_ACTIVITY : HIDING_ACTIVITY;
  b.behaviorUntil = ctx.tick + HIDE_LOOK_TICKS;
}

/**
 * Whether a dwarf shut away from the foe has its place inside with it: the shelter of the `hearth` alert
 * (step 2), or a conscious patient's bed (step 3). It keeps to that rather than hide.
 */
function placeInside(ctx: TickContext, id: EntityId, inside: (tile: TileIndex) => boolean): boolean {
  if (walksToHospital(ctx, id)) return inside(patientBedTile(ctx, id));
  const alert = ctx.readers.has('16') ? ctx.readers.of<{ alert(): string }>('16').alert() : ctx.world.fortress.alert;
  if (alert !== 'hearth' || !ctx.readers.has('19')) return false;
  const shelter = ctx.readers.of<{ retreatTile(id: EntityId): TileIndex }>('19').retreatTile(id);
  return shelter >= 0 && inside(shelter);
}

function startFight(host: BrainHost, ctx: TickContext, id: EntityId, b: Brain, threatId: EntityId): void {
  if (b.activity !== 'Fighting') b.behaviorUntil = ctx.tick + CIVILIAN_COMBAT_TIMEOUT_TICKS;
  host.setCombatTarget(id, threatId);
  b.behavior = 'idle';
  b.targetTile = ctx.world.services.movement?.tileOf(id) ?? -1;
  b.activity = 'Fighting';
}

/**
 * A fight the dwarf cannot win (T-871): no blow by it has done damage for `HARMLESS_FIGHT_TICKS`
 * (16 § Targeting). This covers the fight that harms no one (T-648), in which no blow on it has either.
 */
function fightHopeless(ctx: TickContext, id: EntityId): boolean {
  return (ctx.world.services.combat?.toothlessFor(id) ?? 0) >= HARMLESS_FIGHT_TICKS;
}

/** A dwarf leaving a fight it cannot win gives up on that hostile (`10` § Behavior selection). */
function leaveFight(host: BrainHost, ctx: TickContext, id: EntityId, threatId: EntityId): void {
  if (fightHopeless(ctx, id) && host.giveUp !== undefined) {
    host.giveUp(id, threatId, ctx.tick);
    ctx.emit({ type: 'FightGivenUp', id, hostileId: threatId });
  }
  host.clearThreat(id);
}

/**
 * A new scan must not reset a cornered fighter's existing deadline. A fight the dwarf cannot win
 * (`fightHopeless`) is over, in reach or not.
 */
function fightExpired(ctx: TickContext, id: EntityId, threatId: EntityId, b: Brain): boolean {
  if (fightHopeless(ctx, id)) return true;
  const mine = ctx.world.entities.get(id, C.Position);
  const theirs = ctx.world.entities.get(threatId, C.Position);
  const { map } = ctx.world;
  const inReach = mine && theirs && atArmsLength(map, ctx.readers.pathing, map.index(mine.x, mine.y, mine.z), map.index(theirs.x, theirs.y, theirs.z));
  const engaged = ctx.readers.has('16') ? ctx.readers.of<CombatReader>('16').lastEngagementTick(id) : undefined;
  if (inReach) b.behaviorUntil = ctx.tick + CIVILIAN_COMBAT_TIMEOUT_TICKS;
  else if (engaged !== undefined) b.behaviorUntil = Math.max(b.behaviorUntil, engaged + CIVILIAN_COMBAT_TIMEOUT_TICKS);
  return ctx.tick >= b.behaviorUntil;
}

/** A caught civilian fights while its attacker still holds it as its target (it has not broken off or fled). */
function stillHeld(ctx: TickContext, threatId: EntityId, id: EntityId): boolean {
  if (!ctx.readers.has('16')) return true;
  return ctx.readers.of<CombatReader>('16').targetOf(threatId) === id;
}

/** A conscious patient rests now; a soldier defers it only while a hostile is in sight. */
function shouldRestPatient(ctx: TickContext, id: EntityId): boolean {
  if (!walksToHospital(ctx, id)) return false;
  const onDuty = ctx.readers.has('16') && ctx.readers.of<CombatReader>('16').onDuty(id);
  return !onDuty || !foeKeepsPatient(ctx, id);
}

/** Whether a dwarf has a wound that bleeds with no bandage on it. */
function bleeds(ctx: TickContext, id: EntityId): boolean {
  return ctx.world.entities.get(id, C.Body)?.parts.some((p) => p.wounds.some((w) => w.bleed > 0 && !w.bandaged)) === true;
}

/** Whether a hostile in sight keeps a wounded soldier on duty: any, but for one who bleeds none who lies senseless while another soldier is at him. */
function foeKeepsPatient(ctx: TickContext, id: EntityId): boolean {
  if (!bleeds(ctx, id)) return hasHostileInSight(ctx, id);
  const { entities } = ctx.world;
  const { targetOf } = ctx.readers.of<CombatReader>('16');
  return hostilesInSight(ctx, id).some((foe) => entities.get(foe, C.Body)?.conscious !== false || !entities.with(C.Soldier).some((m) => m !== id && targetOf(m) === foe));
}

export function hasHostileInSight(ctx: TickContext, id: EntityId): boolean {
  return hostilesInSight(ctx, id, true).length > 0;
}

/**
 * The hostiles in the dwarf's sight (10 § Behavior selection, step 5): alive, not stealthed, within
 * `PERCEPTION_RADIUS` horizontally and two levels, and in line of sight. `first` stops at the first.
 */
function hostilesInSight(ctx: TickContext, id: EntityId, first = false): EntityId[] {
  const seen: EntityId[] = [];
  if (!ctx.readers.has('16')) return seen;
  const combat = ctx.readers.of<CombatReader>('16');
  const pos = ctx.world.entities.get(id, C.Position);
  if (!pos) return seen;
  const tileM = ctx.world.map.index(pos.x, pos.y, pos.z);
  const nearby = ctx.readers.spatial.inRadius(tileM, PERCEPTION_RADIUS, 'creature');
  for (const otherId of nearby) {
    if (otherId === id || !ctx.world.entities.alive(otherId)) continue;
    const h = ctx.world.entities.get(otherId, C.Hostile);
    if (h?.stealthed) continue;
    if (!combat.isHostile(id, otherId)) continue;
    const posO = ctx.world.entities.get(otherId, C.Position);
    if (!posO || Math.abs(pos.z - posO.z) > 2) continue;
    const dist = Math.max(Math.abs(pos.x - posO.x), Math.abs(pos.y - posO.y));
    if (dist > PERCEPTION_RADIUS) continue;
    const tileO = ctx.world.map.index(posO.x, posO.y, posO.z);
    if (combat.lineOfSight(tileM, tileO)) {
      seen.push(otherId);
      if (first) return seen;
    }
  }
  return seen;
}

/**
 * T-1205: whether creature `id` can come at creature `other`, by 16 § Squads' test (`soldierReaches`,
 * the one its perception step takes a target by): its walker label reaches `other`'s tile or a tile
 * beside it, or it attacks from range, `other` within its range, with a clear line of fire to it.
 * T-1224: from range only with a shot to hand: a marksdwarf out of bolts that cannot walk to the
 * hostile is in no fight, though 16 lets it hold the hostile as its target.
 */
function canComeAt(ctx: TickContext, id: EntityId, other: EntityId): boolean {
  const map = ctx.world.map;
  const p = ctx.world.entities.get(id, C.Position);
  const q = ctx.world.entities.get(other, C.Position);
  if (p === undefined || q === undefined || !ctx.world.entities.alive(other)) return false;
  const from = map.index(p.x, p.y, p.z);
  const to = map.index(q.x, q.y, q.z);
  if (!soldierReaches(ctx.readers, ctx.world.entities, ctx.registry, id, from, to)) return false;
  return hasShotToHand(ctx.readers, ctx.world.entities, ctx.registry, id) || !ctx.readers.has('pathing') ||
    walksTo(ctx.readers, ctx.world.entities, id, from, to);
}

/**
 * T-1205: whether a tile lies within the reach of any of `hostiles`: within `PERCEPTION_RADIUS` of
 * one horizontally and two levels, where it can come at the tile (16 § Threat detection's test).
 */
function inReachOf(ctx: TickContext, hostiles: readonly EntityId[], tile: TileIndex): boolean {
  const map = ctx.world.map;
  for (const h of hostiles) {
    const q = ctx.world.entities.get(h, C.Position);
    if (q === undefined) continue;
    if (Math.abs(map.zOf(tile) - q.z) > 2 || Math.max(Math.abs(map.xOf(tile) - q.x), Math.abs(map.yOf(tile) - q.y)) > PERCEPTION_RADIUS) continue;
    if (hostileReaches(ctx.readers, ctx.world.entities, ctx.registry, h, map.index(q.x, q.y, q.z), tile)) return true;
  }
  return false;
}

/**
 * `select(id)`, steps 7 and 9: a dwarf that already holds a job works it; otherwise it asks 11
 * (`jobs.assign(id)`, answered in 11's tick of this same tick) and waits in `work` for the answer.
 */
/**
 * 27 § The muster: the tile a dwarf of the hall's raid is called to, or -1. A soldier with a foe in sight stays
 * with its squad's fight, and one who is hurt goes to its bed.
 */
function marchCall(ctx: TickContext, id: EntityId): TileIndex {
  const tile = raidTile(ctx, id);
  return tile < 0 || keptByFoe(ctx, id) ? -1 : tile;
}

/** Where a raid calls the dwarf to, whatever else is about; -1 for one of no raid, and for a patient. */
function raidTile(ctx: TickContext, id: EntityId): TileIndex {
  if (!ctx.readers.has('27') || ctx.world.entities.has(id, C.Patient)) return -1;
  return ctx.readers.of<{ marchTile(id: EntityId): TileIndex }>('27').marchTile(id);
}

/**
 * 27 § The muster, *A foe on the way*: whether a foe keeps one of a raid from its way: a soldier on duty while it can come at one in
 * sight, or is wanted ({@link raidFights}); anybody else while one is near enough to run from.
 */
function keptByFoe(ctx: TickContext, id: EntityId): boolean {
  if (raidFights(ctx, id, insideAsks(ctx, id))) return true;
  const foes = hostilesInSight(ctx, id);
  if (foes.length === 0) return false;
  if (ctx.readers.of<CombatReader>('16').onDuty(id)) return foes.some((foe) => canComeAt(ctx, id, foe));
  const p = ctx.world.entities.get(id, C.Position);
  return foes.some((foe) => {
    const q = ctx.world.entities.get(foe, C.Position);
    return p !== undefined && q !== undefined && p.z === q.z && Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) <= THREAT_RADIUS;
  });
}

/**
 * The same: whether one of a raid heeds the noise of a fight. A foe inside the doors is met by those who have not set out for the edge;
 * a comrade's fight elsewhere only by whom he needs: they are too few there.
 */
function raidFights(ctx: TickContext, id: EntityId, call: InsideCall): boolean {
  if (call !== 'up' && call !== 'near') return false;
  if (ctx.readers.of<CombatReader>('16').calledFor(id) !== null) return call === 'near';
  return ctx.readers.of<{ setOut?(id: EntityId): boolean }>('27').setOut?.(id) !== true;
}

/**
 * 27 § The muster: who is called drinks, eats and sleeps before setting out, so that nobody turns round for a bed
 * four tiles from the others. Once on the way only a critical need turns one back. Returns whether it is at that now.
 */
function readies(host: BrainHost, ctx: TickContext, id: EntityId, b: Brain): boolean {
  const n = ctx.world.entities.get(id, C.Needs);
  if (b.behavior === 'march' || n === undefined) return false;
  const marks = ctx.readers.of<{ marchNeeds?(id: EntityId): Readonly<Record<'thirst' | 'hunger' | 'rest', number>> | null }>('27').marchNeeds?.(id);
  if (marks === null || marks === undefined) return false;
  for (const need of ['thirst', 'hunger', 'rest'] as const) {
    if (n[need] < marks[need] || !host.activities.start(ctx, id, need, b, host.idleGoal(id), host.dwarfIds())) continue;
    if (host.hasJobs && jobIdOf(ctx, id) !== 0) ctx.jobs.interrupt(id, true);
    host.clearIdle(id);
    host.setCombatTarget(id, 0);
    return true;
  }
  return false;
}

/**
 * 27 § The muster, *Who waits*: one of a raid who has come, or is out on the way, eats and drinks of what is brought out for the
 * road and lies down where he is. Returns whether he is at that now.
 */
function camps(host: BrainHost, ctx: TickContext, id: EntityId, b: Brain): boolean {
  const n = ctx.world.entities.get(id, C.Needs);
  if (n === undefined || !ctx.readers.has('27')) return false;
  const marks = ctx.readers.of<{ campNeeds?(id: EntityId): Readonly<Record<'thirst' | 'hunger' | 'rest', number>> | null }>('27').campNeeds?.(id);
  if (marks === null || marks === undefined) return false;
  const from = ctx.world.services.movement?.tileOf(id) ?? -1;
  const starts = (need: 'thirst' | 'hunger' | 'rest'): boolean => (need === 'rest'
    ? host.activities.start(ctx, id, need, b, host.idleGoal(id), host.dwarfIds(), (tile: TileIndex) => tile === from)
    : host.activities.startFromPack(ctx, id, need, b));
  if (!(['thirst', 'hunger', 'rest'] as const).some((need) => n[need] >= marks[need] && starts(need))) return false;
  if (host.hasJobs && jobIdOf(ctx, id) !== 0) ctx.jobs.interrupt(id, true);
  host.clearIdle(id);
  host.setCombatTarget(id, 0);
  ctx.world.services.movement?.stopWalking(id);
  return true;
}

function startMarch(host: BrainHost, ctx: TickContext, id: EntityId, b: Brain, tile: TileIndex): void {
  if (host.hasJobs && jobIdOf(ctx, id) !== 0) ctx.jobs.interrupt(id, true);
  host.clearIdle(id);
  host.setCombatTarget(id, 0);
  b.behavior = 'march';
  b.activity = MARCHING_ACTIVITY;
  delete b.holds;
  b.targetTile = tile;
}

/**
 * 18 § Cavern monsters, Keep out: whether a dwarf leaves what it is at, no critical need's errand, since that holds it in
 * a cavern that is kept out of or takes it there. A meal or a drink begun below is finished.
 */
function leavesBelow(host: BrainHost, ctx: TickContext, id: EntityId, b: Brain): boolean {
  const shut = keptOutOf(ctx, id);
  if (shut === null || ctx.world.entities.has(id, C.Patient)) return false;
  const at = ctx.world.services.movement?.tileOf(id) ?? -1;
  const need = NEED_NAMES.find((name) => name === host.activities.plans.get(id)?.need);
  const level = need === undefined ? 0 : ctx.world.entities.get(id, C.Needs)?.[need] ?? 0;
  if (need !== undefined && CRITICAL[need] !== undefined && level >= (CRITICAL[need] as number)) return false;
  if (at < 0) return false;
  // Asleep below with no clear way up: he sleeps on, and it is looked for as one who waits looks for it.
  if (need === 'rest' && shut(at) && b.targetTile >= 0 && shut(b.targetTile)) return ctx.tick % WAY_UP_LOOK_TICKS === 0 && ctx.readers.of<ThreatsReader>('18').wayUp(at) >= 0;
  // An errand for a want to a place up here goes on, wherever it leads through.
  if (shut(at)) return b.behavior === 'idle' || ((b.targetTile < 0 || shut(b.targetTile)) && need !== 'hunger' && need !== 'thirst');
  return b.targetTile >= 0 && shut(b.targetTile);
}

/**
 * 18 § Cavern monsters, Keep out: whether the word given now reaches a dwarf at something other than work, so that it comes
 * up by {@link upCall} and not straight past the beast to its bed or its friends. A meal or a drink begun below is finished.
 */
export function calledUp(ctx: TickContext, id: EntityId): boolean {
  const shut = keptOutOf(ctx, id);
  const b = ctx.world.entities.get(id, C.Brain);
  const at = ctx.world.services.movement?.tileOf(id) ?? -1;
  if (shut === null || b === undefined || at < 0 || !shut(at)) return false;
  return b.behavior === 'idle' || b.behavior === 'social' || (b.behavior === 'need' && b.targetTile >= 0 && !shut(b.targetTile));
}

export function select(host: BrainHost, ctx: TickContext, id: EntityId, b: Brain): void {
  if (b.targetTile < 0) b.targetTile = ctx.world.services.movement?.tileOf(id) ?? -1;
  if (leftFight(ctx.world.entities, id)) {
    // 16 § Squads, called back: he goes to be bandaged, whoever is after him.
    host.release?.(id);
    host.setCombatTarget(id, 0);
    if (host.hasJobs && jobIdOf(ctx, id) !== 0) ctx.jobs.interrupt(id, true);
    b.targetTile = patientGoal(ctx, id, b);
    b.behavior = 'patient';
    b.activity = patientActivity(ctx, id, b.targetTile);
    return;
  }
  const civ = !ctx.readers.has('16') || !ctx.readers.of<{ onDuty(id: EntityId): boolean }>('16').onDuty(id);
  // A dwarf off duty stands no watch (T-1176).
  if (civ) {
    delete b.watchSince;
    delete b.watchLeft;
  }
  const threatId = host.threatOf(id);
  let avoidTile = -1;
  if (threatId !== 0 && civ) {
    const threatPos = ctx.world.entities.get(threatId, C.Position);
    const myPos = ctx.world.entities.get(id, C.Position);
    const needs = ctx.world.entities.get(id, C.Needs);
    const critical = needs !== undefined && ranked(needs, true).length > 0;
    const near = threatPos !== undefined && myPos !== undefined && myPos.z === threatPos.z &&
      Math.max(Math.abs(myPos.x - threatPos.x), Math.abs(myPos.y - threatPos.y)) <= THREAT_RADIUS;
    const inside = near && ctx.world.entities.alive(threatId) ? shutAway(ctx, id, threatId, fireTest(ctx)) : null;
    const underAttack = attackedBy(ctx, threatId, id);
    const remembered = host.threatTile?.(id) ?? (threatPos === undefined ? -1 : ctx.world.map.index(threatPos.x, threatPos.y, threatPos.z));
    if (
      !ctx.world.entities.alive(threatId) ||
      !threatPos ||
      !myPos || remembered < 0
    ) {
      host.clearThreat(id);
    } else if (inside !== null) {
      // Shut away from the foe (T-1516): the dwarf does not go out to it, but for a critical need.
      avoidTile = remembered;
      host.release?.(id);
      host.setCombatTarget(id, 0);
      if (b.activity === FIGHTING_ACTIVITY) b.activity = NO_JOB;
      if (!placeInside(ctx, id, inside)) {
        for (const need of needs === undefined ? [] : ranked(needs, true)) {
          if (host.activities.start(ctx, id, need, b, host.idleGoal(id), host.dwarfIds(), inside) ||
            host.activities.start(ctx, id, need, b, host.idleGoal(id), host.dwarfIds())) return;
        }
        if (host.letLie?.(ctx, id) !== true) {
          hide(ctx, id, threatId, b, inside);
          return;
        }
        avoidTile = -1;
      }
    } else if (near && !(b.behavior === 'flee' && critical && !underAttack) &&
      // Whoever bleeds goes to be bandaged once no foe goes for him and none is in sight.
      !(bleeds(ctx, id) && ctx.world.entities.has(id, C.Patient) && !underAttack && !hasHostileInSight(ctx, id))) {
      avoidTile = remembered;
      if (host.caught?.(id) === true && !stillHeld(ctx, threatId, id)) host.release?.(id);
      const caught = host.caught?.(id) === true;
      // A caught civilian runs only by a route its attacker cannot follow.
      // A sheltering civilian whose shelter a party hostile has entered fights it there (T-447).
      if (holdsShelter(ctx, id, threatId)) {
        startFight(host, ctx, id, b, threatId);
        return;
      }
      const fleeGoal = findFleeTile(ctx, id, threatId, caught);
      if (fleeGoal >= 0) {
        if (caught) host.release?.(id);
        if (b.activity === 'Fighting') host.setCombatTarget(id, 0);
        ctx.world.services.movement?.stopWalking(id);
        drivenOff(ctx, b, threatId);
        b.behavior = 'flee';
        b.targetTile = fleeGoal;
        b.activity = 'Fleeing';
        return;
      }
      const expired = b.activity === 'Fighting' && fightExpired(ctx, id, threatId, b);
      if ((!critical || underAttack) && !expired) {
        startFight(host, ctx, id, b, threatId);
        return;
      }
      // Critical needs always leave a civilian fight, even when no resource is available.
      b.activity = NO_JOB;
      if (expired) { leaveFight(host, ctx, id, threatId); avoidTile = -1; }
      host.setCombatTarget(id, 0);
      ctx.world.services.movement?.stopWalking(id);
    } else {
      avoidTile = remembered;
    }
  }
  // One with a fallen dwarf in its arms brings it to its bed first, whatever it needs (17 § Patients and hospitals, *The carry*),
  // and one with a bleeding dwarf's bandage puts it on.
  if (civ && host.hasJobs && (bringsPatient(ctx, id) || bandages(ctx, id))) {
    host.clearIdle(id);
    b.behavior = 'work';
    b.activity = host.jobName(id);
    return;
  }
  const safeTarget = safeTargetOf(ctx, avoidTile, id);

  const alert = ctx.readers.has('16')
    ? ctx.readers.of<{ alert(): string }>('16').alert()
    : ctx.world.fortress.alert;
  if (alert === 'hearth' && civ && !walksToHospital(ctx, id)) {
    const target = ctx.readers.has('19') ? ctx.readers.of<{ retreatTile(id: EntityId): TileIndex }>('19').retreatTile(id) : host.idleGoal(id);
    host.watchShelter?.(id, target < 0);
    if (target >= 0) {
      // T-1178: the shelter holds the dwarf's wants for one stretch of `WATCH_HOURS` at most. The stretch
      // begins when it takes shelter; at its end the dwarf serves its wants, or takes a turn, and comes
      // back to a new one. One that leaves the shelter for a need or a job begins a new one on its return.
      if (b.shelterSince === undefined) b.shelterSince = ctx.tick;
      const stretchOut = ctx.tick - b.shelterSince >= WATCH_TICKS;
      if ((!bringsIn(ctx, id) && leaveShelterForNeed(host, ctx, id, b, target, safeTarget, stretchOut, b.shelterLeft !== true)) ||
        patientCareUnderAlert(host, ctx, id, b)) {
        b.shelterLeft = true;
        return;
      }
      if (b.shelterLeft === true || stretchOut) {
        b.shelterSince = ctx.tick;
        delete b.shelterLeft;
      }
      b.behavior = 'retreat';
      b.targetTile = target;
      b.activity = RETREAT_ACTIVITY;
      return;
    }
  } else host.watchShelter?.(id, false);
  delete b.shelterSince;
  delete b.shelterLeft;

  let patientFighting = false;
  if (ctx.readers.has('17') && ctx.readers.of<HealthReader>('17').isPatient(id)) {
    const conscious = ctx.readers.of<HealthReader>('17').isConscious(id);
    // A soldier on duty fights on while a hostile is in sight, and goes to its bed when the fight is over.
    patientFighting = conscious && !civ && foeKeepsPatient(ctx, id);
    if (conscious && !patientFighting) {
      // Who leaves a fight for his bandage lets go of his foe, or 16 would walk him back to it.
      if (!civ && bleeds(ctx, id)) host.setCombatTarget(id, 0);
      if (patientServesNeed(host, ctx, id, b)) return;
      b.targetTile = patientGoal(ctx, id, b);
      b.behavior = 'patient';
      b.activity = patientActivity(ctx, id, b.targetTile);
      return;
    }
  }

  // 27 § The muster: one called to the depot, to the map's edge or home from it goes there before any work or watch.
  const place = raidTile(ctx, id);
  const call = place < 0 || keptByFoe(ctx, id) ? -1 : place;
  if (call >= 0 && camps(host, ctx, id, b)) return;

  const n = ctx.world.entities.get(id, C.Needs);
  const schedule = ctx.world.entities.get(id, C.Schedule);
  const urgent = host.hasJobs && (ctx.readers.of<JobsReader>('11').hasUrgent(id, NEED_DEFER_PRIORITY) || bringsIn(ctx, id));
  if (n !== undefined) {
    for (const critical of ranked(n, true)) {
      // 27 § The muster: one who grows tired while he waits for the rest of a party lies down where he is.
      const waits = critical === 'rest' && ctx.readers.has('27') && ctx.readers.of<{ waits?(id: EntityId): boolean }>('27').waits?.(id) === true;
      const from = waits ? ctx.world.services.movement?.tileOf(id) ?? -1 : -1;
      // 18 § Cavern monsters, Keep out: what lies below is gone for only when there is none elsewhere.
      const shut = waits ? null : keptOutOf(ctx, id);
      const away = waits ? null : shunned(ctx, id);
      const at = shut === null ? -1 : ctx.world.services.movement?.tileOf(id) ?? -1;
      if ((away !== null && host.activities.start(ctx, id, critical, b, host.idleGoal(id), host.dwarfIds(), (tile: TileIndex) => tile >= 0 && !away(tile), true)) ||
        // Whom the beast keeps from his bed sleeps where he waits.
        (shut !== null && critical === 'rest' && at >= 0 && shut(at) && host.activities.start(ctx, id, critical, b, host.idleGoal(id), host.dwarfIds(), (tile: TileIndex) => tile === at)) ||
        host.activities.start(ctx, id, critical, b, host.idleGoal(id), host.dwarfIds(), ...(waits ? [(tile: TileIndex) => tile === from] : []))) {
        host.setCombatTarget(id, 0);
        if (!civ && b.watchSince !== undefined) b.watchLeft = true;
        if (shut !== null && (critical === 'hunger' || critical === 'thirst') && host.activities.goesPast(ctx, id)) tellPast(ctx, id, b, critical);
        return;
      }
    }
  }

  if (call >= 0) {
    if (!readies(host, ctx, id, b)) startMarch(host, ctx, id, b, call);
    return;
  }
  // *A foe on the way*: a soldier fights it, and anybody else keeps where he is; nobody goes home for a seat meanwhile.
  if (place >= 0) {
    if (host.hasJobs && jobIdOf(ctx, id) !== 0) ctx.jobs.interrupt(id, true);
    // Not `idle`: the board would find him work at home.
    if (civ) ctx.world.services.movement?.stopWalking(id);
    b.behavior = civ ? 'march' : 'duty';
    b.activity = civ ? MARCHING_ACTIVITY : 'On duty';
    b.targetTile = ctx.world.services.movement?.tileOf(id) ?? -1;
    return;
  }

  // 18 § Cavern monsters, Keep out: whoever is below comes up, unless the job it holds lies up here or is a wounded dwarf's.
  if (!host.hasJobs || jobIdOf(ctx, id) === 0) {
    const up = upCall(ctx, id, b);
    if (up >= 0) {
      comeUp(host, ctx, id, b, up);
      return;
    }
  }

  if (!civ) {
    // A soldier on duty steps no job: what it held goes back to the board for somebody else.
    if (host.hasJobs && jobIdOf(ctx, id) !== 0) ctx.jobs.interrupt(id, true);
    const combat = ctx.readers.has('16') ? ctx.readers.of<CombatReader>('16') : undefined;
    // § The midwinter feast: the squads come too, but for a watch at each post.
    if (!patientFighting && host.feast?.(ctx, id, b) === true) {
      host.setCombatTarget(id, 0);
      delete b.watchSince;
      delete b.watchLeft;
      return;
    }
    // Purpose has no errand: a want of it alone gives nothing for duty to hold back.
    // 16 § Squads, up for a raid: only hunger and thirst are served, or while they rest by turns and the squad cannot spare
    // this one, a rest past its hold mark too. One that is worn out has gone to bed above (step 4).
    const asks = raidAsks(ctx, id);
    // A foe inside the doors: hunger, thirst and rest are served past their hold marks, and nothing else is.
    const within = insideAsks(ctx, id);
    const inside = within === 'up' || within === 'near';
    // 16 § Squads, a station: its squad eats, sleeps and sits by turns.
    const posted = !inside && !squadSparesFromStation(ctx, id, alert) && !isMiserable(ctx, id);
    // 16 § Squads, brought in: one who is to carry a wounded soldier in waits for the door, and sees to no want.
    const bears = bringsIn(ctx, id);
    const keptUp = bears || asks === 'up' || inside || posted || ((asks === 'turns' || within === 'turns') && !squadSpares(ctx, id));
    // T-1806: one on duty far below does not climb home for a talk or a seat: he takes them before he sets out.
    const farOff = n !== undefined && LEISURE.some((want) => n[want] >= WANT[want]) && !isMiserable(ctx, id) &&
      host.hasJobs && ctx.readers.of<JobsReader>('11').farFromHall(id);
    const wants = n === undefined || bears ? [] : ranked(n, false).filter((want) => want !== 'purpose' && !(farOff && LEISURE.includes(want)) &&
      (!keptUp || ((want === 'hunger' || want === 'thirst') && !inside && !posted) || ((asks !== 'up' || want !== 'rest') && pastHoldMark(n, want))));
    const sleepWindow = !keptUp && n !== undefined && schedule !== undefined && hourOf(ctx.tick) === schedule.sleepStartHour && n.rest > SLEEP_NEED_MIN;
    // Under an alert every squad is treated as active (16 § Squads). The sight scan runs only
    // when there is a want to hold back and no alert order already holds it; combat keeps its
    // own perception scan and target retention. An order holds a want back only to its hold mark
    // (`HOLD_MARK_SHARE`): past it the soldier serves the need, so a long alert does not keep it
    // at its post until the need is critical.
    // T-1176: and only for a watch of `WATCH_HOURS`. A soldier relieved at its end serves its wants
    // below their marks, or with none takes a turn off its post (`reliefTurn`), and comes back to a
    // new watch; one that left its post for a need starts a new watch on its return.
    const ordered = onWatch(ctx, id, alert);
    // T-1599: at Calm a kill order holds a soldier from when it sets out; hungry or thirsty, it eats and drinks first, but when a beast is at one of ours.
    const first = combat?.squadOf(id)?.orders[0];
    if (ordered && !(first?.kind === 'kill' && first.unasked === true) && alert === 'calm' && b.watchSince === undefined && n !== undefined && !hasHostileInSight(ctx, id)) {
      for (const want of wants) {
        if ((want === 'hunger' || want === 'thirst') && host.activities.start(ctx, id, want, b, host.idleGoal(id), host.dwarfIds(), safeTarget)) {
          host.setCombatTarget(id, 0);
          return;
        }
      }
    }
    if (!ordered) {
      delete b.watchSince;
      delete b.watchLeft;
    } else if (b.watchSince === undefined) b.watchSince = ctx.tick;
    // T-1603: who stands by the squad's wounded begins a watch of its own there.
    const stoodSince = standsBySince(ctx, id);
    if (stoodSince >= 0 && b.watchSince !== undefined && b.watchSince < stoodSince) b.watchSince = stoodSince;
    // T-1555: by turns, and not while a raid is near: a raider on the stair above is out of sight, and all began their watch with the alert.
    let raidMemo: boolean | undefined;
    const raid = (): boolean => (raidMemo ??= raiderNear(ctx, id));
    // 16 § Squads, gathering first: one who has gathered for a hunt goes to no meal and no bed before it, but for a critical need.
    const hunts = ordered && combat?.onTheHunt(id) === true;
    const relieved = ordered && !hunts && ctx.tick - (b.watchSince as number) >= WATCH_TICKS && asks !== 'up' && !inside && squadSpares(ctx, id) && !raid();
    if (ordered && b.watchLeft === true && !relieved) {
      b.watchSince = ctx.tick;
      delete b.watchLeft;
    }
    const squad = combat?.squadOf(id);
    const active = squad?.mode === 'active' || alert !== 'calm';
    // T-1205: a hostile in sight holds the soldier's wants until critical only while it is engaged: it
    // can come at that hostile (walk to it or strike it from where it stands). One it cannot come at
    // (archers across a gap) holds them as an order does, to their hold marks and for one watch, and
    // the soldier serves them from targets outside every such hostile's reach.
    let sight: EntityId[] | undefined;
    const seen = (): EntityId[] => (active ? (sight ??= hostilesInSight(ctx, id)) : []);
    let engagedMemo: boolean | undefined;
    const engaged = (): boolean => (engagedMemo ??= seen().some((h) => canComeAt(ctx, id, h)));
    const pressing = n !== undefined && !hunts && wants.some((want) => pastHoldMark(n, want));
    const dutyHolds = patientFighting || ((wants.length > 0 || sleepWindow) &&
      (((ordered ? !relieved : seen().length > 0) && !pressing) || engaged()));
    if (dutyHolds) {
      b.behavior = 'duty';
      b.activity = 'On duty';
      b.targetTile = ctx.world.services.movement?.tileOf(id) ?? -1;
      return;
    }
    const outOfReach = (): ((tile: TileIndex) => boolean) | undefined => {
      const hostiles = seen();
      return hostiles.length === 0 ? safeTarget
        : (tile: TileIndex): boolean => tile >= 0 && (safeTarget === undefined || safeTarget(tile)) && !inReachOf(ctx, hostiles, tile);
    };
    // § The lingering (T-1616): a soldier that only trains leaves the yard for the hour a lingerer waits for it.
    if (!sleepWindow && !inside && combat?.onlyTrains(id) === true && host.sitWithLingerer?.(ctx, id, b, safeTarget) === true) {
      host.setCombatTarget(id, 0);
      return;
    }
    if (n !== undefined && (wants.length > 0 || sleepWindow)) {
      // T-1555: with a raid near, one that leaves for a need past its mark serves that one, and sits down to no talk on the way.
      const only = ordered && raid();
      if (sleepWindow && (!only || pastHoldMark(n, 'rest')) && host.activities.start(ctx, id, 'rest', b, host.idleGoal(id), host.dwarfIds(), outOfReach())) {
        host.setCombatTarget(id, 0);
        if (ordered) b.watchLeft = true;
        return;
      }
      for (const want of wants) {
        if (only && !pastHoldMark(n, want)) continue;
        if (host.activities.start(ctx, id, want, b, host.idleGoal(id), host.dwarfIds(), outOfReach())) {
          host.setCombatTarget(id, 0);
          if (ordered) b.watchLeft = true;
          return;
        }
      }
    }
    if (relieved) {
      // A soldier in a fight is not relieved until it is over: the hourly look sends it then. It is in
      // a fight while it can come at a hostile in sight, or at the combat target it holds (T-1205).
      const target = combat?.targetOf(id) ?? 0;
      const inFight = engaged() || (target !== 0 && canComeAt(ctx, id, target));
      if (!inFight && b.watchLeft !== true && n !== undefined && reliefTurn(host, ctx, id, b, n, outOfReach())) {
        host.setCombatTarget(id, 0);
        b.watchLeft = true;
        return;
      }
      if (!inFight) {
        b.watchSince = ctx.tick;
        delete b.watchLeft;
      }
    }
    b.behavior = 'duty';
    b.activity = 'On duty';
    b.targetTile = ctx.world.services.movement?.tileOf(id) ?? -1;
    return;
  }

  // § The midwinter feast: before bed, and before any more work.
  if (host.feast?.(ctx, id, b) === true) return;

  if (n !== undefined) {
    const sleepWindow = schedule !== undefined && hourOf(ctx.tick) === schedule.sleepStartHour && n.rest > SLEEP_NEED_MIN;
    if (sleepWindow && host.activities.start(ctx, id, 'rest', b, host.idleGoal(id), host.dwarfIds(), safeTarget)) return;
  }

  if (n !== undefined && !urgent) {
    for (const want of ranked(n, false))
      if (!LEISURE.includes(want) && host.activities.start(ctx, id, want, b, host.idleGoal(id), host.dwarfIds(), safeTarget)) return;
    // 11 § Assignment, *The tile behind*: one who digs far below does not climb home for a talk or a seat with more to dig beside it.
    const digsOn = !isMiserable(ctx, id) && host.hasJobs && ctx.readers.of<JobsReader>('11').digsOn(id);
    if (!digsOn && LEISURE.some((want) => n[want] >= leisureMark(ctx, id, want)) && host.activities.startHallErrand(ctx, id, b, safeTarget)) return;
  }
  if (warmUp(host, ctx, id, b)) return;
  const age = ctx.world.entities.get(id, C.Creature)?.ageTicks ?? ADULT_AGE_YEARS * TICKS_PER_YEAR;
  const child = age < ADULT_AGE_YEARS * TICKS_PER_YEAR;
  if (host.dayOff(id)) { leisureOrIdle(host, ctx, id, b, safeTarget, false); return; }
  if (jobIdOf(ctx, id) !== 0) {
    host.clearIdle(id);
    b.behavior = 'work';
    b.activity = host.jobName(id);
    return;
  }
  const canWork = !ctx.readers.has('17') || ctx.readers.of<{ canWork(id: EntityId): boolean }>('17').canWork(id);
  if (canWork && host.hasJobs && (!child || ctx.readers.of<JobsReader>('11').hasUrgent(id, PRIORITY_MAX))) {
    ctx.jobs.assign(id);
    b.behavior = 'work';
    b.behaviorUntil = ctx.tick;
    return;
  }
  leisureOrIdle(host, ctx, id, b, safeTarget, false);
}

/** 10 § Behavior selection step 5: the longest watch an alert's order holds a soldier at its post, in ticks. */
export const WATCH_TICKS = WATCH_HOURS * TICKS_PER_HOUR;

/**
 * Whether the soldier stands a watch: its squad has an explicit order (`station`, `patrol`, `follow`,
 * `kill`) under a `watchful` or `hearth` alert, the order that holds its wants back (step 5). Under
 * `calm` a kill order does the same (T-1599), while the soldier can go to the creature.
 */
export function onWatch(ctx: TickContext, id: EntityId, alert?: string): boolean {
  if (!ctx.readers.has('16')) return false;
  const combat = ctx.readers.of<CombatReader>('16');
  const squad = combat.squadOf(id);
  // T-1603: standing by the squad's wounded holds a soldier as an order does.
  if (standsBySince(ctx, id) >= 0) return true;
  // 16 § Squads, a duel: so does a captain who has called him out.
  if (ctx.world.entities.get(id, C.Soldier)?.duel !== undefined) return true;
  if ((alert ?? combat.alert()) === 'calm') {
    const order = squad?.orders[0];
    return order?.kind === 'kill' && squad?.stance !== 'hold' && canGoTo(ctx, id, order.targetId);
  }
  return squad !== undefined &&
    (squad.station !== null || (squad.patrol !== null && squad.patrol.length > 0) || squad.orders.length > 0);
}

/**
 * 16 § Squads, up for a raid: what a raid in view asks of the dwarf. A soldier on duty of a squad on `active`, or of any squad
 * under Watch, is up while the hall is fought (`up`), and rests by turns when nobody has been for a while (`turns`).
 */
function raidAsks(ctx: TickContext, id: EntityId): RaidCall {
  if (!ctx.readers.has('16')) return 'none';
  const combat = ctx.readers.of<CombatReader>('16');
  const call = combat.raidCall();
  if (call === 'none' || !combat.onDuty(id)) return 'none';
  return combat.alert() === 'watchful' || combat.squadOf(id)?.mode === 'active' ? call : 'none';
}

/** 16 § Squads, up for a raid: whether the alarm fetches the soldier from what it is at: a bed, unless it is worn out, a talk, a seat, the hearth; not a meal or a drink. */
function alarmFetches(host: BrainHost, ctx: TickContext, id: EntityId, b: Brain): boolean {
  if (b.behavior === 'social') return true;
  const need = b.behavior === 'need' ? host.activities.plans.get(id)?.need : undefined;
  if (need === undefined || need === 'hunger' || need === 'thirst') return false;
  return need !== 'rest' || (ctx.world.entities.get(id, C.Needs)?.rest ?? 0) < (CRITICAL.rest as number);
}

/** 16 § Squads, a foe inside the doors: what it asks of the dwarf, a soldier on duty who can walk to one. */
function insideAsks(ctx: TickContext, id: EntityId): InsideCall {
  return ctx.readers.has('16') ? ctx.readers.of<CombatReader>('16').insideCall(id) : 'none';
}

/**
 * The same: what the soldier leaves for it, or null. A meal, a drink, a talk, a seat and the walk to bed when it is first heard of
 * (`fresh`), and sleep when it comes near (`loud`); nothing that is past its hold mark, and nothing of a patient's.
 */
function leavesForFoe(host: BrainHost, ctx: TickContext, id: EntityId, b: Brain, fresh: boolean, loud: boolean): string | null {
  if (ctx.world.entities.has(id, C.Patient)) return null;
  if (b.behavior === 'social') return fresh ? 'talk' : null;
  const need = b.behavior === 'need' ? host.activities.plans.get(id)?.need : undefined;
  const n = ctx.world.entities.get(id, C.Needs);
  if (need === undefined || n === undefined || pastHoldMark(n, need as NeedName)) return null;
  if (need === 'rest' && liesAsleep(ctx.world.entities, ctx.world.map, id)) return loud ? 'sleep' : null;
  if (!fresh) return null;
  return need === 'rest' ? 'bed' : need === 'hunger' || need === 'thirst' ? need : 'seat';
}

/** Since when the soldier stands by its squad's wounded (16 § Squads, T-1603); -1 while it does not. */
function standsBySince(ctx: TickContext, id: EntityId): number {
  const squad = ctx.readers.has('16') ? ctx.readers.of<CombatReader>('16').squadOf(id) : undefined;
  return squad?.standBy !== undefined && standsBy(ctx.readers, squad, id) ? squad.standBy.since : -1;
}

/** Whether a soldier can set out for a creature: it is on the map, and the soldier can walk to it or it flies. */
function canGoTo(ctx: TickContext, id: EntityId, other: EntityId): boolean {
  const { entities, map } = ctx.world;
  const p = entities.get(id, C.Position);
  const q = entities.get(other, C.Position);
  if (p === undefined || q === undefined || !entities.alive(other)) return false;
  if (entities.get(other, C.Motion)?.movementClass === 'flier' || !ctx.readers.has('pathing')) return true;
  return walksTo(ctx.readers, entities, id, map.index(p.x, p.y, p.z), map.index(q.x, q.y, q.z));
}

/**
 * T-1555: whether the squad can spare the soldier from its post: at least half (`share`) of the squad's members fit to
 * stand, rounded down, are at theirs without it. Relieved all at once, as the alert had begun all their watches,
 * a squad sat at its ale when the raid came.
 */
function squadSpares(ctx: TickContext, id: EntityId, share = 1 / 2): boolean {
  const entities = ctx.world.entities;
  const fit = (ctx.readers.of<CombatReader>('16').squadOf(id)?.members ?? []).filter((m) =>
    entities.alive(m) && !entities.has(m, C.Patient) && entities.get(m, C.Body)?.conscious !== false);
  const posted = fit.filter((m) => m !== id && entities.get(m, C.Brain)?.behavior === 'duty').length;
  return posted >= Math.floor(fit.length * share);
}

/**
 * 16 § Squads, a station: whether the squad can spare the soldier from its station at a calm alert: `STATION_SHARE` of its members
 * fit to stand, rounded down, are at it without him. True for a squad with no station, or one that trains.
 */
function squadSparesFromStation(ctx: TickContext, id: EntityId, alert: string): boolean {
  if (alert !== 'calm' || !ctx.readers.has('16')) return true;
  const squad = ctx.readers.of<CombatReader>('16').squadOf(id);
  if (squad?.mode !== 'active' || squad.station === null) return true;
  return squadSpares(ctx, id, STATION_SHARE);
}

/**
 * T-1555: whether a raid is near the soldier: a hostile of a party, up, not hidden and not a great beast let be, that can walk to it and is
 * within `WATCH_FOE_TILES` steps of way, on any level, in sight or not.
 */
function raiderNear(ctx: TickContext, id: EntityId): boolean {
  const { entities, map } = ctx.world;
  const p = entities.get(id, C.Position);
  if (p === undefined || !ctx.readers.has('pathing')) return false;
  const post = map.index(p.x, p.y, p.z);
  const foes = new Set<TileIndex>();
  for (const h of entities.with(C.Hostile)) {
    const q = entities.get(h, C.Position);
    const hostile = entities.get(h, C.Hostile);
    if (q === undefined || hostile === undefined || hostile.partyId === 0 || hostile.stealthed || hostile.quiet === true || !entities.alive(h)) continue;
    if (Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y), Math.abs(p.z - q.z)) > WATCH_FOE_TILES) continue;
    if ((entities.get(h, C.Creature)?.cagedIn ?? 0) !== 0 || entities.get(h, C.Body)?.conscious === false) continue;
    const at = map.index(q.x, q.y, q.z);
    if (walksTo(ctx.readers, entities, h, at, post)) foes.add(at);
  }
  if (foes.size === 0) return false;
  if (foes.has(post)) return true;
  const steps = ctx.readers.pathing.searchEdges('walker', { faction: entities.get(id, C.Creature)?.faction });
  const seen = new Set<TileIndex>([post]);
  let frontier: TileIndex[] = [post];
  let found = false;
  for (let far = 0; far < WATCH_FOE_TILES && frontier.length > 0; far += 1) {
    const next: TileIndex[] = [];
    for (const tile of frontier) {
      steps(tile, (to) => {
        if (seen.has(to)) return;
        seen.add(to);
        next.push(to);
        if (foes.has(to)) found = true;
      });
      if (found) return true;
    }
    frontier = next;
  }
  return false;
}

/**
 * T-1176: a soldier relieved at the end of its watch with no hunger, thirst or rest over its want
 * takes a turn off its post: a drink or a meal, whichever need stands nearer its want threshold
 * (thirst first on a tie), else a seat in the hearth hall. Rest is not served below its want.
 */
function reliefTurn(host: BrainHost, ctx: TickContext, id: EntityId, b: Brain, n: Needs, safeTarget: ((tile: TileIndex) => boolean) | undefined): boolean {
  const order: NeedName[] = n.thirst - WANT.thirst >= n.hunger - WANT.hunger ? ['thirst', 'hunger'] : ['hunger', 'thirst'];
  for (const need of order) {
    if (host.activities.start(ctx, id, need, b, host.idleGoal(id), host.dwarfIds(), safeTarget)) return true;
  }
  return host.activities.startHallErrand(ctx, id, b, safeTarget);
}

/** First need above its threshold, ordered by excess over the threshold and then needs-table order. */
function ranked(n: Needs, critical: boolean): NeedName[] {
  return NEED_NAMES.filter((name) => {
    const threshold = critical ? CRITICAL[name] : WANT[name];
    return threshold !== undefined && n[name] >= threshold;
  }).sort((a, b) => {
    const ta = critical ? CRITICAL[a] as number : WANT[a];
    const tb = critical ? CRITICAL[b] as number : WANT[b];
    return n[b] - tb - (n[a] - ta) || NEED_NAMES.indexOf(a) - NEED_NAMES.indexOf(b);
  });
}

/**
 * `10` § Behavior selection step 1, fire: a dwarf that stands on a burning tile, or on burnable
 * ground beside one, drops what it is doing and walks to the nearest ground that cannot burn; it
 * selects again there. Water that could drown it is the same flight, to the nearest dry tile.
 * Returns whether the dwarf spent this tick on the flight.
 */
function fleeFire(host: BrainHost, ctx: TickContext, id: EntityId, b: Brain): boolean {
  const movement = ctx.world.services.movement;
  if (movement === null) return false;
  const here = movement.tileOf(id);
  if (here < 0) return false;
  // A `flee` with no threat held is a flight from fire or water (or a dread's, below): a flight from a
  // hostile ends when its threat does. Whose threat is forgotten runs on to its refuge all the same, but for one of a raid.
  const fleeing = b.behavior === 'flee' && host.threatOf(id) === 0 && b.activity !== DREAD_FLEE_ACTIVITY && b.activity !== BLAST_FLEE_ACTIVITY &&
    !(b.activity === FLEEING_ACTIVITY && raidTile(ctx, id) >= 0);
  const burning = fireDanger(ctx, here);
  const drowning = !burning && waterDanger(ctx.world.map, here, movement.walkTarget(id) >= 0);
  const danger = burning || drowning;
  const fromWater = drowning || (fleeing && !burning && b.activity === WATER_FLEE_ACTIVITY);
  if (burning || (fleeing && b.activity === FIRE_FLEE_ACTIVITY)) b.fireFlight = ctx.tick;
  if (fleeing) {
    // One without legs gets to no refuge: his flight is over with the danger.
    const legless = bedridden(ctx.world.entities.get(id, C.Body));
    if (!danger && (b.targetTile < 0 || here === b.targetTile || legless)) {
      if (legless) movement.stopWalking(id);
      b.behavior = 'idle';
      b.activity = NO_JOB;
      b.behaviorUntil = ctx.tick;
      b.targetTile = here;
      return false;
    }
    // Water may have reached the refuge: then it searches again rather than stand there.
    const reachedWet = fromWater && here === b.targetTile;
    if (!reachedWet && b.targetTile >= 0 && movement.walkTo(id, b.targetTile, 'flee', ctx) !== 'unreachable') return true;
  } else if (!danger) return false;
  const refuge = fromWater ? findWaterRefuge(ctx, id, here) : ctx.readers.has('05') ? findFireRefuge(ctx, id, here) : -1;
  if (refuge < 0) {
    if (!fleeing) return false;
    b.behavior = 'idle';
    b.activity = NO_JOB;
    b.behaviorUntil = ctx.tick;
    b.targetTile = here;
    return false;
  }
  if (!fleeing) {
    host.activities.cancel(ctx, id);
    host.setCombatTarget(id, 0);
    if (host.hasJobs && jobIdOf(ctx, id) !== 0) {
      // 11 § Job steps, *Turned back*: it is counted, so that nobody is sent to the same place without end.
      if (ctx.jobs.turnBack === undefined) ctx.jobs.interrupt(id, true);
      else ctx.jobs.turnBack(id, fromWater ? 'water' : 'fire');
    }
  }
  movement.stopWalking(id);
  b.behavior = 'flee';
  b.activity = fromWater ? WATER_FLEE_ACTIVITY : FIRE_FLEE_ACTIVITY;
  b.targetTile = refuge;
  movement.walkTo(id, refuge, 'flee', ctx);
  return true;
}

/**
 * `10` § Behavior selection step 1, a blast: a dwarf standing in a packed charge's fuse zone (03 §
 * Blasting) drops what it is doing, as from a fire, and walks to the nearest tile outside the zone,
 * the zone open to it while it stands inside; it selects again there. A dwarf with no way out stays,
 * and the fuse waits for it. Returns whether the dwarf spent this tick on the walk.
 */
function fleeBlast(host: BrainHost, ctx: TickContext, id: EntityId, b: Brain): boolean {
  const movement = ctx.world.services.movement;
  if (movement === null || !ctx.readers.has('03')) return false;
  const terrain = ctx.readers.of<{ fuseZoneAt(i: TileIndex): number }>('03');
  const here = movement.tileOf(id);
  if (here < 0) return false;
  const zone = terrain.fuseZoneAt(here);
  const fleeing = b.behavior === 'flee' && b.activity === BLAST_FLEE_ACTIVITY;
  if (zone === 0) {
    if (!fleeing) return false;
    b.behavior = 'idle';
    b.activity = NO_JOB;
    b.behaviorUntil = ctx.tick;
    b.targetTile = here;
    return false;
  }
  if (fleeing && b.targetTile >= 0 && terrain.fuseZoneAt(b.targetTile) === 0 && movement.walkTo(id, b.targetTile, 'flee', ctx) !== 'unreachable') return true;
  const refuge = zoneExit(ctx, id, here, zone, terrain);
  if (refuge < 0) return false;
  if (!fleeing) {
    host.activities.cancel(ctx, id);
    host.setCombatTarget(id, 0);
    if (host.hasJobs && jobIdOf(ctx, id) !== 0) ctx.jobs.interrupt(id, true);
  }
  movement.stopWalking(id);
  b.behavior = 'flee';
  b.activity = BLAST_FLEE_ACTIVITY;
  b.targetTile = refuge;
  movement.walkTo(id, refuge, 'flee', ctx);
  return true;
}

/** The nearest tile outside a fuse zone, by legal steps through it (breadth first, ties by index), or -1. */
function zoneExit(ctx: TickContext, id: EntityId, from: TileIndex, zone: number, terrain: { fuseZoneAt(i: TileIndex): number }): TileIndex {
  const creature = ctx.world.entities.get(id, C.Creature);
  const mover = { faction: creature?.faction, size: creature?.sizeClass, zone };
  let frontier = [from];
  const seen = new Set([from]);
  let visited = 0;
  while (frontier.length > 0 && visited < CIVILIAN_FLEE_NODE_LIMIT) {
    const next: TileIndex[] = [];
    for (const tile of frontier) {
      visited += 1;
      if (tile !== from && terrain.fuseZoneAt(tile) === 0) return tile;
      for (const [to] of ctx.readers.pathing.edges(tile, 'walker', mover)) {
        if (seen.has(to)) continue;
        seen.add(to);
        next.push(to);
      }
    }
    frontier = next.sort((a, b) => a - b);
  }
  return -1;
}

/**
 * `10` § Behavior selection, dread: a dwarf under a `flee` effect (25's Dread, or a fearsome blow)
 * drops what it is doing as from a fire and runs from the effect's source by 16's `stepFled`, a
 * soldier on duty too; while it runs its squad does not move it. When the effect ends it selects
 * again. Returns whether the dwarf spent this tick on the flight.
 */
function fleeDread(host: BrainHost, ctx: TickContext, id: EntityId, b: Brain): boolean {
  const movement = ctx.world.services.movement;
  if (movement === null) return false;
  const fleeing = b.behavior === 'flee' && b.activity === DREAD_FLEE_ACTIVITY;
  if (fleeSource(ctx, id) === undefined) {
    if (!fleeing) return false;
    movement.stopWalking(id);
    b.behavior = 'idle';
    b.activity = NO_JOB;
    b.behaviorUntil = ctx.tick;
    b.targetTile = movement.tileOf(id);
    return false;
  }
  if (!fleeing) {
    host.activities.cancel(ctx, id);
    host.setCombatTarget(id, 0);
    if (host.caught?.(id) === true) host.release?.(id);
    if (host.hasJobs && jobIdOf(ctx, id) !== 0) ctx.jobs.interrupt(id, true);
    movement.stopWalking(id);
    b.behavior = 'flee';
    b.activity = DREAD_FLEE_ACTIVITY;
  }
  stepFled(ctx, id, 0);
  // 16 § Fleeing and morale in combat, at bay: a soldier with nowhere to run strikes who stands beside it.
  const soldier = ctx.world.entities.get(id, C.Soldier);
  if (soldier?.onDuty === true && ctx.readers.has('16')) {
    const foe = foeAtBay(ctx, id, ctx.readers.of<CombatReader>('16'));
    if (foe !== soldier.targetId) host.setCombatTarget(id, foe);
  }
  const goal = movement.walkTarget(id);
  b.targetTile = goal >= 0 ? goal : movement.tileOf(id);
  return true;
}

/** `tickDwarf(id)` for the behaviors of M1. */
export function tickDwarf(host: BrainHost, ctx: TickContext, id: EntityId): void {
  const current = ctx.world.entities.get(id, C.Brain);
  if (current === undefined) return;
  if (ctx.readers.has('17') && !ctx.readers.of<{ isConscious(id: EntityId): boolean }>('17').isConscious(id)) {
    host.activities.cancel(ctx, id);
    // A retreat ends with the alert: a dwarf downed while sheltering does not keep it after the alert falls, and
    // chooses afresh on waking.
    if (current.behavior === 'retreat' && ctx.world.fortress.alert !== 'hearth') {
      write(ctx, id, { ...current, behavior: 'idle', activity: NO_JOB, behaviorUntil: ctx.tick });
    }
    return;
  }
  const b: Brain = { ...current };
  const movement = ctx.world.services.movement;
  const interrupted = host.takeInterrupt(id);
  if (fleeFire(host, ctx, id, b)) { write(ctx, id, b); return; }
  if (fleeBlast(host, ctx, id, b)) { write(ctx, id, b); return; }
  if (fleeDread(host, ctx, id, b)) { write(ctx, id, b); return; }
  // 16 § Squads, called back: he turns from his foe at once.
  if (b.behavior !== 'patient' && leftFight(ctx.world.entities, id)) {
    host.activities.cancel(ctx, id);
    movement?.stopWalking(id);
    select(host, ctx, id, b);
    write(ctx, id, b);
    return;
  }
  // 16 § Squads, up for a raid: the alarm wakes who sleeps, and who was kept up chooses afresh when it is over.
  const heard = b.raid;
  const asks = raidAsks(ctx, id);
  if (asks === 'none') delete b.raid;
  else b.raid = asks;
  if (asks === 'up' && heard !== 'up' && alarmFetches(host, ctx, id, b)) {
    host.activities.cancel(ctx, id);
    movement?.stopWalking(id);
    select(host, ctx, id, b);
    write(ctx, id, b);
    return;
  }
  // 16 § Squads, a foe inside the doors: breaks, meals and the walk to bed end, and the noise wakes who sleeps by it.
  const before = b.inside;
  const within = insideAsks(ctx, id);
  if (within === 'none') delete b.inside;
  else b.inside = within;
  const wanted = (within === 'up' || within === 'near') && (raidTile(ctx, id) < 0 || raidFights(ctx, id, within));
  if (wanted && before !== within) {
    const from = leavesForFoe(host, ctx, id, b, before !== 'up' && before !== 'near', within === 'near');
    if (from !== null) {
      host.activities.cancel(ctx, id);
      movement?.stopWalking(id);
      select(host, ctx, id, b);
      write(ctx, id, b);
      const own = ctx.readers.of<CombatReader>('16').calledFor(id);
      ctx.emit({ type: 'SoldierCalled', id, from, ...(own ?? {}) });
      return;
    }
  }
  // 11 § Assignment, *Who brings the bandage* (T-1815): the board gave it one to bring while it idled, ate, slept or sat.
  if (((b.behavior === 'idle' && b.activity !== FIGHTING_ACTIVITY) || b.behavior === 'need' || b.behavior === 'social') && host.hasJobs && bandages(ctx, id)) {
    host.activities.cancel(ctx, id);
    movement?.stopWalking(id);
    select(host, ctx, id, b);
    write(ctx, id, b);
    return;
  }
  // Alert/shelter changes interrupt even a running activity or job; flee still wins in select. An errand
  // to eat or drink at a critical need, or past its hold mark (T-1178), is not one of them: the need
  // overrides the retreat (step 2), and restarting it at every interrupt (a need crossing its want mark)
  // walks the dwarf back and forth.
  const plan = host.activities.plans.get(id);
  const held = ctx.world.entities.get(id, C.Needs);
  const servingPressing = current.behavior === 'need' && plan !== undefined && (plan.need === 'hunger' || plan.need === 'thirst') &&
    held !== undefined && pastHoldMark(held, plan.need);
  if (interrupted && !servingPressing && ctx.world.fortress.alert === 'hearth' && host.threatOf(id) === 0 &&
      (!ctx.readers.has('16') || !ctx.readers.of<{ onDuty(id: EntityId): boolean }>('16').onDuty(id)) &&
      ctx.readers.has('19') && ctx.readers.of<{ retreatTile(id: EntityId): TileIndex }>('19').retreatTile(id) >= 0) {
    host.activities.cancel(ctx, id);
    movement?.stopWalking(id);
    select(host, ctx, id, b);
    write(ctx, id, b);
    return;
  }
  // 27 § The muster: work, a watch, a talk and idling are left for the call; a meal or a sleep begun is finished first.
  if ((b.behavior === 'work' || b.behavior === 'duty' || b.behavior === 'idle' || b.behavior === 'social') && !(host.hasJobs && (bringsPatient(ctx, id) || bandages(ctx, id)))) {
    const call = marchCall(ctx, id);
    if (call >= 0) {
      host.activities.cancel(ctx, id);
      movement?.stopWalking(id);
      if (!readies(host, ctx, id, b)) startMarch(host, ctx, id, b, call);
      write(ctx, id, b);
      return;
    }
  }
  // *Who sets out*: the party goes on to the edge, and who slept meanwhile gets up unless he is too tired yet.
  if (b.behavior === 'need' && b.activity === 'sleep' && ctx.readers.has('27') && (ctx.world.entities.get(id, C.Needs)?.rest ?? 0) < WANT.rest &&
    ctx.readers.of<{ rises?(id: EntityId): boolean }>('27').rises?.(id) === true && marchCall(ctx, id) >= 0) {
    host.activities.cancel(ctx, id);
    select(host, ctx, id, b);
    write(ctx, id, b);
    return;
  }
  // 18 § Cavern monsters, Keep out: who idles, talks or sleeps below leaves it; so does who is on the way down for a want.
  if ((b.behavior === 'idle' || b.behavior === 'social' || b.behavior === 'need') && b.activity !== FIGHTING_ACTIVITY && (leavesBelow(host, ctx, id, b) || (interrupted && !servingPressing && calledUp(ctx, id)))) {
    host.activities.cancel(ctx, id);
    movement?.stopWalking(id);
    select(host, ctx, id, b);
    write(ctx, id, b);
    return;
  }
  let reselect = false;
  if (b.behavior === 'march') {
    const called = interrupted ? -1 : marchCall(ctx, id);
    const up = interrupted || called >= 0 ? -1 : upCall(ctx, id, b);
    const call = called >= 0 ? called : up;
    if (up >= 0) b.activity = belowActivity(b, up === movement?.tileOf(id));
    if (call < 0) reselect = true;
    else if (called >= 0 && camps(host, ctx, id, b)) {
      write(ctx, id, b);
      return;
    } else {
      b.targetTile = call;
      if (movement !== null && movement.tileOf(id) !== call) movement.walkTo(id, call, 'job', ctx);
    }
  } else if (b.behavior === 'need' || b.behavior === 'social') {
    const currentNeed = NEED_NAMES.find((name) => name === host.activities.plans.get(id)?.need);
    const needs = ctx.world.entities.get(id, C.Needs);
    const critical = needs === undefined ? undefined : ranked(needs, true)[0];
    const keepCritical = currentNeed !== undefined && needs !== undefined &&
      CRITICAL[currentNeed] !== undefined && needs[currentNeed] >= (CRITICAL[currentNeed] as number);
    // Rest resumes after the fight; during it only a critical need may keep its activity. A resting
    // patient keeps an errand for a critical hunger or thirst (step 3), and rests when it is served.
    const patientMeal = keepCritical && (currentNeed === 'hunger' || currentNeed === 'thirst') && patientNeedsServing(ctx, id);
    if ((shouldRestPatient(ctx, id) && !patientMeal) || (walksToHospital(ctx, id) && !keepCritical)) {
      host.activities.cancel(ctx, id);
      movement?.stopWalking(id);
      reselect = true;
    } else if (interrupted && host.threatOf(id) !== 0 && (!keepCritical || attackedBy(ctx, host.threatOf(id), id)) &&
        // A dwarf shut away from the foe (T-1516) sleeps, eats or drinks on inside.
        shutAway(ctx, id, host.threatOf(id), fireTest(ctx))?.(b.targetTile) !== true) {
      host.activities.cancel(ctx, id);
      reselect = true;
    } else if (interrupted && critical !== undefined && critical !== currentNeed) {
      host.activities.cancel(ctx, id);
      reselect = true;
    } else reselect = host.activities.step(ctx, id, b);
  } else if (b.behavior === 'retreat') {
    const civ = !ctx.readers.has('16') || !ctx.readers.of<{ onDuty(id: EntityId): boolean }>('16').onDuty(id);
    const alert = ctx.readers.has('16') ? ctx.readers.of<{ alert(): string }>('16').alert() : ctx.world.fortress.alert;
    if (alert !== 'hearth' || !civ || b.targetTile < 0 || (interrupted && host.threatOf(id) !== 0)) {
      reselect = true;
    } else if (walksToHospital(ctx, id) || (host.hasJobs && ctx.readers.of<JobsReader>('11').hasUrgent(id, PRIORITY_MAX))) {
      reselect = true;
    } else {
      // 19 § Hearth alert retreat: a shelter tile a hostile shooter can shoot into is left for one out of its fire.
      if (b.targetTile >= 0 && ctx.readers.has('19') && fireTest(ctx)?.(b.targetTile) === true) {
        const shelter = ctx.readers.of<{ retreatTile(id: EntityId): TileIndex }>('19').retreatTile(id);
        if (shelter < 0) reselect = true;
        else if (shelter !== b.targetTile) {
          b.targetTile = shelter;
          movement?.stopWalking(id);
        }
      }
      if (!reselect && movement !== null && b.targetTile >= 0 && movement.tileOf(id) !== b.targetTile) {
        const result = movement.walkTo(id, b.targetTile, 'flee', ctx);
        if (result === 'unreachable' && ctx.readers.has('19')) {
          b.targetTile = ctx.readers.of<{ retreatTile(id: EntityId): TileIndex }>('19').retreatTile(id);
          if (b.targetTile < 0) reselect = true;
        }
      }
    }
  } else if (b.behavior === 'patient') {
    const isPatient = ctx.readers.has('17') && ctx.readers.of<HealthReader>('17').isPatient(id);
    if (!isPatient || (interrupted && patientNeedsServing(ctx, id))) {
      // A critical hunger or thirst is served on its interrupt, whatever job the patient holds (step 3).
      reselect = true;
    } else if (movement !== null) {
      b.targetTile = patientGoal(ctx, id, b);
      b.activity = patientActivity(ctx, id, b.targetTile);
      const myTile = movement.tileOf(id);
      if (b.targetTile >= 0 && myTile !== b.targetTile && !bedridden(ctx.world.entities.get(id, C.Body))) {
        movement.walkTo(id, b.targetTile, 'job', ctx);
      } else {
        const needs = ctx.world.entities.get(id, C.Needs);
        if (needs !== undefined && needs.rest > 0) {
          needs.rest = Math.max(0, needs.rest - 1);
        }
      }
    }
  } else if (b.behavior === 'duty') {
    const civ = !ctx.readers.has('16') || !ctx.readers.of<{ onDuty(id: EntityId): boolean }>('16').onDuty(id);
    // Off duty, or admitted as a patient with no hostile in sight: the soldier selects again.
    if (civ || shouldRestPatient(ctx, id) || (heard !== undefined && heard !== asks) || (before !== undefined && before !== within && !wanted)) {
      reselect = true;
    }
  } else if (b.behavior === 'work') {
    const civ = !ctx.readers.has('16') || !ctx.readers.of<{ onDuty(id: EntityId): boolean }>('16').onDuty(id);
    if ((interrupted && host.threatOf(id) !== 0) || !civ) {
      reselect = true;
    } else if (jobIdOf(ctx, id) !== 0) {
      host.clearIdle(id);
      // Step 7: the hour that finds it chilled at its work sends it to warm up, unless a want is served first.
      if (interrupted && chilled(b)) { select(host, ctx, id, b); write(ctx, id, b); return; }
      b.activity = host.jobName(id);
      ctx.jobs.stepWorker(id, ctx);
      reselect = jobIdOf(ctx, id) === 0;
    } else if (!(host.hasJobs && ctx.jobs.isQueued(id))) {
      // 11 answered and had nothing for this dwarf. One with a shelter goes back to it, and sits down to no talk out of it.
      if (sheltersNow(ctx, id)) reselect = true;
      else leisureOrIdle(host, ctx, id, b, safeTargetOf(ctx, host.threatTile?.(id) ?? -1, id),
        host.hasJobs && ctx.readers.of<JobsReader>('11').hasWork(id));
    }
  } else if (b.behavior === 'flee') {
    const threatId = host.threatOf(id);
    const threatPos = threatId !== 0 ? ctx.world.entities.get(threatId, C.Position) : undefined;
    const myPos = ctx.world.entities.get(id, C.Position);
    const threatGone = threatId === 0 || !ctx.world.entities.alive(threatId) || !threatPos || !myPos ||
      (host.threatTile !== undefined && host.threatTile(id) < 0) ||
      // 27 § The muster, *A foe on the way*: one of a raid runs no farther than out of its sight.
      (raidTile(ctx, id) >= 0 && !hasHostileInSight(ctx, id)) ||
      // Called to duty as he runs: the flight was a civilian's, and 16 walks him to the foe meanwhile.
      (ctx.readers.has('16') && ctx.readers.of<{ onDuty(id: EntityId): boolean }>('16').onDuty(id));
    if (threatGone) {
      host.clearThreat(id);
      reselect = true;
    } else if (movement !== null) {
      const myTile = movement.tileOf(id);
      if (myTile === b.targetTile || b.targetTile < 0) {
        // One in hiding looks again at each threat scan, and every `HIDE_LOOK_TICKS` between.
        reselect = b.activity !== HIDING_ACTIVITY || interrupted || ctx.tick >= b.behaviorUntil;
      } else {
        const outcome = movement.walkTo(id, b.targetTile, 'flee', ctx);
        if (outcome === 'unreachable') {
          const nextFleeTile = findFleeTile(ctx, id, threatId);
          if (nextFleeTile >= 0) {
            b.targetTile = nextFleeTile;
            movement.walkTo(id, nextFleeTile, 'flee', ctx);
          } else {
            reselect = true;
          }
        }
      }
    }
  } else if (b.behavior === 'idle') {
    if (b.activity === 'Fighting') {
      const threatId = host.threatOf(id);
      const threatPos = threatId !== 0 ? ctx.world.entities.get(threatId, C.Position) : undefined;
      const myPos = ctx.world.entities.get(id, C.Position);
      const threatGone = threatId === 0 || !ctx.world.entities.alive(threatId) || !threatPos || !myPos ||
        myPos.z !== threatPos.z || Math.max(Math.abs(myPos.x - threatPos.x), Math.abs(myPos.y - threatPos.y)) > THREAT_RADIUS;
      if (threatGone) {
        host.clearThreat(id);
        host.setCombatTarget(id, 0);
        b.activity = NO_JOB;
        reselect = true;
      } else if (host.caught?.(id) === true && !stillHeld(ctx, threatId, id)) {
        // The attacker broke off or fled: the civilian stops fighting and selects again.
        host.release?.(id);
        host.setCombatTarget(id, 0);
        b.activity = NO_JOB;
        reselect = true;
      } else {
        const caught = host.caught?.(id) === true;
        const shut = shutAway(ctx, id, threatId, fireTest(ctx)) !== null;
        const escapeTile = shut || holdsShelter(ctx, id, threatId) ? -1 : findFleeTile(ctx, id, threatId, caught);
        if (shut) {
          reselect = true;
        } else if (escapeTile >= 0) {
          if (caught) host.release?.(id);
          host.setCombatTarget(id, 0);
          b.behavior = 'flee';
          b.targetTile = escapeTile;
          b.activity = 'Fleeing';
          movement?.stopWalking(id);
        } else {
          const needs = ctx.world.entities.get(id, C.Needs);
          const critical = needs !== undefined && ranked(needs, true).length > 0;
          if (fightExpired(ctx, id, threatId, b)) {
            leaveFight(host, ctx, id, threatId);
            host.setCombatTarget(id, 0);
            movement?.stopWalking(id);
            b.activity = NO_JOB;
            reselect = true;
          } else if (critical && !attackedBy(ctx, threatId, id)) {
            host.setCombatTarget(id, 0);
            movement?.stopWalking(id);
            reselect = true;
          }
        }
      }
    } else {
      const civ = !ctx.readers.has('16') || !ctx.readers.of<{ onDuty(id: EntityId): boolean }>('16').onDuty(id);
      // Without an idle anchor, "stay" follows the current position (including a teleport or
      // movement requested by another controller); it is not a return-to-spawn goal.
      if (movement !== null && movement.tileOf(id) !== b.targetTile &&
          movement.walkTarget(id) !== b.targetTile && host.idleGoal(id) < 0) {
        b.targetTile = movement.tileOf(id);
      }
      // One warming up is back at work when it is warm, not when work is there (step 7).
      const warming = b.activity === WARMING_ACTIVITY && chilled(b);
      const hasWork = !warming && host.hasJobs && !host.dayOff(id) && ctx.readers.of<JobsReader>('11').hasWork(id);
      const onDuty = !civ;
      if (ctx.tick >= b.behaviorUntil || hasWork || onDuty) {
        reselect = true;
      } else if (movement !== null && b.targetTile >= 0 && movement.tileOf(id) !== b.targetTile) {
        movement.walkTo(id, b.targetTile, 'wander', ctx);
      }
    }
  } else {
    reselect = true;
  }
  if (reselect || (interrupted && b.behavior !== 'need' && jobIdOf(ctx, id) === 0)) select(host, ctx, id, b);
  write(ctx, id, b);
}
