/**
 * 18 § Great beasts, The visit: a great beast that nobody strikes takes what its row wants from under the open
 * sky, breaks nothing, and goes by itself; struck, it fights. What it wants, how long it stays, what sates it and
 * when it lies down are its row's (`greatBeasts`); how it is wanted is an aim ({@link BEAST_AIMS}).
 */

import { dayIndexOf, hourOf } from '@core/calendar';
import { C, ItemFlag, type BeastTook, type BeastVisit, type Body, type Hostile, type Party } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { MoverOptions } from '@core/pathfinding';
import type { Registry } from '@core/registry';
import type { RngStream } from '@core/rng';
import type { TickContext } from '@core/system';
import { BODY_SLOTS, type Edge, type EntityId, type MovementClass, type TileIndex } from '@core/types';
import { APPROACH_RADIUS, TERRITORY_RADIUS } from '@systems/animals/constants';
import type { BuildingsReader } from '@systems/buildings/reader';
import { PERCEPTION_RADIUS } from '@systems/combat/constants';
import { rangeOf } from '@systems/combat/threats';
import { moverOf } from '@systems/dwarves/shut-away';
import { killCreature } from '@systems/health/tick';
import type { ItemsReader } from '@systems/items/reader';
import type { PlantsReader } from '@systems/plants/reader';
import { neverSold } from '@systems/trade/goods';
import type { WeatherReader } from '@systems/weather/reader';
import { chebyshevDist, findCombatTarget, fortressTargets, hearthGoalTarget, isAtEdge, positionOf, retreatMember, type FortressTarget } from './ai';
import { BEAST_KIND, greatBeastRow, type BeastState, type GreatBeastRow } from './beast-schedule';
import { BEAST_BITE_TICKS, BEAST_CHASE_TICKS, BEAST_GOES_HOUR, BEAST_GROUND_LIMIT, BEAST_LOOK_TICKS, SHUT_DOOR_SEARCH } from './constants';
import { findEdgeTiles } from './parties';
import { withWayToWagon } from './way';

/** One great beast at its think. */
interface Beast {
  readonly ctx: TickContext;
  readonly id: EntityId;
  readonly H: Hostile;
  readonly P: Party;
  readonly visit: BeastVisit;
  readonly row: GreatBeastRow;
  readonly pos: TileIndex;
}

/** A thing the beast wants: what it is, the tile it lies on, and the tile the beast takes it from. */
interface Meal {
  readonly id: EntityId;
  readonly tile: TileIndex;
  readonly stand: TileIndex;
}

/** How a beast goes about what it wants. A later beast's aim is one more row of {@link BEAST_AIMS}. */
export interface BeastAim {
  /** The nearest thing it wants, still wants today and can take from the ground it can walk; null for none. */
  find(b: Beast, ground: ReadonlySet<TileIndex>): Meal | null;
  /** Where the thing it goes for lies now, or -1 once it is no longer there to take. */
  at(b: Beast, id: EntityId): TileIndex;
  /** One unit of it is taken. */
  take(b: Beast, id: EntityId): void;
}

// ---------- the ground and the ways ----------

const inOpen = (ctx: TickContext, tile: TileIndex): boolean => ctx.world.map.validIndex(tile) && ctx.world.map.hasFlag(tile, TileFlag.Outdoor);

/** Its movement class and mover options, with the open sky alone while the fortress has not struck it. */
function moverOfBeast(b: Beast): { cls: MovementClass; mover: MoverOptions } {
  const { cls, mover } = moverOf(b.ctx, b.id);
  return { cls, mover: b.H.outdoors === true ? { ...mover, openSky: true } : mover };
}

/** Every tile it can walk to from where it stands, at most `BEAST_GROUND_LIMIT`. */
function groundOf(b: Beast): ReadonlySet<TileIndex> {
  const { cls, mover } = moverOfBeast(b);
  const steps = b.ctx.readers.pathing.searchEdges(cls, mover);
  const seen = new Set<TileIndex>([b.pos]);
  const queue = [b.pos];
  for (let k = 0; k < queue.length && k < BEAST_GROUND_LIMIT; k += 1) {
    steps(queue[k] as TileIndex, (to) => {
      if (seen.has(to)) return;
      seen.add(to);
      queue.push(to);
    });
  }
  return seen;
}

