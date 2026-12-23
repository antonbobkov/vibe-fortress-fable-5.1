/**
 * The movement helper.
 *
 * Implements `02-systems/22-pathfinding-and-spatial.md` § Movement helper and the pseudo-code of
 * `04-implementation/algorithms/pathfinding-and-connectivity.md` § Movement helper:
 * `moveAlongPath`, `teleport` and `fall`, the per-tick `EntitiesMoved` batch, and the spatial
 * index update that goes with every step.
 *
 * `repath` clears the mover's path and counts the attempt; it does not issue a new request,
 * because the goal belongs to the brain that asked for the path and the helper does not know it.
 * See docs/02-systems/22-pathfinding-and-spatial.md § Movement helper.
 */

import { isBodiless } from './species-flags';
import { C, type ComponentType, type Motion, type Position } from './components';
import { crowdEffort, crowdPercent } from './crowding';
import { effortUnderEffects } from './effects';
import { isSolidBottomed, Map3D, TileKind } from './map3d';
import { CROWD_FREE, FLUID_MAX_LEVEL, REPATH_LIMIT, STEP_COST } from './path-constants';
import type { EntityStore } from './entities';
import type { MovementApi } from './system';
import type { GameEvent } from './events';
import type { MoverOptions, PathingCore, PathUrgency } from './pathfinding';
import type { SpatialIndex } from './spatial';
import type { EntityId, TileIndex } from './types';

type ComponentGetter = { get<T>(id: EntityId, type: ComponentType<T>): T | undefined };
type TileIndexer = { index(x: number, y: number, z: number): TileIndex };

/**
 * Asleep (10 § Sleeping): on the sleep errand (the `need` behavior with the `sleep` activity), on
 * the tile it sleeps on (the brain's target: its bed, or the floor where it lies down), with no
 * path to walk. A dwarf on its way to bed is awake. The one rule for every reader: 16's to-hit,
 * 22's crowd, 23's picture, 24's words.
 */
export function liesAsleep(entities: ComponentGetter, map: TileIndexer, id: EntityId): boolean {
  const brain = entities.get(id, C.Brain);
  if (brain?.behavior !== 'need' || brain.activity !== 'sleep') return false;
  if ((entities.get(id, C.Motion)?.pathId ?? 0) !== 0) return false;
  const p = entities.get(id, C.Position);
  return p !== undefined && map.index(p.x, p.y, p.z) === brain.targetTile;
}

/**
 * A creature lying down (22 § Crowding): unconscious (17), asleep ({@link liesAsleep}), or a pet
 * curled in the heap by the hearth with no path to walk (08, T-482). It adds nothing to a tile's crowd.
 */
export function liesDown(entities: ComponentGetter, map: TileIndexer, id: EntityId): boolean {
  if (entities.get(id, C.Body)?.conscious === false) return true;
  if ((entities.get(id, C.Motion)?.pathId ?? 0) !== 0) return false;
  if (entities.get(id, C.Tame)?.curled === true) return true;
  return liesAsleep(entities, map, id);
}

/** What {@link landingTile} reads of a map: a `Map3D`, or 03's map reader. */
export interface FallMap {
  kindAt(i: TileIndex): TileKind;
  fluidLevelAt(i: TileIndex): number;
  index(x: number, y: number, z: number): TileIndex;
  unpack(i: TileIndex): { x: number; y: number; z: number };
}

/**
 * `fall(id)`'s landing: from `start`, down to the first solid-bottomed tile below (or the surface of a full
 * fluid). Also where a flier that dies in the air lands (22 § Flight).
 */
export function landingTile(map: FallMap, start: TileIndex): TileIndex {
  let cur = start;
  for (;;) {
    const p = map.unpack(cur);
    if (p.z <= 0) break;
    const below = map.index(p.x, p.y, p.z - 1);
    const kind = map.kindAt(below);
    if (isSolidBottomed(kind)) {
      cur = below;
      break;
    }
    if (kind !== TileKind.Open) break;
    cur = below;
    if (map.fluidLevelAt(cur) === FLUID_MAX_LEVEL) break;
  }
  return cur;
}

/** The ground under a tile: where a fall from it ends when it is open air, else the tile itself (22 § Flight). */
export function groundUnder(map: FallMap, at: TileIndex): TileIndex {
  return map.kindAt(at) === TileKind.Open ? landingTile(map, at) : at;
}

