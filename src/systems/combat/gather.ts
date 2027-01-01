/**
 * 16 § Squads, gathering first (T-1902): the squads a kill order sends to a monster of the caverns meet at a post, a
 * barracks or a door before they set out. It is awake and goes for whoever comes first, so within its sight is too late.
 */
import { C, type Squad } from '@core/components';
import type { EntityStore } from '@core/entities';
import { mayMind, tilesApart } from '@core/keeper';
import type { MapReader } from '@core/readers';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { GATHER_DOOR_NODES, GATHER_LEAD_STEPS, GATHER_MIN, GATHER_SHARE, GATHER_STEPS, GATHER_TILES, GATHER_WAIT_TICKS, GATHER_WALK_TICKS, PERCEPTION_RADIUS } from './constants';
import { couldHurt, foeGoesForOurs, gathersFirst, nearPrey, waitsFor } from './muster';
import type { TargetManager } from './targets';
import { walksTo } from './threats';
import { getBarracksForSquad } from './training';

/** The tiles round a point where so many stand (§ Squads, a station's posts). */
type Posts = (point: TileIndex, count: number) => TileIndex[];

interface Sent { readonly squadId: EntityId; readonly squad: Squad }

/** Whether a creature stands on the level of a tile and at most `GATHER_TILES` from it. */
export function gatheredAt(entities: Pick<EntityStore, 'get'>, map: Pick<MapReader, 'unpack'>, id: EntityId, tile: TileIndex): boolean {
  const p = entities.get(id, C.Position);
  if (p === undefined || tile < 0) return false;
  const { x, y, z } = map.unpack(tile);
  return p.z === z && Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) <= GATHER_TILES;
}

/** Whether one of the hall who is not of the party is in danger from the creature: it is awake, and he is in its sight or lies near it. */
function inDanger(ctx: TickContext, prey: EntityId, at: TileIndex, party: ReadonlySet<EntityId>): boolean {
  const entities = ctx.world.entities as EntityStore;
  const { map } = ctx.world;
  const hostile = entities.get(prey, C.Hostile);
  if (hostile?.behaviorState === 'asleep' || entities.get(prey, C.Body)?.conscious === false) return false;
  return entities.with(C.Brain).some((id) => {
    const p = entities.get(id, C.Position);
    if (p === undefined || party.has(id) || entities.get(id, C.Creature)?.faction !== 'fortress' || !nearPrey(entities, id, prey)) return false;
    const tile = map.index(p.x, p.y, p.z);
    return mayMind(map, hostile, id, tile) && walksTo(ctx.readers, entities, prey, at, tile) &&
      (entities.get(id, C.Body)?.conscious === false || ctx.readers.pathing.lineOfSight(at, tile));
  });
}

/** The tile before the first door on the way from one tile to another, on the side one comes from; -1 with no door on it. */
export function beforeDoor(ctx: Pick<TickContext, 'readers'>, from: TileIndex, to: TileIndex): TileIndex {
  if (!ctx.readers.has('14')) return -1;
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const steps = ctx.readers.pathing.searchEdges('walker', { faction: 'fortress' });
  const came = new Map<TileIndex, TileIndex>([[from, -1]]);
  const queue = [from];
  for (let cursor = 0; cursor < queue.length && cursor < GATHER_DOOR_NODES && !came.has(to); cursor += 1) {
    const at = queue[cursor] as TileIndex;
    steps(at, (next) => {
      if (came.has(next)) return;
      came.set(next, at);
      queue.push(next);
    });
  }
  let before = -1;
  for (let at = came.has(to) ? to : -1; at !== -1; at = came.get(at) ?? -1) {
    const last = came.get(at) ?? -1;
    if (last !== -1 && buildings.doorAt(at)) before = last;
  }
  return before;
}

/**
 * Where a party gathers: at a post of its squads, else at a barracks of theirs, else before the door nearest to them on the way
 * to the creature, else where the foremost stands. A post or a barracks that the last of them could not come to in the time there
 * is, or that the creature sees, is none; of more than one, it is the one that makes the shortest way in all, there and on.
 */