/** The nine tiles round a tile on its level, itself first. */
function* round(ctx: TickContext, tile: TileIndex): Generator<TileIndex> {
  const { map } = ctx.world;
  yield tile;
  const at = map.unpack(tile);
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if ((dx !== 0 || dy !== 0) && map.inBounds(at.x + dx, at.y + dy, at.z)) yield map.index(at.x + dx, at.y + dy, at.z);
    }
  }
}

/** The tile of its ground from which it takes what lies on `tile`, itself or one beside it; -1 for none. */
function standFor(b: Beast, tile: TileIndex, ground: ReadonlySet<TileIndex>): TileIndex {
  if (!b.ctx.world.map.validIndex(tile) || (b.H.outdoors === true && !inOpen(b.ctx, tile))) return -1;
  for (const t of round(b.ctx, tile)) if (ground.has(t)) return t;
  return -1;
}

function buildingsOf(ctx: TickContext): BuildingsReader | null {
  return ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null;
}

/**
 * The way in from its ground to `goal`, found from the goal outward by the steps of `cls`, doors passed through
 * whatever their lock: the tile of its ground the search first comes out on, and the door it came through last (0
 * for none). Null with no way within `SHUT_DOOR_SEARCH` tiles.
 */
function wayIn(ctx: TickContext, goal: TileIndex, ground: ReadonlySet<TileIndex>, cls: MovementClass, mover: MoverOptions): { stand: TileIndex; door: EntityId } | null {
  const { map } = ctx.world;
  const buildings = buildingsOf(ctx);
  const door = (t: TileIndex): boolean => buildings !== null && buildings.doorAt(t);
  const steps = ctx.readers.pathing.searchEdges(cls, mover);
  const from = new Map<TileIndex, TileIndex>([[goal, -1]]);
  const queue = [goal];
  for (let k = 0; k < queue.length && k < SHUT_DOOR_SEARCH; k += 1) {
    const at = queue[k] as TileIndex;
    if (ground.has(at)) {
      const last = from.get(at) ?? -1;
      return { stand: at, door: last >= 0 && door(last) ? (buildings?.at(last) ?? 0) : 0 };
    }
    const push = (to: TileIndex): void => {
      if (from.has(to)) return;
      from.set(to, at);
      queue.push(to);
    };
    steps(at, push);
    const { x, y, z } = map.unpack(at);
    for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]] as const) {
      if (!map.inBounds(x + dx, y + dy, z)) continue;
      const to = map.index(x + dx, y + dy, z);
      if (door(to) || (door(at) && ctx.readers.pathing.passable(to, cls, mover))) push(to);
    }
  }
  return null;
}

/** Where it sits when there is nothing to take: the tile of its ground a raid would wait at, outside the way in to the hearth. */
function gateTile(b: Beast, ground: ReadonlySet<TileIndex>): TileIndex {
  const { ctx } = b;
  const goal = hearthGoalTarget(b.pos, buildingsOf(ctx), ctx);
  const way = wayIn(ctx, goal, ground, 'walker', {});
  if (way !== null) return way.stand;
  let best = b.pos;
  let least = Infinity;
  for (const t of ground) {
    const far = chebyshevDist(t, goal, ctx.world.map);
    if (far < least || (far === least && t < best)) { best = t; least = far; }
  }
  return best;
}

// ---------- what it takes ----------

function count(took: readonly BeastTook[] | undefined, what: string): number {
  return (took ?? []).reduce((sum, t) => (t.what === what ? sum + t.count : sum), 0);
}

function add(list: BeastTook[], thing: BeastTook): void {
  const same = list.find((t) => t.what === thing.what && t.id === thing.id && t.material === thing.material);
  if (same === undefined) list.push({ ...thing });
  else same.count += thing.count;
}

/** It has taken a thing: into the visit's list and the day's, and whose it was. */
function note(visit: BeastVisit, thing: BeastTook, owner: EntityId): void {
  add(visit.took, thing);
  add((visit.day ??= []), thing);
  if (owner !== 0 && !(visit.owners ?? []).includes(owner)) visit.owners = [...(visit.owners ?? []), owner].sort((a, b) => a - b);
}

/** Whether it still wants a kind of thing: today's share not taken, and not yet all that sates it. */
function wants(b: Beast, what: string): boolean {
  const need = b.row.sated.find((s) => s.what === what);
  return need !== undefined && (b.visit.eaten?.[what] ?? 0) < b.row.perDay && count(b.visit.took, what) < need.count;
}

