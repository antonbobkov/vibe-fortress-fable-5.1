/**
 * Sieges that breach: scaling ladders and the catapult (`02-systems/18-threats-monsters-and-raids.md`
 * § Siege breakers, ladders and the catapult; `03-content/threat-schedules.md` § Siege breakers).
 *
 * - **Ladders.** Two warriors of role `ladder` carry a scaling ladder (a raid one, a siege two). While
 *   their party's goal is shut away they carry it to a built wall or fortification one level high
 *   between the party and the hearth, with open air over its foot and a landing over it (the tile
 *   beyond, under open air, or a walk built on its top), and raise it in an hour. Then the party's
 *   walkers climb it one at a time and come down on the far side; once the leader is over the party
 *   goes on to the hearth, and the rest follow it over. A fortress dwarf standing at the ladder's
 *   head for half an hour pushes it down (whoever is on it falls), and it breaks one time in two;
 *   one that holds, its crew raises again.
 * - **The catapult.** A horde's siege may drag a catapult (`gloam_catapult`, a `construct`) and two
 *   warriors of role `engineer` who work it. It rolls to a tile under the open sky within
 *   `ENGINE_RANGE` of the face between its party and the hearth (a door first, else a built wall or
 *   fortification), and while a crew stands by it throws a stone every `ENGINE_RELOAD_TICKS`, which
 *   strikes the face as 14 keeps a breaker's strikes, or misses. Smashed (its arm or its frame) it
 *   leaves a wreck; with no crew standing, or left behind when its party goes, the fortress takes it.
 *
 * Every roll is a hash of ids and counts: nothing here draws on a stream.
 */

import { C, type BreachPlan, type Hostile, type Party } from '@core/components';
import { TileFlag, TileKind, type Map3D } from '@core/map3d';
import { atArmsLength } from '@core/pathfinding';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import { chebyshevDist, checkPartyCasualties, fortressTargets, positionOf, type FortressTarget } from './ai';
import { holdLoiter, planBreach, standing, type BreachFaces } from './breakers';
import {
  ARRIVAL_TICKS,
  BREACH_REPLAN_TICKS,
  ENGINE_CREW_RADIUS,
  ENGINE_LEVELS,
  ENGINE_MIN_RANGE,
  ENGINE_MISS_ODDS,
  ENGINE_RANGE,
  ENGINE_RELOAD_TICKS,
  ENGINE_SHOT_STRIKES,
  ENGINE_TAKEN_LOGS,
  ENGINE_WRECK_LOGS,
  LADDER_BREAK_ODDS,
  LADDER_CLIMB_TICKS,
  LADDER_PUSH_TICKS,
  LADDER_RAISE_TICKS,
} from './constants';
import { countCasualty } from './morale';
import { hasWayOut } from './shut-in';

export const LADDER_ROLE = 'ladder';
export const ENGINE_ROLE = 'engine';
export const ENGINEER_ROLE = 'engineer';
/** What a dropped ladder, a taken catapult and a smashed one leave: logs of oak (as the ram's log). */
const TIMBER = { item: 'log', material: 'oak' } as const;

/** A multiplicative hash of two numbers (no draw on any stream). */
function mix(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return h >>> 0;
}

/** Chebyshev distance in x, y and z. */
function cube(a: TileIndex, b: TileIndex, map: Map3D): number {
  return Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b)), Math.abs(map.zOf(a) - map.zOf(b)));
}

/** The plan key of a party's ladder `k`: `ladder`, `ladder:1`, … */
export function ladderKey(k: number): string {
  return k === 0 ? LADDER_ROLE : `${LADDER_ROLE}:${k}`;
}

/** A party's ladders, in order (none before its crews have come). */
export function laddersOf(P: Party): BreachPlan[] {
  const out: BreachPlan[] = [];
  for (let k = 0; ; k += 1) {
    const plan = P.breach?.[ladderKey(k)];
    if (plan === undefined) return out;
    out.push(plan);
  }
}

