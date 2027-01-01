/**
 * Job steps: `02-systems/11-jobs-and-labor.md` § Job steps and `algorithms/jobs-and-hauling.md`
 * § Job steps (driven by 10 through `jobs.stepWorker`).
 *
 * ```
 * claimed → fetching (tool, inputs) → travelling → working → completing → done
 * ```
 *
 * Work is counted as effort (D-055): `(100 + SKILL_TIME_BONUS_PERCENT × skill) × productivity`
 * per tick against `baseTicks × 100 × 100`, so a job takes exactly its documented time; a pick or an
 * axe scales it by its metal's `toolMult` (T-828), iron's leaving it as it is.
 */

import { TICKS_PER_DAY } from '@core/constants';
import { C } from '@core/components';
import { crowdEffort } from '@core/crowding';
import type { TickContext } from '@core/system';
import type { BuildingsReader } from '@systems/buildings';
import { grantXp } from '@systems/dwarves';
import { wasKilled } from '@systems/health/tick';
import { bedridden } from '@systems/health/wounds';
import { PERCEPTION_RADIUS } from '@systems/combat/constants';
import { itemEffect } from '@systems/items/item-effects';
import { AMMO_FETCH, BUTCHER_TICKS, CARRY_MAX_SIZE, CORPSE_WAIT_TICKS, HUNT_ASIDE_LOOK_TICKS, HUNT_ASIDE_STEPS, HUNT_GIVE_UP_TICKS, HUNT_HELD_TICKS } from '@systems/foraging/constants';
import type { EntityId, TileIndex } from '@core/types';
import { effortPerTick, effortRequired, estDistance, progressOf } from './assign';
import { CARRY_PATIENT, isLifted, type JobBoard } from './board';
import { dropHeldToolBeforeEquip } from './items-adapter';
import { SKILL_TIME_BONUS_PERCENT } from './constants';
import { IRON_TOOL_PERMILLE } from './tool-pace';
import type { Job } from './state';

/** The work time of a job in hundredths of a tick: the producer's, or the type's numeric `baseTicks`. */
export function workCentiTicks(board: JobBoard, job: Job): number {
  const producer = board.producers.find((p) => p.id === job.producer);
  const fromProducer = producer?.workCentiTicks?.(job);
  if (fromProducer !== undefined) return fromProducer;
  const base = board.typeRow(job).baseTicks;
  return typeof base === 'number' ? base * 100 : 100;
}

/** Another worker has the thing in its arms: it is where he is, and nobody takes it from him as he goes by. */
function inOthersArms(board: JobBoard, itemId: EntityId, workerId: EntityId): boolean {
  const holder = board.world.entities.get(itemId, C.Item)?.carriedBy ?? 0;
  return holder !== 0 && holder !== workerId && board.workerOf(holder).carrying === itemId;
}

/** The next input item still to fetch, or 0. */
function nextUndelivered(job: Job): EntityId {
  for (const input of job.inputs) {
    for (const it of input.reserved) if (!input.delivered.includes(it)) return it;
  }
  return 0;
}

function pendingWork(job: Job): boolean {
  const tool = job.data['toolToFetch'];
  const ammo = job.data['ammoToFetch'];
  return (typeof tool === 'number' && tool !== 0) || (typeof ammo === 'number' && ammo !== 0) || nextUndelivered(job) !== 0;
}

/**
 * Where fetched inputs go: the producer's delivery tile, the work tile, or, for an `adjacent` job
 * whose site cannot be stood on (a wall over open space), the worker's stand tile.
 */
function deliveryTile(board: JobBoard, job: Job, workerId: EntityId): TileIndex {
  const d = job.data['deliveryTile'];
  // Under water nobody stops to put a thing down: it goes to the stand tile, as for a site that cannot be stood on.
  if (typeof d === 'number' && !(job.workTile === 'adjacent' && board.sunk(d))) return d;
  if (typeof job.workTile === 'number') return job.workTile;
  if (job.workTile === 'adjacent') return chooseStand(board, job, workerId);
  return board.anchorTile(job);
}