/** What one call to {@link MovementHelper.moveAlongPath} did. */
export type MoveOutcome = 'idle' | 'moving' | 'arrived' | 'blocked' | 'fell';

/** The slice of `TickContext` the helper needs. */
export interface MovementContext {
  readonly tick: number;
  emit(event: GameEvent): void;
}

/** What one call to {@link MovementHelper.walkTo} did. */
export type WalkOutcome = 'pending' | 'moving' | 'arrived' | 'unreachable';

interface Walk {
  target: TileIndex;
  request: number;
  following: boolean;
  attempts: number;
}

/** One entry of the tick's `EntitiesMoved` batch. */
export type MoveRecord = [EntityId, TileIndex, TileIndex];

/** The movement helper's saved state (D-081). */
export interface MovementState {
  /** `[mover, target, request, following, attempts]`, in the order the walks began. */
  walks: [EntityId, TileIndex, number, boolean, number][];
  moves: MoveRecord[];
}

export class MovementHelper implements MovementApi {
  private readonly map: Map3D;
  private readonly entities: EntityStore;
  private readonly spatial: SpatialIndex;
  private readonly pathing: PathingCore;
  private readonly moves: MoveRecord[] = [];
  /**
   * The walks in progress, by mover. Saved with 22's requests (D-081).
   */
  private readonly walks = new Map<EntityId, Walk>();

  constructor(map: Map3D, entities: EntityStore, spatial: SpatialIndex, pathing: PathingCore) {
    this.map = map;
    this.entities = entities;
    this.spatial = spatial;
    this.pathing = pathing;
  }

  /**
   * The walks in progress and the unflushed moves, for a save. `schemas/system-state.md` rebuilds
   * 22's requests on load and lets the brains re-request, but that changes what the next ticks do,
   * which `simulation-core.md` § Determinism forbids; the walks are saved with the requests they
   * follow (docs/04-implementation/save-format.md § Load procedure).
   */
  saveState(): MovementState {
    const walks: [EntityId, TileIndex, number, boolean, number][] = [];
    this.walks.forEach((w, id) => walks.push([id, w.target, w.request, w.following, w.attempts]));
    return { walks, moves: this.moves.map((m) => [m[0], m[1], m[2]] as MoveRecord) };
  }

  loadState(state: MovementState): void {
    this.walks.clear();
    for (const [id, target, request, following, attempts] of state.walks) {
      this.walks.set(id, { target, request, following, attempts });
    }
    this.moves.length = 0;
    for (const m of state.moves) this.moves.push([m[0], m[1], m[2]]);
  }

  /** The moves recorded since the last {@link flushMoves}. */
  pendingMoves(): readonly MoveRecord[] {
    return this.moves;
  }

  /** `EntitiesMoved { moves }`, emitted once per tick after every brain has run. */
  flushMoves(emit: (event: GameEvent) => void): void {
    if (this.moves.length === 0) return;
    const moves = this.moves.slice();
    this.moves.length = 0;
    emit({ type: 'EntitiesMoved', moves });
  }

  /** The tile an entity stands on, or -1. */
  tileOf(id: EntityId): TileIndex {
    return this.spatial.tileOf(id);
  }

  /** The species flag `O` ("opens doors") by species index; the host installs it from content (D-074). */
  speciesOpensDoors: (species: number) => boolean = () => false;

  moverOf(id: EntityId): MoverOptions {
    const creature = this.entities.get<{ faction: string; sizeClass: number; species: number }>(id, C.Creature);
    if (creature === undefined) return {};
    // 03 § Blasting: a mover standing in a fuse zone may walk through it and out.
    const hooks = this.pathing.graph.hooks;
    const zone = hooks.closedZonesActive() ? hooks.closedZoneAt(this.tileOf(id)) : 0;
    return {
      faction: creature.faction,
      size: creature.sizeClass,
      opensDoors: this.speciesOpensDoors(creature.species),
      tame: this.entities.has(id, C.Tame),
      ...(zone === 0 ? {} : { zone }),
    };
  }

  /** Write a `Position`, update the spatial bucket and record the move for this tick's batch. */
  private place(id: EntityId, from: TileIndex, to: TileIndex): void {
    const p = this.map.unpack(to);
    this.entities.add<Position>(id, C.Position, p);
    this.spatial.move(id, from, to);
    this.moves.push([id, from, to]);
  }