/** All its row asks for, taken: it goes at once. */
export function beastSated(visit: BeastVisit, row: GreatBeastRow): boolean {
  return row.sated.every((s) => count(visit.took, s.what) >= s.count);
}

function tookOne(b: Beast, thing: BeastTook, owner: EntityId): void {
  const eaten = (b.visit.eaten ??= {});
  eaten[thing.what] = (eaten[thing.what] ?? 0) + thing.count;
  note(b.visit, thing, owner);
}

/** The kind of an item to the larder, by its type's row: food, drink, or neither. */
function larderKind(ctx: TickContext, id: EntityId): string {
  const type = ctx.registry.table<{ id: string; edible?: boolean; drinkable?: boolean }>('items').byIndex(ctx.world.entities.get(id, C.Item)?.type ?? -1);
  return type?.edible === true ? 'food' : type?.drinkable === true ? 'drink' : '';
}

/** What of 13's a beast may take: on the map, in nobody's hands, no merchant's, no part of a building. */
function looseItem(b: Beast, items: ItemsReader, id: EntityId): TileIndex {
  const { entities } = b.ctx.world;
  const it = entities.get(id, C.Item);
  if (it === undefined || it.carriedBy !== 0 || (it.flags & (ItemFlag.Merchant | ItemFlag.Installed)) !== 0) return -1;
  if (it.containerId !== 0 && (entities.get(it.containerId, C.Item)?.carriedBy ?? 0) !== 0) return -1;
  return items.tileOf(id);
}

/** The larder: food and drink, laid in a stockpile, dropped, in a barrel or in a hive, and the crops that stand ripe. */
const LARDER: BeastAim = {
  find(b, ground) {
    const { ctx } = b;
    const { map, entities } = ctx.world;
    let best: Meal | null = null;
    let least = Infinity;
    const offer = (id: EntityId, tile: TileIndex): void => {
      if (tile < 0) return;
      const far = chebyshevDist(b.pos, tile, map);
      if (far > least || (far === least && best !== null && id > best.id)) return;
      const stand = standFor(b, tile, ground);
      if (stand < 0) return;
      best = { id, tile, stand };
      least = far;
    };
    if (ctx.readers.has('13')) {
      const items = ctx.readers.of<ItemsReader>('13');
      for (const id of entities.with(C.Item)) {
        const kind = larderKind(ctx, id);
        if (kind !== '' && wants(b, kind)) offer(id, looseItem(b, items, id));
      }
    }
    if (ctx.readers.has('07') && wants(b, 'food')) {
      const plants = ctx.readers.of<PlantsReader>('07');
      for (const id of plants.crops()) {
        const tile = plants.cropInfo(id)?.tile ?? -1;
        if (tile >= 0 && plants.cropReady(tile)) offer(id, tile);
      }
    }
    return best;
  },
  at(b, id) {
    const { ctx } = b;
    if (!ctx.world.entities.alive(id)) return -1;
    if (ctx.world.entities.has(id, C.Item)) {
      const items = ctx.readers.of<ItemsReader>('13');
      return wants(b, larderKind(ctx, id)) ? looseItem(b, items, id) : -1;
    }
    const crop = ctx.world.entities.get(id, C.Crop);
    return crop !== undefined && wants(b, 'food') && ctx.readers.of<PlantsReader>('07').cropReady(crop.tile) ? crop.tile : -1;
  },
  take(b, id) {
    const { ctx } = b;
    const it = ctx.world.entities.get(id, C.Item);
    if (it === undefined) {
      const crop = ctx.world.entities.get(id, C.Crop);
      if (crop === undefined) return;
      tookOne(b, { what: 'food', id: ctx.registry.table<{ id: string }>('plants').byIndex(crop.plant)?.id ?? '', count: 1 }, 0);
      // 07 owns the crop and pulls it.
      ctx.emit({ type: 'CropEaten', tile: crop.tile, id: b.id });
      return;
    }
    const what = larderKind(ctx, id);
    tookOne(b, { what, id: ctx.registry.table<{ id: string }>('items').byIndex(it.type)?.id ?? '',
      material: ctx.registry.table<{ id: string }>('materials').byIndex(it.material)?.id ?? '', count: 1 }, it.ownerId);
    ctx.world.services.items?.consume(id, 1);
  },
};

