/**
 * 16 § Squads, the end of a stair: who holds it has the better of whoever comes off it. Soldiers on their way up or down a
 * stair that foes are coming by stop at the landing on their own side, round the stair's end, and fight there what steps off it.
 */
import { C, type Squad } from '@core/components';
import type { EntityStore } from '@core/entities';
import { isSolidBottomed, TileKind, type Map3D } from '@core/map3d';
import { CROWD_FREE } from '@core/path-constants';
import { atArmsLength } from '@core/pathfinding';
import type { ReaderSetLike, TickContext } from '@core/system';
import type { EntityId, Tick, TileIndex } from '@core/types';
import { COMRADE_ODDS_PERCENT, RANGED_KEEP_DISTANCE, STAIR_BACK_LEVELS, STAIR_END_TILES, STAIR_FOE_LEVELS, STAIR_LANDING_TILES, STAIR_ODDS_PERCENT, STAIR_WAIT_TICKS, STRIKERS_PER_TILE } from './constants';
import { foesBeside } from './close-up';
import { isCreatureHostile, isGuest } from './factions';
import type { TargetManager } from './targets';
import { rangeOf, soldierReaches, walksTo } from './threats';

/** A foe on his feet on a stair. */
export interface StairFoe { readonly id: EntityId; readonly x: number; readonly y: number; readonly z: number }

/** A member of the squad who may be held: where he is, and the level he is on his way to. */
export interface Climber { readonly id: EntityId; readonly tile: TileIndex; readonly toward: number }

/** The end of a stair on one level, and the foes on it beyond that. */
interface End { readonly tile: TileIndex; readonly up: boolean; readonly foes: readonly StairFoe[]; readonly landing: readonly TileIndex[] }

const leadsUp = (kind: TileKind): boolean => kind === TileKind.StairsUp || kind === TileKind.StairsUpDown;
const leadsDown = (kind: TileKind): boolean => kind === TileKind.StairsDown || kind === TileKind.StairsUpDown;

/** Every foe of the hall that stands on a stair, by id: seen or heard, on his feet, in no cage, and no beast let be. Most ticks there is none. */
export function foesOnStairs(ctx: TickContext): StairFoe[] {
  if ((globalThis as { NO_STAIR?: boolean }).NO_STAIR === true) return []; // probe only
  const { map, entities } = ctx.world;
  const out: StairFoe[] = [];
  for (const id of entities.with(C.Hostile)) {
    const p = entities.get(id, C.Position);
    if (p === undefined) continue;
    const kind = map.kindAt(map.index(p.x, p.y, p.z));
    if (!leadsUp(kind) && !leadsDown(kind)) continue;
    const hostile = entities.get(id, C.Hostile);
    if (hostile?.stealthed === true || hostile?.quiet === true || entities.get(id, C.Body)?.conscious === false || (entities.get(id, C.Creature)?.cagedIn ?? 0) !== 0) continue;
    out.push({ id, x: p.x, y: p.y, z: p.z });
  }
  return out.sort((a, b) => a.id - b.id);
}

/** Whether one stair runs without a break at (x, y) from level `a` to level `b`. */
function joined(map: Map3D, x: number, y: number, a: number, b: number): boolean {
  for (let z = Math.min(a, b); z < Math.max(a, b); z += 1) {
    if (!leadsUp(map.kindAt(map.index(x, y, z))) || !leadsDown(map.kindAt(map.index(x, y, z + 1)))) return false;
  }
  return true;
}

/** The tiles beside a stair's end from which a blow reaches whoever steps onto it: ground the hall's walkers stand on, an open doorway too, and no stair. */
function landingAt(ctx: TickContext, end: TileIndex): TileIndex[] {
  const { map } = ctx.world;
  const { pathing } = ctx.readers;
  return [...map.neighbors8(end)].filter((t) => isSolidBottomed(map.kindAt(t)) && !leadsUp(map.kindAt(t)) && !leadsDown(map.kindAt(t)) &&
    pathing.passable(t, 'walker', { faction: 'fortress' }) && atArmsLength(map, pathing, t, end)).sort((a, b) => a - b);
}

/**
 * The end at which a climber meets the foes on the stair before him: on his own level when he stands beside the stair, and for one
 * who is on it the first level with a landing on the way back. Null when no foe is on it within `STAIR_FOE_LEVELS`, or one is already there.
 */