function meetingPlace(ctx: TickContext, sent: readonly Sent[], tiles: readonly TileIndex[], foremost: TileIndex, at: TileIndex): TileIndex {
  const { pathing } = ctx.readers;
  const { map } = ctx.world;
  const seen = (tile: TileIndex): boolean => tilesApart(map, tile, at) <= PERCEPTION_RADIUS && pathing.lineOfSight(at, tile);
  const best = (places: readonly (TileIndex | null | undefined)[]): TileIndex => {
    let tile = -1;
    let least = Infinity;
    for (const place of places) {
      if (place === null || place === undefined || seen(place)) continue;
      const ways = tiles.map((from) => pathing.wayLength(from, place, 'walker'));
      const far = ways.some((way) => way < 0) ? Infinity : Math.max(...ways);
      if (far > GATHER_STEPS) continue;
      // All the way, there and on to the creature: the nearest post may lie on the far side of them.
      const on = pathing.wayLength(place, at, 'walker');
      const whole = on < 0 ? Infinity : far + on;
      if (whole < least) { least = whole; tile = place; }
    }
    return tile;
  };
  const post = best(sent.map(({ squad }) => {
    const order = squad.orders.find((o) => o.kind === 'station');
    return order?.kind === 'station' ? order.tile : squad.station;
  }));
  if (post !== -1) return post;
  const barracks = best(sent.map(({ squadId, squad }) => getBarracksForSquad(ctx, squadId, squad.barracksZoneId)?.tiles.find((t) => pathing.passable(t, 'walker', { faction: 'fortress' }))));
  if (barracks !== -1) return barracks;
  const door = beforeDoor(ctx, foremost, at);
  return door !== -1 ? door : foremost;
}

/** How many of a party are enough to set out: two thirds of it, and at least four; all, of four or fewer. */
export function quorum(party: number): number {
  return Math.min(party, Math.max(GATHER_MIN, Math.ceil(party * GATHER_SHARE)));
}

/**
 * Whether a soldier is one of a party that stands at its meeting place, or that set out from it: he sees to no hunger, thirst, bed or
 * talk before the creature is dead, for `GATHER_WALK_TICKS` at most, but for a critical need.
 */
export function onTheHunt(entities: Pick<EntityStore, 'get'>, map: Pick<MapReader, 'unpack'>, squad: Squad, id: EntityId): boolean {
  const [order, gather] = [squad.orders[0], squad.gather];
  if (order?.kind !== 'kill' || gather === undefined || gather.targetId !== order.targetId) return false;
  return gather.closed === true ? gather.party?.includes(id) === true : gatheredAt(entities, map, id, gather.tile);
}

/**
 * One tick of the way in: those who gathered walk as one. Gives who of them stands and waits, for being more than `GATHER_LEAD_STEPS` ahead of
 * the last; nobody any more once the first is within sight of the creature (§ Squads, going together, has them from there), when a foe goes for anybody of the hall, or after `GATHER_WALK_TICKS`.
 */
export function stepWalkIn(ctx: TickContext, sent: readonly (Sent & { readonly prey: EntityId })[], targets: TargetManager): ReadonlySet<EntityId> {
  const ahead = new Set<EntityId>();
  const entities = ctx.world.entities as EntityStore;
  const { map } = ctx.world;
  const ways = new Map<EntityId, Map<EntityId, number>>();
  for (const { squad, prey } of sent) {
    const gather = squad.gather;
    if (gather?.party === undefined || gather.targetId !== prey) continue;
    const p = entities.get(prey, C.Position);
    if (p === undefined || ctx.tick - (gather.set ?? 0) >= GATHER_WALK_TICKS) {
      for (const field of ['party', 'set', 'in'] as const) delete gather[field];
      continue;
    }
    if (gather.in !== true && (foeGoesForOurs(entities, targets) || gather.party.some((id) => nearPrey(entities, id, prey)))) gather.in = true;
    if (gather.in === true) continue;
    let way = ways.get(prey);
    if (way === undefined) {
      way = new Map();
      const at = map.index(p.x, p.y, p.z);
      // One whose squad goes there no more, or who has left it, is not waited for.
      const going = new Set(sent.flatMap((s) => (s.prey === prey ? s.squad.members : [])));
      for (const id of gather.party) {
        const q = going.has(id) && entities.get(id, C.Soldier)?.duel === undefined ? entities.get(id, C.Position) : undefined;
        const steps = q === undefined || !waitsFor(entities, id) || entities.get(id, C.Brain)?.behavior === 'need' ? -1 : ctx.readers.pathing.wayLength(map.index(q.x, q.y, q.z), at, 'walker');
        if (steps >= 0) way.set(id, steps);
      }
      ways.set(prey, way);
    }
    const last = Math.max(...way.values());
    for (const id of squad.members) if (last - (way.get(id) ?? Infinity) > GATHER_LEAD_STEPS) ahead.add(id);
  }
  return ahead;
}