/** The aims a row of `greatBeasts` may name. */
export const BEAST_AIMS: ReadonlyMap<string, BeastAim> = new Map([['larder', LARDER]]);

/** The nearest pastured animal it may take today, on its ground. */
function findPrey(b: Beast, ground: ReadonlySet<TileIndex>): EntityId {
  const { ctx, row, visit, P } = b;
  const rule = row.livestock;
  if (rule === undefined || (visit.livestock ?? 0) >= rule.perDay || dayIndexOf(ctx.tick) - dayIndexOf(P.arrivedTick) + 1 < rule.fromDay) return 0;
  let best: EntityId = 0;
  let least = Infinity;
  for (const id of ctx.world.entities.with(C.Tame)) {
    if ((ctx.world.entities.get(id, C.Tame)?.pastureId ?? 0) === 0 || (ctx.world.entities.get(id, C.Creature)?.sizeClass ?? Infinity) > rule.maxSize) continue;
    const at = positionOf(id, ctx);
    if (!ctx.world.entities.alive(id) || at < 0 || standFor(b, at, ground) < 0) continue;
    const far = chebyshevDist(b.pos, at, ctx.world.map);
    if (far < least) { best = id; least = far; }
  }
  return best;
}

/** It goes for the animal it chose; false once there is nothing more to do about it. An animal it cannot catch is left be for the day. */
function hunt(b: Beast): boolean {
  const { ctx, visit } = b;
  const prey = visit.prey;
  if (prey === undefined) return false;
  const { entities, map } = ctx.world;
  const at = entities.alive(prey.id) ? positionOf(prey.id, ctx) : -1;
  const over = (): false => {
    delete visit.prey;
    visit.livestock = (visit.livestock ?? 0) + 1;
    return false;
  };
  if (at < 0 || (b.H.outdoors === true && !inOpen(ctx, at)) || ctx.tick - prey.since >= BEAST_CHASE_TICKS) return over();
  if (map.zOf(at) !== map.zOf(b.pos) || chebyshevDist(b.pos, at, map) > 1) {
    b.H.behaviorState = 'hunt';
    if (ctx.world.services.movement?.walkTo(b.id, at, 'combat', ctx) === 'unreachable') return over();
    return true;
  }
  const species = entities.get(prey.id, C.Creature)?.species ?? -1;
  note(visit, { what: 'animal', id: ctx.registry.table<{ id: string }>('creatures').byIndex(species)?.id ?? '', count: 1 }, entities.get(prey.id, C.Tame)?.petOf ?? 0);
  killCreature(ctx, prey.id, 'eaten', b.id, { noCorpse: true });
  return over();
}

// ---------- the visit ----------

function night(ctx: TickContext): boolean {
  if (ctx.readers.has('06')) return !ctx.readers.of<WeatherReader>('06').isDaylight();
  const hour = hourOf(ctx.tick);
  return hour < 6 || hour >= 18;
}

/** The warned beast comes: one creature at its edge, let be, and its party. */
export function beastArrives(state: BeastState, ctx: TickContext): void {
  const coming = state.coming;
  if (coming === undefined || ctx.tick < coming.arrivalTick) return;
  delete state.coming;
  const row = greatBeastRow(ctx.registry, coming.species);
  if (row === undefined) return;
  const { world } = ctx;
  const tile = arrivalTile(ctx, coming.edge, row);
  const species = ctx.registry.table<{ id: string }>('creatures').index(row.species);
  if (tile < 0 || species < 0) return;
  const id = world.services.spawn.creature(species, tile, 'hostile:beast');
  if (id === 0) return;
  const partyId = world.entities.create('party');
  world.entities.add(id, C.Hostile, {
    partyId, role: BEAST_KIND, behaviorState: 'approach', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0, quiet: true, outdoors: true,
  });
  world.entities.add(partyId, C.Party, {
    civ: BEAST_KIND, purpose: BEAST_KIND, members: [id], leaderId: id, state: 'approach', goalTile: 0, goalEntity: 0, arrivedTick: ctx.tick,
    stateSince: ctx.tick, loot: [], edge: coming.edge, size: 1,
    beast: { species: row.id, stayUntil: (dayIndexOf(ctx.tick) + row.stayDays - 1) * TICKS_PER_DAY + BEAST_GOES_HOUR * TICKS_PER_HOUR, took: [] },
  });
  ctx.emit({ type: 'HostileSpawned', id, partyId });
  ctx.emit({ type: 'BeastArrived', partyId, id, species: row.id, edge: coming.edge, tile });
}