/**
 * The stand tile for `travelling`: `t = nearest walkable 8-neighbor of target with the worker's
 * label` for `adjacent` (nearest by estimated distance from the worker, ties by tile index), of the
 * tiles the job's producer would have it finished from, when it minds.
 */
export function chooseStand(board: JobBoard, job: Job, workerId: EntityId): TileIndex {
  const kept = job.data['standTile'];
  const reached = board.reachableStands(job, workerId);
  if (typeof kept === 'number' && reached.includes(kept)) return kept;
  if (reached.length === 0) return -1;
  const stands = board.finishingStands(job, workerId) ?? reached;
  if (typeof kept === 'number' && stands.includes(kept)) return kept;
  const best = nearestStand(board, workerId, stands);
  job.data['standTile'] = best;
  return best;
}

/** The nearest of some stands to the worker, by estimated distance, ties by tile index. */
function nearestStand(board: JobBoard, workerId: EntityId, stands: readonly TileIndex[]): TileIndex {
  const map = board.world.map;
  const from = map.unpack(board.workerTile(workerId));
  let best = stands[0] as TileIndex;
  let bestD = estDistance(from, map.unpack(best));
  for (let k = 1; k < stands.length; k += 1) {
    const t = stands[k] as TileIndex;
    const d = estDistance(from, map.unpack(t));
    if (d < bestD) {
      best = t;
      bestD = d;
    }
  }
  return best;
}

/**
 * No stand tile shares the worker's label, or none is a tile a fortress walker may enter (a burning
 * work tile the labels still join to the worker): no walk was tried, so the job is blocked
 * `unreachable` without the memory of a failed walk, and its periodic retry reopens it (T-537).
 */
function unclaimNoStand(board: JobBoard, job: Job): void {
  board.unclaim(job, 'unreachable', null);
}

/**
 * § Hauling, *An armful for the depot*: the worker, with the first good in his arms, goes for the next that he takes along;
 * false when he has them all. One that he cannot get at is left for another haul.
 */
function fetchAlong(board: JobBoard, job: Job, workerId: EntityId, ctx: TickContext): boolean {
  const next = board.armful(job).find((o) => board.world.entities.get(o.target.ref, C.Item)?.carriedBy !== workerId);
  if (next === undefined) return false;
  const lies = board.items.tileOf(next.target.ref);
  const at = lies < 0 || board.sunk(lies) ? -1 : board.fetchTile(lies, workerId);
  if (at >= 0 && at === board.workerTile(workerId)) board.items.pickUp(next.target.ref, workerId);
  else if (at < 0 || board.movement === null || board.movement.walkTo(workerId, at, 'job', ctx) === 'unreachable') board.leaveAlong(next);
  return true;
}