/** The material of a building as its id, for the lines; '' when it is gone. */
function materialOf(id: EntityId, ctx: TickContext): string {
  const b = ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14').get(id) : undefined;
  return b === undefined ? '' : ctx.registry.table<{ id: string }>('materials').byIndex(b.material)?.id ?? '';
}

/** Logs of oak on a tile, the fortress's (not foreign): a dropped ladder, a catapult taken or smashed. */
function dropTimber(at: TileIndex, count: number, ctx: TickContext): void {
  const items = ctx.registry.table<{ id: string }>('items').index(TIMBER.item);
  const material = ctx.registry.table<{ id: string }>('materials').index(TIMBER.material);
  if (items >= 0 && material >= 0 && count > 0 && at >= 0) ctx.world.services.spawn.item(items, material, at, count, 0);
}

// ---------------------------------------------------------------------------------------------
// Ladders
// ---------------------------------------------------------------------------------------------

/**
 * Where a ladder raised against `wall` from `stand` lets its climbers down, or -1: the stand square
 * to the wall on its level, open air over the stand (an overhang stops it), and over the wall either
 * a walk a walker can stand on (they step onto it) or open air with the tile beyond the wall a
 * walker's floor under open air (they climb over and down; a roof over it stops them). A wall two
 * courses high has neither. The landing is of another walker region than the stand.
 */
export function ladderLanding(wall: TileIndex, stand: TileIndex, ctx: TickContext): TileIndex {
  const map = ctx.world.map;
  const pathing = ctx.readers.pathing;
  const z = map.zOf(wall);
  if (map.zOf(stand) !== z) return -1;
  const dx = map.xOf(wall) - map.xOf(stand);
  const dy = map.yOf(wall) - map.yOf(stand);
  if (Math.abs(dx) + Math.abs(dy) !== 1) return -1;
  const overFoot = map.above(stand);
  const overWall = map.above(wall);
  if (overFoot < 0 || overWall < 0 || map.kindAt(overFoot) !== TileKind.Open) return -1;
  let landing = -1;
  if (pathing.passable(overWall, 'walker')) {
    landing = overWall;
  } else if (map.kindAt(overWall) === TileKind.Open) {
    const x = map.xOf(wall) + dx;
    const y = map.yOf(wall) + dy;
    if (!map.inBounds(x, y, z)) return -1;
    const beyond = map.index(x, y, z);
    const over = map.above(beyond);
    if (!pathing.passable(beyond, 'walker') || over < 0 || map.kindAt(over) !== TileKind.Open) return -1;
    landing = beyond;
  }
  if (landing < 0) return -1;
  const label = pathing.labelOf(landing, 'walker');
  return label !== 0 && label !== pathing.labelOf(stand, 'walker') ? landing : -1;
}

/** A ladder's wall still stands and its foot still has its landing. */
function ladderHolds(plan: BreachPlan, ctx: TickContext): boolean {
  if (plan.targetId === 0 || plan.tile < 0 || !ctx.readers.has('14')) return false;
  if (ctx.readers.of<BuildingsReader>('14').get(plan.targetId)?.state !== 'built') return false;
  const foot = plan.stands[0];
  return foot !== undefined && plan.landing !== undefined && plan.landing >= 0 && ladderLanding(plan.tile, foot, ctx) === plan.landing;
}

/** The ladders' crews, paired once both of a pair have come: the `ladder` members in the order they joined. */
function ensureLadders(P: Party, ctx: TickContext): void {
  if (P.breach?.[LADDER_ROLE] !== undefined) return;
  const entities = ctx.world.entities;
  const carriers = P.members.filter((id) => entities.alive(id) && entities.get(id, C.Hostile)?.role === LADDER_ROLE);
  const plans = (P.breach ??= {});
  for (let k = 0; 2 * k + 1 < carriers.length; k += 1) {
    plans[ladderKey(k)] = {
      targetId: 0, tile: -1, stands: [], kind: 'wall', plannedTick: ctx.tick - BREACH_REPLAN_TICKS, working: false,
      crew: [carriers[2 * k] as EntityId, carriers[2 * k + 1] as EntityId], ladder: 'carried', landing: -1,
    };
  }
}