/** A tile of the edge with a way to the hall for a creature of its class, the one nearest the edge's middle; -1 for none. */
function arrivalTile(ctx: TickContext, edge: Edge, row: GreatBeastRow): TileIndex {
  const { map } = ctx.world;
  const cls = ctx.registry.table<{ id: string; movementClass?: MovementClass }>('creatures').byId(row.species)?.movementClass ?? 'large';
  const length = edge === 'n' || edge === 's' ? map.w : map.h;
  const along = Array.from(new Set(findEdgeTiles(map, edge, length)))
    .filter((t) => isAtEdge(t, edge, map) && inOpen(ctx, t) && ctx.readers.pathing.passable(t, cls));
  const middle = (length - 1) / 2;
  const off = (t: TileIndex): number => Math.abs((edge === 'n' || edge === 's' ? map.xOf(t) : map.yOf(t)) - middle);
  return withWayToWagon(ctx, along, cls).sort((a, b) => off(a) - off(b) || a - b)[0] ?? -1;
}

/** It turns for its edge: its days are up, it has had its fill, or it has lost blood enough. */
function leave(b: Pick<Beast, 'ctx' | 'id' | 'H' | 'P' | 'visit'>, why: 'left' | 'sated' | 'driven_off'): void {
  const { ctx, id, H, P, visit } = b;
  visit.leaving = why;
  delete visit.prey;
  P.state = 'retreat';
  P.stateSince = ctx.tick;
  P.goalEntity = 0;
  H.behaviorState = 'retreat';
  H.breakingDoorId = 0;
  ctx.world.services.combat?.clearTarget(id);
}

/** 18's party think for a beast's party (every `THREATS_CADENCE`): who sees it, and whether it is time to go. */
export function beastPartyThink(partyId: EntityId, P: Party, ctx: TickContext, targets: readonly FortressTarget[] = fortressTargets(ctx)): void {
  const visit = P.beast;
  const id = P.members[0] ?? 0;
  const H = ctx.world.entities.get(id, C.Hostile);
  if (visit === undefined || H === undefined || !ctx.world.entities.alive(id)) return;
  const pos = positionOf(id, ctx);
  for (const t of targets) {
    if (!t.dwarf || pos < 0 || visit.seenBy?.includes(t.id) === true || ctx.world.map.zOf(pos) !== t.z ||
        chebyshevDist(pos, t.tile, ctx.world.map) > PERCEPTION_RADIUS || !ctx.readers.pathing.lineOfSight(t.tile, pos)) continue;
    visit.seenBy = [...(visit.seenBy ?? []), t.id].sort((a, b) => a - b);
    ctx.emit({ type: 'BeastSeen', partyId, id: t.id, species: visit.species });
  }
  if (P.state !== 'retreat' && ctx.tick >= visit.stayUntil) leave({ ctx, id, H, P, visit }, 'left');
}

/** What it has left, percent: the least of its blood, its head and its torso. A beast this large is killed by a wound to one of the two long before it has bled half. */
function strengthLeft(body: Readonly<Body>): number {
  let least = body.maxBlood > 0 ? (body.blood * 100) / body.maxBlood : 100;
  BODY_SLOTS.forEach((slot, k) => {
    const part = body.parts[k];
    if ((slot === 'head' || slot === 'torso') && part !== undefined && part.maxHp > 0) least = Math.min(least, (part.hp * 100) / part.maxHp);
  });
  return least;
}

/** 18's member think for a beast. */
export function beastThink(id: EntityId, H: Hostile, P: Party, pos: TileIndex, ctx: TickContext, targets: readonly FortressTarget[] = fortressTargets(ctx)): void {
  const visit = P.beast;
  const row = visit === undefined ? undefined : greatBeastRow(ctx.registry, visit.species);
  if (visit === undefined || row === undefined) return;
  const b: Beast = { ctx, id, H, P, visit, row, pos };
  const species = ctx.registry.table<{ id: string; temper: string; fleeBloodPercent: number | null }>('creatures').byId(row.species);
  if (P.state !== 'retreat') {
    const body = ctx.world.entities.get(id, C.Body);
    const flee = species?.fleeBloodPercent ?? null;
    if (flee !== null && body !== undefined && strengthLeft(body) < flee) leave(b, 'driven_off');
    else if (beastSated(visit, row)) leave(b, 'sated');
  }
  if (P.state === 'retreat') {
    retreatMember(id, H, P, pos, ctx);
    return;
  }
  if (visit.engaged !== undefined) {
    if (fight(b, targets)) return;
  } else if (quarrel(b, species?.temper ?? 'neutral', targets)) return;
  else if (row.asleep === 'night' && P.state === 'loiter' && visit.prey === undefined && night(ctx)) {
    if (H.behaviorState !== 'asleep') ctx.world.services.movement?.stopWalking(id);
    H.behaviorState = 'asleep';
    return;
  }
  if (hunt(b)) return;
  graze(b, BEAST_AIMS.get(row.aim));
}