/** `jobs.stepWorker(id, ctx)`. */
export function stepWorker(board: JobBoard, workerId: EntityId, ctx: TickContext): void {
  const worker = board.workerOf(workerId);
  if (worker.jobId === 0) return;
  const job = board.jobs.get(worker.jobId);
  if (job === undefined || job.workerId !== workerId) {
    board.setWorker(workerId, { jobId: 0, phase: 0 });
    return;
  }
  // A worker that is down (unconscious, or with no tile: a dwarf a cage trap caught, 19) keeps no job:
  // it goes back to the board as an interrupted job does, progress kept (T-537, T-573).
  if (board.releaseDown(workerId)) return;
  // § Job steps, interruptions (T-660): a critical need waited for the input in hand to be put down.
  if (job.data['interruptOnDelivery'] === true && worker.carrying === 0) {
    board.interrupt(workerId, true);
    return;
  }
  const jobType = board.typeId(job);
  if (jobType === 'hunt' && job.state !== 'claimed' && job.state !== 'fetching') {
    stepHunt(board, job, workerId, ctx);
    return;
  }
  if (jobType === CARRY_PATIENT && !stepCarry(board, job, workerId, ctx)) return;
  const movement = board.movement;
  switch (job.state) {
    case 'claimed':
      job.state = pendingWork(job) ? 'fetching' : 'travelling';
      board.setWorker(workerId, { phase: 0 });
      return;
    case 'fetching': {
      const toolId = job.data['toolToFetch'];
      const ammoId = job.data['ammoToFetch'];
      const target = typeof toolId === 'number' && toolId !== 0 ? toolId
        : typeof ammoId === 'number' && ammoId !== 0 ? ammoId : nextUndelivered(job);
      if (target === 0) {
        job.state = 'travelling';
        return;
      }
      const carrying = board.workerOf(workerId).carrying;
      if (carrying === 0 && inOthersArms(board, target, workerId)) {
        board.unclaim(job, 'missing_input');
        return;
      }
      if (carrying === 0) {
        const lies = board.items.tileOf(target);
        // The water has risen over it since it was reserved: he turns round here, and does not wade to it first.
        if (board.sunk(lies)) {
          board.turnBack(workerId, 'water');
          return;
        }
        const at = board.fetchTile(lies, workerId);
        if (at === board.workerTile(workerId)) {
          if (target === toolId) {
            dropHeldToolBeforeEquip(board, ctx, workerId);
            board.items.equip(workerId, target);
            board.setWorker(workerId, { toolId: target });
            // Held now: the fetch reservation ends; the worker keeps the tool after the job (11 § Assignment).
            board.releaseItem(target, job.id);
            delete job.data['toolToFetch'];
            ctx.emit({ type: 'ToolEquipped', dwarfId: workerId, itemId: target });
          } else if (target === ammoId) {
            // The launcher's ammunition is carried beside it and kept after the job.
            board.items.equip(workerId, target);
            board.releaseItem(target, job.id);
            delete job.data['ammoToFetch'];
          } else {
            board.items.pickUp(target, workerId);
            board.setWorker(workerId, { carrying: target });
            board.takeAlong(job, workerId, lies);
          }
        } else if (movement === null || movement.walkTo(workerId, at, 'job', ctx) === 'unreachable') {
          board.unclaim(job, 'unreachable', at, target);
        }
      } else if (fetchAlong(board, job, workerId, ctx)) {
        return;
      } else {
        const dest = deliveryTile(board, job, workerId);
        if (dest < 0) {
          unclaimNoStand(board, job);
        } else if (board.workerTile(workerId) === dest) {
          board.items.dropAt(carrying, dest);
          for (const input of job.inputs) if (input.reserved.includes(carrying)) input.delivered.push(carrying);
          board.setWorker(workerId, { carrying: 0 });
        } else if (movement === null || movement.walkTo(workerId, dest, 'job', ctx) === 'unreachable') {
          board.unclaim(job, 'unreachable', dest);
        }
      }
      if (job.state === 'fetching' && !pendingWork(job) && board.workerOf(workerId).carrying === 0) job.state = 'travelling';
      return;
    }
    case 'travelling': {
      const stand = chooseStand(board, job, workerId);
      if (stand < 0) {
        if (board.sunkStand(job) >= 0) board.turnBack(workerId, 'water');
        else unclaimNoStand(board, job);
        return;
      }
      if (board.workerTile(workerId) === stand) {
        // 17 § Patients and hospitals: one in a carrier's arms is bandaged on the way, and has its other care in its bed.
        if (job.producer === 'health' && jobType !== CARRY_PATIENT && jobType !== 'stop_bleeding' && board.carrierOf(job.target.ref) !== 0) return;
        movement?.stopWalking(workerId);
        job.state = 'working';
        ctx.emit({ type: 'JobStarted', jobId: job.id, jobType: board.typeId(job), workerId, target: job.target.ref });
        return;
      }
      if (movement === null || movement.walkTo(workerId, stand, 'job', ctx) === 'unreachable') {
        board.unclaim(job, 'unreachable', stand);
      }
      return;
    }
    case 'working': {
      const required = effortRequired(workCentiTicks(board, job));
      // 22 § Crowding: the crowd on the worker's tile slows the tick's work. T-828: a pick or an
      // axe works at its metal's pace (iron's 1000 leaves the effort exactly as it was).
      const own = effortPerTick(SKILL_TIME_BONUS_PERCENT, board.skillFor(workerId, job), board.productivity(workerId));
      const paced = Math.floor((own * board.toolPermille(workerId, job)) / IRON_TOOL_PERMILLE);
      const done = (typeof job.data['effort'] === 'number' ? (job.data['effort'] as number) : 0) +
        crowdEffort(paced, movement?.crowdPercentAt(board.workerTile(workerId)) ?? 100);
      if (done >= required) {
        // F-17b: before the producer consumes, every delivered input must still be this job's.
        if (!board.revalidateDelivered(job)) {
          job.data['effort'] = required;
          job.progress = progressOf(required, required) - 1;
          board.refetch(job, workerId);
          return;
        }
        const producer = board.producers.find((p) => p.id === job.producer);
        // The work is done but the producer holds completion back (a creature on a wall's tile).
        if (producer?.canComplete?.(job) === false) {
          job.data['effort'] = required;
          job.progress = progressOf(required, required) - 1;
          // T-1156: a wait the producer bounds (an animal that cannot come to the workshop) gives the job
          // back when it runs out, its work kept, so the worker is not held at it for days.
          const wait = producer.completeWait?.(job);
          if (wait !== undefined) {
            const since = typeof job.data['completeWaitSince'] === 'number' ? job.data['completeWaitSince'] as number : ctx.tick;
            job.data['completeWaitSince'] = since;
            if (ctx.tick - since >= wait.ticks) {
              delete job.data['completeWaitSince'];
              board.unclaim(job, wait.reason, null);
              return;
            }
          }
          if (producer.waitsOff?.(job, board.workerTile(workerId)) === true) {
            const free = (t: TileIndex): boolean => producer.waitsOff?.(job, t) !== true;
            const near = board.reachableStands(job, workerId).filter(free);
            const off = near.length === 0 ? near : board.finishingStands(job, workerId)?.filter(free) ?? near;
            if (off.length > 0) {
              job.data['standTile'] = nearestStand(board, workerId, off);
              job.state = 'travelling';
            }
          }
          return;
        }
        delete job.data['completeWaitSince'];
        // What was built since the stand was chosen may have made it the wrong side: the worker goes round first.
        const finish = board.finishingStands(job, workerId);
        if (finish !== null && !finish.includes(board.workerTile(workerId))) {
          job.data['effort'] = required;
          job.progress = progressOf(required, required) - 1;
          delete job.data['standTile'];
          job.state = 'travelling';
          return;
        }
      }
      job.data['effort'] = done;
      job.progress = progressOf(done, required);
      if (job.data['clearTicks'] !== undefined) board.producers.find((p) => p.id === job.producer)?.onWorkTick?.(job, done, required);
      if (done < required) return;
      job.state = 'completing';
      complete(board, job, workerId, ctx);
      return;
    }
    case 'completing':
      complete(board, job, workerId, ctx);
      return;
    case 'open':
    case 'blocked':
    case 'cancelled':
    case 'done':
      board.setWorker(workerId, { jobId: 0, phase: 0 });
      return;
    default:
      return;
  }
}