/**
 * The wall a ladder is raised against: § The face's search over built walls and fortifications, with a
 * landing, passing over the faces and the feet the party's other ladders hold; the same as another's
 * when there is no other.
 */
function planLadder(P: Party, plan: BreachPlan, pos: TileIndex, ctx: TickContext): Omit<BreachPlan, 'plannedTick' | 'working'> | null {
  const others = laddersOf(P).filter((p) => p !== plan && p.targetId !== 0 && p.ladder !== 'dropped' && p.ladder !== 'broken');
  const free = (face: TileIndex, stand: TileIndex): boolean => others.every((p) => p.tile !== face && p.stands[0] !== stand);
  const over = laddersOf(P).filter((p) => p !== plan && (p.ladder === 'up' || cameOver(p, ctx)));
  const lands = (face: TileIndex, stand: TileIndex): boolean => {
    const landing = ladderLanding(face, stand, ctx);
    return landing >= 0 && !over.some((p) => leadsBack(stand, landing, p, ctx));
  };
  const faces = (apart: boolean): BreachFaces => ({ walls: true, door: () => false, standFor: (face, stand) => (!apart || free(face, stand)) && lands(face, stand) });
  return (others.length > 0 ? planBreach(P, pos, 'walker', faces(true), ctx) : null) ?? planBreach(P, pos, 'walker', faces(false), ctx);
}

/** Its carriers fell while it was carried (or lay pushed down): the ladder is dropped, a log of oak where it lies. */
function dropLadder(m: EntityId, H: Hostile, plan: BreachPlan, pos: TileIndex, ctx: TickContext): void {
  plan.ladder = 'dropped';
  plan.working = false;
  dropTimber(pos, 1, ctx);
  ctx.emit({ type: 'LadderDropped', partyId: H.partyId, id: m, tile: pos });
}

/**
 * 18 § Siege breakers, ladders: a ladder carrier. While its party's goal is shut away its pair
 * carries the ladder to its wall's foot and raises it (`LADDER_RAISE_TICKS` with both there, holding
 * the loiter clock); a ladder pushed down that held, they raise again. True when this was its think.
 */
export function ladderThink(m: EntityId, H: Hostile, P: Party, pos: TileIndex, ctx: TickContext): boolean {
  if (H.role !== LADDER_ROLE || ctx.tick - P.arrivedTick < ARRIVAL_TICKS || P.state === 'retreat') return false;
  ensureLadders(P, ctx);
  const plan = laddersOf(P).find((p) => p.crew?.includes(m) === true);
  if (plan === undefined || (plan.ladder !== 'carried' && plan.ladder !== 'down')) return false;
  const entities = ctx.world.entities;
  const crew = plan.crew ?? [];
  if (!crew.every((id) => standing(entities, id))) {
    dropLadder(m, H, plan, pos, ctx);
    return false;
  }
  if (P.goalUnreachable !== true) {
    plan.working = false;
    return false;
  }
  const lead = crew[0] as EntityId;
  if (m === lead && (plan.targetId !== 0 ? !ladderHolds(plan, ctx) : ctx.tick - plan.plannedTick >= BREACH_REPLAN_TICKS)) {
    const found = planLadder(P, plan, pos, ctx);
    const foot = found?.stands[0];
    const b = found === null || !ctx.readers.has('14') ? undefined : ctx.readers.of<BuildingsReader>('14').get(found.targetId);
    Object.assign(plan, found === null || foot === undefined
      ? { targetId: 0, tile: -1, stands: [], landing: -1 }
      : { targetId: found.targetId, tile: found.tile, stands: [foot], landing: ladderLanding(found.tile, foot, ctx), ...(b === undefined ? {} : { material: b.material }) },
    { plannedTick: ctx.tick, working: false, done: 0 });
  }
  if (plan.targetId === 0) return false;
  const map = ctx.world.map;
  const foot = plan.stands[0] as TileIndex;
  const atFoot = (t: TileIndex): boolean => t >= 0 && map.zOf(t) === map.zOf(foot) && chebyshevDist(t, foot, map) <= 1;
  if (!atFoot(pos)) {
    if (m === lead) plan.working = false;
    const outcome = ctx.world.services.movement?.walkTo(m, foot, 'combat', ctx);
    if (outcome === 'unreachable') Object.assign(plan, { targetId: 0, tile: -1, stands: [], landing: -1, plannedTick: ctx.tick });
    return true;
  }
  if (m !== lead) return true;
  plan.working = crew.every((id) => atFoot(positionOf(id, ctx)));
  if (!plan.working) return true;
  plan.done = (plan.done ?? 0) + 1;
  holdLoiter(P);
  if (plan.done < LADDER_RAISE_TICKS) return true;
  plan.ladder = 'up';
  plan.done = 0;
  plan.push = 0;
  plan.over = false;
  plan.working = false;
  delete plan.climber;
  delete plan.climbSince;
  ctx.emit({ type: 'LadderRaised', partyId: H.partyId, id: m, tile: plan.tile, foot, landing: plan.landing ?? -1, material: materialOf(plan.targetId, ctx) });
  return true;
}