/** It goes to what it wants and takes a unit every `BEAST_BITE_TICKS`; with nothing to take it sits by the gate and looks round again. */
function graze(b: Beast, aim: BeastAim | undefined): void {
  const { ctx, H, P, visit, pos } = b;
  const { map } = ctx.world;
  if (P.goalEntity !== 0) {
    const tile = aim?.at(b, P.goalEntity) ?? -1;
    if (tile >= 0 && map.zOf(tile) === map.zOf(pos) && chebyshevDist(pos, tile, map) <= 1 && (H.outdoors !== true || inOpen(ctx, tile))) {
      if (P.state === 'approach') setState(P, 'loiter', ctx);
      H.behaviorState = 'eat';
      ctx.world.services.movement?.stopWalking(b.id);
      if (ctx.tick < (visit.nextAt ?? 0)) return;
      visit.nextAt = ctx.tick + BEAST_BITE_TICKS;
      aim?.take(b, P.goalEntity);
      return;
    }
    if (tile >= 0 && pos !== P.goalTile && ctx.world.services.movement?.walkTo(b.id, P.goalTile, 'combat', ctx) !== 'unreachable') {
      H.behaviorState = 'approach';
      return;
    }
    P.goalEntity = 0;
  }
  if (ctx.tick >= (visit.nextAt ?? 0)) look(b, aim);
  if (P.goalEntity !== 0 || visit.prey !== undefined) return;
  if (H.breakingDoorId !== 0 && breakIn(b)) return;
  if (P.goalTile > 0 && pos !== P.goalTile && ctx.world.services.movement?.walkTo(b.id, P.goalTile, 'combat', ctx) !== 'unreachable') {
    H.behaviorState = 'approach';
    return;
  }
  if (P.state === 'approach') setState(P, 'loiter', ctx);
  H.behaviorState = 'sit';
}

/** It looks round: an animal, then a thing it wants, then, once struck, the way in to one; else the gate. */
function look(b: Beast, aim: BeastAim | undefined): void {
  const { ctx, H, P, visit } = b;
  visit.nextAt = ctx.tick + BEAST_LOOK_TICKS;
  H.breakingDoorId = 0;
  const ground = groundOf(b);
  const prey = findPrey(b, ground);
  if (prey !== 0) {
    visit.prey = { id: prey, since: ctx.tick };
    return;
  }
  const meal = aim?.find(b, ground) ?? null;
  if (meal !== null) {
    P.goalEntity = meal.id;
    P.goalTile = meal.stand;
    visit.nextAt = ctx.tick;
    return;
  }
  if (visit.engaged !== undefined && breaksDoors(b)) {
    const door = doorToWants(b, aim, ground);
    if (door !== null) {
      P.goalTile = door.stand;
      H.breakingDoorId = door.door;
      return;
    }
  }
  P.goalTile = gateTile(b, ground);
}

function setState(P: Party, state: string, ctx: TickContext): void {
  P.state = state;
  P.stateSince = ctx.tick;
}

// ---------- struck ----------

function breaksDoors(b: Beast): boolean {
  return b.ctx.registry.table<{ id: string; flags?: { breaksDoors?: boolean } }>('creatures').byId(b.row.species)?.flags?.breaksDoors === true;
}