function endFor(ctx: TickContext, foes: readonly StairFoe[], c: Climber, landings: Map<TileIndex, readonly TileIndex[]>): End | null {
  const { map } = ctx.world;
  const at = map.unpack(c.tile);
  const landing = (t: TileIndex): readonly TileIndex[] => {
    let tiles = landings.get(t);
    if (tiles === undefined) landings.set(t, (tiles = landingAt(ctx, t)));
    return tiles;
  };
  let best: End | null = null;
  let least = Infinity;
  const tried = new Set<number>();
  for (const f of foes) {
    const way = Math.sign(f.z - at.z);
    if (way === 0 || way !== Math.sign(c.toward - at.z) || Math.abs(f.z - at.z) > STAIR_FOE_LEVELS) continue;
    const far = Math.max(Math.abs(f.x - at.x), Math.abs(f.y - at.y));
    const column = f.y * map.w + f.x;
    if (far > STAIR_END_TILES || far >= least || tried.has(column)) continue;
    if (!joined(map, f.x, f.y, at.z, f.z)) continue;
    tried.add(column);
    let z = at.z;
    if (far === 0) {
      while (landing(map.index(f.x, f.y, z)).length < STAIR_LANDING_TILES) {
        z -= way;
        if (Math.abs(z - at.z) > STAIR_BACK_LEVELS || z < 0 || z >= map.d || !joined(map, f.x, f.y, z, at.z)) { z = -1; break; }
      }
      if (z < 0) continue;
    }
    const tile = map.index(f.x, f.y, z);
    if (landing(tile).length < STAIR_LANDING_TILES || (far > 0 && !walksTo(ctx.readers, ctx.world.entities as EntityStore, c.id, c.tile, tile))) continue;
    const beyond = foes.filter((o) => o.x === f.x && o.y === f.y && Math.sign(o.z - z) === way && Math.abs(o.z - z) <= STAIR_FOE_LEVELS + STAIR_BACK_LEVELS && joined(map, f.x, f.y, z, o.z));
    best = { tile, up: way > 0, foes: beyond, landing: landing(tile) };
    least = far;
  }
  return best;
}

/** For one whose foe stands on a stair on his own level: a level the next foes on that stair come from; null when he is the last of them. */
export function pastEnd(ctx: TickContext, foe: EntityId, foes: readonly StairFoe[]): number | null {
  const at = foes.find((f) => f.id === foe);
  if (at === undefined) return null;
  const next = foes.find((f) => f.x === at.x && f.y === at.y && f.z !== at.z && Math.abs(f.z - at.z) <= STAIR_FOE_LEVELS && joined(ctx.world.map, f.x, f.y, at.z, f.z));
  return next?.z ?? null;
}

/** Whether one who strikes from a crowded tile beside the stair's end, or stands on the end itself, takes his own tile while few foes are there yet. */
export function spreadsOut(ctx: TickContext, squad: Pick<Squad, 'stairEnd'>, tile: TileIndex, foes: readonly StairFoe[]): boolean {
  const end = squad.stairEnd?.tile;
  if (end === undefined) return false;
  const { map, entities } = ctx.world;
  const { x, y, z } = map.unpack(end);
  if (foes.filter((f) => f.x === x && f.y === y && f.z === z).length > CROWD_FREE) return false;
  return tile === end || ctx.readers.spatial.at(tile).filter((id) => entities.get(id, C.Soldier)?.onDuty === true && entities.get(id, C.Body)?.conscious !== false).length > CROWD_FREE;
}

/** Whether one of the hall who is not `ours`, on the way back to the end, is fought on the stair or past it by a foe near enough to strike him. */
function foughtBeyond(ctx: TickContext, end: End, ours: ReadonlySet<EntityId>, targets: TargetManager): boolean {
  const entities = ctx.world.entities as EntityStore;
  const z = ctx.world.map.zOf(end.tile);
  return end.foes.some((f) => {
    const victim = targets.targetOf(f.id);
    const p = victim === 0 ? undefined : entities.get(victim, C.Position);
    if (p === undefined || ours.has(victim) || !entities.has(victim, C.Brain) || entities.get(victim, C.Creature)?.faction !== 'fortress') return false;
    return (end.up ? p.z > z : p.z < z) && p.z === f.z && Math.max(Math.abs(p.x - f.x), Math.abs(p.y - f.y)) <= 1;
  });
}

/** Whether the foes who come by the stair, with the rest of their parties, are plainly too many for those who would hold its end: the climbers, and the soldiers who stand by it already. */
function tooMany(ctx: TickContext, end: End, climbers: readonly Climber[]): boolean {
  const entities = ctx.world.entities as EntityStore;
  const fit = (id: EntityId): boolean => entities.has(id, C.Position) && entities.get(id, C.Body)?.conscious !== false;
  const foes = new Set<EntityId>();
  for (const { id } of end.foes) {
    foes.add(id);
    for (const m of entities.get(entities.get(id, C.Hostile)?.partyId ?? 0, C.Party)?.members ?? []) if (fit(m)) foes.add(m);
  }
  const ours = new Set<EntityId>(climbers.map((c) => c.id));
  for (const id of ctx.readers.spatial.onLevel(end.tile, STAIR_END_TILES, 'creature', 0)) if (entities.get(id, C.Soldier)?.onDuty === true && fit(id)) ours.add(id);
  return foes.size * 100 > ours.size * STAIR_ODDS_PERCENT;
}