/**
 * `completing`: `producer(job).onComplete(job, ctx)`; release the reservations of consumed inputs;
 * `done`; the worker becomes free; `JobCompleted`. Experience is 10's, on `JobCompleted`.
 */
function complete(board: JobBoard, job: Job, workerId: EntityId, ctx: TickContext): void {
  const producer = board.producers.find((p) => p.id === job.producer);
  producer?.onComplete?.(job, ctx);
  board.releaseReservations(job);
  // § Hauling, *An armful for the depot*: what he brought along is delivered with it, each good by its own haul.
  const armful = board.armful(job);
  for (const other of armful) {
    board.items.dropAt(other.target.ref, board.workerTile(workerId));
    producer?.onComplete?.(other, ctx);
    board.releaseReservations(other);
    other.state = 'done';
    other.progress = 1000;
    board.finish(other);
  }
  job.state = 'done';
  job.progress = 1000;
  board.setWorker(workerId, { jobId: 0, phase: 0 });
  board.finish(job);
  board.dug(job, workerId);
  const event = { type: 'JobCompleted' as const, jobId: job.id, jobType: board.typeId(job), workerId, target: job.target.ref };
  ctx.emit(event);
  producer?.onJobEvent?.(event);
  for (const other of armful) {
    const also = { ...event, jobId: other.id, target: other.target.ref };
    ctx.emit(also);
    producer?.onJobEvent?.(also);
  }
}

