/**
 * 16 § Squads, At a doorway: a soldier on `pursue` whose walk is about to pass a doorway with a
 * hostile on it or beside it on the far side does not go through. It waits on its own side, at a
 * place beside the doorway (`CROWD_FREE` to a tile, nearest the doorway first), strikes what comes
 * beside it and fights what comes through. A kill order, or `DOORWAY_WAIT_TICKS` with nothing on the
 * doorway or beside it, sends it on.
 */
import { C } from '@core/components';
import { CROWD_FREE } from '@core/path-constants';
import type { TickContext } from '@core/system';
import type { EntityId, Tick, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { DOORWAY_PLACE_TILES, DOORWAY_WAIT_TICKS } from './constants';
import { isCreatureHostile } from './factions';

/** A soldier's wait at a doorway: the doorway's tile and the tick its count began. */
export interface DoorwayWait { tile: TileIndex; since: Tick }

/**
 * What a soldier at a doorway does this tick: walk on toward its target (`go`), stand at its place
 * (`wait`, with the place it walks to when it is not on it), or take a hostile as its target (`take`).
 */
export type DoorwayStep = { kind: 'go' } | { kind: 'wait'; place: TileIndex } | { kind: 'take'; id: EntityId };

const GO: DoorwayStep = { kind: 'go' };

/** How far from a doorway the side is looked at: a soldier its places' distance away, and one step more. */
const WINDOW = DOORWAY_PLACE_TILES + 1;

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
 * The soldier's side of a doorway: the tiles a walker reaches from `from` on its level by its steps,
 * within `WINDOW` of the doorway, without passing it, in the order the walk reaches them.
 */
export function sideOf(ctx: TickContext, door: TileIndex, from: TileIndex): TileIndex[] {
  const pathing = ctx.readers.pathing;
  const out: TileIndex[] = [];
  if (from === door || chebyshev(ctx, from, door) > WINDOW) return out;
  const seen = new Set<TileIndex>([from, door]);
  let frontier: TileIndex[] = [from];
  while (frontier.length > 0) {
    const next: TileIndex[] = [];
    for (const cur of frontier) {
      out.push(cur);
      for (const t of pathing.edges(cur, 'walker').map(([e]) => e).sort((a, b) => a - b)) {
        if (seen.has(t)) continue;
        seen.add(t);
        if (chebyshev(ctx, t, door) > WINDOW) continue;
        next.push(t);
      }
    }
    frontier = next;
  }
  return out;
}

/**
 * The places of a side, nearest the doorway first (then by tile index): its tiles within
 * `DOORWAY_PLACE_TILES` of the doorway.
 */
export function placesOf(ctx: TickContext, door: TileIndex, side: readonly TileIndex[]): TileIndex[] {
  return side.filter((t) => chebyshev(ctx, t, door) <= DOORWAY_PLACE_TILES)
    .sort((a, b) => chebyshev(ctx, a, door) - chebyshev(ctx, b, door) || a - b);
}

/** The hostiles to `id` that count at a doorway, within `r` of `around` on its level, ascending by id. */
function hostilesNear(ctx: TickContext, id: EntityId, around: TileIndex, r: number,
  targetOf: (id: EntityId) => EntityId): { id: EntityId; tile: TileIndex }[] {
  const { entities, map } = ctx.world;
  const out: { id: EntityId; tile: TileIndex }[] = [];
  for (const other of ctx.readers.spatial.inRadius(around, r, 'creature')) {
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

export interface DoorwayInput {
  id: EntityId;
  /** The soldier's tile. */
  at: TileIndex;
  /** Its held target. */
  target: EntityId;
  /** The next tiles its walk steps onto, nearest first (22 `stepsAhead`). */
  ahead: readonly TileIndex[];
  /** Its squad's current order is a kill order. */
  killOrder: boolean;
}

/**
 * The step of a soldier on duty and on `pursue` that is about to walk toward a target it cannot strike
 * from where it stands. `waits` holds the waits; this sets and refreshes them, and
 * {@link keepWaits} drops the ones that no longer hold.
 */
export function doorwayStep(
  ctx: TickContext,
  s: DoorwayInput,
  breaches: ReadonlySet<TileIndex>,
  waits: Map<EntityId, DoorwayWait>,
  targetOf: (id: EntityId) => EntityId,
): DoorwayStep {
  if (s.killOrder) { waits.delete(s.id); return GO; }
  // The doorway: the one it waits at, or the first its walk passes within its next steps.
  const held = waits.get(s.id);
  let door = held !== undefined && chebyshev(ctx, s.at, held.tile) <= WINDOW && s.at !== held.tile ? held.tile : -1;
  if (door < 0) {
    for (const t of s.ahead.slice(0, WINDOW)) {
      if (isDoorway(ctx, t, breaches)) { door = t; break; }
    }
  }
  if (door < 0) { waits.delete(s.id); return GO; }
  const side = sideOf(ctx, door, s.at);
  if (side.length === 0) { waits.delete(s.id); return GO; }
  const mine = new Set(side);
  const map = ctx.world.map;
  const near = hostilesNear(ctx, s.id, door, WINDOW, targetOf);
  // What came through to its side is fought: the nearest to it, then the lowest id.
  const through = near.filter((h) => mine.has(h.tile))
    .sort((a, b) => chebyshev(ctx, a.tile, s.at) - chebyshev(ctx, b.tile, s.at) || a.id - b.id)[0];
  // What stands on the doorway, or beside it on the far side: a tile beside it that is not on its side.
  const onDoor = near.some((h) => h.tile === door);
  const beyond = near.some((h) => h.tile !== door && !mine.has(h.tile) && chebyshev(ctx, h.tile, door) === 1 &&
    map.zOf(h.tile) === map.zOf(door));
  if (!onDoor && !beyond && through === undefined) { waits.delete(s.id); return GO; }
  // A hostile beside it, the doorway's included, it strikes, the lowest id first.
  const beside = near.filter((h) => chebyshev(ctx, h.tile, s.at) <= 1).sort((a, b) => a.id - b.id)[0];
  let wait = waits.get(s.id);
  if (wait === undefined || wait.tile !== door) {
    wait = { tile: door, since: ctx.tick };
    waits.set(s.id, wait);
  }
  // The count runs while nothing comes: a hostile on the doorway or beside the soldier starts it again.
  if (onDoor || beside !== undefined) wait.since = ctx.tick;
  if (beside !== undefined) return beside.id === s.target ? GO : { kind: 'take', id: beside.id };
  if (through !== undefined) return through.id === s.target ? GO : { kind: 'take', id: through.id };
  if (ctx.tick - wait.since >= DOORWAY_WAIT_TICKS) return GO;
  // Its place: by its rank among the soldiers waiting at this doorway on its side, `CROWD_FREE` to a place.
  const places = placesOf(ctx, door, side);
  if (places.length === 0) return { kind: 'wait', place: s.at };
  const rank: EntityId[] = [];
  for (const [other, w] of waits) {
    if (w.tile !== door) continue;
    const p = ctx.world.entities.get(other, C.Position);
    if (p !== undefined && mine.has(map.index(p.x, p.y, p.z))) rank.push(other);
  }
  rank.sort((a, b) => a - b);
  const k = Math.max(0, rank.indexOf(s.id));
  const perPlace = Math.max(CROWD_FREE, Math.ceil(rank.length / places.length));
  return { kind: 'wait', place: places[Math.min(places.length - 1, Math.floor(k / perPlace))] as TileIndex };
}

/**
 * Drops each wait that no longer holds: its soldier gone, off duty, without a target, on the doorway
 * or beyond `DOORWAY_PLACE_TILES` + 1 of it, or the doorway no longer one. A soldier fighting beside
 * its place keeps its wait, and so its place.
 */
export function keepWaits(ctx: TickContext, waits: Map<EntityId, DoorwayWait>, breaches: ReadonlySet<TileIndex>,
  targetOf: (id: EntityId) => EntityId): void {
  const { entities, map } = ctx.world;
  for (const [id, w] of [...waits]) {
    const p = entities.get(id, C.Position);
    const at = p === undefined ? -1 : map.index(p.x, p.y, p.z);
    if (!entities.alive(id) || entities.get(id, C.Soldier)?.onDuty !== true || targetOf(id) === 0 || at < 0 || at === w.tile ||
      chebyshev(ctx, at, w.tile) > WINDOW || !isDoorway(ctx, w.tile, breaches)) waits.delete(id);
  }
}