/** The species climbs: a humanoid walker (no trollkin, no beast, no engine). */
function climbs(m: EntityId, ctx: TickContext): boolean {
  const entities = ctx.world.entities;
  if ((entities.get(m, C.Motion)?.movementClass ?? 'walker') !== 'walker') return false;
  const species = entities.get(m, C.Creature)?.species;
  return species !== undefined && ctx.registry.table<{ id: string; plan?: string }>('creatures').byIndex(species)?.plan === 'humanoid';
}

/** The leader is over the wall: its party makes for the hearth from there, its loiter after a new one. */
function leaderOver(P: Party, ctx: TickContext): void {
  P.goalUnreachable = false;
  P.walkUnreachable = false;
  P.goalTile = 0;
  P.goalEntity = 0;
  if (P.state === 'loiter' || P.state === 'approach') {
    P.state = 'approach';
    P.stateSince = ctx.tick;
    delete P.goalIdleSince;
  }
}

/** A ladder that was up and was pushed down: its wall still stands, open above, and whoever came over it can go back so. */
function cameOver(plan: BreachPlan, ctx: TickContext): boolean {
  return (plan.ladder === 'down' || plan.ladder === 'broken' || plan.ladder === 'dropped') && (plan.over === true || (plan.pushes ?? 0) > 0) && ladderHolds(plan, ctx);
}

/**
 * A ladder from `foot` to `landing` leads back to where the party climbed `other` from. With both up a siege went in over
 * the one and out over the other for eighty days, each leader over the wall making for the hearth anew.
 */
function leadsBack(foot: TileIndex, landing: TileIndex, other: BreachPlan, ctx: TickContext): boolean {
  const label = (t: TileIndex | undefined): number => (t === undefined || t < 0 ? 0 : ctx.readers.pathing.labelOf(t, 'walker'));
  const from = label(other.stands[0]);
  return from !== 0 && from === label(landing) && label(other.landing) === label(foot);
}

/** The region a member would come down in if it climbed back over the wall it came by, or 0 with no such way (§ Party AI, Shut in). */
export function wayBackOver(m: EntityId, P: Party, pos: TileIndex, ctx: TickContext): number {
  if (P.breach === undefined || !climbs(m, ctx)) return 0;
  const label = (t: TileIndex | undefined): number => (t === undefined || t < 0 ? 0 : ctx.readers.pathing.labelOf(t, 'walker'));
  const mine = label(pos);
  const plan = laddersOf(P).find((p) => (p.ladder === 'up' || cameOver(p, ctx)) && label(p.landing) === mine && label(p.stands[0]) !== mine);
  return label(plan?.stands[0]);
}

/**
 * 18 § Siege breakers, ladders: a raider and a raised ladder. A humanoid walker on the ladder's foot
 * side climbs it while its party's goal is shut away or its leader is over; going home or running, one
 * on the far side climbs back, and over the bare wall where the ladder has been pushed down behind it. One at a time: it stands on the foot (or the landing) `LADDER_CLIMB_TICKS`, then
 * comes down on the other side. The first over says so (`LadderClimbed`). True when this was its think.
 */
