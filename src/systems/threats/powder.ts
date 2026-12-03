/**
 * Siege breakers, the Gloam powder crew (T-826): `02-systems/18-threats-monsters-and-raids.md`
 * § Siege breakers, the powder crew. A blaster and a porter with a keg (a siege's porter two, a great
 * charge) carry it to a face between their party and the hearth (a door, a built wall or thin rock,
 * worked from outdoors), pack it there for a day, lay the charge with 03 with its fuse lit and step
 * back; an hour later 03's one blast opens the face. The charge may go off early (a roll when the
 * packing starts, and every blow that hits the packer), and water beside the face drowns it.
 */

import { C, type BreachPlan, type Hostile, type Party } from '@core/components';
import { TileFlag, TileKind, type Map3D } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import { misfirePermille, misfireShape } from '@systems/terrain/blast';
import { BLAST_GREAT_KEGS, BLAST_KNOCK_RADIUS, MISFIRE_EARLIEST_PERMILLE, MISFIRE_LATEST_PERMILLE } from '@systems/terrain/constants';
import { chargeDrowned } from '@systems/terrain/powder';
import { POWDER_KEG_ITEM } from '@systems/terrain/api';
import type { ItemsReader } from '@systems/items/reader';
import { hearthGoalTarget, positionOf } from './ai';
import { holdLoiter, standing, planBreach, planTunnel, type BreachFaces, type DiggerKind } from './breakers';
import {
  ARRIVAL_TICKS,
  BREACH_REPLAN_TICKS,
  POWDER_GREAT_PACK_TICKS,
  POWDER_HIT_MISFIRE_ODDS,
  POWDER_PACK_TICKS,
  POWDER_ROCK_TILES,
  POWDER_ROCK_TILES_GREAT,
  POWDER_STEP_BACK,
} from './constants';

/** The role of a party's powder crew (its `siegeBreakers` row), and its two members' roles. */
export const POWDER_ROLE = 'powder';
export const BLASTER_ROLE = 'blaster';
export const PORTER_ROLE = 'porter';

/**
 * The powder crew's faces: every locked door (of any material), and built walls and a raised
 * drawbridge's span where no door serves.
 */
const POWDER_FACES: BreachFaces = { walls: true, bridges: true };

/**
 * Thin rock: a route through natural rock, soil and ore from the party's outdoor ground, each tile
 * dug costing far more than a tile walked, so the cheapest route digs the fewest tiles.
 */
const POWDER_ROCK: DiggerKind = {
  classes: ['soil', 'stone', 'ore', 'gem'],
  digTicks: 100,
  startsOn: (t, ctx) => ctx.world.map.hasFlag(t, TileFlag.Outdoor),
};