  /** `movement.teleport(id, to)`: spawning, caging, a bridge push. No path is involved. */
  teleport(id: EntityId, to: TileIndex): boolean {
    if (!this.entities.alive(id) || !this.map.validIndex(to)) return false;
    const from = this.tileOf(id);
    if (from === to) return true;
    if (from < 0) {
      this.entities.add<Position>(id, C.Position, this.map.unpack(to));
      this.spatial.insert(id, to);
      this.moves.push([id, -1, to]);
      return true;
    }
    this.place(id, from, to);
    return true;
  }

  /**
   * Point a mover at a finished path request (`Motion.pathId` is the request id, D-049), from its
   * first step. A mover without `Motion` gets one with the default walker class.
   */
  follow(id: EntityId, pathId: number): void {
    const m = this.entities.get<Motion>(id, C.Motion) ?? {
      pathId: 0,
      stepIndex: 0,
      progress: 0,
      speed: 0,
      movementClass: 'walker' as const,
      repathCount: 0,
      waitUntil: 0,
    };
    this.entities.add<Motion>(id, C.Motion, { ...m, pathId, stepIndex: 0, progress: 0 });
  }

  /**
   * `walkTo(w, t, urgency)` of `algorithms/jobs-and-hauling.md` § Job steps, shared by every
   * brain: request a path to `target` (served in the core pathing pass, so it is ready the next
   * tick), follow it with {@link moveAlongPath}, and re-request when the route is blocked, up to
   * `REPATH_LIMIT` times (D-022). Returns `arrived` once the mover stands on `target`.
   */
  walkTo(id: EntityId, target: TileIndex, urgency: PathUrgency, ctx: MovementContext): WalkOutcome {
    const at = this.tileOf(id);
    if (at < 0) return 'unreachable';
    if (at === target) {
      this.stopWalking(id);
      return 'arrived';
    }
    let walk = this.walks.get(id);
    if (walk === undefined || walk.target !== target) {
      this.stopWalking(id);
      walk = { target, request: this.request(id, at, target, urgency), following: false, attempts: 0 };
      this.walks.set(id, walk);
      return 'pending';
    }
    if (!walk.following) {
      const result = this.pathing.pathfinder.pathResult(walk.request);
      if (result.state === 'pending') return 'pending';
      if (result.state === 'failed') {
        this.stopWalking(id);
        return 'unreachable';
      }
      this.follow(id, walk.request);
      walk.following = true;
    }
    const r = this.moveAlongPath(id, ctx);
    if (r === 'moving') return 'moving';
    if (this.tileOf(id) === target) {
      this.stopWalking(id);
      return 'arrived';
    }
    // Blocked, fell, or the path ran out short of the target: ask again, a bounded number of times.
    walk.attempts += 1;
    if (walk.attempts > REPATH_LIMIT) {
      this.stopWalking(id);
      return 'unreachable';
    }
    this.pathing.pathfinder.release(walk.request);
    walk.request = this.request(id, this.tileOf(id), target, urgency);
    walk.following = false;
    return 'pending';
  }

  /** Forget a mover's walk and its path request. */
  stopWalking(id: EntityId): void {
    const walk = this.walks.get(id);
    if (walk === undefined) return;
    this.pathing.pathfinder.release(walk.request);
    this.walks.delete(id);
    this.clearPath(id);
  }

  /** The target of a mover's current walk, or -1. */
  walkTarget(id: EntityId): TileIndex {
    return this.walks.get(id)?.target ?? -1;
  }

  private request(id: EntityId, from: TileIndex, to: TileIndex, urgency: PathUrgency): number {
    const m = this.entities.get<Motion>(id, C.Motion);
    return this.pathing.pathfinder.requestPath(id, from, to, m?.movementClass ?? 'walker', urgency, {}, this.moverOf(id));
  }

  /** `pathing.setSpeed(id, speed)`: the owning brain writes `Motion.speed` (`components.md`). */
  setSpeed(id: EntityId, speed: number): void {
    const m = this.entities.get<Motion>(id, C.Motion);
    if (m === undefined || m.speed === speed) return;
    this.entities.add<Motion>(id, C.Motion, { ...m, speed });
  }

  /** Clear a mover's path without touching its position. */
  clearPath(id: EntityId): void {
    const m = this.entities.get<Motion>(id, C.Motion);
    if (m === undefined) return;
    this.entities.add<Motion>(id, C.Motion, { ...m, pathId: 0, stepIndex: 0, progress: 0 });
  }