export function ladderClimb(m: EntityId, H: Hostile, P: Party, pos: TileIndex, ctx: TickContext): boolean {
  if (P.breach === undefined) return false;
  const back = P.state === 'retreat' || H.behaviorState === 'flee';
  const ladders = laddersOf(P).filter((p) => p.ladder === 'up' || (back && cameOver(p, ctx)));
  if (ladders.length === 0 || !climbs(m, ctx) || (back && hasWayOut(m, ctx))) return false;
  const pathing = ctx.readers.pathing;
  const entities = ctx.world.entities;
  const mine = pathing.labelOf(pos, 'walker');
  const leaderAt = positionOf(P.leaderId, ctx);
  const leaderLabel = leaderAt >= 0 ? pathing.labelOf(leaderAt, 'walker') : 0;
  for (const plan of ladders) {
    const foot = plan.stands[0];
    const landing = plan.landing ?? -1;
    if (foot === undefined || landing < 0) continue;
    // Of two that lead in a ring (a gate opened since, or a save from before), only the first is climbed.
    if (!back && ladders.slice(0, ladders.indexOf(plan)).some((p) => leadsBack(foot, landing, p, ctx))) continue;
    const footLabel = pathing.labelOf(foot, 'walker');
    const landLabel = pathing.labelOf(landing, 'walker');
    if (footLabel === landLabel) continue;
    const from = back ? landing : foot;
    const to = back ? foot : landing;
    if (mine !== (back ? landLabel : footLabel)) {
      if (plan.climber === m) delete plan.climber;
      continue;
    }
    if (!back && P.goalUnreachable !== true && leaderLabel !== landLabel) continue;
    if (plan.climber === m && pos === from) {
      if (ctx.tick - (plan.climbSince ?? ctx.tick) < LADDER_CLIMB_TICKS) return true;
      delete plan.climber;
      delete plan.climbSince;
      ctx.world.services.movement?.stopWalking(m);
      ctx.world.services.movement?.teleport(m, to);
      // Outside again, it looks for its way off the map from here.
      if (back) delete H.retreat;
      else {
        if (plan.over !== true) {
          plan.over = true;
          ctx.emit({ type: 'LadderClimbed', partyId: H.partyId, id: m, tile: plan.tile, landing, material: materialOf(plan.targetId, ctx) });
        }
        if (m === P.leaderId) leaderOver(P, ctx);
      }
      return true;
    }
    if (pos === from) {
      const other = plan.climber;
      const busy = other !== undefined && other !== m && entities.alive(other) && positionOf(other, ctx) === from &&
        ctx.tick - (plan.climbSince ?? 0) <= LADDER_CLIMB_TICKS;
      if (!busy) {
        plan.climber = m;
        plan.climbSince = ctx.tick;
        ctx.world.services.movement?.stopWalking(m);
      }
      return true;
    }
    const outcome = ctx.world.services.movement?.walkTo(m, from, 'combat', ctx);
    if (outcome === 'unreachable') continue;
    return true;
  }
  return false;
}

/**
 * 18 § Siege breakers, ladders, once a tick for a party with a raised ladder: a ladder whose wall is
 * gone (or that no longer leads anywhere new) is taken down; a fortress dwarf standing at a ladder's
 * head (on its landing or beside it, on the landing's ground) for `LADDER_PUSH_TICKS` without a
 * break pushes it down, and whoever is on it falls. It breaks one time in `LADDER_BREAK_ODDS`.
 */
