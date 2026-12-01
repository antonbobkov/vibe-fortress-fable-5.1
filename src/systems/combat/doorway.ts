/**
 * 16 § Squads, At a doorway: a soldier on `pursue` does not step onto a doorway while a hostile
 * stands beside it on the far side. It waits beside the doorway on its own side and strikes what
 * comes beside it, so raiders come through to the squad one at a time. A kill order, or
 * `DOORWAY_WAIT_TICKS` with nothing coming through, sends it on.
 */
import { C } from '@core/components';
import type { TickContext } from '@core/system';
import type { EntityId, Tick, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { DOORWAY_WAIT_TICKS } from './constants';
import { isCreatureHostile } from './factions';

/** A soldier's wait at a doorway: the doorway's tile and the tick the wait began. */
export interface DoorwayWait { tile: TileIndex; since: Tick }

/** What a soldier at a doorway does this tick: walk on (`go`), stand (`wait`), or take a hostile beside it. */
export type DoorwayStep = { kind: 'go' } | { kind: 'wait' } | { kind: 'strike'; id: EntityId };

const GO: DoorwayStep = { kind: 'go' };
const WAIT: DoorwayStep = { kind: 'wait' };

function chebyshev(ctx: TickContext, a: TileIndex, b: TileIndex): number {
  const map = ctx.world.map;
  if (map.zOf(a) !== map.zOf(b)) return Infinity;
  return Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b)));
}

/** A doorway: a built door's tile, or a tile where a door was broken (a breach). */
export function isDoorway(ctx: TickContext, tile: TileIndex, breaches: ReadonlySet<TileIndex>): boolean {
  if (breaches.has(tile)) return true;
  return ctx.readers.has('14') && ctx.readers.of<BuildingsReader>('14').doorAt(tile);
}

/**
 * The hostiles to `id` that count at a doorway, within one tile of `around` on its level, ascending
 * by id: alive, conscious, not stealthed and not caged.
 */
function hostilesBeside(ctx: TickContext, id: EntityId, around: TileIndex, targetOf: (id: EntityId) => EntityId): { id: EntityId; tile: TileIndex }[] {
  const { entities, map } = ctx.world;
  const out: { id: EntityId; tile: TileIndex }[] = [];
  for (const other of ctx.readers.spatial.inRadius(around, 1, 'creature')) {
    if (other === id || !entities.alive(other)) continue;
    const p = entities.get(other, C.Position);
    if (p === undefined || p.z !== map.zOf(around)) continue;
    if (entities.get(other, C.Body)?.conscious === false || entities.get(other, C.Hostile)?.stealthed === true ||
      entities.get(other, C.Creature)?.cagedIn !== undefined) continue;
    if (!isCreatureHostile(entities, id, other, targetOf)) continue;
    out.push({ id: other, tile: map.index(p.x, p.y, p.z) });
  }
  return out;
}

/**
 * The step of a soldier on duty and on `pursue` that is about to walk toward a target it cannot strike
 * from `at`. `door` is the tile its walk steps onto next (-1 for none). `waits` holds each soldier's
 * wait; the caller keeps the entries this returns through (`touched`) and drops the rest each tick.
 */
export function doorwayStep(
  ctx: TickContext,
  id: EntityId,
  at: TileIndex,
  door: TileIndex,
  killOrder: boolean,
  breaches: ReadonlySet<TileIndex>,
  waits: Map<EntityId, DoorwayWait>,
  touched: Set<EntityId>,
  targetOf: (id: EntityId) => EntityId,
): DoorwayStep {
  if (killOrder || door < 0 || door === at || chebyshev(ctx, at, door) !== 1 || !isDoorway(ctx, door, breaches)) return GO;
  // The far side: a tile beside the doorway that is not beside the soldier.
  const beyond = hostilesBeside(ctx, id, door, targetOf).some((h) => h.tile !== door && chebyshev(ctx, h.tile, at) >= 2);
  if (!beyond) return GO;
  touched.add(id);
  const wait = waits.get(id);
  if (wait === undefined || wait.tile !== door) {
    waits.set(id, { tile: door, since: ctx.tick });
  } else if (ctx.tick - wait.since >= DOORWAY_WAIT_TICKS) {
    // Nothing came through: it goes, and the kept entry stops it waiting again on this step.
    return GO;
  }
  // It strikes what comes beside it: the hostile of lowest id within reach.
  const beside = hostilesBeside(ctx, id, at, targetOf)[0];
  return beside === undefined ? WAIT : { kind: 'strike', id: beside.id };
}