/**
 * 17 § Patients and hospitals: the carry of a fallen dwarf. The carrier walks to the patient, takes it up at
 * once and walks to the bed with it, the patient on the carrier's tile; the job's work is laying it in the bed.
 * It waits while a medic bandages the patient, before the lift and on the way. True when the ordinary step
 * goes on from here: the walk to either, and the work at the bed.
 */
function stepCarry(board: JobBoard, job: Job, workerId: EntityId, ctx: TickContext): boolean {
  const patient = job.target.ref;
  const entities = board.world.entities;
  // Awake with a leg to stand on, or a patient no more: it is let down, and walks.
  const body = entities.get(patient, C.Body);
  if (!entities.has(patient, C.Patient) || (body?.conscious !== false && !bedridden(body))) {
    board.cancel(job.id, 'need_cleared');
    return false;
  }
  if (job.state === 'claimed') return true;
  if (!isLifted(job)) {
    if (board.workerTile(workerId) !== chooseStand(board, job, workerId)) return true;
    if (board.beingBandaged(patient)) return false;
    board.movement?.stopWalking(workerId);
    board.lift(job);
  }
  const bed = board.carryBed(job);
  if (board.workerTile(workerId) === bed) return true;
  job.state = 'travelling';
  if (board.beingBandaged(patient)) return false;
  // The walk starts on the lift's own tick: in wading water a dwarf that stands still leaves (10 § Behavior selection).
  const walked = board.movement?.walkTo(workerId, bed, 'job', ctx) ?? 'unreachable';
  if (walked === 'unreachable') board.unclaim(job, 'unreachable', bed);
  else board.bringAlong(job);
  return false;
}