/** The door between its ground and the nearest thing it wants behind one, else the hearth. */
function doorToWants(b: Beast, aim: BeastAim | undefined, ground: ReadonlySet<TileIndex>): { stand: TileIndex; door: EntityId } | null {
  const { ctx } = b;
  const { cls, mover } = moverOfBeast(b);
  // Every tile a creature of its class could stand on, as if it stood on it: the nearest thing it wants anywhere.
  const everywhere = { has: (t: TileIndex): boolean => ctx.readers.pathing.passable(t, cls, mover) } as ReadonlySet<TileIndex>;
  const meal = aim?.find(b, everywhere) ?? null;
  for (const goal of [meal?.stand ?? -1, hearthGoalTarget(b.pos, buildingsOf(ctx), ctx)]) {
    const way = goal < 0 ? null : wayIn(ctx, goal, ground, cls, mover);
    if (way !== null && way.door !== 0) return way;
  }
  return null;
}

/** At the door it means to break it strikes it, as a party's breaker does (14 § Doors and hatches); false when it is not there yet, or the door is down. */
function breakIn(b: Beast): boolean {
  const { ctx, H, P, pos } = b;
  if (buildingsOf(ctx)?.get(H.breakingDoorId)?.state !== 'built') {
    H.breakingDoorId = 0;
    b.visit.nextAt = ctx.tick;
    return false;
  }
  if (pos !== P.goalTile) return false;
  H.behaviorState = 'break';
  ctx.emit({ type: 'DoorBreakAttempt', id: b.id, doorId: H.breakingDoorId });
  return true;
}

/** Struck, it takes 16's part against the fortress: whom it can come at, or reach with a stone from where it stands. */
function fight(b: Beast, targets: readonly FortressTarget[]): boolean {
  const { ctx, id, H, P, pos } = b;
  const combat = ctx.world.services.combat;
  const { map } = ctx.world;
  let target = findCombatTarget(id, pos, BEAST_KIND, ctx, targets, true);
  const range = target === 0 ? rangeOf(ctx.world.entities, ctx.registry, id) ?? 0 : 0;
  let least = Infinity;
  for (const t of range === 0 ? [] : targets) {
    const far = chebyshevDist(pos, t.tile, map);
    if (far <= range && far < least && ctx.readers.pathing.lineOfFire(pos, t.tile)) { target = t.id; least = far; }
  }
  if (target === 0) {
    if ((combat?.targetOf(id) ?? 0) !== 0) return true;
    if (P.state === 'engage') setState(P, 'loiter', ctx);
    return false;
  }
  if (combat?.targetOf(id) !== target) combat?.setTarget(id, target);
  H.behaviorState = 'attack';
  if (P.state !== 'engage') setState(P, 'engage', ctx);
  return true;
}

/** The tiles round it in which a beast let be turns on someone, by its temper (08 § Wild behavior); a neutral one on nobody. */
const TEMPER_RADIUS: Readonly<Record<string, number>> = { territorial: TERRITORY_RADIUS, aggressive: APPROACH_RADIUS };

/**
 * One with a temper for it goes for whoever comes near it under the open sky, and lets go of them once they are
 * out of its ground or under a roof. While it holds a quarry it is a foe like any other; a neutral one never is.
 */
function quarrel(b: Beast, temper: string, targets: readonly FortressTarget[]): boolean {
  const { ctx, id, H, P, pos } = b;
  const radius = TEMPER_RADIUS[temper] ?? 0;
  if (radius === 0) return false;
  const combat = ctx.world.services.combat;
  const { map } = ctx.world;
  const held = combat?.targetOf(id) ?? 0;
  let target: EntityId = 0;
  let least = Infinity;
  for (const t of targets) {
    const far = chebyshevDist(pos, t.tile, map);
    if (!inOpen(ctx, t.tile) || far >= least || far > (t.id === held ? PERCEPTION_RADIUS : radius)) continue;
    if (!ctx.readers.pathing.reachable(pos, t.tile, moverOf(ctx, id).cls) || !ctx.readers.pathing.lineOfSight(pos, t.tile)) continue;
    target = t.id;
    least = far;
  }
  if (target === 0) {
    if (held !== 0) combat?.clearTarget(id);
    H.quiet = true;
    return false;
  }
  delete H.quiet;
  if (held !== target) combat?.setTarget(id, target);
  H.behaviorState = 'attack';
  if (P.state !== 'loiter') setState(P, 'loiter', ctx);
  return true;
}

