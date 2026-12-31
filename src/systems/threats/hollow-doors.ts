/**
 * 18 § The Deep, Behind a shut door: what the Hollow-born do when no way is open to the one they go for. They go to
 * the shut door nearest their goal (`wayIn`, as a great beast that breaks doors) and break it, those of them that can.
 */
import { C, type Hostile } from '@core/components';
import { atArmsLength, type MoverOptions } from '@core/pathfinding';
import type { TickContext } from '@core/system';
import type { EntityId, MovementClass, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import { moverOf } from '@systems/dwarves/shut-away';
import { DOOR_NEAR_SEARCH, SHUT_DOOR_SEARCH } from './constants';
import { wayIn } from './way';

/** What the hall was last told of a door the Hollow-born stand at: they break it, or it holds them. */
export type HollowDoorTold = 'breaks' | 'held';

/** The ground some of the Hollow-born stand on, in one look: `whole` when it is all of it, `closed` what no way through doors leads to. */
interface Ground {
  readonly cls: MovementClass;
  readonly mover: MoverOptions;
  readonly tiles: ReadonlySet<TileIndex>;
  readonly whole: boolean;
  readonly closed: Set<TileIndex>;
}

/** The grounds of one tick's looks: those who stand together are searched for once. */
export type Grounds = Ground[];

const knob = (): { every: number; maw: boolean } => (globalThis as unknown as { T1887?: { every: number; maw: boolean } }).T1887 ?? { every: 1, maw: false };
export function breaksDoors(ctx: TickContext, id: EntityId): boolean {
  if (knob().maw && ctx.registry.table<{ id: string }>('creatures').byIndex(ctx.world.entities.get(id, C.Creature)?.species ?? -1)?.id === 'hollow_stalker') return false;
  const row = ctx.registry.table<{ id: string; breaksDoors?: boolean; flags?: { breaksDoors?: boolean } }>('creatures')
    .byIndex(ctx.world.entities.get(id, C.Creature)?.species ?? -1);
  return row?.flags?.breaksDoors === true || row?.breaksDoors === true;
}

function tileOf(ctx: TickContext, id: EntityId): TileIndex {
  const p = ctx.world.entities.get(id, C.Position);
  return p === undefined ? -1 : ctx.world.map.index(p.x, p.y, p.z);
}

function buildingsOf(ctx: TickContext): BuildingsReader | null {
  return ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null;
}

function groundOf(ctx: TickContext, id: EntityId, at: TileIndex, grounds: Grounds): Ground {
  const { cls, mover } = moverOf(ctx, id);
  const known = grounds.find((g) => g.cls === cls && g.tiles.has(at));
  if (known !== undefined) return known;
  const steps = ctx.readers.pathing.searchEdges(cls, mover);
  const tiles = new Set<TileIndex>([at]);
  const queue = [at];
  let k = 0;
  for (; k < queue.length && k < SHUT_DOOR_SEARCH; k += 1) {
    steps(queue[k] as TileIndex, (to) => {
      if (tiles.has(to)) return;
      tiles.add(to);
      queue.push(to);
    });
  }
  const ground = { cls, mover, tiles, whole: k >= queue.length, closed: new Set<TileIndex>() };
  grounds.push(ground);
  return ground;
}

/** The living creatures of the fortress, the nearest to `from` first (levels counted twice), as `findNearestFortressTarget` has it. */
function quarry(ctx: TickContext, from: TileIndex): { id: EntityId; tile: TileIndex }[] {
  const { map, entities } = ctx.world;
  const at = map.unpack(from);
  const out: { id: EntityId; tile: TileIndex; far: number }[] = [];
  for (const id of entities.with(C.Creature, C.Position)) {
    const c = entities.get(id, C.Creature);
    const p = entities.get(id, C.Position);
    if (!entities.alive(id) || p === undefined || c?.faction !== 'fortress' || c.bodiless === true) continue;
    out.push({ id, tile: map.index(p.x, p.y, p.z), far: Math.max(Math.abs(p.x - at.x), Math.abs(p.y - at.y)) + Math.abs(p.z - at.z) * 2 });
  }
  return out.sort((a, b) => a.far - b.far);
}

/**
 * One look round, at one that goes for `target`: null while a way to it is open; else whom it can come at instead, the
 * nearest; else the shut door it goes to, on the way to the nearest it can come at through doors; else (rock, a wall
 * or a locked hatch between) how near it can come, with no door.
 */
export function lookForWay(ctx: TickContext, id: EntityId, at: TileIndex, target: EntityId, grounds: Grounds): { target: EntityId } | { way: NonNullable<Hostile['way']> } | null {
  const { pathing } = ctx.readers;
  const goal = tileOf(ctx, target);
  const { cls } = moverOf(ctx, id);
  const joined = pathing.reachable(at, goal, cls);
  // No door is in the labels of `large`: where they join the two there is a way round every door.
  if (joined && (cls === 'large' || pathing.reachable(at, goal, 'large'))) return null;
  const ground = groundOf(ctx, id, at, grounds);
  const open = (tile: TileIndex): boolean => ground.tiles.has(tile) || (!ground.whole && pathing.reachable(at, tile, cls)) || atArmsLength(ctx.world.map, pathing, at, tile);
  if (open(goal)) return null;
  const all = quarry(ctx, at);
  const other = all.find((q) => open(q.tile));
  if (other !== undefined) return { target: other.id };
  for (const q of all) {
    if (ground.closed.has(q.tile)) continue;
    const way = wayIn(ctx, q.tile, ground.tiles, ground.cls, ground.mover, ground.closed);
    if (way !== null && way.door !== 0) return { way };
  }
  const near = pathing.nearestReachable(at, all[0]?.tile ?? goal, cls, DOOR_NEAR_SEARCH);
  return { way: { stand: ground.tiles.has(near) ? near : at, door: 0 } };
}

/** One of the fortress within its arm's length, or 0: shut out or not, it turns on whoever comes up to it. */
export function besideIt(ctx: TickContext, at: TileIndex): EntityId {
  for (const id of ctx.readers.spatial.onLevel(at, 1, 'creature')) {
    const c = ctx.world.entities.get(id, C.Creature);
    if (c?.faction === 'fortress' && c.bodiless !== true && ctx.world.entities.alive(id) && atArmsLength(ctx.world.map, ctx.readers.pathing, at, tileOf(ctx, id))) return id;
  }
  return 0;
}

/** The door it goes to still stands. */
export function doorStands(ctx: TickContext, door: EntityId): boolean {
  return buildingsOf(ctx)?.get(door)?.state === 'built';
}

/**
 * A tick of one that is shut out: it walks to the door, and beside it strikes it, a strike a tick (14 § Doors and
 * hatches), if its kind breaks doors; whoever strikes a door is heard, and hides no longer. One whose kind does not
 * stands and waits. The hall is told once of each door: that they break it and how long it holds them, or that it does.
 */
export function atShutDoor(ctx: TickContext, id: EntityId, H: Hostile, at: TileIndex, hollowBorn: ReadonlySet<EntityId>, told: Map<EntityId, HollowDoorTold>): void {
  const { stand, door } = H.way as NonNullable<Hostile['way']>;
  const tile = door === 0 ? -1 : buildingsOf(ctx)?.get(door)?.footprint[0] ?? -1;
  const beside = tile >= 0 && atArmsLength(ctx.world.map, ctx.readers.pathing, at, tile);
  if (beside && breaksDoors(ctx, id)) {
    if (H.stealthed) { H.stealthed = false; H.spotted = true; }
    H.breakingDoorId = door;
    tell(ctx, door, tile, 'breaks', hollowBorn, told);
    if (ctx.tick % knob().every === 0) ctx.emit({ type: 'DoorBreakAttempt', id, doorId: door });
    return;
  }
  H.breakingDoorId = 0;
  if (at === stand) {
    H.behaviorState = 'loiter';
    if (beside) tell(ctx, door, tile, 'held', hollowBorn, told);
    return;
  }
  H.behaviorState = 'approach';
  ctx.world.services.movement?.walkTo(id, stand, 'combat', ctx);
}

function tell(ctx: TickContext, door: EntityId, tile: TileIndex, how: HollowDoorTold, hollowBorn: ReadonlySet<EntityId>, told: Map<EntityId, HollowDoorTold>): void {
  const before = told.get(door);
  if (before === 'breaks' || before === how) return;
  const { entities } = ctx.world;
  const at = [...hollowBorn].filter((id) => entities.alive(id) && entities.get(id, C.Hostile)?.way?.door === door).sort((a, b) => a - b);
  const breakers = at.filter((id) => breaksDoors(ctx, id));
  // The slower ones that will break it are still on their way: nothing holds them.
  if (how === 'held' && breakers.length > 0) return;
  told.set(door, how);
  const buildings = buildingsOf(ctx);
  const work = buildings?.breakProgress(door) ?? null;
  const ids = how === 'held' ? at.filter((id) => entities.get(id, C.Hostile)?.stealthed !== true) : breakers;
  ctx.emit({
    type: 'HollowAtDoor', how, ids, doorId: door, tile,
    material: ctx.registry.table<{ id: string }>('materials').byIndex(buildings?.get(door)?.material ?? -1)?.id ?? '',
    ticks: how === 'held' || work === null ? 0 : Math.ceil((work.need - work.done) / Math.max(1, breakers.length)) * knob().every,
  });
}
