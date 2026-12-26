/**
 * 18 § Great beasts, The visit: a great beast that nobody strikes takes what its row wants from under the open
 * sky, breaks nothing, and goes by itself; struck, it fights. What it wants, how long it stays, what sates it and
 * when it lies down are its row's (`greatBeasts`); how it is wanted is an aim ({@link BEAST_AIMS}).
 */

import { dayIndexOf, hourOf } from '@core/calendar';
import { C, type Body, type Hostile, type Party } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { MoverOptions } from '@core/pathfinding';
import type { Registry } from '@core/registry';
import type { RngStream } from '@core/rng';
import type { TickContext } from '@core/system';
import type { Edge, EntityId, MovementClass, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import { PERCEPTION_RADIUS } from '@systems/combat/constants';
import { rangeOf, strikeTile } from '@systems/combat/threats';
import { moverOf } from '@systems/dwarves/shut-away';
import { killCreature } from '@systems/health/tick';
import { neverSold } from '@systems/trade/goods';
import type { WeatherReader } from '@systems/weather/reader';
import { chebyshevDist, findCombatTarget, fortressTargets, hearthGoalTarget, isAtEdge, positionOf, retreatMember, type FortressTarget } from './ai';
import { burnIt, findBurn, flies, flyHome, goTo, hanging, hunted, landingTile, perchTile, skyGround } from './beast-air';
import { BEAST_AIMS, beastSated, inOpen, note, standFor, type Beast, type BeastAim } from './beast-aims';
import { chill, thaw, waterside } from './beast-cold';
import { groundRadius, inDefence, lettingBe } from './beast-ground';
import { dwarfGone, lookedAt, markDwarf, MARKED, seek, stillHere } from './beast-marked';
import { byNight, hides, turnIn, turningTick } from './beast-nights';
import { smoulder, sow } from './beast-root';
import { breakWork, findWork } from './beast-works';
import { BEAST_KIND, greatBeastRow, type BeastState, type GreatBeastRow } from './beast-schedule';
import { BEAST_BITE_TICKS, BEAST_CHASE_TICKS, BEAST_DEFENCE_TICKS, BEAST_GOES_HOUR, BEAST_GROUND_LIMIT, BEAST_HOP_TICKS, BEAST_LOOK_TICKS, SHUT_DOOR_SEARCH } from './constants';
import { findEdgeTiles } from './parties';
import { gapToWagon, withWayToWagon } from './way';
import { burns } from './wreck';

// ---------- the ground and the ways ----------

/** Its movement class and mover options, with the open sky alone while the fortress has not struck it. */
function moverOfBeast(b: Beast): { cls: MovementClass; mover: MoverOptions } {
  const { cls, mover } = moverOf(b.ctx, b.id);
  return { cls, mover: b.H.outdoors === true ? { ...mover, openSky: true } : mover };
}

/** Every tile it can walk to from where it stands, at most `BEAST_GROUND_LIMIT`. */
function groundOf(b: Beast): ReadonlySet<TileIndex> {
  if (flies(b.ctx, b.id)) return skyGround(b.ctx);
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
  if (flies(ctx, b.id)) return perchTile(b);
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

/** The nearest pastured animal it may take today, on its ground; with none, for one that takes them, the nearest wild grazer. */
function findPrey(b: Beast, ground: ReadonlySet<TileIndex>): EntityId {
  const { ctx, row, visit, P } = b;
  const rule = row.livestock;
  // One that flies comes to its perch first: what it chased from the map's edge would be home before it.
  if (rule === undefined || (P.state === 'approach' && flies(ctx, b.id)) || (visit.livestock ?? 0) >= rule.perDay || dayIndexOf(ctx.tick) - dayIndexOf(P.arrivedTick) + 1 < rule.fromDay) return 0;
  const { entities } = ctx.world;
  const nearest = (ids: readonly EntityId[], food: (id: EntityId) => boolean): EntityId => {
    let best: EntityId = 0;
    let least = Infinity;
    for (const id of ids) {
      if (!food(id) || (entities.get(id, C.Creature)?.sizeClass ?? Infinity) > rule.maxSize) continue;
      const at = positionOf(id, ctx);
      if (!entities.alive(id) || at < 0 || standFor(b, at, ground) < 0) continue;
      const far = chebyshevDist(b.pos, at, ctx.world.map);
      if (far < least) { best = id; least = far; }
    }
    return best;
  };
  const pastured = nearest(entities.with(C.Tame), (id) => (entities.get(id, C.Tame)?.pastureId ?? 0) !== 0);
  if (pastured !== 0 || rule.wild !== true) return pastured;
  const species = ctx.registry.table<{ id: string; diet: string }>('creatures');
  return nearest(entities.with(C.Wild), (id) => species.byIndex(entities.get(id, C.Creature)?.species ?? -1)?.diet === 'grazer');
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
    if (goTo(b, at) === 'unreachable') return over();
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

const EDGES: readonly Edge[] = ['n', 'e', 's', 'w'];

/** The warned beast comes: one creature at its edge, let be, and its party. With no way to the hall from any edge it goes another way, and that is told. */
export function beastArrives(state: BeastState, ctx: TickContext): void {
  const coming = state.coming;
  if (coming === undefined || ctx.tick < coming.arrivalTick) return;
  delete state.coming;
  const row = greatBeastRow(ctx.registry, coming.species);
  if (row === undefined) return;
  // One that comes for a dwarf has no reason to come once that dwarf is dead.
  const marked = row.aim === MARKED ? coming.marked ?? markDwarf(ctx)?.id ?? 0 : undefined;
  if (marked !== undefined && !stillHere(ctx, marked)) {
    ctx.emit({ type: 'BeastCalledOff', species: row.id, name: coming.markedName ?? '' });
    return;
  }
  const { world } = ctx;
  const species = ctx.registry.table<{ id: string }>('creatures').index(row.species);
  // Its own edge, unless it comes nearer to the hall from another (T-1750).
  let way: { edge: Edge; tile: TileIndex; gap: number } | undefined;
  for (const from of [coming.edge, ...EDGES.filter((e) => e !== coming.edge)]) {
    if (way?.gap === 0) break;
    const at = arrivalTile(ctx, from, row);
    const gap = at < 0 ? 0 : gapToWagon(ctx, at, classOf(ctx, row));
    if (at >= 0 && (way === undefined || gap < way.gap)) way = { edge: from, tile: at, gap };
  }
  if (way === undefined || species < 0) {
    ctx.emit({ type: 'BeastCalledOff', species: row.id, name: '', why: 'no_way' });
    return;
  }
  const { edge, tile } = way;
  const id = world.services.spawn.creature(species, tile, 'hostile:beast');
  if (id === 0) return;
  const partyId = world.entities.create('party');
  const H: Hostile = {
    partyId, role: BEAST_KIND, behaviorState: 'approach', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0, quiet: true,
    // One that wants a dwarf goes in wherever no door is shut to it.
    ...(marked === undefined ? { outdoors: true as const } : {}),
  };
  hides(ctx, id, H);
  world.entities.add(id, C.Hostile, H);
  world.entities.add(partyId, C.Party, {
    civ: BEAST_KIND, purpose: BEAST_KIND, members: [id], leaderId: id, state: 'approach', goalTile: 0, goalEntity: 0, arrivedTick: ctx.tick,
    stateSince: ctx.tick, loot: [], edge, size: 1,
    beast: { species: row.id, stayUntil: byNight(row) ? turningTick(ctx, ctx.tick, row.stayDays) : (dayIndexOf(ctx.tick) + row.stayDays - 1) * TICKS_PER_DAY + BEAST_GOES_HOUR * TICKS_PER_HOUR, took: [], ...(marked === undefined ? {} : { marked }) },
  });
  ctx.emit({ type: 'HostileSpawned', id, partyId });
  ctx.emit({ type: 'BeastArrived', partyId, id, species: row.id, edge, tile, ...(marked === undefined ? {} : { name: world.entities.get(marked, C.Creature)?.name ?? '' }) });
}

const classOf = (ctx: TickContext, row: GreatBeastRow): MovementClass =>
  ctx.registry.table<{ id: string; movementClass?: MovementClass }>('creatures').byId(row.species)?.movementClass ?? 'large';

/** A tile of the edge with a way to the hall for a creature of its class, the one nearest the edge's middle; -1 for none. */
function arrivalTile(ctx: TickContext, edge: Edge, row: GreatBeastRow): TileIndex {
  const { map } = ctx.world;
  const cls = classOf(ctx, row);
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
  delete visit.burn;
  delete visit.leg;
  delete visit.up;
  delete visit.work;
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
    if (!t.dwarf || pos < 0 || H.stealthed || visit.seenBy?.includes(t.id) === true || (ctx.world.map.zOf(pos) !== t.z && !flies(ctx, id)) ||
        chebyshevDist(pos, t.tile, ctx.world.map) > PERCEPTION_RADIUS || !ctx.readers.pathing.lineOfSight(t.tile, pos)) continue;
    visit.seenBy = [...(visit.seenBy ?? []), t.id].sort((a, b) => a - b);
    ctx.emit({ type: 'BeastSeen', partyId, id: t.id, species: visit.species });
  }
  // One that comes by night goes as it turns in, on its last morning.
  if (P.state !== 'retreat' && ctx.tick >= visit.stayUntil && !byNight(greatBeastRow(ctx.registry, visit.species))) leave({ ctx, id, H, P, visit }, 'left');
}

/** What it has left of its blood, percent. Pain neither turns a great beast nor fells it (17 § Bleeding, pain, consciousness). */
function strengthLeft(body: Readonly<Body>): number {
  return body.maxBlood > 0 ? (body.blood * 100) / body.maxBlood : 100;
}

/** 18's member think for a beast. */
export function beastThink(id: EntityId, H: Hostile, P: Party, pos: TileIndex, ctx: TickContext, targets: readonly FortressTarget[] = fortressTargets(ctx)): void {
  const visit = P.beast;
  const row = visit === undefined ? undefined : greatBeastRow(ctx.registry, visit.species);
  if (visit === undefined || row === undefined) return;
  const b: Beast = { ctx, id, H, P, visit, row, pos };
  const species = ctx.registry.table<{ id: string; temper: string; fleeBloodPercent: number | null }>('creatures').byId(row.species);
  sow(b);
  smoulder(b);
  chill(b, targets);
  if (P.state !== 'retreat') {
    const body = ctx.world.entities.get(id, C.Body);
    const flee = species?.fleeBloodPercent ?? null;
    if (flee !== null && body !== undefined && strengthLeft(body) < flee) leave(b, 'driven_off');
    else if (beastSated(visit, row)) leave(b, 'sated');
  }
  if (P.state === 'retreat') {
    if (flies(ctx, id)) flyHome(b);
    else retreatMember(id, H, P, pos, ctx);
    return;
  }
  if (row.aim === MARKED) {
    huntMarked(b, targets);
    return;
  }
  if (visit.engaged !== undefined) {
    if (fight(b, targets)) return;
  } else if (quarrel(b, targets)) return;
  else if (row.asleep === 'night' && P.state === 'loiter' && visit.prey === undefined && night(ctx)) {
    if (H.behaviorState !== 'asleep') ctx.world.services.movement?.stopWalking(id);
    H.behaviorState = 'asleep';
    return;
  }
  if (turnIn(b)) return;
  if (hunt(b) || burnIt(b) || breakWork(b)) return;
  graze(b, BEAST_AIMS.get(row.aim));
}

/** The night of one that wants a dwarf: that dwarf, then whoever struck it, then the wait at the door nearest its dwarf. */
function huntMarked(b: Beast, targets: readonly FortressTarget[]): void {
  const { ctx, id, H, P, visit, pos } = b;
  if (dwarfGone(b)) return;
  lookedAt(b, targets);
  if ((ctx.world.services.combat?.targetOf(id) ?? 0) === 0 && turnIn(b)) return;
  if (seek(b) || (visit.engaged !== undefined && fight(b, targets))) return;
  if (ctx.tick >= (visit.nextAt ?? 0)) {
    visit.nextAt = ctx.tick + BEAST_LOOK_TICKS;
    const ground = groundOf(b);
    const { cls, mover } = moverOfBeast(b);
    const at = positionOf(visit.marked ?? 0, ctx);
    P.goalTile = (at < 0 ? null : wayIn(ctx, at, ground, cls, mover))?.stand ?? gateTile(b, ground);
  }
  if (P.goalTile > 0 && pos !== P.goalTile && goTo(b, P.goalTile) !== 'unreachable') {
    H.behaviorState = 'approach';
    return;
  }
  if (P.state === 'approach') setState(P, 'loiter', ctx);
  ctx.world.services.movement?.stopWalking(id);
  H.behaviorState = 'sit';
}

/** It goes to what it wants and takes a unit every `BEAST_BITE_TICKS`; with nothing to take it sits by the gate and looks round again. */
function graze(b: Beast, aim: BeastAim | undefined): void {
  const { ctx, H, P, visit, pos } = b;
  const { map } = ctx.world;
  if (P.goalEntity !== 0) {
    const tile = aim?.at(b, P.goalEntity) ?? -1;
    if (tile >= 0 && map.zOf(tile) === map.zOf(pos) && chebyshevDist(pos, tile, map) <= 1 && (H.outdoors !== true || inOpen(ctx, tile))) {
      if (P.state === 'approach') setState(P, 'loiter', ctx);
      H.behaviorState = aim?.doing ?? 'eat';
      ctx.world.services.movement?.stopWalking(b.id);
      if (ctx.tick < (visit.nextAt ?? 0)) return;
      visit.nextAt = ctx.tick + BEAST_BITE_TICKS;
      aim?.take(b, P.goalEntity);
      return;
    }
    if (tile >= 0 && pos !== P.goalTile && goTo(b, P.goalTile) !== 'unreachable') {
      H.behaviorState = 'approach';
      return;
    }
    P.goalEntity = 0;
  }
  if (ctx.tick >= (visit.nextAt ?? 0)) look(b, aim);
  if (P.goalEntity !== 0 || visit.prey !== undefined || visit.burn !== undefined || visit.work !== undefined) return;
  if (H.breakingDoorId !== 0 && breakIn(b)) return;
  if (P.goalTile > 0 && pos !== P.goalTile && goTo(b, P.goalTile) !== 'unreachable') {
    H.behaviorState = 'approach';
    return;
  }
  if (P.state === 'approach') setState(P, 'loiter', ctx);
  if (pos === P.goalTile) aim?.idle?.there(b);
  H.behaviorState = 'sit';
}

/** It looks round: an animal, then a thing it wants, something to burn, then, once struck, the way in to one; else the gate, or its perch. */
function look(b: Beast, aim: BeastAim | undefined): void {
  const { ctx, H, P, visit } = b;
  visit.nextAt = ctx.tick + BEAST_LOOK_TICKS;
  H.breakingDoorId = 0;
  const ground = groundOf(b);
  const first = aim?.first === true ? aim.find(b, ground) : null;
  const prey = first === null ? findPrey(b, ground) : 0;
  if (prey !== 0) {
    visit.prey = { id: prey, since: ctx.tick };
    return;
  }
  const meal = first ?? aim?.find(b, ground) ?? null;
  if (meal !== null) {
    P.goalEntity = meal.id;
    P.goalTile = meal.stand;
    visit.nextAt = ctx.tick;
    return;
  }
  if (b.row.burnsPerDay !== undefined && P.state !== 'approach' && (visit.burnt ?? 0) < b.row.burnsPerDay) {
    const burn = findBurn(b);
    if (burn !== null) {
      visit.burn = burn;
      return;
    }
  }
  if (P.state !== 'approach' && findWork(b, ground)) return;
  if (visit.engaged !== undefined && breaksDoors(b)) {
    const door = doorToWants(b, aim, ground);
    if (door !== null) {
      P.goalTile = door.stand;
      H.breakingDoorId = door.door;
      return;
    }
  }
  const idle = b.row.aim === 'water' ? waterside(b, ground) : aim?.idle?.tile(b, ground) ?? -1;
  P.goalTile = idle >= 0 ? idle : gateTile(b, ground);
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
    // One that breaks wood alone has met its match in a stone door.
    if (way !== null && way.door !== 0 && (b.row.breaks?.wooden !== true || burns(buildingsOf(ctx)?.get(way.door)?.material ?? -1, ctx))) return way;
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
  if (flies(b.ctx, b.id)) return fightFromTheAir(b, targets);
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

/**
 * One that flies fights whom it sees under the open sky, and whoever under a roof its breath can reach. It comes
 * down to do it, on ground its foe can walk to, and breathes from there: nobody is burnt from out of reach.
 */
function fightFromTheAir(b: Beast, targets: readonly FortressTarget[]): boolean {
  if (hanging(b)) return true;
  const { ctx, id, P, pos } = b;
  const { map } = ctx.world;
  const range = rangeOf(ctx.world.entities, ctx.registry, id) ?? 1;
  const held = ctx.world.services.combat?.targetOf(id) ?? 0;
  let target: FortressTarget | null = null;
  let least = Infinity;
  for (const t of targets) {
    const open = inOpen(ctx, t.tile);
    const far = chebyshevDist(pos, t.tile, map) + (open ? 0 : range) + (t.id === held ? -2 : 0);
    if (far >= least || chebyshevDist(pos, t.tile, map) > PERCEPTION_RADIUS) continue;
    if (open ? !ctx.readers.pathing.lineOfSight(pos, t.tile) : !ctx.readers.pathing.lineOfFire(pos, t.tile)) continue;
    target = t;
    least = far;
  }
  if (target === null) {
    if (held !== 0) ctx.world.services.combat?.clearTarget(id);
    if (P.state === 'engage') setState(P, 'loiter', ctx);
    return false;
  }
  comeDownOn(b, target, range, targets);
  if (P.state !== 'engage') setState(P, 'engage', ctx);
  return true;
}

/**
 * It lands within reach of its quarry, then 16 fights with it: breath from where it stands, and teeth beside it. It
 * stands `BEAST_HOP_TICKS` to whoever has come up to it, then lifts over them and lands out of their reach.
 */
function comeDownOn(b: Beast, target: FortressTarget, range: number, targets: readonly FortressTarget[]): void {
  const { ctx, id, H, P, visit, pos } = b;
  const combat = ctx.world.services.combat;
  const { map } = ctx.world;
  H.behaviorState = 'attack';
  // The landing is chosen once: until it is reached, or its quarry has gone from under it.
  const held = visit.landing;
  if (held !== undefined && pos !== held && chebyshevDist(held, target.tile, map) <= range) {
    if (goTo(b, held) !== 'unreachable') return;
  }
  delete visit.landing;
  const close = targets.filter((t) => chebyshevDist(pos, t.tile, map) <= 1).map((t) => t.tile);
  if (close.length === 0) delete visit.closeSince;
  else if (ctx.tick - (visit.closeSince ??= ctx.tick) >= BEAST_HOP_TICKS) {
    delete visit.closeSince;
    const hop = landingTile(b, target.tile, range, close);
    if (hop >= 0) {
      visit.landing = hop;
      combat?.clearTarget(id);
      goTo(b, hop);
      return;
    }
  }
  const near = chebyshevDist(pos, target.tile, map) <= range && ctx.readers.pathing.lineOfFire(pos, target.tile);
  const land = near || !inOpen(ctx, target.tile) || map.kindAt(pos) === TileKind.Open || !ctx.readers.pathing.reachable(target.tile, pos, 'walker') ? landingTile(b, target.tile, range) : -1;
  if (land >= 0 && land !== pos) {
    visit.landing = land;
    P.goalEntity = 0;
    combat?.clearTarget(id);
    goTo(b, land);
    return;
  }
  if (combat?.targetOf(id) !== target.id) combat?.setTarget(id, target.id);
}

/**
 * One with a temper for it goes for whoever comes on the ground it keeps under the open sky, and lets go of them once
 * they are off it, under a roof or down, or a blow of its own has gone home. It is no fight: it stays `quiet`, so only
 * the one it goes for minds it. A neutral one goes for nobody.
 */
function quarrel(b: Beast, targets: readonly FortressTarget[]): boolean {
  const { ctx, id, H, P, visit, pos } = b;
  const { entities, map } = ctx.world;
  const radius = groundRadius(entities, ctx.registry, id);
  if (radius === 0) return false;
  const combat = ctx.world.services.combat;
  const air = flies(ctx, id);
  const held = combat?.targetOf(id) ?? 0;
  const ground = held === 0 ? pos : visit.quarrel?.ground ?? pos;
  let target: FortressTarget | null = null;
  let least = Infinity;
  for (const t of ctx.tick < (visit.calmUntil ?? 0) ? [] : targets) {
    const far = chebyshevDist(pos, t.tile, map);
    // A pastured animal is its food, by the day; a dwarf, or a dog trained for it, is a quarrel.
    if ((!t.dwarf && !t.guard) || far >= least || !inOpen(ctx, t.tile)) continue;
    // One that flies comes down to whoever goes for it under arms: a squad need not climb to its perch.
    if (air && hunted(ctx, id, t.id) ? far > PERCEPTION_RADIUS : chebyshevDist(ground, t.tile, map) > radius) continue;
    if (strikeTile(ctx.readers, entities, id, pos, t.tile) < 0 || !ctx.readers.pathing.lineOfSight(pos, t.tile)) continue;
    target = t;
    least = far;
  }
  if (target === null) {
    if (held !== 0) combat?.clearTarget(id);
    if (visit.quarrel !== undefined && ctx.tick - visit.quarrel.last <= BEAST_DEFENCE_TICKS) lettingBe(ctx, id, targets);
    delete visit.landing;
    H.quiet = true;
    return false;
  }
  visit.quarrel = { ground, last: ctx.tick };
  if (air) comeDownOn(b, target, rangeOf(ctx.world.entities, ctx.registry, id) ?? 1, targets);
  else if (held !== target.id) combat?.setTarget(id, target.id);
  H.behaviorState = 'attack';
  if (P.state !== 'loiter') setState(P, 'loiter', ctx);
  return true;
}

/** The fortress has struck it, by a blow, a shot, a spell or a trap (`by` 0): it is let be no more, unless the blow was struck {@link inDefence}. */
export function engageBeast(ctx: TickContext, beast: EntityId, by: EntityId): void {
  const { entities } = ctx.world;
  const H = entities.get(beast, C.Hostile);
  if (H?.role !== BEAST_KIND) return;
  if (by !== 0 && entities.get(by, C.Creature)?.faction !== 'fortress') return;
  const P = entities.get(H.partyId, C.Party);
  const visit = P?.beast;
  if (P === undefined || visit === undefined || P.state === 'gone') return;
  if (visit.engaged === undefined && inDefence(ctx, beast, by)) return;
  delete H.quiet;
  // One that flies goes under no roof, whoever strikes it.
  if (!flies(ctx, beast)) delete H.outdoors;
  // One already on its way home goes on: whoever wants it must catch it.
  if (visit.engaged !== undefined || P.state === 'retreat') return;
  visit.engaged = ctx.tick;
  visit.nextAt = ctx.tick;
  delete visit.prey;
  delete visit.burn;
  delete visit.work;
  delete visit.bed;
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
    delete visit.burnt;
    // A night is one night, midnight or not.
    if (!byNight(greatBeastRow(ctx.registry, visit.species))) delete visit.broke;
  }
}

/** The party's end: gone over its edge, or dead. */
export function beastGone(partyId: EntityId, P: Party, ctx: TickContext): void {
  const visit = P.beast;
  if (visit === undefined) return;
  const outcome = (P.despawnedCount ?? 0) > 0 ? visit.leaving ?? 'left' : visit.leaving === 'dawn' ? 'dawn' : 'slain';
  P.outcome = outcome;
  thaw(ctx, P.leaderId, visit);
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