export function ladderWatch(partyId: EntityId, P: Party, ctx: TickContext, targets: () => readonly FortressTarget[]): void {
  const map = ctx.world.map;
  const pathing = ctx.readers.pathing;
  for (const plan of laddersOf(P)) {
    if (plan.ladder !== 'up') continue;
    if (!ladderHolds(plan, ctx)) {
      Object.assign(plan, { ladder: 'down', targetId: 0, tile: -1, stands: [], landing: -1, plannedTick: ctx.tick, push: 0, done: 0 });
      delete plan.climber;
      continue;
    }
    const landing = plan.landing as TileIndex;
    const label = pathing.labelOf(landing, 'walker');
    const pusher = targets().find((t) => t.dwarf && atArmsLength(map, pathing, t.tile, landing) && pathing.labelOf(t.tile, 'walker') === label);
    if (pusher === undefined) {
      plan.push = 0;
      continue;
    }
    plan.push = (plan.push ?? 0) + 1;
    if (plan.push < LADDER_PUSH_TICKS) continue;
    pushDown(partyId, plan, pusher.id, ctx);
  }
}

/** A ladder pushed down: whoever is on it falls a level; it breaks one time in `LADDER_BREAK_ODDS`, else it lies at its foot. */
function pushDown(partyId: EntityId, plan: BreachPlan, pusher: EntityId, ctx: TickContext): void {
  const entities = ctx.world.entities;
  const climber = plan.climber ?? 0;
  const fell = climber !== 0 && entities.alive(climber) && positionOf(climber, ctx) === plan.stands[0] ? climber : 0;
  plan.pushes = (plan.pushes ?? 0) + 1;
  const broken = mix(partyId * 31 + plan.tile, plan.pushes) % LADDER_BREAK_ODDS === 0;
  plan.ladder = broken ? 'broken' : 'down';
  plan.push = 0;
  plan.done = 0;
  plan.working = false;
  delete plan.climber;
  delete plan.climbSince;
  if (fell !== 0) ctx.emit({ type: 'Fell', id: fell, levels: 1 });
  ctx.emit({ type: 'LadderPushed', partyId, id: pusher, tile: plan.tile, material: materialOf(plan.targetId, ctx), broken, fell });
}

// ---------------------------------------------------------------------------------------------
// The catapult
// ---------------------------------------------------------------------------------------------

/** The catapult's faces: § The face's, doors first, then built walls and fortifications, fronting the open sky. */
function engineFaces(ctx: TickContext): BreachFaces {
  return { walls: true, standFor: (_face, stand) => ctx.world.map.hasFlag(stand, TileFlag.Outdoor) };
}

/**
 * The tile the catapult throws from at `face`: of its own ground (its `large` region), under the open
 * sky, within `ENGINE_RANGE` of the face and no nearer than `ENGINE_MIN_RANGE` (Chebyshev on the map),
 * at most `ENGINE_LEVELS` above or below it; the nearest to where it stands, then the lowest index.
 * -1 for none.
 */
export function firingTile(face: TileIndex, from: TileIndex, ctx: TickContext): TileIndex {
  const map = ctx.world.map;
  const pathing = ctx.readers.pathing;
  const own = pathing.labelOf(from, 'large');
  if (own === 0) return -1;
  const fx = map.xOf(face);
  const fy = map.yOf(face);
  const fz = map.zOf(face);
  let best = -1;
  let bestD = Infinity;
  for (let z = fz - ENGINE_LEVELS; z <= fz + ENGINE_LEVELS; z += 1) {
    for (let y = fy - ENGINE_RANGE; y <= fy + ENGINE_RANGE; y += 1) {
      for (let x = fx - ENGINE_RANGE; x <= fx + ENGINE_RANGE; x += 1) {
        if (!map.inBounds(x, y, z)) continue;
        if (Math.max(Math.abs(x - fx), Math.abs(y - fy)) < ENGINE_MIN_RANGE) continue;
        const t = map.index(x, y, z);
        if (!map.hasFlag(t, TileFlag.Outdoor) || pathing.labelOf(t, 'large') !== own || !pathing.passable(t, 'large')) continue;
        const d = cube(t, from, map);
        if (d < bestD || (d === bestD && t < best)) {
          best = t;
          bestD = d;
        }
      }
    }
  }
  return best;
}

/** Whether the catapult's stone number `shot` hits its face (by its id and the count; no draw). */
export function engineHits(engine: EntityId, shot: number): boolean {
  return mix(engine, shot) % ENGINE_MISS_ODDS !== 0;
}