function stepHunt(board: JobBoard, job: Job, workerId: EntityId, ctx: TickContext): void {
  const entities = board.world.entities;
  const map = board.world.map;
  const targetId = typeof job.data['animal'] === 'number' ? job.data['animal'] as EntityId : job.target.ref;
  const movement = board.movement;

  // 09 § Hunting: a quarry gone without dying (it fled off the map) got away: no kill, no corpse to wait for.
  if (!entities.alive(targetId) && typeof job.data['diedTick'] !== 'number') {
    // T-1793: struck dead and off the map in the same tick; the death is read at the end of this one, and it is a kill.
    if (wasKilled(entities, targetId)) return;
    ctx.emit({ type: 'HuntAbandoned', hunterId: workerId, targetId, reason: 'escaped',
      species: typeof job.data['preySpecies'] === 'number' ? job.data['preySpecies'] : 0 });
    board.cancel(job.id, 'target_gone');
    return;
  }

  // 09 § Hunting: a quarry caught in a cage (19) is hunted no more.
  if ((entities.get(targetId, C.Creature)?.cagedIn ?? 0) !== 0) {
    board.cancel(job.id, 'target_gone');
    return;
  }

  // Case 1: Target is dead -> haul corpse to butcher's workshop
  if (!entities.alive(targetId)) {
    if (!job.data['killEmitted']) {
      job.data['killEmitted'] = true;
      ctx.emit({ type: 'HuntKill', hunterId: workerId, targetId, targetSpecies: typeof job.data['preySpecies'] === 'number' ? job.data['preySpecies'] : 0 });
      grantXp(entities, ctx.registry, workerId, 'hunting', 15, (e) => ctx.emit(e));
    }

    // 09 § Hunting: the corpse is the quarry's own, which 11 learns from `CorpseCreated` (13 makes it
    // on its next tick). The hunter waits `CORPSE_WAIT_TICKS` from the death for it and takes no other corpse.
    const corpseId = typeof job.data['corpseId'] === 'number' ? (job.data['corpseId'] as number) : 0;
    if (corpseId === 0) {
      if (ctx.tick - (job.data['diedTick'] as number) >= CORPSE_WAIT_TICKS) complete(board, job, workerId, ctx);
      return;
    }
    if (!entities.alive(corpseId)) {
      complete(board, job, workerId, ctx);
      return;
    }

    const buildings = board.readers.has('14') ? board.readers.of<BuildingsReader>('14') : null;
    const workshops = buildings ? buildings.byType('butcher') : [];
    const builtWorkshop = workshops.find((id: EntityId) => buildings?.get(id)?.state === 'built');
    const destTile = builtWorkshop !== undefined ? (buildings?.get(builtWorkshop)?.origin ?? -1) : -1;

    const workerTile = board.workerTile(workerId);
    const carrying = board.workerOf(workerId).carrying;

    if (carrying === corpseId) {
      if (destTile >= 0) {
        if (workerTile === destTile) {
          board.items.dropAt(corpseId, destTile);
          board.setWorker(workerId, { carrying: 0 });
          complete(board, job, workerId, ctx);
          return;
        }
        if (movement === null || movement.walkTo(workerId, destTile, 'job', ctx) === 'unreachable') {
          board.items.dropAt(corpseId, workerTile);
          board.setWorker(workerId, { carrying: 0 });
          complete(board, job, workerId, ctx);
        }
      } else {
        board.items.dropAt(corpseId, workerTile);
        board.setWorker(workerId, { carrying: 0 });
        complete(board, job, workerId, ctx);
      }
      return;
    }

    // Not carrying yet
    const corpseTile = board.items.tileOf(corpseId);
    if (corpseTile < 0 || inOthersArms(board, corpseId, workerId)) {
      complete(board, job, workerId, ctx);
      return;
    }
    if (workerTile === corpseTile) {
      // 09 § Hunting: a corpse too big to carry is butchered where it lies, and 09 makes the products
      // when the job completes (`fieldButcher`); one that is not butchered at all is left there.
      const corpse = entities.get(corpseId, C.Corpse);
      if ((corpse?.weight ?? 0) > CARRY_MAX_SIZE) {
        const row = ctx.registry.table<{ id: string; flags: Readonly<Record<string, boolean>> }>('creatures').byIndex(corpse?.species ?? 0);
        if (row?.flags['butcherable'] !== true) {
          complete(board, job, workerId, ctx);
          return;
        }
        const worked = (typeof job.data['fieldWork'] === 'number' ? job.data['fieldWork'] as number : 0) + 1;
        job.data['fieldWork'] = worked;
        if (worked >= BUTCHER_TICKS) {
          job.data['fieldButcher'] = corpseId;
          complete(board, job, workerId, ctx);
        }
        return;
      }
      board.items.pickUp(corpseId, workerId);
      board.setWorker(workerId, { carrying: corpseId });
      return;
    }
    if (movement === null || movement.walkTo(workerId, corpseTile, 'job', ctx) === 'unreachable') {
      complete(board, job, workerId, ctx);
    }
    return;
  }

  // Case 2: Target is alive
  if (!board.items.hasTool(workerId, 'ranged')) {
    const held = board.items.heldTool?.(workerId, 'ranged') ?? 0;
    // `09` § Hunting: a hunter whose quiver runs dry fetches more of its launcher's ammunition within
    // reach, loose or stocked (its own spent bolts among them), as it did before the hunt, and hunts on.
    const kit = held === 0 ? null : board.items.findRangedKit?.(workerId, board.workerTile(workerId)) ?? null;
    if (kit !== null && kit.launcher === 0 && kit.ammo !== 0) {
      const ammo = board.items.limitStack?.(kit.ammo, AMMO_FETCH) ?? kit.ammo;
      board.items.reserve(ammo, job.id);
      job.data['ammoToFetch'] = ammo;
      job.state = 'fetching';
      return;
    }
    // `09` § Hunting: the reason is what the hunter lacks, its launcher or ammunition for the launcher it holds.
    const reason = held === 0 ? 'no_weapon' : 'no_ammo';
    ctx.emit({ type: 'HuntAbandoned', hunterId: workerId, targetId, reason });
    board.unclaim(job, 'no_tool');
    return;
  }

  if (!job.data['huntStarted']) {
    job.data['huntStarted'] = true;
    ctx.emit({ type: 'HuntStarted', hunterId: workerId, targetId });

    for (const petId of entities.with(C.Tame)) {
      const tame = entities.get(petId, C.Tame);
      if (tame && (tame.petOf === workerId || tame.assignedTo === workerId) && tame.trained === 'hunting') {
        board.world.services.combat?.setTarget(petId, targetId);
      }
    }
  }

  // 09 § Hunting (T-1406): the hunt is given up once the quarry has fled out of the hunter's
  // perception for `HUNT_GIVE_UP_TICKS`: off the map (no position), beyond 16's `PERCEPTION_RADIUS`
  // or two levels, or behind rock. Seeing it again resets the count. A hunter still on its way to a
  // quarry it has not yet seen is not counting (the hunt began across the map).
  const posT = entities.get(targetId, C.Position);
  const hunterTile = board.workerTile(workerId);
  const seen = posT !== undefined && (() => {
    const dz = Math.abs(map.zOf(hunterTile) - posT.z);
    const dxy = Math.max(Math.abs(map.xOf(hunterTile) - posT.x), Math.abs(map.yOf(hunterTile) - posT.y));
    if (dz > 2 || dxy > PERCEPTION_RADIUS) return false;
    return board.world.services.combat?.lineOfSight(hunterTile, map.index(posT.x, posT.y, posT.z)) ?? true;
  })();
  if (seen) {
    job.data['lostTicks'] = 0;
    job.data['quarrySeen'] = true;
  } else if (job.data['quarrySeen'] === true || posT === undefined) {
    const lostTicks = (typeof job.data['lostTicks'] === 'number' ? (job.data['lostTicks'] as number) : 0) + 1;
    job.data['lostTicks'] = lostTicks;
    if (lostTicks >= HUNT_GIVE_UP_TICKS) {
      ctx.emit({ type: 'HuntAbandoned', hunterId: workerId, targetId, reason: 'lost_target' });
      // Whoever goes for it next looks for it anew, or he gives it up at his first step.
      delete job.data['lostTicks'];
      delete job.data['quarrySeen'];
      board.unclaim(job, 'unreachable');
      return;
    }
  }
  if (posT === undefined) return;

  const targetTile = map.index(posT.x, posT.y, posT.z);
  board.moveAnchor(job, targetTile);

  const workerTile = board.workerTile(workerId);
  const equip = entities.get(workerId, C.Equipment);
  const worker = entities.get(workerId, C.Worker);
  const weaponId = equip && equip.weapon !== 0 ? equip.weapon : worker && worker.toolId !== 0 ? worker.toolId : 0;
  let range = 12;
  if (weaponId !== 0) {
    const item = entities.get(weaponId, C.Item);
    if (item) {
      const itemRow = ctx.registry.table<{ id: string }>('items').byIndex(item.type);
      if (itemRow) {
        const weaponRow = ctx.registry.table<{ id: string; launcher?: { range: number } }>('weapons').byId(itemRow.id);
        if (weaponRow?.launcher?.range) range = weaponRow.launcher.range + itemEffect(entities, ctx.registry, weaponId, 'range');
      }
    }
  }

  const dist =
    Math.max(
      Math.abs(map.xOf(workerTile) - posT.x),
      Math.abs(map.yOf(workerTile) - posT.y),
    ) + Math.abs(map.zOf(workerTile) - posT.z) * 2;

  const hasLos = board.world.services.combat?.lineOfFire(workerTile, targetTile) ?? false;

  if (dist <= range && hasLos) {
    // On its way to a tile with a clear line it shoots as soon as it has one.
    const aside = job.data['asideTile'];
    if (typeof aside !== 'number' || aside === workerTile) movement?.stopWalking(workerId);
    const fired = board.world.services.combat?.fireAt(workerId, targetId);
    if (fired) {
      grantXp(entities, ctx.registry, workerId, 'hunting', 5, (e) => ctx.emit(e));
    }
    const inTheWay = fired === true ? 0 : board.world.services.combat?.onHuntLine(workerId, targetId) ?? 0;
    if (inTheWay !== 0) stepAside(board, job, workerId, targetId, inTheWay, ctx);
    else if (job.data['heldTicks'] !== undefined) {
      movement?.stopWalking(workerId);
      delete job.data['heldTicks'];
      delete job.data['asideTile'];
    }
  } else {
    // A quarry the hunter cannot walk to, or has come as near to as he can with no shot at it, is given up for a day after
    // `HUNT_GIVE_UP_TICKS` of trying (its own count: the sight count above is reset whenever the quarry is seen). A path asked
    // for again is no step taken: only a step begins the count anew.
    const tried = typeof job.data['unreachableTicks'] === 'number' ? job.data['unreachableTicks'] : 0;
    const walked = movement === null ? 'unreachable' : movement.walkTo(workerId, board.huntGoal(job, workerId, targetTile), 'job', ctx);
    if (walked === 'moving' || (walked === 'pending' && tried === 0)) {
      job.data['unreachableTicks'] = 0;
      return;
    }
    job.data['unreachableTicks'] = tried + 1;
    if (tried + 1 >= HUNT_GIVE_UP_TICKS) {
      ctx.emit({ type: 'HuntAbandoned', hunterId: workerId, targetId, reason: 'unreachable' });
      delete job.data['unreachableTicks'];
      board.unclaim(job, 'unreachable');
      job.retryTick = ctx.tick + TICKS_PER_DAY;
    }
  }
}