/** A tile on the end's level for one who shoots: some steps off it, with a clear line to it, that nobody has taken; -1 for none. */
function shootersTile(ctx: TickContext, end: TileIndex, from: TileIndex, taken: ReadonlySet<TileIndex>): TileIndex {
  const { map } = ctx.world;
  const { pathing } = ctx.readers;
  const good = (t: TileIndex): boolean => {
    const far = Math.max(Math.abs(map.xOf(t) - map.xOf(end)), Math.abs(map.yOf(t) - map.yOf(end)));
    return far >= RANGED_KEEP_DISTANCE && !taken.has(t) && pathing.lineOfFire(t, end);
  };
  if (map.zOf(from) === map.zOf(end) && good(from)) return from;
  const steps = pathing.searchEdges('walker');
  const met = new Map<TileIndex, number>([[end, 0]]);
  for (const [t, n] of met) {
    if (good(t)) return t;
    if (n < STAIR_END_TILES) steps(t, (next) => { if (!met.has(next) && map.zOf(next) === map.zOf(end)) met.set(next, n + 1); });
  }
  return -1;
}

/**
 * One tick of a squad on `pursue`: where each of `climbers` stands to hold the end of a stair, or null while it holds none.
 * It holds one for as long as foes are on the stair beyond it, `STAIR_WAIT_TICKS` at most with nobody coming off it, and
 * not while one of the hall is fought there and the foes are not plainly too many. It takes no stand against more than
 * `STAIR_ODDS_PERCENT` of those who would hold it: who holds a landing and loses it has let them in.
 */
export function stepStairEnd(ctx: TickContext, squadId: EntityId, squad: Squad, climbers: readonly Climber[], foes: readonly StairFoe[], targets: TargetManager): ReadonlyMap<EntityId, TileIndex> | null {
  const { map } = ctx.world;
  const entities = ctx.world.entities as EntityStore;
  const was = squad.stairEnd;
  const over = (): null => {
    if (was !== undefined && ctx.tick - was.seen >= STAIR_WAIT_TICKS) delete squad.stairEnd;
    return null;
  };
  if (foes.length === 0 || climbers.length === 0) return over();
  const landings = new Map<TileIndex, readonly TileIndex[]>();
  const held: { c: Climber; end: End }[] = [];
  for (const c of climbers) {
    const end = endFor(ctx, foes.filter((f) => isCreatureHostile(entities, c.id, f.id, (e) => targets.targetOf(e)) && !isGuest(entities, f.id)), c, landings);
    if (end !== null) held.push({ c, end });
  }
  const first = held[0]?.end;
  if (first === undefined) return over();
  // Somebody has come off it since: whoever is still up there is waited for anew.
  const same = was?.tile === first.tile && was.up === first.up;
  const came = ctx.readers.spatial.onLevel(first.tile, 1, 'creature', 0).some((id) => entities.has(id, C.Hostile) && entities.get(id, C.Body)?.conscious !== false);
  const since = same && !came ? was.since : ctx.tick;
  const closed = same && !came && (was.closed === true || ctx.tick - since >= STAIR_WAIT_TICKS);
  const party = entities.get(first.foes[0]?.id ?? 0, C.Hostile)?.partyId ?? 0;
  const of = party !== 0 ? party : first.foes[0]?.id ?? 0;
  const mine = new Set(held.map(({ c }) => c.id));
  // Judged when the stand begins, and again only while they are too few: nobody leaves the landing because one of them fell.
  const few = (!same || was.few === true) && tooMany(ctx, first, climbers);
  const goes = first.foes.length * 100 <= held.length * COMRADE_ODDS_PERCENT && foughtBeyond(ctx, first, mine, targets);
  const told = was?.told;
  squad.stairEnd = { tile: first.tile, up: first.up, since, seen: ctx.tick, ...(closed ? { closed: true as const } : {}), ...(few ? { few: true as const } : {}), ...(told === undefined ? {} : { told }) };
  if (closed || few || goes) return null;
  if (told !== of) {
    squad.stairEnd.told = of;
    if (![...entities.with(C.Squad)].some((id) => id !== squadId && entities.get(id, C.Squad)?.stairEnd?.told === of)) ctx.emit({ type: 'SquadHoldsStair', squadId, tile: first.tile, end: first.up ? 'foot' : 'head' });
  }

  // Round the end: one to a tile, then by twos, then as many as strike from one. Whoever stands well stays.
  const out = new Map<EntityId, TileIndex>();
  const stand = new Map<TileIndex, number>();
  for (const { end } of held) for (const t of end.landing) {
    if (!stand.has(t)) stand.set(t, ctx.readers.spatial.at(t).filter((id) => !mine.has(id) && entities.get(id, C.Soldier)?.onDuty === true && entities.get(id, C.Body)?.conscious !== false).length);
  }
  const take = (id: EntityId, t: TileIndex): void => { out.set(id, t); stand.set(t, (stand.get(t) ?? 0) + 1); };
  const shooters = held.filter(({ c }) => rangeOf(entities, ctx.registry, c.id) !== undefined);
  const melee = held.filter((h) => !shooters.includes(h));
  for (let room = 1; room <= STRIKERS_PER_TILE; room += 1) {
    for (const { c, end } of melee) if (!out.has(c.id) && end.landing.includes(c.tile) && (stand.get(c.tile) ?? 0) < room) take(c.id, c.tile);
    for (const { c, end } of melee) {
      if (out.has(c.id)) continue;
      const far = (t: TileIndex): number => Math.max(Math.abs(map.xOf(t) - map.xOf(c.tile)), Math.abs(map.yOf(t) - map.yOf(c.tile)));
      const to = end.landing.filter((t) => (stand.get(t) ?? 0) < room).sort((a, b) => far(a) - far(b) || a - b)[0];
      if (to !== undefined) take(c.id, to);
    }
  }
  const taken = new Set<TileIndex>(out.values());
  for (const { c, end } of shooters) {
    const to = shootersTile(ctx, end.tile, c.tile, taken);
    out.set(c.id, to < 0 ? end.landing[0] ?? c.tile : to);
    if (to >= 0) taken.add(to);
  }
  for (const { c } of melee) if (!out.has(c.id)) out.set(c.id, c.tile);
  return out;
}