/** A catapult plan with no face: looked for again after `BREACH_REPLAN_TICKS`. */
function noEngineFace(plannedTick: number, crew: readonly EntityId[]): BreachPlan {
  return { targetId: 0, tile: -1, stands: [], kind: 'door', plannedTick, working: false, crew: crew.slice() };
}

/**
 * The fortress takes the catapult: its crew is gone, or its party is going home without it. It leaves
 * its party (a member lost), and what is left is `ENGINE_TAKEN_LOGS` logs of oak on its tile, the
 * fortress's (`EngineTaken`, with `cause` `crew` or `left`).
 */
function takeEngine(m: EntityId, H: Hostile, P: Party | undefined, pos: TileIndex, cause: 'crew' | 'left', ctx: TickContext): void {
  const entities = ctx.world.entities;
  const partyId = H.partyId;
  if (P !== undefined) {
    countCasualty(P, H, 'fled', ctx.tick);
    P.members = P.members.filter((id) => id !== m);
    if (P.leaderId === m) P.leaderId = P.members.find((id) => entities.alive(id)) ?? 0;
    const plan = P.breach?.[ENGINE_ROLE];
    if (plan !== undefined) Object.assign(plan, { working: false, dropped: true });
  }
  ctx.world.services.combat?.clearTarget(m);
  ctx.world.services.movement?.stopWalking(m);
  dropTimber(pos, ENGINE_TAKEN_LOGS, ctx);
  ctx.emit({ type: 'EngineTaken', partyId, id: m, tile: pos, logs: ENGINE_TAKEN_LOGS, cause });
  entities.destroy(m);
  if (P !== undefined && partyId !== 0) checkPartyCasualties(partyId, P, ctx);
}

/**
 * 18 § Siege breakers, the catapult, as its member think (before every other step: it never fights,
 * flees or follows). Taken when its party goes home or no crew of it stands; while its party's goal
 * is shut away it rolls to its firing tile and, with a crew beside it, throws a stone every
 * `ENGINE_RELOAD_TICKS` (`EngineShot`; one that hits strikes the face, `DoorBreakAttempt` with
 * `strikes` and `engine`), holding the loiter clock. True for the catapult.
 */
export function engineThink(m: EntityId, H: Hostile, P: Party | undefined, pos: TileIndex, ctx: TickContext): boolean {
  if (H.role !== ENGINE_ROLE) return false;
  if (P === undefined || P.state === 'retreat' || P.state === 'gone') {
    takeEngine(m, H, P, pos, 'left', ctx);
    return true;
  }
  if (ctx.tick - P.arrivedTick < ARRIVAL_TICKS) return true;
  const entities = ctx.world.entities;
  const plans = (P.breach ??= {});
  let plan = plans[ENGINE_ROLE];
  if (plan === undefined) {
    const crew = P.members.filter((id) => entities.alive(id) && entities.get(id, C.Hostile)?.role === ENGINEER_ROLE);
    plan = plans[ENGINE_ROLE] = noEngineFace(ctx.tick - BREACH_REPLAN_TICKS, crew);
  }
  const crew = (plan.crew ?? []).filter((id) => standing(entities, id));
  if (crew.length === 0) {
    takeEngine(m, H, P, pos, 'crew', ctx);
    return true;
  }
  if (P.goalUnreachable !== true) {
    plan.working = false;
    return true;
  }
  const buildings = ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null;
  const gone = plan.targetId !== 0 && buildings?.get(plan.targetId)?.state !== 'built';
  if (gone || (plan.targetId === 0 && ctx.tick - plan.plannedTick >= BREACH_REPLAN_TICKS)) {
    const found = planBreach(P, pos, 'walker', engineFaces(ctx), ctx);
    const fireAt = found === null ? -1 : firingTile(found.tile, pos, ctx);
    const b = found === null ? undefined : buildings?.get(found.targetId);
    plan = plans[ENGINE_ROLE] = found === null || fireAt < 0 ? noEngineFace(ctx.tick, plan.crew ?? [])
      : { ...found, plannedTick: ctx.tick, working: false, crew: (plan.crew ?? []).slice(), fireAt, shots: 0, done: 0, ...(b === undefined ? {} : { material: b.material }) };
  }
  if (plan.targetId === 0 || plan.fireAt === undefined) return true;
  if (pos !== plan.fireAt) {
    plan.working = false;
    const outcome = ctx.world.services.movement?.walkTo(m, plan.fireAt, 'combat', ctx);
    if (outcome === 'unreachable') plans[ENGINE_ROLE] = noEngineFace(ctx.tick, plan.crew ?? []);
    return true;
  }
  const map = ctx.world.map;
  if (!crew.some((id) => cube(positionOf(id, ctx), pos, map) <= ENGINE_CREW_RADIUS)) {
    plan.working = false;
    return true;
  }
  if (plan.set !== true) {
    plan.set = true;
    ctx.emit({ type: 'EngineSet', partyId: H.partyId, id: m, tile: plan.tile, from: pos, kind: plan.kind, material: materialOf(plan.targetId, ctx) });
  }
  plan.working = true;
  plan.done = (plan.done ?? 0) + 1;
  holdLoiter(P);
  if (plan.done < ENGINE_RELOAD_TICKS) return true;
  plan.done = 0;
  plan.shots = (plan.shots ?? 0) + 1;
  const hit = engineHits(m, plan.shots);
  ctx.emit({ type: 'EngineShot', partyId: H.partyId, id: m, tile: plan.tile, from: pos, hit });
  if (hit) ctx.emit({ type: 'DoorBreakAttempt', id: m, doorId: plan.targetId, ram: true, strikes: ENGINE_SHOT_STRIKES, engine: true });
  return true;
}