/**
 * `09` § Hunting, somebody on the line: a hunter who holds its shot walks to the nearest tile within
 * `HUNT_ASIDE_STEPS` with a clear line, looked for again every `HUNT_ASIDE_LOOK_TICKS`, and after
 * `HUNT_HELD_TICKS` with no shot gives the hunt up for `HUNT_GIVE_UP_TICKS`.
 */
function stepAside(board: JobBoard, job: Job, workerId: EntityId, targetId: EntityId, inTheWay: EntityId, ctx: TickContext): void {
  const held = (typeof job.data['heldTicks'] === 'number' ? job.data['heldTicks'] : 0) + 1;
  if (held > HUNT_HELD_TICKS) {
    delete job.data['heldTicks'];
    delete job.data['asideTile'];
    ctx.emit({ type: 'HuntAbandoned', hunterId: workerId, targetId, reason: 'held', inTheWay });
    board.unclaim(job, 'no_clear_shot');
    job.retryTick = ctx.tick + HUNT_GIVE_UP_TICKS;
    return;
  }
  job.data['heldTicks'] = held;
  if (held % HUNT_ASIDE_LOOK_TICKS === 1) {
    const tile = board.world.services.combat?.clearHuntTile(workerId, targetId, HUNT_ASIDE_STEPS) ?? -1;
    if (tile >= 0) job.data['asideTile'] = tile;
    else delete job.data['asideTile'];
  }
  const aside = job.data['asideTile'];
  if (typeof aside !== 'number' || aside === board.workerTile(workerId)) return;
  if (board.movement?.walkTo(workerId, aside, 'job', ctx) === 'unreachable') delete job.data['asideTile'];
}