/** A multiplicative mix of two numbers (no draw on 18's stream: the crew's rolls are hashes, as the picklock's wrong door). */
function mix(a: number, b: number): number {
  let h = Math.imul(a ^ 0x3c6ef372, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b);
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Ticks to pack a charge of `kegs`: a day, a great charge a day and a half. */
export function packTicks(kegs: number): number {
  return kegs >= BLAST_GREAT_KEGS ? POWDER_GREAT_PACK_TICKS : POWDER_PACK_TICKS;
}

/**
 * 18 § Siege breakers, the powder crew: the one roll of a charge, when its packing starts, by the
 * packer's id and the face (a hash; no draw). With the chance of an unskilled miner's charge of as
 * many kegs (03 § Blasting, the misfire: 1 in 8, a great charge 1 in 4), the ticks of packing at
 * which it goes off, from a fifth to four fifths of the packing; else 0.
 */
export function rollPowderMisfire(packer: EntityId, face: TileIndex, kegs: number): number {
  const h = mix(packer, face);
  if (h % 1000 >= misfirePermille(0, kegs)) return 0;
  const span = MISFIRE_LATEST_PERMILLE - MISFIRE_EARLIEST_PERMILLE + 1;
  const permille = MISFIRE_EARLIEST_PERMILLE + (mix(h, kegs) % span);
  return Math.max(1, Math.floor((packTicks(kegs) * permille) / 1000));
}

/** 18 § Siege breakers, the powder crew: a blow on its packer at `tick` sets the charge off, one time in `POWDER_HIT_MISFIRE_ODDS`. */
export function hitSetsOff(packer: EntityId, tick: number): boolean {
  return mix(packer ^ 0x51ed27, tick) % POWDER_HIT_MISFIRE_ODDS === 0;
}

/** The powder kegs a creature carries, by id. */
function kegsOf(id: EntityId, ctx: TickContext): EntityId[] {
  if (id === 0 || !ctx.readers.has('13')) return [];
  const type = ctx.registry.table('items').index(POWDER_KEG_ITEM);
  return ctx.readers.of<ItemsReader>('13').carriedItems(id)
    .filter((it) => ctx.world.entities.get(it, C.Item)?.type === type).sort((a, b) => a - b);
}

/** The kegs those items hold. */
function kegCount(items: readonly EntityId[], ctx: TickContext): number {
  return items.reduce((n, it) => n + Math.max(1, ctx.world.entities.get(it, C.Item)?.count ?? 1), 0);
}

/** The first member of the role that stands (alive, awake, out of a cage, not running), or 0. */
function standingOf(P: Party, role: string, ctx: TickContext): EntityId {
  const entities = ctx.world.entities;
  return P.members.find((id) => entities.get(id, C.Hostile)?.role === role && standing(entities, id)) ?? 0;
}

/** A plan with no face: looked for again after `BREACH_REPLAN_TICKS`. */
function noFace(plannedTick: number, kegs: number): BreachPlan {
  return { targetId: 0, tile: -1, stands: [], kind: 'door', plannedTick, working: false, kegs };
}

/**
 * 18 § Siege breakers, the powder crew's face, chosen once its party has come: from its party's
 * loiter tile, outdoors, the first face between the party and the goal (`planBreach`: doors, then
 * built walls, fortifications and a raised drawbridge's span) that the crew can stand beside outdoors; else natural rock of at
 * most `POWDER_ROCK_TILES` (`POWDER_ROCK_TILES_GREAT` for a great charge) tiles on one level between
 * the party's outdoor ground and a fortress region. Null when none.
 */
export function planCharge(P: Party, seed: TileIndex, kegs: number, ctx: TickContext): Omit<BreachPlan, 'plannedTick' | 'working'> | null {
  const map = ctx.world.map;
  if (seed < 0 || !map.hasFlag(seed, TileFlag.Outdoor)) return null;
  const outdoors = (t: TileIndex): boolean => map.hasFlag(t, TileFlag.Outdoor);
  const found = planBreach(P, seed, 'walker', POWDER_FACES, ctx);
  if (found !== null) {
    const stands = found.stands.filter(outdoors);
    if (stands.length === 0) return null;
    const b = ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14').get(found.targetId) : undefined;
    return { ...found, stands, kegs, material: b?.material ?? map.materialAt(found.tile) };
  }
  const route = planTunnel(P, nearestToGoal(seed, ctx), POWDER_ROCK, ctx);
  if (route === null || route.length < 3) return null;
  const z = map.zOf(route[0] as TileIndex);
  const dug = route.slice(1, -1);
  const limit = kegs >= BLAST_GREAT_KEGS ? POWDER_ROCK_TILES_GREAT : POWDER_ROCK_TILES;
  if (dug.length > limit || route.some((t) => map.zOf(t) !== z)) return null;
  const face = dug[0] as TileIndex;
  return { targetId: 0, tile: face, stands: [route[0] as TileIndex], kind: 'rock', kegs, material: map.materialAt(face) };
}

/**
 * The tile of the party's outdoor ground nearest the goal (Chebyshev on the map, then the lowest
 * index), by a bounded walk from `seed`: where thin rock is looked for, as the party's loiter tile
 * would be had it walked up to the rock.
 */
function nearestToGoal(seed: TileIndex, ctx: TickContext): TileIndex {
  const pathing = ctx.readers.pathing;
  const map = ctx.world.map;
  const want = pathing.labelOf(seed, 'walker');
  const buildings = ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null;
  const goal = hearthGoalTarget(seed, buildings, ctx);
  if (goal < 0) return seed;
  const dist = (t: TileIndex): number => Math.max(Math.abs(map.xOf(t) - map.xOf(goal)), Math.abs(map.yOf(t) - map.yOf(goal))) + 2 * Math.abs(map.zOf(t) - map.zOf(goal));
  let best = seed;
  let bestD = dist(seed);
  const seen = new Set<TileIndex>([seed]);
  let frontier: TileIndex[] = [seed];
  for (let visited = 0; frontier.length > 0 && visited < ROCK_SEARCH_TILES;) {
    const next: TileIndex[] = [];
    for (const cur of frontier) {
      visited += 1;
      const d = dist(cur);
      if (d < bestD || (d === bestD && cur < best)) { best = cur; bestD = d; }
      for (const [to] of pathing.edges(cur, 'walker')) {
        if (seen.has(to) || pathing.labelOf(to, 'walker') !== want || !map.hasFlag(to, TileFlag.Outdoor)) continue;
        seen.add(to);
        next.push(to);
      }
    }
    frontier = next.sort((a, b) => a - b);
  }
  return best;
}

/** The most tiles the walk to the rock nearest the goal visits. */
const ROCK_SEARCH_TILES = 4000;

/** A face plan still holds: a door or wall still built, or the rock still standing. */
function faceStands(plan: BreachPlan, ctx: TickContext): boolean {
  if (plan.tile < 0) return false;
  if (plan.kind === 'rock') return ctx.world.map.kindAt(plan.tile) === TileKind.Wall;
  return ctx.readers.has('14') && ctx.readers.of<BuildingsReader>('14').get(plan.targetId)?.state === 'built';
}

/**
 * 18 § Siege breakers, the powder crew (T-826): the blaster (or, once it has fallen, the porter)
 * and the porter with the keg, while their party's goal is shut away and it is not retreating,
 * walk to the face (`planCharge`) and pack the charge there: the packer beside the face, the porter
 * by the packer; a tick of packing on each of the packer's thinks there, holding the loiter clock.
 * The first tick rolls the misfire and gives the alert (`PowderPacking`); water beside the face
 * drowns the charge (`PowderDrowned`); a misfire sets it off early (`PowderMisfired`); a full packing
 * lays the charge with 03, its fuse lit (`PowderFuseLit`). True when this was the member's think.
 */
export function powderThink(m: EntityId, H: Hostile, P: Party, pos: TileIndex, ctx: TickContext): boolean {
  if (H.role !== BLASTER_ROLE && H.role !== PORTER_ROLE) return false;
  const plans = (P.breach ??= {});
  let plan = plans[POWDER_ROLE];
  if (plan?.outcome !== undefined || plan?.litAt !== undefined || plan?.dropped === true) return false;
  if (ctx.tick - P.arrivedTick < ARRIVAL_TICKS) return false;
  if (P.state === 'retreat' || P.goalUnreachable !== true) {
    if (plan !== undefined) plan.working = false;
    return false;
  }
  const blaster = standingOf(P, BLASTER_ROLE, ctx);
  const porter = standingOf(P, PORTER_ROLE, ctx);
  const kegItems = kegsOf(porter, ctx);
  // The keg is the work: with its porter fallen (the keg dropped where it fell) or its kegs gone, the
  // crew is out of it, and nobody else takes it over.
  if (porter === 0 || kegItems.length === 0) {
    if (plan !== undefined) {
      plan.working = false;
      plan.dropped = true;
    } else {
      plans[POWDER_ROLE] = { ...noFace(ctx.tick, 0), dropped: true };
    }
    return false;
  }
  const packer = blaster !== 0 ? blaster : porter;
  const kegs = kegCount(kegItems, ctx);
  if (m === packer && (plan === undefined || !faceStands(plan, ctx) && (plan.targetId !== 0 || plan.kind === 'rock' || ctx.tick - plan.plannedTick >= BREACH_REPLAN_TICKS))) {
    // From the party's loiter tile, as the rockgnaw's tunnel: outdoors, where the archers see it.
    const pathing = ctx.readers.pathing;
    const want = pathing.labelOf(pos, 'walker');
    const seed = pathing.labelOf(P.goalTile, 'walker') === want && pathing.passable(P.goalTile, 'walker') ? P.goalTile : pos;
    const found = planCharge(P, seed, kegs, ctx);
    const kept = plan?.done !== undefined ? { done: plan.done } : {};
    plan = found === null ? noFace(ctx.tick, kegs) : { ...found, plannedTick: ctx.tick, working: false, ...kept,
      ...(plan?.misfireAt !== undefined ? { misfireAt: plan.misfireAt } : {}) };
    plans[POWDER_ROLE] = plan;
  }
  if (plan === undefined || plan.tile < 0) return false;
  const map = ctx.world.map;
  const stand = plan.stands[0] as TileIndex;
  if (m !== packer) {
    // The porter keeps by the packer with the keg.
    const at = positionOf(packer, ctx);
    if (at >= 0 && near(pos, at, map)) return true;
    ctx.world.services.movement?.walkTo(m, plan.stands[1] ?? stand, 'combat', ctx);
    return true;
  }
  if (pos !== stand) {
    plan.working = false;
    const outcome = ctx.world.services.movement?.walkTo(m, stand, 'combat', ctx);
    if (outcome === 'unreachable') plans[POWDER_ROLE] = { ...noFace(ctx.tick, kegs), ...(plan.done !== undefined ? { done: plan.done } : {}) };
    return true;
  }
  // The porter with the keg must be by it (or be the packer).
  if (porter !== packer) {
    const at = positionOf(porter, ctx);
    if (at < 0 || !near(at, pos, map)) {
      plan.working = false;
      return true;
    }
  }
  if (plan.misfireAt === undefined) {
    plan.misfireAt = rollPowderMisfire(packer, plan.tile, kegs);
    ctx.emit({ type: 'PowderPacking', partyId: H.partyId, id: packer, tile: plan.tile, kind: plan.kind, material: materialName(plan, ctx), kegs });
  }
  plan.packerId = packer;
  if (chargeDrowned(ctx.readers, map, plan.tile)) {
    drown(H.partyId, plan, kegItems, ctx);
    return true;
  }
  plan.working = true;
  plan.done = (plan.done ?? 0) + 1;
  holdLoiter(P);
  if (plan.misfireAt > 0 && plan.done >= plan.misfireAt) {
    misfire(H.partyId, plan, packer, pos, kegItems, kegs, ctx);
    return true;
  }
  if (plan.done < packTicks(kegs)) return true;
  layCharge(H.partyId, plan, packer, pos, kegItems, kegs, ctx);
  return true;
}

/** Beside or on: Chebyshev 1 on one level. */
function near(a: TileIndex, b: TileIndex, map: Map3D): boolean {
  return map.zOf(a) === map.zOf(b) && Math.abs(map.xOf(a) - map.xOf(b)) <= 1 && Math.abs(map.yOf(a) - map.yOf(b)) <= 1;
}

/** The face's material id, for the lines. */
function materialName(plan: BreachPlan, ctx: TickContext): string {
  return plan.material === undefined ? '' : ctx.registry.table<{ id: string }>('materials').byIndex(plan.material)?.id ?? '';
}

/** The kegs are spent: taken from the porter's hands. */
function spendKegs(items: readonly EntityId[], reason: string, ctx: TickContext): void {
  for (const id of items) {
    if (!ctx.world.entities.alive(id)) continue;
    if (ctx.world.services.items !== null) ctx.world.services.items.destroy(id, reason);
    else ctx.world.entities.destroy(id);
  }
}

/** Water beside the face: the charge fails, its kegs spoiled (`PowderDrowned`). */
function drown(partyId: EntityId, plan: BreachPlan, kegItems: readonly EntityId[], ctx: TickContext): void {
  spendKegs(kegItems, 'wet', ctx);
  plan.working = false;
  plan.outcome = 'drowned';
  ctx.emit({ type: 'PowderDrowned', partyId, tile: plan.tile, kind: plan.kind, material: materialName(plan, ctx) });
}

/**
 * 03 § Blasting, the misfire, as the Gloam's: centred on the keg, where the packer stands; under
 * half packed a blast of the keg's own tile (the face holds; what stands within 1 is knocked down),
 * past half a 3×3×1 slab (the face beside it goes too, and the crew is downed). `PowderMisfired`
 * counts the Gloam it caught.
 */
function misfire(partyId: EntityId, plan: BreachPlan, packer: EntityId, pos: TileIndex, kegItems: readonly EntityId[], kegs: number, ctx: TickContext): void {
  spendKegs(kegItems, 'misfired', ctx);
  const progress = Math.floor(((plan.done ?? 0) * 1000) / packTicks(kegs));
  const shape = misfireShape(progress, pos);
  plan.working = false;
  plan.outcome = 'misfired';
  const out = ctx.terrain.blast?.({ centre: pos, shape, strength: kegs, cause: 'hostile', byId: packer }, ctx) as
    { wounded?: readonly EntityId[]; knocked?: readonly EntityId[] } | undefined;
  const caught = [...(out?.wounded ?? []), ...(out?.knocked ?? [])].filter((id) => ctx.world.entities.has(id, C.Hostile)).length;
  ctx.emit({ type: 'PowderMisfired', partyId, id: packer, tile: plan.tile, kind: plan.kind, material: materialName(plan, ctx), caught, slab: shape.kind === 'slab' });
}

/**
 * The packing done: the kegs go into the face, laid with 03 as a charge with its fuse lit (an hour,
 * `FUSE_TICKS`; its zone closed to the fortress), and the crew and its party step back
 * (`stepBackTile`). `PowderFuseLit`, a danger line.
 */
function layCharge(partyId: EntityId, plan: BreachPlan, packer: EntityId, pos: TileIndex, kegItems: readonly EntityId[], kegs: number, ctx: TickContext): void {
  const material = ctx.world.entities.get(kegItems[0] as EntityId, C.Item)?.material ?? 0;
  spendKegs(kegItems, 'packed', ctx);
  plan.working = false;
  plan.litAt = ctx.tick;
  plan.safe = stepBackTile(plan, pos, ctx);
  ctx.terrain.layCharge?.({ tile: plan.tile, kegs, byId: packer, material, litAt: ctx.tick, hostile: true });
  ctx.emit({ type: 'PowderFuseLit', partyId, id: packer, tile: plan.tile, kind: plan.kind, material: materialName(plan, ctx), kegs });
}

/** The reach of a charge's blast and knock-down from its face, in tiles on its level (its zone's half width). */
function zoneReach(kegs: number): number {
  return (kegs >= BLAST_GREAT_KEGS ? 2 : 1) + BLAST_KNOCK_RADIUS;
}

/**
 * The tile the party steps back to: the nearest tile of the party's region, by a walker's steps from
 * the stand, at least `POWDER_STEP_BACK` tiles from the face and outside its zone; -1 when none is
 * found within a bounded search.
 */
function stepBackTile(plan: BreachPlan, from: TileIndex, ctx: TickContext): TileIndex {
  const pathing = ctx.readers.pathing;
  const map = ctx.world.map;
  const want = pathing.labelOf(from, 'walker');
  if (want === 0) return -1;
  const far = Math.max(POWDER_STEP_BACK, zoneReach(plan.kegs ?? 1) + 1);
  const seen = new Set<TileIndex>([from]);
  let frontier: TileIndex[] = [from];
  for (let visited = 0; frontier.length > 0 && visited < 4000;) {
    const next: TileIndex[] = [];
    for (const cur of frontier) {
      visited += 1;
      if (Math.max(Math.abs(map.xOf(cur) - map.xOf(plan.tile)), Math.abs(map.yOf(cur) - map.yOf(plan.tile))) >= far) return cur;
      const edges = [...pathing.edges(cur, 'walker')].map(([to]) => to).sort((a, b) => a - b);
      for (const to of edges) {
        if (seen.has(to) || pathing.labelOf(to, 'walker') !== want) continue;
        seen.add(to);
        next.push(to);
      }
    }
    frontier = next;
  }
  return -1;
}

/**
 * 18 § Siege breakers, the powder crew: while its charge's fuse burns, a member of its party who
 * stands within `POWDER_STEP_BACK` of the face (on the face's levels) walks to the step-back tile,
 * before it fights or loots. True when this was its think.
 */
export function powderStepBack(m: EntityId, P: Party, pos: TileIndex, ctx: TickContext): boolean {
  const plan = P.breach?.[POWDER_ROLE];
  if (plan?.litAt === undefined || plan.outcome !== undefined || plan.safe === undefined || plan.safe < 0) return false;
  const map = ctx.world.map;
  const dz = map.zOf(pos) - map.zOf(plan.tile);
  const reach = Math.max(POWDER_STEP_BACK, zoneReach(plan.kegs ?? 1) + 1);
  if (dz < -BLAST_KNOCK_RADIUS || dz > 2 + BLAST_KNOCK_RADIUS) return false;
  if (Math.max(Math.abs(map.xOf(pos) - map.xOf(plan.tile)), Math.abs(map.yOf(pos) - map.yOf(plan.tile))) >= reach) return false;
  ctx.world.services.combat?.clearTarget(m);
  if (pos !== plan.safe) ctx.world.services.movement?.walkTo(m, plan.safe, 'combat', ctx);
  return true;
}

/**
 * 18 § Siege breakers, the powder crew: a blow that hits the packer at work (`AttackResolved`, a
 * hit) sets the charge off early one time in `POWDER_HIT_MISFIRE_ODDS` (one roll a tick): it goes
 * off at the packer's next think.
 */
export function powderHit(defender: EntityId, ctx: TickContext): void {
  const H = ctx.world.entities.get(defender, C.Hostile);
  if (H === undefined || (H.role !== BLASTER_ROLE && H.role !== PORTER_ROLE)) return;
  const plan = ctx.world.entities.get(H.partyId, C.Party)?.breach?.[POWDER_ROLE];
  if (plan === undefined || plan.packerId !== defender || plan.working !== true || plan.outcome !== undefined || plan.litAt !== undefined) return;
  if (plan.hitTick === ctx.tick) return;
  plan.hitTick = ctx.tick;
  if (hitSetsOff(defender, ctx.tick)) plan.misfireAt = Math.max(1, (plan.done ?? 0) + 1);
}

/**
 * 18 § Siege breakers, the powder crew, each tick for every party whose charge's fuse burns: water
 * beside the face drowns it (03 takes it up; `PowderDrowned`); a blast whose tiles hold the face
 * (its own, or another's that took it in) ends it (`PowderBlown`, see `powderBlasted`).
 */
export function powderWatch(partyId: EntityId, P: Party, ctx: TickContext): void {
  const plan = P.breach?.[POWDER_ROLE];
  if (plan?.litAt === undefined || plan.outcome !== undefined) return;
  if (!chargeDrowned(ctx.readers, ctx.world.map, plan.tile)) return;
  ctx.terrain.removeCharge?.(plan.tile);
  plan.outcome = 'drowned';
  ctx.emit({ type: 'PowderDrowned', partyId, tile: plan.tile, kind: plan.kind, material: materialName(plan, ctx) });
}

/** A blast (`Blasted`) whose tiles hold a lit Gloam charge's face: the charge is spent (`PowderBlown`, a danger line). */
export function powderBlasted(tiles: readonly TileIndex[], ctx: TickContext): void {
  for (const pId of ctx.world.entities.with(C.Party)) {
    const plan = ctx.world.entities.get(pId, C.Party)?.breach?.[POWDER_ROLE];
    if (plan?.litAt === undefined || plan.outcome !== undefined || !tiles.includes(plan.tile)) continue;
    plan.outcome = 'blown';
    ctx.emit({ type: 'PowderBlown', partyId: pId, tile: plan.tile, kind: plan.kind, material: materialName(plan, ctx) });
  }
}
