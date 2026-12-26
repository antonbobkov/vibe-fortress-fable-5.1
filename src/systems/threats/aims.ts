/**
 * What a goblin raid on an old hall comes for in place of its hearth: `18-threats-monsters-and-raids.md` § What an old
 * hall is worth. The road a caravan is due on, or one dwarf, called out by name before the gate.
 */

import { C, type Hostile, type Party, type PartyAim } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityStore } from '@core/entities';
import { TileFlag } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { RngStream } from '@core/rng';
import type { ReaderSetLike, TickContext } from '@core/system';
import type { Edge, EntityId, Tick, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { LegendReader } from '@systems/legend';
import type { TradeReader } from '@systems/trade/reader';
import { winterShuts } from './answer';
import {
  AIM_PERMILLE, CALL_DAYS, CALL_DUEL_DAYS, CALL_REACH, CALL_TILES, CALL_WARNING_DAYS, FOLLOW_RADIUS, OLD_HALL_RENOWN, ROAD_LOOK_DAYS, ROAD_TILES,
  ROAD_WARNING_DAYS,
} from './constants';
import { findHallWay, wayTo } from './open-hall';

/** The stream the choice is drawn on, asked for only by a hall of `OLD_HALL_RENOWN`. */
export const AIM_STREAM = '18.aims';

export type AimKind = PartyAim['kind'];

/** Saved with 18's state: what the next raid means to come for, the last that came for anything, whether the road paid, and who felled captains. */
export interface AimState {
  /** Drawn, and waiting for its day; absent: the next raid due draws. */
  next?: AimKind;
  last?: AimKind;
  /** Nobody went out to the road last time. */
  easy?: true;
  /** The dwarves of the hall who killed a goblin captain, the last last. */
  slayers?: EntityId[];
}

/** What a raid of today is warned of with: its aim, its edge and the days ahead. */
export interface AimPlan { readonly aim: PartyAim; readonly edge: Edge; readonly days: number; readonly easy?: true }

export interface AimHall {
  readonly peril: number;
  readonly renown: number;
  readonly edges: Readonly<Record<string, Edge>>;
}

/** The world an aim is chosen in: a tick's context, less what it writes with. */
type Seen = Pick<TickContext, 'world' | 'readers' | 'tick' | 'registry'>;

/** Whether a raid on this hall may come for something of its own. */
export const isOldHall = (hall: AimHall): boolean => hall.peril > 0 && hall.renown >= OLD_HALL_RENOWN;

/** The camp on the road of the next caravan due, and the day; null when none comes soon, or none by land to a depot. */
function road(ctx: Seen, hall: AimHall): { readonly plan: AimPlan; readonly warn: Tick } | null {
  if (!ctx.readers.has('20') || !ctx.readers.has('14')) return null;
  const due = ctx.readers.of<TradeReader>('20').nextDue();
  if (due === null || due.tick > ctx.tick + ROAD_LOOK_DAYS * TICKS_PER_DAY) return null;
  const arrival = due.tick - TICKS_PER_DAY;
  const days = Math.min(ROAD_WARNING_DAYS, Math.floor((arrival - ctx.tick) / TICKS_PER_DAY));
  if (days < 1 || winterShuts(hall.peril, arrival)) return null;
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const depot = buildings.get(buildings.depots()[0] ?? 0)?.footprint ?? [];
  const from = depot.filter((t) => ctx.readers.pathing.labelOf(t, 'walker') !== 0);
  if (from.length === 0) return null;
  const { map } = ctx.world;
  const way = wayTo(ctx.readers, map, due.edge, ctx.tick, from, false, true)?.way ?? [];
  const tile = way[Math.min(ROAD_TILES, Math.floor(way.length / 2))];
  if (tile === undefined || way.length < 2 * ROAD_TILES || !map.hasFlag(tile, TileFlag.Outdoor)) return null;
  return { plan: { aim: { kind: 'road', tile, people: due.civ }, edge: due.edge, days }, warn: arrival - ROAD_WARNING_DAYS * TICKS_PER_DAY };
}

/** The living dwarf of the hall who last killed a captain of theirs; in a hall that has kept no count, the one with the most kills to his name. */
function whomTheyWant(ctx: Seen, slayers: readonly EntityId[]): { readonly dwarfId: EntityId; readonly brother?: true } | null {
  const entities = ctx.world.entities as EntityStore;
  const here = (id: EntityId): boolean => entities.alive(id) && entities.has(id, C.Position) && entities.has(id, C.Attributes) && entities.get(id, C.Creature)?.faction === 'fortress';
  const slayer = [...slayers].reverse().find(here);
  if (slayer !== undefined) return { dwarfId: slayer, brother: true };
  if (!ctx.readers.has('24')) return null;
  const dwarves = entities.with(C.Brain).filter(here);
  for (const kill of ctx.readers.of<LegendReader>('24').kills()) {
    const id = kill.child === true ? undefined : dwarves.find((d) => entities.get(d, C.Creature)?.name === kill.name);
    if (id !== undefined) return { dwarfId: id };
  }
  return null;
}

/** The dwarf they want and the ground before the way in; null with nobody to want, or no way in on foot to stand before. */
function call(ctx: Seen, hall: AimHall, slayers: readonly EntityId[], name: () => string): AimPlan | null {
  if (winterShuts(hall.peril, ctx.tick + CALL_WARNING_DAYS * TICKS_PER_DAY)) return null;
  const who = whomTheyWant(ctx, slayers);
  if (who === null) return null;
  const edge = hall.edges['gloam'] ?? 'n';
  const found = findHallWay(ctx.readers, ctx.world, edge, ctx.tick, true);
  if (found === null || found === 'shut') return null;
  const { map } = ctx.world;
  let at = found.way.length - 1;
  while (at > 0 && !map.hasFlag(found.way[at] as TileIndex, TileFlag.Outdoor)) at -= 1;
  at = Math.max(0, at - CALL_TILES);
  while (at > 0 && !map.hasFlag(found.way[at] as TileIndex, TileFlag.Outdoor)) at -= 1;
  const tile = found.way[at];
  if (tile === undefined) return null;
  return { aim: { kind: 'call', tile, ...who, name: ctx.world.entities.get(who.dwarfId, C.Creature)?.name ?? '', captain: name() }, edge, days: CALL_WARNING_DAYS };
}

/** A captain worth a name: "Gnash Miregrub". */
export function captainName(registry: Registry, rng: RngStream): string {
  const words = registry.derived<{ gloamPrefix: readonly string[] }>('names').gloamPrefix;
  const own = rng.pick(words);
  const rest = words.filter((w) => w !== own);
  const first = rng.pick(rest);
  return `${own} ${first}${rng.pick(rest.filter((w) => w !== first)).toLowerCase()}`;
}

/**
 * What the raid due today comes for: a plan, `{ until }` for one that waits for its caravan's day, or null for the hearth,
 * as ever. Nothing is asked of the stream before the hall is old. Of two it could have it takes the one it did not have last, but for a road that paid.
 */
export function chooseAim(ctx: Seen, hall: AimHall, state: AimState, stream: () => RngStream): AimPlan | { readonly until: Tick } | null {
  if (!isOldHall(hall)) return null;
  const rng = stream();
  const drawn = state.next;
  delete state.next;
  if (drawn === undefined && !rng.chance(AIM_PERMILLE)) return null;
  const onRoad = road(ctx, hall);
  // A road drawn and put off keeps its day, whatever else would do by now.
  const called = drawn === 'road' && onRoad !== null ? null : call(ctx, hall, state.slayers ?? [], () => captainName(ctx.registry, rng));
  const other = drawn ?? (state.last === undefined ? rng.pick(['road', 'call'] as const) : state.last === 'road' ? 'call' : 'road');
  if (onRoad !== null && (called === null || other === 'road')) {
    if (onRoad.warn > ctx.tick) {
      state.next = 'road';
      return { until: onRoad.warn };
    }
    return state.easy === true ? { ...onRoad.plan, easy: true } : onRoad.plan;
  }
  return called;
}

/** 18 § What an old hall is worth: a party that has called a dwarf out and waits for him: none of it strikes, and nobody goes for it unasked. */
export function holdsTruce(P: Party | undefined): P is Party & { aim: Extract<PartyAim, { kind: 'call' }> } {
  return P?.aim?.kind === 'call' && P.aim.end === undefined;
}

/** How far a raider on the road goes after somebody: he never leaves it for the gate. */
export function roadLeash(P: Party | undefined, reach: number): { readonly tile: TileIndex; readonly reach: number } | undefined {
  return P?.aim?.kind === 'road' ? { tile: P.aim.tile, reach } : undefined;
}

/** With no way to its camp a party lies where it can. */
function nearest(from: TileIndex, to: TileIndex, readers: ReaderSetLike): TileIndex {
  const tile = readers.pathing.nearestReachable(from, to, 'walker', 3000);
  return tile < 0 ? from : tile;
}

/** The tile an aim leads a party to; -1 when it has none to go to, or cannot. */
export function aimGoal(P: Party, from: TileIndex, readers: ReaderSetLike): TileIndex {
  if (P.aim === undefined || (P.aim.kind === 'call' && P.aim.end !== undefined)) return -1;
  if (readers.pathing.reachable(from, P.aim.tile, 'walker')) return P.aim.tile;
  return P.aim.kind === 'road' ? nearest(from, P.aim.tile, readers) : -1;
}

/** How the call was settled, told once. */
function settle(partyId: EntityId, P: Party & { aim: Extract<PartyAim, { kind: 'call' }> }, how: NonNullable<Extract<PartyAim, { kind: 'call' }>['end']>, ctx: TickContext): void {
  P.aim.end = how;
  P.stateSince = ctx.tick;
  ctx.emit({ type: 'CaptainAnswered', partyId, how, dwarfId: P.aim.dwarfId, name: P.aim.name, captain: P.aim.captain, tile: P.aim.tile });
  if (how === 'won' || how === 'lost' || how === 'spared') {
    // They go home as they came, and keep the truce as they go.
    P.state = 'retreat';
    P.outcome = 'withdrew';
    return;
  }
  for (const m of P.members) {
    const H = ctx.world.entities.get(m, C.Hostile);
    if (H !== undefined) delete H.quiet;
  }
  P.state = 'approach';
  P.goalTile = 0;
}

/** A blow of the hall's on one of a party that holds its hand: only the dwarf who was called may strike, and only the captain. */
export function breakTruce(partyId: EntityId, P: Party | undefined, by: EntityId, struck: EntityId, ctx: TickContext): void {
  if (!holdsTruce(P) || ctx.world.entities.get(by, C.Creature)?.faction !== 'fortress') return;
  if (by === P.aim.dwarfId && P.captainIds?.[0] === struck) return;
  settle(partyId, P, 'broken', ctx);
}

/** The party's think while the truce holds: true when it does, and nothing else is to be thought of. */
export function callPartyThink(partyId: EntityId, P: Party, ctx: TickContext): boolean {
  if (!holdsTruce(P)) return false;
  const { entities, map } = ctx.world;
  const { aim } = P;
  const captain = P.captainIds?.[0] ?? 0;
  if (!entities.alive(aim.dwarfId)) { settle(partyId, P, 'lost', ctx); return true; }
  const at = entities.get(captain, C.Position);
  if (!entities.alive(captain) || at === undefined || entities.get(captain, C.Body)?.conscious === false || (entities.get(captain, C.Creature)?.cagedIn ?? 0) !== 0) {
    settle(partyId, P, aim.until === undefined ? 'broken' : 'won', ctx);
    return true;
  }
  // Beaten and still breathing, senseless or off to the hospital: it is his to leave him his life, and he does.
  if (aim.met === true && (entities.get(aim.dwarfId, C.Body)?.conscious === false || entities.get(aim.dwarfId, C.Brain)?.behavior === 'patient')) { settle(partyId, P, 'spared', ctx); return true; }
  P.leaderId = captain;
  if (aim.until === undefined) {
    const there = map.zOf(aim.tile) === at.z && Math.max(Math.abs(map.xOf(aim.tile) - at.x), Math.abs(map.yOf(aim.tile) - at.y)) <= 1;
    if (there) {
      aim.until = ctx.tick + CALL_DAYS * TICKS_PER_DAY;
      P.state = 'loiter';
      P.stateSince = ctx.tick;
      ctx.emit({ type: 'CaptainCalls', partyId, id: captain, dwarfId: aim.dwarfId, name: aim.name, captain: aim.captain, until: aim.until, tile: aim.tile });
    } else if (ctx.tick - P.arrivedTick >= TICKS_PER_DAY) settle(partyId, P, 'refused', ctx);
    return true;
  }
  // Two masters can be at it for more than a day: while they are, nobody looks at the time.
  if (ctx.world.services.combat?.targetOf(captain) === aim.dwarfId) {
    aim.met = true;
    aim.until = Math.max(aim.until, ctx.tick + CALL_DUEL_DAYS * TICKS_PER_DAY);
    return true;
  }
  // One who has set out to him is waited for.
  const comes = entities.get(aim.dwarfId, C.Soldier)?.duel === captain;
  if (ctx.tick >= aim.until + (comes ? CALL_DUEL_DAYS * TICKS_PER_DAY : 0)) settle(partyId, P, 'refused', ctx);
  return true;
}

/** A member's think while the truce holds: it goes to its place and stands; the captain fights the dwarf he called, near where he stands. */
export function callMemberThink(m: EntityId, H: Hostile, P: Party, pos: TileIndex, ctx: TickContext, place: () => TileIndex): boolean {
  if (!holdsTruce(P) || P.state === 'retreat') return false;
  const { entities, map } = ctx.world;
  const combat = ctx.world.services.combat;
  const movement = ctx.world.services.movement;
  const { aim } = P;
  const apart = (a: TileIndex, b: TileIndex): number => Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b)), Math.abs(map.zOf(a) - map.zOf(b)));
  if (m === P.captainIds?.[0]) {
    const q = entities.get(aim.dwarfId, C.Position);
    const foe = q === undefined ? -1 : map.index(q.x, q.y, q.z);
    if (aim.until !== undefined && foe >= 0 && apart(foe, aim.tile) <= CALL_REACH && combat?.targetOf(aim.dwarfId) === m) {
      if (combat.targetOf(m) !== aim.dwarfId) combat.setTarget(m, aim.dwarfId);
      H.behaviorState = 'attack';
      return true;
    }
  }
  if ((combat?.targetOf(m) ?? 0) !== 0) combat?.clearTarget(m);
  H.behaviorState = P.state;
  const to = m === P.leaderId ? aim.tile : P.state === 'loiter' ? place() : -1;
  if (to >= 0) {
    if (to !== pos) movement?.walkTo(m, to, 'combat', ctx);
    return true;
  }
  const p = entities.get(P.leaderId, C.Position);
  const lead = p === undefined ? aim.tile : map.index(p.x, p.y, p.z);
  if (apart(pos, lead) > FOLLOW_RADIUS) movement?.walkTo(m, lead, 'combat', ctx);
  return true;
}
