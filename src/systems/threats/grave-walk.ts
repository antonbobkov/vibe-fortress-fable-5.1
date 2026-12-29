/**
 * 18 § What a grave wants back: the dead of a far barrow field whose mound a raid of the hall's robbed and who was not
 * laid to rest there. Some nights later it walks in from the edge of the map, takes back what lay with it and is gone. The
 * sun sends it into the ground where it stands, and the next night it goes on from there.
 *
 * It hurts nobody who lets it by. Its draws are on a stream of its own.
 */
import { C } from '@core/components';
import { HOURS_PER_DAY, MAX_CREATURES, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { DIAGONAL_COST_NUMERATOR, STEP_COST } from '@core/path-constants';
import { atArmsLength } from '@core/pathfinding';
import type { TickContext } from '@core/system';
import type { Edge, EntityId, Tick, TileIndex } from '@core/types';
import { isFleeing } from '@systems/combat/melee';
import type { WeatherReader } from '@systems/weather/reader';
import { BARROW_KEEPER } from './barrow-keeper';
import { GRAVE_DAYS, GRAVE_NIGHTS, GRAVE_PACE, SHUT_DOOR_SEARCH, THREATS_CADENCE } from './constants';
import { findEdgeTiles } from './parties';

const GRAVE_STREAM = '18.graves';
const EDGES: readonly Edge[] = ['n', 'e', 's', 'w'];

/** One of the dead who was robbed. */
export interface GraveDebt {
  /** 27's key of the barrow field, and which of its mounds. */
  readonly place: string;
  readonly grave: number;
  /** What lay with it, as it is in the hall. */
  things: EntityId[];
  /** Not before this. */
  due: Tick;
  /** The nights it has come. Absent: none. */
  nights?: number;
  /** Where it went into the ground the last time. Absent: it has not come yet. */
  rests?: TileIndex;
  /** While it walks: itself, since when, the thing it goes for, and what it has. */
  walks?: { readonly id: EntityId; readonly since: Tick; goal: TileIndex; has: EntityId[] };
}

const alive = (ctx: TickContext, id: EntityId): boolean => ctx.world.entities.alive(id) && ctx.world.entities.has(id, C.Item);
const tileOfItem = (ctx: TickContext, id: EntityId): TileIndex => (ctx.readers.has('13') ? ctx.readers.of<{ tileOf(id: EntityId): TileIndex }>('13').tileOf(id) : -1);

/** Somebody who is away with a raid (27) has it on him: it is the hall's still, and nowhere to go to. */
const farOff = (ctx: TickContext, id: EntityId): boolean => { const by = ctx.world.entities.get(id, C.Item)?.carriedBy ?? 0; return by !== 0 && ctx.world.entities.has(by, C.Away); };

/** `GraveRobbed`: each on a night of its own. */
export function graveRobbed(ctx: TickContext, event: GameEvent): GraveDebt[] {
  const rng = ctx.world.rngFor(GRAVE_STREAM);
  let due = ctx.tick;
  return (event['graves'] as readonly { readonly grave: number; readonly things: readonly EntityId[] }[]).map(({ grave, things }) => {
    due += rng.int(...GRAVE_DAYS) * TICKS_PER_DAY;
    return { place: String(event['place']), grave, things: [...things], due };
  });
}

/** Each hour: at dusk one that is due comes, one a night; at sunrise it is gone, with whatever it has. Returns the debts that are left. */
export function gravesHour(ctx: TickContext, debts: readonly GraveDebt[], wasDaylight: boolean, isDaylight: boolean): GraveDebt[] {
  let out = debts.slice();
  if (!wasDaylight && isDaylight) for (const d of debts) if (d.walks !== undefined && !gone(ctx, d, 'dawn')) out = out.filter((x) => x !== d);
  if (!wasDaylight || isDaylight) return out;
  for (const d of [...out]) {
    if (ctx.tick < d.due) continue;
    // What has been sold or melted down it does not smell, and stays where it lies.
    d.things = d.things.filter((id) => alive(ctx, id) && (tileOfItem(ctx, id) >= 0 || farOff(ctx, id)));
    if (d.things.length === 0) out = out.filter((x) => x !== d);
    // It waits until they are home with it.
    else if (d.things.some((id) => tileOfItem(ctx, id) >= 0) && rises(ctx, d)) break;
  }
  return out;
}

function rises(ctx: TickContext, d: GraveDebt): boolean {
  const { map } = ctx.world;
  const { pathing } = ctx.readers;
  if (ctx.world.entities.with(C.Creature).length >= MAX_CREATURES) return false;
  const goal = tileOfItem(ctx, d.things.find((id) => tileOfItem(ctx, id) >= 0) as EntityId);
  const dry = (t: TileIndex): boolean => ctx.readers.map.isWalkable(t, 'walker') && map.fluidLevelAt(t) === 0;
  const way = (t: TileIndex): boolean => pathing.reachable(t, goal, 'walker');
  const up = d.rests !== undefined && dry(d.rests) ? d.rests : -1;
  let tile = up;
  if (up < 0 || !way(up)) {
    const doors = EDGES.flatMap((edge) => findEdgeTiles(map, edge, 3, 1, dry));
    const open = doors.filter(way);
    // Walled in where it lies, it comes in from the edge again if there is a way from there; else it stands where it stood.
    const from = open.length > 0 ? open : up >= 0 ? [up] : doors;
    if (from.length === 0) return false;
    tile = from[ctx.world.rngFor(GRAVE_STREAM).int(0, from.length - 1)] as TileIndex;
  }
  d.nights = (d.nights ?? 0) + 1;
  const last = d.nights >= GRAVE_NIGHTS;
  const from = tile;
  if (last) tile = nearEnough(ctx, d, tile, goal);
  const id = ctx.world.services.spawn.creature(ctx.registry.table<{ id: string }>('creatures').index(BARROW_KEEPER), tile, 'hostile:undead');
  if (id === 0) return false;
  ctx.world.entities.add(id, C.Hostile, {
    partyId: 0, role: 'restless', behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0, quiet: true, opens: true,
  });
  d.walks = { id, since: ctx.tick, goal, has: [] };
  const how = from !== up && tile === from ? 'edge' : !way(tile) ? 'shut' : last ? 'last' : 'nearer';
  ctx.emit({ type: 'GraveWalkerCame', id, place: d.place, tile, goods: d.things.map((t) => plain(ctx, t)), nights: d.nights, how });
  return true;
}

/**
 * Its last night: the first tile of its way from which it is at its things before the sun, by `GRAVE_PACE` steps an
 * hour. That is `from` itself, unless the night is too short for what is left of the way.
 */
function nearEnough(ctx: TickContext, d: GraveDebt, from: TileIndex, goal: TileIndex): TileIndex {
  const { pathing } = ctx.readers;
  const [rise, set] = ctx.readers.has('06') ? ctx.readers.of<WeatherReader>('06').daylightHours() : [6, 18];
  const things = d.things.map((id) => tileOfItem(ctx, id)).filter((t) => t >= 0 && t !== goal);
  // It takes up one thing at a thought, and the last thought is for going.
  let steps = (HOURS_PER_DAY - set + rise - ((d.things.length + 1) * THREATS_CADENCE) / TICKS_PER_HOUR) * GRAVE_PACE;
  let at = goal;
  for (const t of things) {
    steps -= Math.max(0, pathing.wayLength(at, t, 'walker'));
    at = t;
  }
  const way = wayTo(ctx, from, goal);
  const { map } = ctx.world;
  const slants = (a: TileIndex, b: TileIndex): boolean => map.zOf(a) === map.zOf(b) && map.xOf(a) !== map.xOf(b) && map.yOf(a) !== map.yOf(b);
  let cost = 0;
  let k = way.length - 1;
  for (; k > 0; k -= 1) {
    const to = way[k] as TileIndex;
    cost += (pathing.cost(to, 'walker') / STEP_COST) * (slants(way[k - 1] as TileIndex, to) ? DIAGONAL_COST_NUMERATOR / STEP_COST : 1);
    if (cost > steps) break;
  }
  return way[Math.max(0, k)] ?? from;
}

/** The tiles of a short way for a walker, both ends in it; empty with none. */
function wayTo(ctx: TickContext, from: TileIndex, goal: TileIndex): TileIndex[] {
  if (!ctx.readers.pathing.reachable(from, goal, 'walker')) return [];
  const edges = ctx.readers.pathing.searchEdges('walker');
  const back = new Map<TileIndex, TileIndex>([[from, -1]]);
  const queue = [from];
  for (let k = 0; k < queue.length && !back.has(goal); k += 1) {
    const at = queue[k] as TileIndex;
    edges(at, (to) => {
      if (back.has(to)) return;
      back.set(to, at);
      queue.push(to);
    });
  }
  const way: TileIndex[] = [];
  if (back.has(goal)) for (let t = goal; t >= 0; t = back.get(t) ?? -1) way.push(t);
  return way.reverse();
}

/** Each tick it walks: to the nearest of its things, and when it has them all, it is gone. Returns whether it still wants for anything. */
export function graveWalks(ctx: TickContext, d: GraveDebt): boolean {
  const w = d.walks;
  if (w === undefined) return true;
  const { entities, services } = ctx.world;
  const at = services.movement?.tileOf(w.id) ?? -1;
  if (at < 0 || (services.combat?.targetOf(w.id) ?? 0) !== 0 || entities.get(w.id, C.Body)?.conscious === false || isFleeing(entities, w.id, ctx.tick)) return true;
  const { map } = ctx.world;
  const far = (t: TileIndex): number => Math.max(Math.abs(map.xOf(t) - map.xOf(at)), Math.abs(map.yOf(t) - map.yOf(at)), Math.abs(map.zOf(t) - map.zOf(at)));
  if (ctx.tick % THREATS_CADENCE === 0) {
    const left = d.things.filter((id) => !w.has.includes(id) && alive(ctx, id) && tileOfItem(ctx, id) >= 0).sort((a, b) => far(tileOfItem(ctx, a)) - far(tileOfItem(ctx, b)) || a - b);
    const next = left[0];
    // The night is too short to walk home in: it goes down into the ground where it stands.
    if (next === undefined) return gone(ctx, d, d.things.some((id) => !w.has.includes(id) && farOff(ctx, id)) ? 'waits' : 'has');
    w.goal = tileOfItem(ctx, next);
    if (atArmsLength(map, ctx.readers.pathing, at, w.goal)) {
      // Out of a chest, off a pile or from the head of whoever wears it.
      services.items?.attachToCarrier(next, w.id);
      w.has.push(next);
      return true;
    }
    // Shut out: it stands at the locked door, and looks again at its next thought.
    if (!ctx.readers.pathing.reachable(at, w.goal, 'walker')) {
      const near = ctx.readers.pathing.nearestReachable(at, w.goal, 'walker', SHUT_DOOR_SEARCH);
      w.goal = near >= 0 ? near : at;
    }
  }
  if (services.movement?.walkTo(w.id, w.goal, 'combat', ctx) === 'unreachable') w.goal = at;
  return true;
}

/** It is gone, or gone with the night: what it has goes with it. True when it will come again. */
function gone(ctx: TickContext, d: GraveDebt, by: 'has' | 'dawn' | 'waits'): boolean {
  const w = d.walks as NonNullable<GraveDebt['walks']>;
  const took = w.has.filter((id) => alive(ctx, id)).map((id) => ({ id, ...plain(ctx, id) }));
  delete d.walks;
  d.things = d.things.filter((id) => !w.has.includes(id) && alive(ctx, id));
  // It had the last of them in hand as the sun rose.
  const how = d.things.length === 0 && took.length > 0 ? 'has' : by;
  const again = how !== 'has' && d.things.length > 0 && (d.nights ?? 0) < GRAVE_NIGHTS;
  const tile = ctx.world.services.movement?.tileOf(w.id) ?? -1;
  for (const { id } of took) ctx.world.services.items?.destroy(id, 'grave');
  ctx.world.services.combat?.clearTarget(w.id);
  if (tile >= 0) {
    ctx.world.services.spatial?.remove(w.id, tile);
    d.rests = tile;
  }
  ctx.world.entities.destroy(w.id);
  ctx.emit({ type: 'GraveWalkerGone', id: w.id, place: d.place, grave: d.grave, how, took: took.map(({ type, material, quality }) => ({ type, material, quality })), left: d.things.length, again, ...(tile < 0 ? {} : { tile }) });
  if (again) d.due = ctx.tick;
  return again;
}

/** An item in words that outlive it. */
function plain(ctx: TickContext, id: EntityId): { type: string; material: string; quality: number } {
  const item = ctx.world.entities.get(id, C.Item);
  return {
    type: ctx.registry.table<{ id: string }>('items').byIndex(item?.type ?? -1)?.id ?? '', material: ctx.registry.table<{ id: string }>('materials').byIndex(item?.material ?? -1)?.id ?? '', quality: item?.quality ?? 1,
  };
}

/** `AttackResolved` on it: whoever strikes it has a fight. */
export function graveStruck(ctx: TickContext, debts: readonly GraveDebt[], id: EntityId): void {
  const H = debts.some((d) => d.walks?.id === id) ? ctx.world.entities.get(id, C.Hostile) : undefined;
  if (H?.quiet === true) delete H.quiet;
}

/** `CreatureDied` of it: it is laid to rest, and wants nothing more. Returns the debts that are left. */
export function graveWalkerDied(ctx: TickContext, debts: readonly GraveDebt[], id: EntityId, event: GameEvent): GraveDebt[] {
  const d = debts.find((x) => x.walks?.id === id);
  if (d === undefined) return debts.slice();
  ctx.emit({ type: 'GraveWalkerGone', id, place: d.place, grave: d.grave, how: 'slain', took: [], left: d.things.length, again: false, killerId: Number(event['killerId'] ?? 0) });
  return debts.filter((x) => x !== d);
}