/** The fortress has struck it, by a blow, a shot, a spell or a trap (`by` 0): it is let be no more. */
export function engageBeast(ctx: TickContext, beast: EntityId, by: EntityId): void {
  const { entities } = ctx.world;
  const H = entities.get(beast, C.Hostile);
  if (H?.role !== BEAST_KIND) return;
  if (by !== 0 && entities.get(by, C.Creature)?.faction !== 'fortress') return;
  const P = entities.get(H.partyId, C.Party);
  const visit = P?.beast;
  if (P === undefined || visit === undefined || P.state === 'gone') return;
  delete H.quiet;
  delete H.outdoors;
  // One already on its way home goes on: whoever wants it must catch it.
  if (visit.engaged !== undefined || P.state === 'retreat') return;
  visit.engaged = ctx.tick;
  visit.nextAt = ctx.tick;
  delete visit.prey;
  P.goalEntity = 0;
  if (H.behaviorState === 'asleep') H.behaviorState = 'approach';
  ctx.emit({ type: 'BeastEngaged', partyId: H.partyId, id: beast, species: visit.species, by });
}

/** A fortress dwarf it killed counts to its visit. */
export function beastKilled(ctx: TickContext, killer: EntityId, faction: unknown, species: unknown): void {
  const H = killer === 0 ? undefined : ctx.world.entities.get(killer, C.Hostile);
  if (H?.role !== BEAST_KIND || faction !== 'fortress' || species !== ctx.registry.table('creatures').index('dwarf')) return;
  const visit = ctx.world.entities.get(H.partyId, C.Party)?.beast;
  if (visit !== undefined) visit.killed = (visit.killed ?? 0) + 1;
}

/** The day is over (`DayPassed`): each beast on the map tells what it took, and is hungry again. */
export function beastDayOver(ctx: TickContext): void {
  for (const partyId of ctx.world.entities.with(C.Party)) {
    const P = ctx.world.entities.get(partyId, C.Party);
    const visit = P?.beast;
    if (P === undefined || visit === undefined || P.state === 'gone') continue;
    if (visit.day !== undefined) ctx.emit({ type: 'BeastFed', partyId, id: P.leaderId, species: visit.species, took: visit.day });
    delete visit.day;
    delete visit.eaten;
    delete visit.livestock;
  }
}

/** The party's end: gone over its edge, or dead. */
export function beastGone(partyId: EntityId, P: Party, ctx: TickContext): void {
  const visit = P.beast;
  if (visit === undefined) return;
  const outcome = (P.despawnedCount ?? 0) > 0 ? visit.leaving ?? 'left' : 'slain';
  P.outcome = outcome;
  ctx.emit({ type: 'BeastLeft', partyId, species: visit.species, outcome, took: visit.took, engaged: visit.engaged !== undefined, owners: visit.owners ?? [], killed: visit.killed ?? 0 });
}

/** A beast killed drops its sack where it fell: trade goods, each worth what its row says, no good that no caravan sells. */
export function dropSack(P: Party, tile: TileIndex, ctx: TickContext, rng: () => RngStream): void {
  const sack = P.beast === undefined ? undefined : greatBeastRow(ctx.registry, P.beast.species)?.sack;
  if (sack === undefined || !ctx.world.map.validIndex(tile)) return;
  const pool = sackPool(ctx.registry, sack.min, sack.max);
  if (pool.length === 0) return;
  const stream = rng();
  for (let i = 0; i < sack.count; i += 1) {
    const good = pool[stream.int(0, pool.length - 1)];
    if (good !== undefined) ctx.world.services.spawn.item(good.type, good.material, tile, 1, 1);
  }
}

/** Crafts of a metal and cut gems, of common quality, worth `min` to `max` marks, in table order. */
export function sackPool(registry: Registry, min: number, max: number): readonly { readonly type: number; readonly material: number }[] {
  const items = registry.table<{ id: string; category: string; mult?: number }>('items');
  const materials = registry.table<{ id: string; class: string; value: number }>('materials');
  const out: { type: number; material: number }[] = [];
  for (const type of items.ids()) {
    const item = items.byId(type);
    const cls = item?.category === 'stone/gem_cut' ? 'gem' : item?.category.startsWith('craft/') === true ? 'metal' : '';
    if (item === undefined || cls === '') continue;
    for (const id of materials.ids()) {
      const material = materials.byId(id);
      const worth = ((item.mult ?? 1000) * (material?.value ?? 0)) / 1000;
      if (material?.class !== cls || worth < min || worth > max || neverSold(type, id, 0)) continue;
      out.push({ type: items.index(type), material: materials.index(id) });
    }
  }
  return out;
}