  /**
   * `moveAlongPath(id, ctx)`. One call advances the mover by `speed / cost` of a tile and takes
   * every whole step that accumulates.
   */
  moveAlongPath(id: EntityId, ctx: MovementContext): MoveOutcome {
    const motion = this.entities.get<Motion>(id, C.Motion);
    if (motion === undefined) return 'idle';
    const m: Motion = { ...motion };
    if (m.pathId === 0) return 'idle';
    const path = this.pathing.pathfinder.path(m.pathId);
    if (path === null) {
      this.write(id, { ...m, pathId: 0, stepIndex: 0, progress: 0 });
      return 'idle';
    }
    if (m.stepIndex >= path.length) {
      this.write(id, { ...m, pathId: 0, stepIndex: 0, progress: 0 });
      return 'arrived';
    }
    if (m.waitUntil > ctx.tick) return 'moving';

    const mover = this.moverOf(id);
    let next = path[m.stepIndex] as TileIndex;
    // `progress += speed * 1000 / cost(next)`; costs are in the same 1000-per-step scale.
    let effort = crowdEffort(Math.trunc((m.speed * STEP_COST) / this.pathing.graph.cost(next, m.movementClass, mover)), this.crowdPercentAt(next, 1));
    // 25 § Effects: a slowed (or hastened) mover. A game with no `Spellbound` looks nothing up.
    if (this.entities.store(C.Spellbound).size > 0) effort = effortUnderEffects(this.entities, id, effort, ctx.tick);
    m.progress += effort;

    while (m.progress >= STEP_COST) {
      const prev = this.tileOf(id);
      // 22 § Movement helper: a door locked beside a diagonal after the path was found shuts it too.
      if (!this.pathing.graph.passable(next, m.movementClass, mover) || this.pathing.graph.cutsCorner(prev, next, m.movementClass, mover)) {
        m.repathCount += 1;
        return this.blocked(id, m);
      }
      this.place(id, prev, next);
      // 22 § Flight: a flier is borne up by open air; anything else falls through it.
      if (this.map.kindAt(next) === TileKind.Open && m.movementClass !== 'flier') {
        this.write(id, { ...m, pathId: 0, stepIndex: 0, progress: 0 });
        return this.fall(id, ctx);
      }
      m.progress -= STEP_COST;
      m.stepIndex += 1;
      m.repathCount = 0;
      if (m.stepIndex >= path.length) {
        this.write(id, { ...m, pathId: 0, stepIndex: 0, progress: 0 });
        return 'arrived';
      }
      next = path[m.stepIndex] as TileIndex;
    }
    this.write(id, m);
    return 'moving';
  }

  private write(id: EntityId, m: Motion): void {
    this.entities.add<Motion>(id, C.Motion, m);
  }

  private blocked(id: EntityId, m: Motion): MoveOutcome {
    this.write(id, { ...m, pathId: 0, stepIndex: 0, progress: 0 });
    return 'blocked';
  }

  /**
   * `crowdPercentAt(tile, joining)`: the percent of its time anything takes on a tile (22 § Crowding).
   * `joining` counts a mover not on the tile yet. A tile that holds too few entities to crowd is
   * answered without looking at them.
   */
  crowdPercentAt(tile: TileIndex, joining = 0): number {
    if (this.spatial.bucketSize(tile) + joining <= CROWD_FREE) return 100;
    return crowdPercent(joining + this.spatial.countAt(tile, this.standing));
  }

  private readonly standing = (id: EntityId): boolean => this.entities.kind(id) === 'creature' && !isBodiless(this.entities, id) && !liesDown(this.entities, this.map, id);

  /**
   * `fall(id)`: drop to the first solid-bottomed tile below (or the surface of a full fluid),
   * emit `Fell`, and clear the path.
   */
  fall(id: EntityId, ctx: MovementContext): MoveOutcome {
    const start = this.tileOf(id);
    if (start < 0) return 'idle';
    const z0 = this.map.zOf(start);
    const cur = landingTile(this.map, start);
    if (cur !== start) this.place(id, start, cur);
    this.clearPath(id);
    ctx.emit({ type: 'Fell', id, levels: z0 - this.map.zOf(cur), landedOn: cur });
    return 'fell';
  }
}