/**
 * One tick of the gathering, for all squads at once: those sent to the same creature are one party. Where each of them goes
 * and waits; nobody who has gone in. It is over when enough are there ({@link quorum}), after `GATHER_WAIT_TICKS` with those who are, and at once when a foe goes for
 * anybody of the hall or one of ours is in danger from the creature. Then they go in, and gather no more for the kills in their queue.
 */
export function stepGather(ctx: TickContext, sent: readonly (Sent & { readonly prey: EntityId })[], targets: TargetManager, posts: Posts): ReadonlyMap<EntityId, TileIndex> {
  const out = new Map<EntityId, TileIndex>();
  const entities = ctx.world.entities as EntityStore;
  const { map } = ctx.world;
  const parties = new Map<EntityId, Sent[]>();
  for (const s of sent) {
    if (s.squad.gather?.closed !== true && gathersFirst(entities, s.prey)) parties.set(s.prey, [...(parties.get(s.prey) ?? []), s]);
  }
  for (const [prey, squads] of parties) {
    const p = entities.get(prey, C.Position);
    if (p === undefined) continue;
    const at = map.index(p.x, p.y, p.z);
    const goInAtOnce = (): void => {
      for (const { squad } of squads) {
        squad.gather = { targetId: prey, since: squad.gather?.since ?? ctx.tick, tile: squad.gather?.tile ?? -1, closed: true };
        squad.muster = { targetId: prey, since: ctx.tick, closed: true };
      }
    };
    if (!couldHurt(ctx, prey) || foeGoesForOurs(entities, targets)) { goInAtOnce(); continue; }
    const party: { id: EntityId; tile: TileIndex }[] = [];
    for (const { squad } of squads) for (const id of squad.members) {
      const q = entities.get(id, C.Position);
      if (q === undefined || !waitsFor(entities, id)) continue;
      const tile = map.index(q.x, q.y, q.z);
      if (walksTo(ctx.readers, entities, id, tile, at)) party.push({ id, tile });
    }
    if (party.length === 0) continue;
    if (inDanger(ctx, prey, at, new Set(party.map((m) => m.id)))) { goInAtOnce(); continue; }
    let gather = squads.find(({ squad }) => squad.gather !== undefined)?.squad.gather;
    if (gather === undefined) {
      const way = (tile: TileIndex): number => { const n = ctx.readers.pathing.wayLength(tile, at, 'walker'); return n < 0 ? Infinity : n; };
      const foremost = party.reduce((a, b) => (way(b.tile) < way(a.tile) ? b : a)).tile;
      const together = party.every((m) => gatheredAt(entities, map, m.id, foremost));
      gather = { targetId: prey, since: ctx.tick, tile: together ? foremost : meetingPlace(ctx, squads, party.map((m) => m.tile), foremost, at) };
    }
    const place = gather.tile;
    const there = party.filter((m) => entities.get(m.id, C.Brain)?.behavior !== 'need' && gatheredAt(entities, map, m.id, place)).map((m) => m.id).sort((a, b) => a - b);
    const late = ctx.tick - gather.since >= GATHER_WAIT_TICKS;
    if (there.length >= quorum(party.length) || (late && there.length > 1)) {
      for (const { squad } of squads) squad.gather = { targetId: prey, since: gather.since, tile: place, closed: true, ...(there.length > 1 ? { party: [...there], set: ctx.tick } : {}) };
      continue;
    }
    if (late) { goInAtOnce(); continue; }
    for (const { squad } of squads) squad.gather = { targetId: prey, since: gather.since, tile: place };
    const tiles = posts(place, party.length);
    party.sort((a, b) => a.id - b.id).forEach((m, k) => out.set(m.id, tiles[k % tiles.length] as TileIndex));
  }
  return out;
}