/**
 * 18 § Siege breakers, the catapult's crew: while their party's goal is shut away and its catapult
 * stands, they keep beside it (they fight first, as any raider: § Party AI, Engage). True when this
 * was its think; false leaves it to its party, as a warrior.
 */
export function engineerThink(m: EntityId, H: Hostile, P: Party, pos: TileIndex, ctx: TickContext): boolean {
  if (H.role !== ENGINEER_ROLE || P.state === 'retreat' || P.goalUnreachable !== true) return false;
  const entities = ctx.world.entities;
  const engine = P.members.find((id) => entities.alive(id) && entities.get(id, C.Hostile)?.role === ENGINE_ROLE);
  if (engine === undefined) return false;
  const at = positionOf(engine, ctx);
  if (at < 0) return false;
  if (cube(pos, at, ctx.world.map) <= 1) return true;
  return ctx.world.services.movement?.walkTo(m, at, 'combat', ctx) !== 'unreachable';
}

/** The catapult smashed (its arm or its frame destroyed: 17's death): its wreck, `ENGINE_WRECK_LOGS` logs of oak, and `EngineSmashed`. */
export function engineSmashed(id: EntityId, H: Hostile | undefined, tile: TileIndex, ctx: TickContext): void {
  if (H?.role !== ENGINE_ROLE) return;
  const plan = ctx.world.entities.get(H.partyId, C.Party)?.breach?.[ENGINE_ROLE];
  if (plan !== undefined) Object.assign(plan, { working: false, dropped: true });
  dropTimber(tile, ENGINE_WRECK_LOGS, ctx);
  ctx.emit({ type: 'EngineSmashed', partyId: H.partyId, id, tile });
}

/** A party with a raised ladder is watched each tick (`ladderWatch`); the fortress's targets are read once, if at all. */
export function watchLadders(ctx: TickContext): void {
  let targets: FortressTarget[] | null = null;
  const read = (): readonly FortressTarget[] => (targets ??= fortressTargets(ctx));
  for (const id of ctx.world.entities.with(C.Party)) {
    const P = ctx.world.entities.get(id, C.Party);
    if (P === undefined || P.state === 'gone' || P.breach?.[LADDER_ROLE] === undefined) continue;
    ladderWatch(id, P, ctx, read);
  }
}