/**
 * Whom one who holds a stair's end fights now: nobody while he is still on his way back along the stair; else the foe he has if he
 * is on his level, one at arm's length, or the nearest in sight there. 0 while he waits.
 */
export function foeAtEnd(ctx: TickContext, id: EntityId, tile: TileIndex, end: TileIndex, targets: TargetManager, sees: (from: TileIndex, to: TileIndex) => boolean): EntityId {
  const entities = ctx.world.entities as EntityStore;
  const { map } = ctx.world;
  if (map.zOf(tile) !== map.zOf(end)) return 0;
  const held = targets.targetOf(id);
  const p = held === 0 ? undefined : entities.get(held, C.Position);
  if (p !== undefined && p.z === map.zOf(tile) && entities.get(held, C.Body)?.conscious !== false) return held;
  const beside = foesBeside(ctx, id, tile, targets)[0]?.id;
  if (beside !== undefined) return beside;
  let best = 0;
  let least = Infinity;
  for (const foe of ctx.readers.spatial.onLevel(tile, STAIR_END_TILES, 'creature', 0)) {
    const q = entities.get(foe, C.Position);
    if (q === undefined || entities.get(foe, C.Hostile)?.stealthed === true || entities.get(foe, C.Body)?.conscious === false || (entities.get(foe, C.Creature)?.cagedIn ?? 0) !== 0) continue;
    const far = Math.max(Math.abs(q.x - map.xOf(tile)), Math.abs(q.y - map.yOf(tile)));
    const at = map.index(q.x, q.y, q.z);
    if (far >= least || isGuest(entities, foe) || !isCreatureHostile(entities, id, foe, (e) => targets.targetOf(e)) || !sees(tile, at) || !soldierReaches(ctx.readers, entities, ctx.registry, id, tile, at)) continue;
    best = foe;
    least = far;
  }
  return best;
}

/** Whether a squad's member waits at the end of a stair now (for the squad's status line): near it on its level, while foes are on the stair. */
export function waitsAtStair(readers: Pick<ReaderSetLike, 'entities' | 'map'>, squad: Pick<Squad, 'stairEnd'>, id: EntityId, tick: Tick): boolean {
  const end = squad.stairEnd;
  const p = readers.entities.get(id, C.Position);
  if (end === undefined || end.closed === true || end.few === true || p === undefined || tick - end.seen > 1) return false;
  const { x, y, z } = readers.map.unpack(end.tile);
  return p.z === z && Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) <= STAIR_END_TILES;
}
