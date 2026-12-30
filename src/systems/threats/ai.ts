/**
 * Hostile party and member AI implementation.
 * `02-systems/18-threats-monsters-and-raids.md` § Party AI, § Stealth,
 * `04-implementation/algorithms/creature-brains.md` § Hostile party AI.
 */

import { t1879, WAITS_OFF, type OffParty } from '@core/t1879';
import { speciesHas } from '@core/species-flags';
import { C, type Hostile, type Party } from '@core/components';
import { effectValue } from '@core/effects';
import { mealName } from '@systems/workshops/meals';
import { TileFlag, TileKind, type Map3D } from '@core/map3d';
import type { Edge, EntityId, Tick, TileIndex } from '@core/types';
import type { TickContext } from '@core/system';
import { TICKS_PER_DAY } from '@core/constants';
import { CROWD_FREE } from '@core/path-constants';
import { entityIndex } from '@core/entities';
import { atArmsLength } from '@core/pathfinding';
import type { BuildingsReader } from '@systems/buildings/reader';
import { removeLeavingEquipment } from '@systems/items/leaving';
import type { ItemsReader } from '@systems/items/reader';
import { PERCEPTION_RADIUS } from '@systems/combat/constants';
import { CANDLE_SPOT_BONUS } from '@systems/buildings/constants';
import type { CombatReader } from '@systems/combat/reader';
import { strikeTile } from '@systems/combat/threats';
import { wornSpotRadius } from '@systems/magic/enchant';
import { RISEN_ROLE } from '@systems/magic/raise';
import {
  ENGAGE_IDLE_TICKS,
  ENGAGE_STALEMATE_TICKS,
  ENGAGE_STALL_TICKS,
  FOLLOW_RADIUS,
  LOITER_DAYS_RAID,
  LOITER_DAYS_SIEGE,
  LOOT_RADIUS,
  ARRIVAL_TICKS,
  RESTLESS_LEASH,
  RETREAT_LOSS_PERCENT,
  RETREAT_STUCK_TICKS,
  RETREAT_FOUGHT_DAYS,
  RETREAT_FOUGHT_NEAR,
  RETREAT_FOUGHT_TILES,
  RETREAT_GIVE_UP_DAYS,
  RISEN_FOLLOW_TILES,
  RISEN_LOOK_TICKS,
  RISEN_WAYS,
  ROAD_DAYS,
  ROAD_REACH,
  AMBUSH_ON_TILES,
  SPOT_RADIUS,
  SPOT_RADIUS_DOG,
  STEAL_MAX_SIZE,
  THIEF_WAIT_DAYS,
  THIEF_APPROACH_DAYS,
} from './constants';
import { countCaptainLoss, countCasualty, hasMorale, moraleBroken, moraleOf, nerveOf, steadyByLoot } from './morale';
import { driverThink, loiterAtGoal, loiterHeld, picklockThink, ramThink, resumeLoiter, rockgnawChain, rockgnawThink, sapperThink, standing } from './breakers';
import { powderStepBack, powderThink } from './powder';
import { countFrost, hadEnoughFrost, tellFrost } from './frost';
import { reviewBands, sparesHerd, withoutHerd, wreckParty, wreckStep } from './wreck';
import { engineerThink, engineThink, ENGINE_ROLE, ladderClimb, ladderThink } from './siege';
import { beforeShutDoor } from './way';
import { aimGoal, callMemberThink, callPartyThink, holdsTruce, roadLeash } from './aims';
import { droveOff } from './deeds';
import { beastGone, beastPartyThink, beastThink } from './beasts';
import { hasWayOut, isShutIn, shutBetween, shutInStep, shutInThink, underTruce, wordKept } from './shut-in';

export interface FortressTarget {
  id: EntityId;
  x: number;
  y: number;
  z: number;
  tile: TileIndex;
  soldier: boolean;
  spotRadius: number;
  /** A dwarf (it has labors), and a tame animal trained for war or hunting (18 § Stealth's spotter; the picklock's listeners, T-823). */
  dwarf: boolean;
  guard: boolean;
}

/** One stable, ascending-id view for every hostile thinking on this tick. */
export function fortressTargets(ctx: TickContext): FortressTarget[] {
  const entities = ctx.world.entities;
  const map = ctx.world.map;
  const species = ctx.registry.table<{ id: string; trainable?: string; flags?: Readonly<Record<string, unknown>> }>('creatures');
  const out: FortressTarget[] = [];
  for (const id of entities.with(C.Creature)) {
    if (!entities.alive(id)) continue;
    const creature = entities.get(id, C.Creature);
    if (creature?.faction !== 'fortress' || creature.bodiless === true) continue;
    const body = entities.get(id, C.Body);
    if (body !== undefined && !body.conscious) continue;
    const p = entities.get(id, C.Position);
    if (p === undefined) continue;
    const trained = entities.get(id, C.Tame)?.trained;
    const row = species.byIndex(creature.species);
    const trainable = row?.trainable ?? row?.flags?.['trainable'];
    const guard = trained !== undefined && trained !== 'none' && (trainable === 'both' || trainable === trained);
    out.push({ id, x: p.x, y: p.y, z: p.z, tile: map.index(p.x, p.y, p.z),
      soldier: entities.has(id, C.Soldier), dwarf: entities.has(id, C.Labors), guard,
      // 25 § Enchantments in combat: an enchanted piece worn adds its `spot_radius`; § Effects: a
      // `spot_radius` effect (a draught) sees as far as the larger of that and its own value.
      spotRadius: Math.max(entities.has(id, C.Attributes) ? SPOT_RADIUS + wornSpotRadius(entities, ctx.registry, id) : guard ? SPOT_RADIUS_DOG : 0,
        effectValue(entities, id, 'spot_radius', ctx.tick)) });
  }
  return out;
}

/** 18 § Party AI, Loiter (T-1419): the days a party loiters before it withdraws: a siege 5, any other 2. */
export function loiterDays(purpose: string, aim?: Party['aim']): number {
  return aim?.kind === 'road' ? ROAD_DAYS : purpose === 'siege' ? LOITER_DAYS_SIEGE : LOITER_DAYS_RAID;
}

/** 18 § Party AI, Loiter: the tick at which a party that loiters goes home by itself, breaker work's hold counted. */
export function loiterEnds(P: Party): Tick {
  return P.stateSince + loiterDays(P.purpose, P.aim) * TICKS_PER_DAY + loiterHeld(P);
}

export function positionOf(id: EntityId, ctx: TickContext): TileIndex {
  const p = ctx.world.entities.get(id, C.Position);
  if (!p) return -1;
  return ctx.world.map.index(p.x, p.y, p.z);
}

export function chebyshevDist(a: TileIndex, b: TileIndex, map: Map3D): number {
  const dx = Math.abs(map.xOf(a) - map.xOf(b));
  const dy = Math.abs(map.yOf(a) - map.yOf(b));
  const dz = Math.abs(map.zOf(a) - map.zOf(b));
  return Math.max(dx, dy) + dz * 2;
}

export function isAtEdge(pos: TileIndex, edge: Edge, map: Map3D): boolean {
  if (edge === 'n') return map.yOf(pos) === 0;
  if (edge === 's') return map.yOf(pos) === map.h - 1;
  if (edge === 'w') return map.xOf(pos) === 0;
  if (edge === 'e') return map.xOf(pos) === map.w - 1;
  return false;
}

export function getNearestEdgeTile(pos: TileIndex, edge: Edge, ctx: TickContext): TileIndex {
  const map = ctx.world.map;
  const pathing = ctx.readers.pathing;
  const width = map.w;
  const height = map.h;

  const candidates: TileIndex[] = [];
  if (edge === 'n' || edge === 's') {
    const y = edge === 'n' ? 0 : height - 1;
    for (let x = 0; x < width; x++) {
      const z = map.columnSurfaceZ(x, y);
      const t = map.index(x, y, z);
      if (map.kindAt(t) === TileKind.Floor) candidates.push(t);
    }
  } else {
    const x = edge === 'w' ? 0 : width - 1;
    for (let y = 0; y < height; y++) {
      const z = map.columnSurfaceZ(x, y);
      const t = map.index(x, y, z);
      if (map.kindAt(t) === TileKind.Floor) candidates.push(t);
    }
  }

  if (candidates.length === 0) {
    return pos;
  }

  const reachable = candidates.filter((t) => pathing.reachable(pos, t, 'walker'));
  const pool = reachable.length > 0 ? reachable : candidates;
  const firstCandidate = pool[0];
  if (firstCandidate === undefined) return pos;

  let bestTile = firstCandidate;
  let bestDist = Infinity;
  for (const t of pool) {
    const d = chebyshevDist(pos, t, map);
    if (d < bestDist) {
      bestDist = d;
      bestTile = t;
    }
  }
  return bestTile;
}

/** The nearest legal exit on any edge, with stable tile-index ties. */
function nearestReachableExit(m: EntityId, pos: TileIndex, ctx: TickContext): TileIndex {
  const { map, entities } = ctx.world;
  const cls = entities.get(m, C.Motion)?.movementClass ?? 'walker';
  const creature = entities.get(m, C.Creature);
  const species = ctx.registry.table<{ id: string; flags?: { opensDoors?: boolean } }>('creatures');
  const mover = { faction: creature?.faction, size: creature?.sizeClass,
    opensDoors: creature !== undefined && species.byIndex(creature.species)?.flags?.opensDoors === true };
  let best = -1;
  let distance = Infinity;
  const consider = (x: number, y: number, z: number): void => {
    const tile = map.index(x, y, z);
    if (!ctx.readers.pathing.passable(tile, cls, mover) || !ctx.readers.pathing.reachable(pos, tile, cls)) return;
    const d = chebyshevDist(pos, tile, map);
    if (d < distance || (d === distance && tile < best)) { best = tile; distance = d; }
  };
  for (let z = 0; z < map.d; z++) {
    for (let x = 0; x < map.w; x++) { consider(x, 0, z); consider(x, map.h - 1, z); }
    for (let y = 1; y < map.h - 1; y++) { consider(0, y, z); consider(map.w - 1, y, z); }
  }
  return best;
}

/** Hold one destination through detours; choosing again on every step can oscillate. */
export function retreatMember(m: EntityId, H: Hostile, P: Party, pos: TileIndex, ctx: TickContext): void {
  if (walkOff(m, H, P.stateSince, P.edge ?? 'n', pos, ctx)) despawnMember(m, H.partyId, P, ctx);
}

/** One step of a way off the map that began at `since`: by `edge`, or any edge when that way is shut. True once it stands at the map's edge. */
function walkOff(m: EntityId, H: Hostile, since: Tick, edge: Edge, pos: TileIndex, ctx: TickContext): boolean {
  const map = ctx.world.map;
  if (isAtEdge(pos, 'n', map) || isAtEdge(pos, 's', map) ||
      isAtEdge(pos, 'w', map) || isAtEdge(pos, 'e', map)) return true;
  if (H.retreat === undefined || H.retreat.stateSince !== since) {
    const exit = getNearestEdgeTile(pos, edge, ctx);
    const goalTile = exit === pos ? -1 : exit;
    H.retreat = { stateSince: since, goalTile, progressSince: ctx.tick,
      bestDistance: goalTile < 0 ? map.tileCount : chebyshevDist(pos, goalTile, map) };
    ctx.world.services.combat?.clearTarget(m);
  }
  const retreat = H.retreat;
  const distance = retreat.goalTile < 0 ? map.tileCount : chebyshevDist(pos, retreat.goalTile, map);
  if (distance < retreat.bestDistance) {
    retreat.bestDistance = distance;
    retreat.progressSince = ctx.tick;
  }
  if (ctx.tick - retreat.progressSince >= RETREAT_STUCK_TICKS) {
    retreat.goalTile = nearestReachableExit(m, pos, ctx);
    retreat.bestDistance = retreat.goalTile < 0 ? map.tileCount : chebyshevDist(pos, retreat.goalTile, map);
    retreat.progressSince = ctx.tick;
  }
  if (retreat.goalTile >= 0) ctx.world.services.movement?.walkTo(m, retreat.goalTile, 'combat', ctx);
  return false;
}

/** 18 § Stealth: the lingerer on watch (10 § The lingering, habits) that sees a hidden creature with a dwarf's `SPOT_RADIUS`; 0 for none. */
function seenByTheDead(m: EntityId, pos: TileIndex, ctx: TickContext): EntityId {
  if (!ctx.readers.has('10')) return 0;
  for (const id of ctx.readers.of<{ nightWatch?(): EntityId[] }>('10').nightWatch?.() ?? []) {
    const p = ctx.world.entities.get(id, C.Position);
    if (p === undefined) continue;
    const target: FortressTarget = { id, x: p.x, y: p.y, z: p.z, tile: ctx.world.map.index(p.x, p.y, p.z), soldier: false, dwarf: false, guard: false, spotRadius: SPOT_RADIUS };
    if (checkSpotted(m, pos, ctx, [target])) return id;
  }
  return 0;
}

export function checkSpotted(m: EntityId, pos: TileIndex, ctx: TickContext, targets: readonly FortressTarget[] = fortressTargets(ctx)): boolean {
  const map = ctx.world.map;
  // 25 § Summons, Turning: a turned shade is never spotted by the caster whose call it came through.
  const unseenBy = ctx.world.entities.get(m, C.Summoned)?.turnedFrom ?? 0;
  const pathing = ctx.readers.pathing;
  const mz = map.zOf(pos);
  const mx = map.xOf(pos);
  const my = map.yOf(pos);
  // 18 § Stealth: comfort light (14) adds `CANDLE_SPOT_BONUS` when either creature stands in it; read
  // only for a spotter just out of its own reach.
  const buildings = ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null;
  let hiddenLit: boolean | null = null;
  const lit = (tile: TileIndex): boolean => buildings !== null && buildings.comfortLightAt(tile);

  for (const target of targets) {
    if (target.spotRadius === 0 || target.id === unseenBy) continue;
    if (Math.abs(target.z - mz) > 1) continue;

    const dx = Math.abs(target.x - mx);
    const dy = Math.abs(target.y - my);
    const dist = Math.max(dx, dy);

    let within = dist <= target.spotRadius;
    if (!within && dist <= target.spotRadius + CANDLE_SPOT_BONUS) {
      if (hiddenLit === null) hiddenLit = lit(pos);
      within = hiddenLit || lit(target.tile);
    }
    if (within) {
      if (pathing.lineOfSight(target.tile, pos)) {
        return true;
      }
    }
  }
  return false;
}

export function findAdjacentLockedDoor(pos: TileIndex, ctx: TickContext, except: EntityId = 0): EntityId {
  if (!ctx.readers.has('14')) return 0;
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const map = ctx.world.map;
  const x = map.xOf(pos);
  const y = map.yOf(pos);
  const z = map.zOf(pos);

  const neighbors: readonly [number, number][] = [
    [-1, 0], [1, 0], [0, -1], [0, 1],
    [-1, -1], [-1, 1], [1, -1], [1, 1],
  ];

  for (const [dx, dy] of neighbors) {
    const nx = x + dx;
    const ny = y + dy;
    if (!map.inBounds(nx, ny, z)) continue;
    const nTile = map.index(nx, ny, z);
    const bId = buildings.at(nTile);
    if (bId !== 0 && bId !== except && buildings.doorAt(nTile) && atArmsLength(map, ctx.readers.pathing, pos, nTile)) {
      const state = buildings.mechanismState(bId);
      const b = buildings.get(bId);
      if (state === 'locked' || b?.mode === 'locked') {
        return bId;
      }
    }
  }
  return 0;
}

/** 18 § Engage: an archer, a hexer and a bone-caller (25 § Hexers) prefers soldiers and shoots from range while loitering. */
export function shootsFromRange(role: string): boolean {
  return role === 'archers' || role === 'hexer' || role === 'bonecaller';
}

export function findCombatTarget(
  m: EntityId,
  pos: TileIndex,
  role: string,
  ctx: TickContext,
  targets: readonly FortressTarget[] = fortressTargets(ctx),
  requireReachable = false,
): EntityId {
  const map = ctx.world.map;
  const pathing = ctx.readers.pathing;
  const isArcher = shootsFromRange(role);
  const mx = map.xOf(pos);
  const my = map.yOf(pos);
  const mz = map.zOf(pos);

  let bestSoldier: EntityId = 0;
  let bestSoldierDist = Infinity;
  let bestCreature: EntityId = 0;
  let bestCreatureDist = Infinity;

  for (const target of targets) {
    if (Math.abs(target.z - mz) > 2) continue;

    const dx = Math.abs(target.x - mx);
    const dy = Math.abs(target.y - my);
    const dist = Math.max(dx, dy);
    if (dist > PERCEPTION_RADIUS) continue;
    // A farther visible target cannot displace either chosen minimum. Preserve strict ties.
    if (dist >= bestCreatureDist && (!isArcher || !target.soldier || dist >= bestSoldierDist)) continue;

    if (!pathing.lineOfSight(pos, target.tile)) continue;

    if (requireReachable && strikeTile(ctx.readers, ctx.world.entities, m, pos, target.tile) < 0) continue;

    if (target.soldier && dist < bestSoldierDist) {
      bestSoldier = target.id;
      bestSoldierDist = dist;
    }
    if (dist < bestCreatureDist) {
      bestCreature = target.id;
      bestCreatureDist = dist;
    }
  }

  if (isArcher && bestSoldier !== 0) {
    return bestSoldier;
  }
  if (bestCreature !== 0) return bestCreature;
  // Visibility acquires a target. Once acquired, 16 owns its lifetime: a turn in a
  // reachable path may occlude it without taking it out of perception.
  const current = ctx.world.services.combat?.targetOf(m) ?? 0;
  const p = ctx.world.entities.get(current, C.Position);
  if (current !== 0 && ctx.world.entities.alive(current) && p !== undefined &&
      ctx.world.entities.get(current, C.Creature)?.faction === 'fortress' &&
      Math.abs(p.z - mz) <= 2 && Math.max(Math.abs(p.x - mx), Math.abs(p.y - my)) <= PERCEPTION_RADIUS &&
      (!requireReachable || strikeTile(ctx.readers, ctx.world.entities, m, pos, map.index(p.x, p.y, p.z)) >= 0)) return current;
  return 0;
}

export function canLootItem(m: EntityId, P: Party, ctx: TickContext): boolean {
  const entities = ctx.world.entities;
  for (const lootId of P.loot) {
    const it = entities.get(lootId, C.Item);
    if (it && it.carriedBy === m) return false;
  }
  return true;
}

/** The best item lying loose within `radius` of a tile on its level that can be walked to; `atOnce`: and that can be snatched from there, with no wall between. */
export function findUnattendedItemWithinRadius(pos: TileIndex, radius: number, ctx: TickContext, P?: Party, atOnce = false): EntityId {
  const entities = ctx.world.entities;
  const map = ctx.world.map;
  const mx = map.xOf(pos);
  const my = map.yOf(pos);
  const mz = map.zOf(pos);

  const itemsReader = ctx.readers.has('13') ? ctx.readers.of<ItemsReader>('13') : null;
  const buildingsReader = ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null;

  let bestItem: EntityId = 0;
  let bestInStockpile = false;
  let bestValue = -Infinity;

  // Reachability, radius and stockpile preference are identical for items on one tile.
  // The existing index keeps its highest value / lowest slot eligible item. Party loot
  // exclusions can hide that winner only while the excluded item remains loose.
  const excludesLooseItem = P?.loot.some((id) => {
    const it = entities.get(id, C.Item);
    return it !== undefined && it.carriedBy === 0 && it.containerId === 0
      && (it.flags & 1) === 0 && entities.has(id, C.Position);
  }) ?? false;
  const ranked = itemsReader !== null && !excludesLooseItem;
  const candidates = ranked
    ? itemsReader.bestUnattendedItems(pos, radius)
    : ctx.readers.spatial.inRadius(pos, radius, 'item');
  // T-1437: the ranked candidates come by value, highest first, ties by entity slot, the order the choice below
  // prefers within the stockpiled and within the loose. The first that passes in a stockpile is the choice;
  // else the first that passes at all.
  let firstLoose: EntityId = 0;
  for (const itId of candidates) {
    if (!entities.alive(itId)) continue;
    const it = entities.get(itId, C.Item);
    if (!it || it.carriedBy !== 0 || it.containerId !== 0) continue;
    if ((it.flags & 1) !== 0) continue; // ItemFlag.Forbidden = 1
    if (P && P.loot.includes(itId)) continue;

    const p = entities.get(itId, C.Position);
    if (!p || p.z !== mz) continue;

    const dx = Math.abs(p.x - mx);
    const dy = Math.abs(p.y - my);
    const dist = Math.max(dx, dy);
    if (dist > radius) continue;

    const itTile = map.index(p.x, p.y, p.z);
    if (!ctx.readers.pathing.reachable(pos, itTile, 'walker') || (atOnce && !ctx.readers.pathing.lineOfFire(pos, itTile))) continue;

    const zId = buildingsReader ? buildingsReader.zoneAt(itTile) : 0;
    const inStockpile = zId !== 0 && buildingsReader?.zone(zId)?.type === 'stockpile';
    if (ranked) {
      if (inStockpile) return itId;
      if (firstLoose === 0) firstLoose = itId;
      continue;
    }
    const value = itemsReader ? itemsReader.value(itId) : 0;

    if (bestItem === 0) {
      bestItem = itId;
      bestInStockpile = inStockpile;
      bestValue = value;
    } else if (inStockpile !== bestInStockpile) {
      if (inStockpile) {
        bestItem = itId;
        bestInStockpile = inStockpile;
        bestValue = value;
      }
    } else if (value !== bestValue) {
      if (value > bestValue) {
        bestItem = itId;
        bestInStockpile = inStockpile;
        bestValue = value;
      }
    } else if (entityIndex(itId) < entityIndex(bestItem)) {
      bestItem = itId;
      bestInStockpile = inStockpile;
      bestValue = value;
    }
  }

  return ranked ? firstLoose : bestItem;
}

export function banditPartyLootStockpile(P: Party, ctx: TickContext): void {
  const entities = ctx.world.entities;

  const alive = P.members.filter((m) => {
    if (!inParty(entities, m)) return false;
    const body = entities.get(m, C.Body);
    if (body !== undefined && !body.conscious) return false;
    return true;
  });

  for (const m of alive) {
    if (!canLootItem(m, P, ctx)) continue;
    const mPos = positionOf(m, ctx);
    if (mPos < 0) continue;

    const lootItem = findUnattendedItemWithinRadius(mPos, LOOT_RADIUS, ctx, P, true);
    if (lootItem !== 0) {
      pickUpLoot(m, lootItem, P, ctx);
    }
  }

  if (P.loot.length > 0) {
    P.state = 'retreat';
    P.stateSince = ctx.tick;
    P.outcome = 'looted';
  } else {
    P.state = 'loiter';
    P.stateSince = ctx.tick;
  }
}

export function pickUpLoot(m: EntityId, lootId: EntityId, P: Party, ctx: TickContext): void {
  const entities = ctx.world.entities;
  const it = entities.get(lootId, C.Item);
  if (it) {
    if (!P.loot.includes(lootId)) {
      P.loot.push(lootId);
      steadyByLoot(P);
    }
    if (ctx.world.services.items) {
      // 11 § Job steps: a job's input carried off (a workshop's delivered bars) leaves that job at once.
      if (it.reservedBy !== 0) ctx.world.services.jobs?.itemTaken?.(lootId);
      ctx.world.services.items.attachToCarrier(lootId, m);
    } else {
      const p = entities.get(lootId, C.Position);
      if (p) {
        entities.remove(lootId, C.Position);
      }
      it.carriedBy = m;
      it.containerId = 0;
    }
    return;
  }

  const animal = entities.get(lootId, C.Creature);
  if (animal) {
    if (!P.loot.includes(lootId)) {
      P.loot.push(lootId);
      steadyByLoot(P);
    }
    const p = entities.get(lootId, C.Position);
    if (p) {
      ctx.world.services.movement?.stopWalking(lootId);
      ctx.world.services.spatial?.remove(lootId, ctx.world.map.index(p.x, p.y, p.z));
      entities.remove(lootId, C.Position);
    }
    (P.animalCarriers ??= {})[lootId] = m;
  }
}

/** Death keeps stolen animals alive on the carrier's recorded death tile. */
export function releaseStolenAnimals(carrier: EntityId, tile: TileIndex, P: Party, ctx: TickContext): void {
  for (const animal of P.loot.slice()) {
    if (P.animalCarriers?.[animal] !== carrier) continue;
    if (ctx.world.entities.alive(animal)) ctx.world.services.movement?.teleport(animal, tile);
    P.loot = P.loot.filter((id) => id !== animal);
    delete P.animalCarriers[animal];
  }
  if (P.animalCarriers !== undefined && Object.keys(P.animalCarriers).length === 0) delete P.animalCarriers;
}

/**
 * A member still in its party: alive, not caught in a cage (19) and not left behind. A caged member has
 * left the map: it counts toward the casualties, cannot lead, and is never walked off or despawned.
 */
function inParty(entities: TickContext['world']['entities'], m: EntityId): boolean {
  return entities.alive(m) && (entities.get(m, C.Creature)?.cagedIn ?? 0) === 0 && entities.get(m, C.Hostile)?.leftBehind === undefined;
}

/** 18 § Party AI, Left behind: whether the creature lies senseless (17), and so goes nowhere. */
function senseless(entities: TickContext['world']['entities'], m: EntityId): boolean {
  return entities.get(m, C.Body)?.conscious === false;
}

/** Final outcomes reflect escaped loot, not a planned retreat or a held item. */
function finalPartyOutcome(P: Party, entities: TickContext['world']['entities']): string {
  if ((P.escapedLootCount ?? 0) > 0) return 'looted';
  const leftBehind = P.members.some((m) => entities.alive(m) && entities.get(m, C.Hostile)?.leftBehind !== undefined);
  if ((P.despawnedCount ?? 0) === 0 && !leftBehind) return 'wiped';
  return P.outcome === 'withdrew' ? 'withdrew' : 'repelled';
}

export function despawnMember(m: EntityId, partyId: EntityId, P: Party, ctx: TickContext): void {
  const entities = ctx.world.entities;
  const escapedLoot = P.loot.slice();

  for (const lootId of P.loot.slice()) {
    const it = entities.get(lootId, C.Item);
    if (it && it.carriedBy === m) {
      const ownerId = it.ownerId;
      const corpse = entities.get(lootId, C.Corpse);
      const dish = mealName(entities, ctx.registry, lootId);
      // What was taken, by content id, for the line that names it: the item is gone when it is read.
      ctx.emit({
        type: 'ThiefEscaped',
        id: m,
        partyId,
        itemId: lootId,
        ownerId,
        itemType: ctx.registry.table<{ id: string }>('items').byIndex(it.type)?.id ?? '',
        material: ctx.registry.table<{ id: string }>('materials').byIndex(it.material)?.id ?? '',
        count: it.count,
        ...(dish === null ? {} : { dish }),
        // A body is named after whose it is: its material is a stand-in (13 § Corpses).
        ...(corpse === undefined ? {} : {
          whose: corpse.dwarfName || (ctx.registry.table<{ id: string; name: string }>('creatures').byIndex(corpse.species)?.name ?? ''),
        }),
      });
      // Counted in units, as the theft line counts them (18 § The Party): a stack of 9 is 9 goods.
      P.escapedLootCount = (P.escapedLootCount ?? 0) + Math.max(1, it.count);
      P.loot = P.loot.filter((id) => id !== lootId);
    } else {
      const animal = entities.get(lootId, C.Creature);
      if (animal && P.purpose === 'thief' && P.animalCarriers?.[lootId] === m) {
        ctx.emit({
          type: 'ThiefEscaped',
          id: m,
          partyId,
          animalId: lootId,
          species: ctx.registry.table<{ id: string }>('creatures').byIndex(animal.species)?.id ?? '',
        });
        // 27 § The grudge book: an animal the hall knows the way to is off the map, and may come home.
        if (ctx.world.services.losses?.ledOff(lootId, partyId, ctx) !== true) entities.destroy(lootId);
        P.escapedLootCount = (P.escapedLootCount ?? 0) + 1;
        P.loot = P.loot.filter((id) => id !== lootId);
        delete P.animalCarriers[lootId];
      }
    }
  }

  if (P.animalCarriers !== undefined && Object.keys(P.animalCarriers).length === 0) delete P.animalCarriers;

  // 27 § The grudge book: what a great beast carries is written down as it goes.
  if (P.beast !== undefined && ctx.readers.has('13')) {
    for (const id of ctx.readers.of<ItemsReader>('13').carriedItems(m)) ctx.world.services.losses?.carriedOff(id, partyId, ctx);
  }
  const byWord = P.shutIn?.paid === true && underTruce(ctx, entities.get(m, C.Hostile));
  offTheMap(m, P.captainIds?.includes(m) === true, ctx, escapedLoot);
  P.despawnedCount = (P.despawnedCount ?? 0) + 1;
  if (byWord && P.shutIn !== undefined) P.shutIn.home = (P.shutIn.home ?? 0) + 1;

  const remainingAlive = P.members.filter((id) => inParty(entities, id));
  if (remainingAlive.length === 0) endParty(partyId, P, ctx);
}

/** The creature is off the map, and all it carries and owns with it, but for the loot that has its own event. */
function offTheMap(m: EntityId, captain: boolean, ctx: TickContext, escapedLoot: readonly EntityId[] = []): void {
  const { entities, services } = ctx.world;
  // 18 § Artifacts in captains' hands: 13 records it away when it goes, and the player is told it did.
  if (captain && ctx.readers.has('13')) {
    for (const { itemId, name } of ctx.readers.of<ItemsReader>('13').artifacts()) {
      if (itemId !== 0 && !escapedLoot.includes(itemId) && entities.get(itemId, C.Item)?.carriedBy === m) ctx.emit({ type: 'CaptainArtifactLeft', name });
    }
  }
  removeLeavingEquipment(ctx.world, m, escapedLoot);
  services.combat?.clearTarget(m);
  entities.destroy(m);
}

/**
 * 18 § Party AI, Left behind: the party's time to leave is over and this member lies senseless. It stays
 * where it lies, what it had taken falls beside it, and the party ends without it.
 */
function leaveBehind(m: EntityId, H: Hostile, P: Party, ctx: TickContext): void {
  const pos = positionOf(m, ctx);
  dropLoot(m, P, pos, ctx);
  releaseStolenAnimals(m, pos, P, ctx);
  H.leftBehind = ctx.tick;
  if (!P.members.some((id) => inParty(ctx.world.entities, id))) endParty(H.partyId, P, ctx);
}

/**
 * 18 § Party AI, Retreat: whether the hall is at a party that has no way home (its two days were up, and the
 * rest of it was gone from under the blows: play-test 64): a dwarf has one of it that is cut off for a quarry,
 * and stands right by it or has it in sight. For `RETREAT_FOUGHT_DAYS` more at the most.
 */
function beset(P: Party, ctx: TickContext): boolean {
  if (ctx.tick - P.stateSince >= (RETREAT_GIVE_UP_DAYS + RETREAT_FOUGHT_DAYS) * TICKS_PER_DAY) return false;
  const { entities, services, map } = ctx.world;
  for (const d of entities.with(C.Brain, C.Position)) {
    const m = services.combat?.targetOf(d) ?? 0;
    if (m === 0 || !P.members.includes(m) || !inParty(entities, m) || hasWayOut(m, ctx)) continue;
    const from = positionOf(d, ctx);
    const at = positionOf(m, ctx);
    if (from < 0 || at < 0) continue;
    const far = chebyshevDist(from, at, map);
    if (far <= RETREAT_FOUGHT_NEAR || (far <= RETREAT_FOUGHT_TILES && ctx.readers.pathing.lineOfSight(from, at))) return true;
  }
  return false;
}

/**
 * § Party AI, Retreat: its time to leave is over and it never came to the edge: it is gone. From a place with no way out
 * nothing of the hall's goes with it: what it had taken lies where it stood.
 */
function vanish(m: EntityId, partyId: EntityId, P: Party, ctx: TickContext): void {
  const pos = positionOf(m, ctx);
  if (pos >= 0 && !hasWayOut(m, ctx)) {
    dropLoot(m, P, pos, ctx);
    releaseStolenAnimals(m, pos, P, ctx);
    if (P.beast !== undefined && ctx.readers.has('13')) {
      for (const id of ctx.readers.of<ItemsReader>('13').carriedItems(m).slice()) ctx.world.services.items?.dropAt(id, pos);
    }
  }
  despawnMember(m, partyId, P, ctx);
}

/**
 * 18 § Party AI, Left behind: awake again, it makes for the edge alone, and is given as long as its party
 * was. While it lies, or sits in a cage, that time has not begun.
 */
function leftBehindThink(m: EntityId, H: Hostile, ctx: TickContext): void {
  const pos = positionOf(m, ctx);
  if (pos < 0 || senseless(ctx.world.entities, m)) {
    H.leftBehind = ctx.tick;
    return;
  }
  const since = H.leftBehind ?? ctx.tick;
  H.behaviorState = 'flee';
  if (ctx.tick - since >= RETREAT_GIVE_UP_DAYS * TICKS_PER_DAY || walkOff(m, H, since, nearestEdge(pos, ctx.world.map), pos, ctx)) offTheMap(m, true, ctx);
}

/** The edge nearest a tile; of two as near, the first of north, south, west and east. */
function nearestEdge(pos: TileIndex, map: Map3D): Edge {
  const x = map.xOf(pos);
  const y = map.yOf(pos);
  const far: readonly (readonly [Edge, number])[] = [['n', y], ['s', map.h - 1 - y], ['w', x], ['e', map.w - 1 - x]];
  return far.reduce((best, e) => (e[1] < best[1] ? e : best))[0];
}

/** What of the party's loot the member holds falls on `pos`, and is loot no more. */
export function dropLoot(m: EntityId, P: Party, pos: TileIndex, ctx: TickContext): void {
  for (const lootId of P.loot.slice()) {
    if (ctx.world.entities.get(lootId, C.Item)?.carriedBy !== m) continue;
    ctx.world.services.items?.dropAt(lootId, pos);
    P.loot = P.loot.filter((id) => id !== lootId);
  }
}

/**
 * 18 § Party AI, Approach: the tile a raid or siege makes for, reachable or not: the hearth, else
 * the wagon, else the nearest built building, else the map's centre at the surface.
 */
export function hearthGoalTarget(leaderPos: TileIndex, buildingsReader: BuildingsReader | null, ctx: { readonly world: Pick<TickContext['world'], 'map' | 'entities'> }): TileIndex {
  const map = ctx.world.map;
  let targetTile = -1;

  if (buildingsReader) {
    const hearthId = buildingsReader.hearth();
    if (hearthId !== 0) {
      const hBuilding = buildingsReader.get(hearthId);
      const first = hBuilding?.footprint[0];
      if (first !== undefined) {
        targetTile = first;
      }
    }

    if (targetTile < 0) {
      const wagonId = buildingsReader.wagon();
      if (wagonId !== 0) {
        const wBuilding = buildingsReader.get(wagonId);
        const first = wBuilding?.footprint[0];
        if (first !== undefined) {
          targetTile = first;
        }
      }
    }

    if (targetTile < 0) {
      let bestDist = Infinity;
      for (const bId of ctx.world.entities.with(C.Building)) {
        const b = buildingsReader.get(bId);
        if (b && b.state === 'built') {
          const t = b.footprint[0];
          if (t !== undefined) {
            const d = chebyshevDist(leaderPos, t, map);
            if (d < bestDist) {
              bestDist = d;
              targetTile = t;
            }
          }
        }
      }
    }
  }

  if (targetTile < 0) {
    const cx = Math.floor(map.w / 2);
    const cy = Math.floor(map.h / 2);
    targetTile = map.index(cx, cy, map.columnSurfaceZ(cx, cy));
  }
  return targetTile;
}

/**
 * 18 § Party AI, Goal selection: where a walker has come to its goal: on it, or on a tile beside it on its
 * level (the hearth itself cannot be walked on), lowest index first. Not a tile above or below: a cellar
 * dug under the hearth is not the hall.
 */
export function goalStands(goal: TileIndex, map: Map3D): TileIndex[] {
  const out: TileIndex[] = [goal];
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const t = dx === 0 && dy === 0 ? -1 : map.offset(goal, dx, dy, 0);
      if (t >= 0) out.push(t);
    }
  }
  return out;
}

function setHearthOrWagonGoal(
  P: Party,
  leaderPos: TileIndex,
  buildingsReader: BuildingsReader | null,
  ctx: TickContext,
): void {
  const { pathing } = ctx.readers;
  const targetTile = hearthGoalTarget(leaderPos, buildingsReader, ctx);
  const stand = goalStands(targetTile, ctx.world.map).find((t) => pathing.reachable(leaderPos, t, 'walker'));
  P.goalEntity = 0;
  P.goalUnreachable = stand === undefined;
  if (stand !== undefined) {
    P.goalTile = stand;
    return;
  }
  const nearest = pathing.nearestReachable(leaderPos, targetTile, 'walker', 3000);
  P.goalTile = nearest >= 0 ? nearest : leaderPos;
}

export function chooseGoal(P: Party, ctx: TickContext): void {
  const entities = ctx.world.entities;
  const map = ctx.world.map;
  const leaderPos = positionOf(P.leaderId, ctx);
  if (leaderPos < 0) return;

  // § What an old hall is worth: the road, or the ground before the gate.
  const aimed = aimGoal(P, leaderPos, ctx.readers);
  if (aimed >= 0) {
    P.goalTile = aimed;
    P.goalEntity = 0;
    P.goalUnreachable = false;
    return;
  }

  const itemsReader = ctx.readers.has('13') ? ctx.readers.of<ItemsReader>('13') : null;
  const buildingsReader = ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null;

  if (P.purpose === 'thief') {
    interface Candidate {
      id: EntityId;
      tile: TileIndex;
      isOutdoors: boolean;
      value: number;
      dist: number;
    }
    let bestCandidate: Candidate | undefined;
    const compare = (a: Candidate, b: Candidate): number => {
      if (a.isOutdoors !== b.isOutdoors) return a.isOutdoors ? -1 : 1;
      if (b.value !== a.value) return b.value - a.value;
      return a.dist - b.dist;
    };

    if (itemsReader) {
      const ranked = itemsReader.bestUnattendedItems();
      // Outdoors precede indoors in the original comparison; lower value cannot improve
        // a reachable winner within either pass. Equal-value distances and slot ties stay live.
      for (const outdoors of [true, false]) {
        for (const itId of ranked) {
          if (!entities.alive(itId)) continue;
          const it = entities.get(itId, C.Item);
          if (!it || it.carriedBy !== 0 || it.containerId !== 0) continue;
          if ((it.flags & 1) !== 0) continue; // Forbidden

          const value = itemsReader.value(itId);
          if (bestCandidate !== undefined && value < bestCandidate.value) break;
          const itTile = itemsReader.tileOf(itId);
          if (itTile < 0) continue;
          const isOutdoors = map.hasFlag(itTile, TileFlag.Outdoor);
          if (isOutdoors !== outdoors) continue;
          const dist = chebyshevDist(leaderPos, itTile, map);
          const candidate = { id: itId, tile: itTile, isOutdoors, value, dist };
          if (bestCandidate !== undefined && compare(candidate, bestCandidate) >= 0) continue;
          if (!ctx.readers.pathing.reachable(leaderPos, itTile, 'walker')) continue;
          bestCandidate = candidate;
        }
        if (bestCandidate !== undefined) break;
      }
    }

    const spTable = ctx.registry.table<{ id: string; size: number }>('creatures');
    for (const aId of entities.with(C.Tame)) {
      // A summon cannot be carried off (25 § Summons).
      if (!entities.alive(aId) || entities.has(aId, C.Summoned)) continue;
      const c = entities.get(aId, C.Creature);
      if (!c || c.faction !== 'fortress' || c.bodiless === true) continue;
      const sp = spTable.byIndex(c.species);
      if (!sp || sp.size >= STEAL_MAX_SIZE) continue;

      const aTile = positionOf(aId, ctx);
      if (aTile < 0) continue;
      const isOutdoors = map.hasFlag(aTile, TileFlag.Outdoor);
      const value = 10;
      const dist = chebyshevDist(leaderPos, aTile, map);
      const candidate = { id: aId, tile: aTile, isOutdoors, value, dist };
      if (bestCandidate !== undefined && compare(candidate, bestCandidate) >= 0) continue;
      if (!ctx.readers.pathing.reachable(leaderPos, aTile, 'walker')) continue;
      bestCandidate = candidate;
    }

    if (bestCandidate !== undefined) {
      P.goalEntity = bestCandidate.id;
      P.goalTile = bestCandidate.tile;
      P.goalUnreachable = false;
    } else {
      P.goalEntity = 0;
      P.goalTile = leaderPos;
      P.goalUnreachable = false;
    }
  } else if (P.purpose === 'bandits') {
    let nearestStockpileTile = -1;
    let nearestReachableStockpileTile = -1;
    let nearestReachableDist = Infinity;
    let nearestAnyDist = Infinity;

    if (buildingsReader) {
      const stockpiles = buildingsReader.zonesOfType('stockpile');
      for (const spId of stockpiles) {
        const zone = buildingsReader.zone(spId);
        if (!zone) continue;
        for (const t of zone.tiles) {
          const d = chebyshevDist(leaderPos, t, map);
          if (d < nearestAnyDist) {
            nearestAnyDist = d;
            nearestStockpileTile = t;
          }
          if (ctx.readers.pathing.reachable(leaderPos, t, 'walker')) {
            if (d < nearestReachableDist) {
              nearestReachableDist = d;
              nearestReachableStockpileTile = t;
            }
          }
        }
      }
    }

    if (nearestReachableStockpileTile >= 0) {
      P.goalTile = nearestReachableStockpileTile;
      P.goalEntity = 0;
      P.goalUnreachable = false;
    } else if (nearestStockpileTile >= 0) {
      const nearest = ctx.readers.pathing.nearestReachable(leaderPos, nearestStockpileTile, 'walker', 3000);
      P.goalTile = nearest >= 0 ? nearest : leaderPos;
      P.goalEntity = 0;
      P.goalUnreachable = true;
    } else {
      setHearthOrWagonGoal(P, leaderPos, buildingsReader, ctx);
    }
  } else if (P.purpose === 'ambush') {
    let nearestDwarf: EntityId = 0;
    let nearestTile = -1;
    let nearestDist = Infinity;

    for (const cId of entities.with(C.Creature, C.Attributes)) {
      if (!entities.alive(cId)) continue;
      const c = entities.get(cId, C.Creature);
      if (!c || c.faction !== 'fortress' || c.bodiless === true) continue;

      const cTile = positionOf(cId, ctx);
      if (cTile < 0) continue;
      if (map.hasFlag(cTile, TileFlag.Outdoor)) {
        if (ctx.readers.pathing.reachable(leaderPos, cTile, 'walker')) {
          const d = chebyshevDist(leaderPos, cTile, map);
          if (d < nearestDist) {
            nearestDist = d;
            nearestDwarf = cId;
            nearestTile = cTile;
          }
        }
      }
    }

    if (nearestDwarf !== 0) {
      P.goalEntity = nearestDwarf;
      P.goalTile = nearestTile;
      P.goalUnreachable = false;
    } else if ((P as OffParty).t1879Off !== undefined) {
      P.goalEntity = 0;
      P.goalTile = (P as OffParty).t1879Off as TileIndex;
      P.goalUnreachable = true;
    } else {
      setHearthOrWagonGoal(P, leaderPos, buildingsReader, ctx);
    }
  } else if (mindlessParty(P, ctx)) {
    let nearestCreature: EntityId = 0;
    let nearestTile = -1;
    let nearestDist = Infinity;

    for (const cId of entities.with(C.Creature)) {
      if (!entities.alive(cId)) continue;
      const c = entities.get(cId, C.Creature);
      if (!c || c.faction !== 'fortress' || c.bodiless === true) continue;

      const cTile = positionOf(cId, ctx);
      if (cTile < 0) continue;
      const d = chebyshevDist(leaderPos, cTile, map);
      if (d < nearestDist) {
        nearestDist = d;
        nearestCreature = cId;
        nearestTile = cTile;
      }
    }

    if (nearestCreature !== 0) {
      P.goalEntity = nearestCreature;
      P.goalTile = nearestTile;
      P.goalUnreachable = false;
    } else {
      setHearthOrWagonGoal(P, leaderPos, buildingsReader, ctx);
    }
  } else {
    setHearthOrWagonGoal(P, leaderPos, buildingsReader, ctx);
  }
}

/**
 * 18 § Party AI, Retreat: the captain holds the party together. A party that arrived with captains
 * and has none still standing with it (dead, unconscious, caged or gone from the map) has lost them.
 */
function captainsLost(P: Party, standing: readonly EntityId[]): boolean {
  const captains = P.captainIds ?? [];
  return captains.length > 0 && !captains.some((id) => standing.includes(id));
}

/**
 * 18 § Party AI, Retreat; § Morale: half the party lost breaks it (the floor of the morale scale),
 * as does a morale fallen to its breaking point; the loss of its captains is a large drop in it,
 * taken once, and a leaderless party out of a fight breaks sooner.
 */
function broken(P: Party, standing: readonly EntityId[], ctx: TickContext): boolean {
  // A member caged or down that no event has counted yet (a save from before morale) counts now.
  const entities = ctx.world.entities;
  for (const m of P.members) {
    const H = entities.get(m, C.Hostile);
    if (H === undefined || standing.includes(m)) continue;
    if ((entities.get(m, C.Creature)?.cagedIn ?? 0) !== 0) countCasualty(P, H, 'caged', ctx.tick);
    else if (entities.get(m, C.Body)?.conscious === false) countCasualty(P, H, 'down', ctx.tick);
  }
  const leaderless = captainsLost(P, standing);
  countCaptainLoss(P, leaderless);
  return ((P.members.length - standing.length) * 100) / P.members.length >= RETREAT_LOSS_PERCENT ||
    moraleBroken(P, leaderless);
}

/**
 * 18 § Party AI: a caravan's party is 20's, not a threat party. Its state and its end are 20's, so
 * the party think, the casualty check and morale never touch it.
 */
function threatParty(P: Party): boolean {
  return P.purpose !== 'caravan';
}

/**
 * 18 § Party AI: a party whose every living member's species is `mindless` (`creatures.md` § Column key).
 * It has no morale, and never loots, loiters, stalls or retreats. Asked of the members as they stand, so
 * nothing is saved and a loaded party is what it was.
 */
export function mindlessParty(P: Party, ctx: Pick<TickContext, 'world' | 'registry'>): boolean {
  let any = false;
  for (const m of P.members) {
    const species = ctx.world.entities.get(m, C.Creature)?.species;
    if (species === undefined) continue;
    if (!speciesHas(ctx.registry, species, 'mindless')) return false;
    any = true;
  }
  return any;
}

/** 18 § Party AI, Loiter: the party asks for the way again, a failed walk forgotten: a line gave, or it comes back from a fight. */
export function askWayAgain(P: Party): void {
  if (P.walkUnreachable === true) P.walkUnreachable = false;
}

/** 18 § Party AI, Loiter: a waiting party has a way to its goal again and comes on; through a door that the hall opened, with the clock it had. */
export function wayFound(P: Party, ctx: Pick<TickContext, 'tick'>): void {
  if (P.lineOpened === true) P.loiterResume = { since: P.stateSince, hold: loiterHeld(P) };
  delete P.lineOpened;
  P.state = 'approach';
  P.stateSince = ctx.tick;
}

/** A leader with nothing to do at its goal: the party loiters; a mindless one looks for the nearest again. */
function waitAtGoal(P: Party, mindless: boolean, ctx: TickContext): void {
  if (!mindless) {
    P.state = 'loiter';
    P.stateSince = ctx.tick;
    return;
  }
  P.goalIdleSince ??= ctx.tick;
  if (ctx.tick - P.goalIdleSince < ENGAGE_IDLE_TICKS) return;
  delete P.goalIdleSince;
  delete P.walkUnreachable;
  P.goalUnreachable = false;
  chooseGoal(P, ctx);
}

/** Unconscious casualties are still living members; only actual deaths can wipe a party. */
function retreatSurvivors(P: Party, ctx: TickContext): boolean {
  if (!P.members.some((id) => inParty(ctx.world.entities, id))) return false;
  if (P.state !== 'retreat' && !mindlessParty(P, ctx)) {
    P.state = 'retreat';
    P.stateSince = ctx.tick;
    P.outcome = P.loot.length > 0 ? 'looted' : 'repelled';
  }
  return true;
}

/** The party's end once no member is left in it: gone, with its final outcome and RaidEnded (none for the dead who rise). */
function endParty(partyId: EntityId, P: Party, ctx: TickContext): void {
  P.state = 'gone';
  P.stateSince = ctx.tick;
  // 18 § Great beasts: a visit ends with its own event.
  if (P.purpose === 'beast') return beastGone(partyId, P, ctx);
  const outcome = finalPartyOutcome(P, ctx.world.entities);
  P.outcome = outcome;
  wordKept(partyId, P, ctx);
  // The dead who rise are no raid: they came with no `RaidArrived`, and their deaths or the sunrise tell their end.
  if (P.purpose !== 'restless') ctx.emit({ type: 'RaidEnded', partyId, outcome, ...(outcome === 'repelled' || outcome === 'wiped' ? droveOff(P, ctx.world.entities) : {}) });
}

export function checkPartyCasualties(partyId: EntityId, P: Party, ctx: TickContext): void {
  if (!threatParty(P) || P.state === 'gone') return;
  const entities = ctx.world.entities;
  // T-523: a party with no member left ends on that casualty, in every state, as its next think
  // would end it; a retreating or mindless party no longer lingers until then.
  if (!P.members.some((id) => inParty(entities, id))) {
    endParty(partyId, P, ctx);
    return;
  }
  // § What an old hall is worth: whatever becomes of its captain, a party that has called somebody out settles that first.
  if (holdsTruce(P)) return;
  if (P.state === 'retreat' || P.purpose === 'beast' || mindlessParty(P, ctx)) return;
  const alive = P.members.filter((m) => {
    if (!inParty(entities, m)) return false;
    const body = entities.get(m, C.Body);
    if (body !== undefined && !body.conscious) return false;
    return true;
  });

  if (alive.length === 0) {
    retreatSurvivors(P, ctx);
    return;
  }

  if (broken(P, alive, ctx)) {
    P.state = 'retreat';
    P.stateSince = ctx.tick;
    P.outcome = P.loot.length > 0 ? 'looted' : 'repelled';
  }
}

/**
 * 18 § Engage: an engaged party stalls when none of its members has struck a blow (16's last
 * engagement: a melee attack, a shot or a cast) or worked at a door for ENGAGE_STALL_TICKS. A
 * creature the labels call reachable may still be one no member can come to (its walk fails or
 * never settles), and 16 drops it only for the member to take it again at once.
 */
function stalledInEngage(P: Party, alive: readonly EntityId[], ctx: TickContext): boolean {
  const combat = ctx.readers.has('16') ? ctx.readers.of<CombatReader>('16') : undefined;
  let since = P.blowSince ?? ctx.tick;
  for (const m of alive) {
    const blow = combat?.lastEngagementTick(m);
    if (blow !== undefined && blow > since) since = blow;
    if ((ctx.world.entities.get(m, C.Hostile)?.breakingDoorId ?? 0) !== 0) since = ctx.tick;
  }
  P.blowSince = since;
  return ctx.tick - since >= ENGAGE_STALL_TICKS;
}

/** Whether members of the party may still step onto the map (18 § Arrival and warning). */
function stillArriving(P: Party, ctx: TickContext): boolean {
  return ctx.tick - P.arrivedTick <= ARRIVAL_TICKS;
}

/** § Party AI, Heard of the gateway: a trollkin that cannot take a stair leads nobody down one (T-1727: a siege was led from the edge of the map). */
function goesWhereItsPartyGoes(m: EntityId, ctx: TickContext): boolean {
  return ctx.world.entities.get(m, C.Hostile)?.role !== ENGINE_ROLE && (ctx.world.entities.get(m, C.Motion)?.movementClass ?? 'walker') === 'walker';
}

export function partyThink(partyId: EntityId, P: Party, ctx: TickContext, targets?: readonly FortressTarget[]): void {
  const entities = ctx.world.entities;
  if (P.state === 'gone' || !threatParty(P)) return;
  if (P.purpose === 'beast') return beastPartyThink(partyId, P, ctx, targets);
  if (P.state !== 'approach') delete P.goalIdleSince;
  if (P.state !== 'engage') delete P.blowSince;
  // § Shut in: whom the hall's own works keep from the way home has no such end.
  const kept = P.state === 'retreat' && shutInThink(partyId, P, ctx);
  if (entities.get(partyId, C.Party)?.state === 'gone') return;
  if (P.state === 'retreat' && ctx.tick - P.stateSince >= RETREAT_GIVE_UP_DAYS * TICKS_PER_DAY && !beset(P, ctx)) {
    const remaining = P.members.filter((m) => inParty(entities, m) && !(kept && isShutIn(P, m)));
    if (remaining.length > 0) {
      for (const m of remaining) {
        const H = entities.get(m, C.Hostile);
        if (H !== undefined && senseless(entities, m)) leaveBehind(m, H, P, ctx);
        else vanish(m, partyId, P, ctx);
      }
      return;
    }
  }

  const alive = P.members.filter((m) => {
    if (!inParty(entities, m)) return false;
    const body = entities.get(m, C.Body);
    if (body !== undefined && !body.conscious) return false;
    return true;
  });

  if (alive.length === 0) {
    if (!retreatSurvivors(P, ctx)) endParty(partyId, P, ctx);
    return;
  }

  // Who runs leads nobody while another stands (§ Approach): behind him the party never came to its goal, nor went home.
  const steady = alive.filter((m) => entities.get(m, C.Hostile)?.role !== ENGINE_ROLE && standing(entities, m));
  if (P.leaderId === 0 || !alive.includes(P.leaderId) || (steady.length > 0 && P.state !== 'retreat' && !standing(entities, P.leaderId))) {
    // The catapult leads no one (18 § Siege breakers, the catapult): it is taken once its crew is gone.
    const firstAlive = steady.find((m) => goesWhereItsPartyGoes(m, ctx)) ?? steady[0] ??
      alive.find((m) => goesWhereItsPartyGoes(m, ctx)) ?? alive.find((m) => entities.get(m, C.Hostile)?.role !== ENGINE_ROLE) ?? alive[0];
    if (firstAlive !== undefined) {
      P.leaderId = firstAlive;
    }
  }

  if (P.state !== 'retreat' && callPartyThink(partyId, P, ctx)) return;
  const leash = roadLeash(P, ROAD_REACH);
  if (leash !== undefined) targets = (targets ?? fortressTargets(ctx)).filter((t) => withinLeash(leash, t.tile, ctx));

  // § Heard of the gateway (T-1562): a warrior goes ahead of the captains, else whoever else there is.
  if (P.wary === true && P.captainIds?.includes(P.leaderId) === true) {
    const others = steady.filter((m) => P.captainIds?.includes(m) !== true);
    const ahead = others.find((m) => entities.get(m, C.Hostile)?.role === 'warriors' && goesWhereItsPartyGoes(m, ctx)) ??
      (stillArriving(P, ctx) ? undefined : others.find((m) => goesWhereItsPartyGoes(m, ctx)) ?? others[0]);
    if (ahead !== undefined) P.leaderId = ahead;
  }

  const mindless = mindlessParty(P, ctx);
  if (P.state !== 'retreat' && P.state !== 'gone' && !mindless && broken(P, alive, ctx)) {
    P.state = 'retreat';
    P.stateSince = ctx.tick;
    P.outcome = P.loot.length > 0 ? 'looted' : 'repelled';
  }

  countFrost(P, alive, ctx);

  switch (P.state) {
    case 'approach': {
      if (P.purpose === 'thief') {
        chooseGoal(P, ctx);
        const waited = ctx.tick - P.arrivedTick;
        // 18 § Party AI: no quarry after THIEF_WAIT_DAYS, or none reached after THIEF_APPROACH_DAYS.
        if ((P.goalEntity === 0 && waited >= THIEF_WAIT_DAYS * TICKS_PER_DAY) || waited >= THIEF_APPROACH_DAYS * TICKS_PER_DAY) {
          P.state = 'retreat';
          P.stateSince = ctx.tick;
          P.outcome = 'withdrew';
        }
        break;
      }
      if (P.goalTile === 0) {
        chooseGoal(P, ctx);
      }
      let seesFortress = false;
      // A stalled party (§ Engage) is not drawn back into the fight by sight.
      for (const m of P.stalled === true ? [] : alive) {
        if (P.purpose === 'ambush' && entities.get(m, C.Hostile)?.stealthed === true) continue;
        const mPos = positionOf(m, ctx);
        if (mPos >= 0 && findCombatTarget(m, mPos, 'warriors', ctx, targets, true) !== 0) {
          seesFortress = true;
          break;
        }
      }
      if (seesFortress) {
        delete P.goalIdleSince;
        P.state = 'engage';
        P.stateSince = ctx.tick;
      } else if (!mindless) {
        const leaderPos = positionOf(P.leaderId, ctx);
        const arrived = P.goalTile !== 0 && atArmsLength(ctx.world.map, ctx.readers.pathing, leaderPos, P.goalTile);
        if (arrived) {
          P.goalIdleSince ??= ctx.tick;
          if (ctx.tick - P.goalIdleSince >= ENGAGE_IDLE_TICKS) {
            delete P.goalIdleSince;
            P.state = 'loiter';
            P.stateSince = ctx.tick;
          }
        } else {
          delete P.goalIdleSince;
        }
      }
      break;
    }
    case 'engage': {
      // A stalemate: no one on either side has fallen since its first think in engage, through
      // every return to approach or loiter and back. It stalls as a party that strikes nothing does.
      P.foughtSince ??= ctx.tick;
      if (!mindless && ctx.tick - P.foughtSince >= ENGAGE_STALEMATE_TICKS) {
        P.state = 'loiter';
        P.stateSince = ctx.tick;
        P.stalled = true;
        delete P.blowSince;
        askWayAgain(P);
        break;
      }
      let hasTarget = false;
      for (const m of alive) {
        const mPos = positionOf(m, ctx);
        if (mPos >= 0 && findCombatTarget(m, mPos, 'warriors', ctx, targets, true) !== 0) {
          hasTarget = true;
          break;
        }
      }
      if (!hasTarget) {
        if (ctx.tick - P.stateSince >= ENGAGE_IDLE_TICKS) {
          P.state = 'approach';
          P.stateSince = ctx.tick;
          askWayAgain(P);
          chooseGoal(P, ctx);
        }
      } else if (!mindless && stalledInEngage(P, alive, ctx)) {
        // It sees what it cannot strike: it loiters, and only its loiter time ends it.
        P.state = 'loiter';
        P.stateSince = ctx.tick;
        P.stalled = true;
        delete P.blowSince;
        askWayAgain(P);
      } else {
        P.stateSince = ctx.tick;
      }
      break;
    }
    case 'loiter': {
      // 18 § Siege breakers: after a picked lock the loiter goes on with the clock it had.
      resumeLoiter(P);
      // If a broken door makes the goal reachable, the party returns to approach.
      if (P.goalUnreachable && !P.walkUnreachable) {
        chooseGoal(P, ctx);
        if (!P.goalUnreachable) {
          wayFound(P, ctx);
          break;
        }
      }
      let seesReachableFortress = false;
      for (const m of P.stalled === true ? [] : alive) {
        if (P.purpose === 'ambush' && entities.get(m, C.Hostile)?.stealthed === true) continue;
        const mPos = positionOf(m, ctx);
        if (mPos >= 0 && findCombatTarget(m, mPos, 'warriors', ctx, targets, true) !== 0) {
          seesReachableFortress = true;
          break;
        }
      }
      if (seesReachableFortress) {
        P.state = 'engage';
        P.stateSince = ctx.tick;
        break;
      }
      // 18 § Party AI, Loiter: a loiter at a goal it can reach goes on with its first loiter's clock (T-861).
      loiterAtGoal(P);
      // 18 § Siege breakers, Wrecking (T-1563): no way in: it wrecks what stands outside, and goes home when it has had its fill or finds nothing.
      const done = shutBetween(P, alive, ctx) || wreckParty(partyId, P, alive, ctx) || freezesForNothing(P, alive, ctx);
      tellFrost(partyId, P, ctx);
      // 18 § Siege breakers: breaker work that makes progress holds the clock, up to BREAKER_HOLD_DAYS.
      if (done || ctx.tick >= loiterEnds(P)) {
        P.state = 'retreat';
        P.stateSince = ctx.tick;
        P.outcome = P.loot.length > 0 ? 'looted' : 'withdrew';
      }
      break;
    }
    case 'retreat': {
      // Members despawn on arrival at edge.
      if (P.wreck?.last === true) reviewBands(P, P.wreck, ctx);
      break;
    }
  }
}

/** § Party AI, Freezing: an ambush or bandits break nothing but a door in their way; a raid and a siege have {@link wreckParty}'s word. */
function freezesForNothing(P: Party, alive: readonly EntityId[], ctx: TickContext): boolean {
  if ((P.purpose !== 'ambush' && P.purpose !== 'bandits') || !hadEnoughFrost(P)) return false;
  return !alive.some((m) => (ctx.world.entities.get(m, C.Hostile)?.breakingDoorId ?? 0) !== 0);
}

/**
 * The fortress dwarf nearest a tile, levels counted as tiles, within `reach` of it: of those in sight of it, else of those
 * on its level; 0 for none. One on another floor with rock between is not one something falls on.
 */
function dwarfNear(tile: TileIndex, reach: number, ctx: TickContext): EntityId {
  const { entities, map } = ctx.world;
  let best = 0;
  let least = Infinity;
  for (const id of entities.with(C.Brain, C.Position)) {
    if (entities.get(id, C.Creature)?.faction !== 'fortress') continue;
    const at = positionOf(id, ctx);
    if (at < 0) continue;
    const far = Math.max(Math.abs(map.xOf(at) - map.xOf(tile)), Math.abs(map.yOf(at) - map.yOf(tile)), Math.abs(map.zOf(at) - map.zOf(tile)));
    if (far > reach) continue;
    const seen = ctx.readers.pathing.lineOfSight(tile, at);
    if (!seen && map.zOf(at) !== map.zOf(tile)) continue;
    const rank = seen ? far : reach + 1 + far;
    if (rank < least) { least = rank; best = id; }
  }
  return best;
}

/** T-1879, arm `waits`: an ambush that has met a trap goes off some way from it, and waits there for whoever comes out. */
export function waitOff(P: Party, trap: TileIndex, ctx: TickContext): void {
  if (t1879().waits !== true || P.purpose !== 'ambush' || (P as OffParty).t1879Off !== undefined || P.state === 'retreat' || P.state === 'gone') return;
  const map = ctx.world.map;
  const from = positionOf(P.members.find((m) => positionOf(m, ctx) >= 0 && ctx.world.entities.alive(m)) ?? 0, ctx);
  if (from < 0) return;
  let best = -1; let least = Infinity;
  for (let r = WAITS_OFF; r <= WAITS_OFF + 6 && best < 0; r += 1) {
    for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      for (let dz = -3; dz <= 3; dz += 1) {
        const [x, y, z] = [map.xOf(trap) + dx, map.yOf(trap) + dy, map.zOf(trap) + dz];
        if (!map.inBounds(x, y, z)) continue;
        const t = map.index(x, y, z);
        if (!map.hasFlag(t, TileFlag.Outdoor) || !ctx.readers.pathing.reachable(from, t, 'walker')) continue;
        const far = chebyshevDist(from, t, map);
        if (far < least) { least = far; best = t; }
      }
    }
  }
  if (best < 0) return;
  (P as OffParty).t1879Off = best;
  P.state = 'approach';
  P.stateSince = ctx.tick;
  chooseGoal(P, ctx);
}

/** Creature and trap spotting share one saved party-wide reveal. `by`: the member that was seen or stepped on the trap; the event names the dwarf nearest it and the place. */
export function springAmbush(partyId: EntityId, P: Party, ctx: TickContext, by: EntityId): void {
  if (P.ambushSprung === true) return;
  P.ambushSprung = true;
  P.state = 'engage';
  P.stateSince = ctx.tick;
  delete P.goalIdleSince;
  for (const m of P.members) {
    const hostile = ctx.world.entities.get(m, C.Hostile);
    if (!ctx.world.entities.alive(m) || hostile === undefined) continue;
    hostile.stealthed = false;
    hostile.spotted = true;
  }
  const at = positionOf(by, ctx);
  const onId = at < 0 ? 0 : dwarfNear(at, AMBUSH_ON_TILES, ctx);
  const tile = onId === 0 ? at : positionOf(onId, ctx);
  ctx.emit({ type: 'AmbushSprung', partyId, ...(tile < 0 ? {} : { tile }), ...(onId === 0 ? {} : { onId }) });
}

/**
 * 18 § Caravans: a member of a party struck by one of a caravan, its guard, strikes back, and the band it wrecks
 * with beside it, while they have no quarrel with the fortress in hand. 16 ends it when either falls or is out of sight.
 */
export function strikeBackAtTrader(ctx: TickContext, struck: EntityId, by: EntityId): void {
  const { entities, services } = ctx.world;
  const partyId = entities.get(struck, C.Hostile)?.partyId ?? 0;
  const P = partyId === 0 ? undefined : entities.get(partyId, C.Party);
  if (P === undefined || P.state === 'retreat' || P.state === 'gone' || P.purpose === 'beast' || P.purpose === 'thief') return;
  if (entities.get(by, C.Creature)?.faction.startsWith('trader:') !== true) return;
  for (const m of P.wreck?.bands.find((band) => band.crew.includes(struck))?.crew ?? [struck]) {
    const H = entities.get(m, C.Hostile);
    if (H === undefined || !entities.alive(m) || H.role === ENGINE_ROLE || H.nerveLost === true || (services.combat?.targetOf(m) ?? 0) !== 0) continue;
    services.combat?.setTarget(m, by);
  }
}

/**
 * 18 § Engage: a member keeps the target it holds while that one is no farther than the nearest
 * (and, for an archer, while it is a soldier or the nearest is not). Retargeting on a tie, between
 * two creatures on two tiles, restarted the member's path every think and it never moved.
 */
function keepHeldTarget(m: EntityId, pos: TileIndex, found: EntityId, isArcher: boolean, requireReachable: boolean, ctx: TickContext): EntityId {
  const entities = ctx.world.entities;
  const held = ctx.world.services.combat?.targetOf(m) ?? 0;
  if (held === 0 || held === found || !entities.alive(held) || entities.get(held, C.Creature)?.faction !== 'fortress') return found;
  const map = ctx.world.map;
  const heldPos = positionOf(held, ctx);
  const foundPos = positionOf(found, ctx);
  if (heldPos < 0 || foundPos < 0) return found;
  const distance = (t: TileIndex): number => Math.max(Math.abs(map.xOf(t) - map.xOf(pos)), Math.abs(map.yOf(t) - map.yOf(pos)));
  if (Math.abs(map.zOf(heldPos) - map.zOf(pos)) > 2 || distance(heldPos) > PERCEPTION_RADIUS || distance(heldPos) > distance(foundPos)) return found;
  if (isArcher && entities.has(found, C.Soldier) && !entities.has(held, C.Soldier)) return found;
  if (!ctx.readers.pathing.lineOfSight(pos, heldPos)) return found;
  if (requireReachable && strikeTile(ctx.readers, entities, m, pos, heldPos) < 0) return found;
  return held;
}

/**
 * 18 § Morale, Nerve: the raider runs for its edge and leaves the map; it drops the loot it holds
 * on its tile, and its flight costs its party morale again (counted when the flight begins).
 */
export function loseNerve(m: EntityId, H: Hostile, P: Party, pos: TileIndex, ctx: TickContext): void {
  H.nerveLost = true;
  const entities = ctx.world.entities;
  dropLoot(m, P, pos, ctx);
  ctx.world.services.combat?.clearTarget(m);
  ctx.emit({ type: 'HostileFled', id: m, nerve: true, species: entities.get(m, C.Creature)?.species ?? 0 });
  H.behaviorState = 'flee';
  countCasualty(P, H, 'fled', ctx.tick);
  checkPartyCasualties(H.partyId, P, ctx);
}

/**
 * 25 § Summons, The risen: a raised body with nobody in sight walks for the fortress's nearest. Slower
 * than a dwarf, it keeps to the way it is on while anyone is still about its end; else, every
 * `RISEN_LOOK_TICKS`, it sets out for one of the `RISEN_WAYS` nearest it could walk to, another at each
 * look, so a shut door before the nearest does not hold it there for good.
 */
function risenWalk(m: EntityId, pos: TileIndex, ctx: TickContext, targets: readonly FortressTarget[] = fortressTargets(ctx)): void {
  const movement = ctx.world.services.movement;
  if (movement === null) return;
  const map = ctx.world.map;
  const cls = ctx.world.entities.get(m, C.Motion)?.movementClass ?? 'walker';
  const far = (t: FortressTarget, tile: TileIndex): number =>
    Math.max(Math.abs(t.x - map.xOf(tile)), Math.abs(t.y - map.yOf(tile))) + Math.abs(t.z - map.zOf(tile)) * 2;
  const going = movement.walkTarget(m);
  if (going >= 0 && targets.some((t) => far(t, going) <= RISEN_FOLLOW_TILES)) {
    movement.walkTo(m, going, 'combat', ctx);
    return;
  }
  if (ctx.tick % RISEN_LOOK_TICKS !== m % RISEN_LOOK_TICKS) return;
  const near = targets.filter((t) => ctx.readers.pathing.reachable(pos, t.tile, cls)).sort((a, b) => far(a, pos) - far(b, pos) || a.id - b.id).slice(0, RISEN_WAYS);
  const to = near[Math.floor(ctx.tick / RISEN_LOOK_TICKS) % Math.max(1, near.length)];
  if (to !== undefined) movement.walkTo(m, to.tile, 'combat', ctx);
}

interface Leash { readonly tile: TileIndex; readonly reach: number }

/** 18 § Party composition, The dead who rise: whether a tile is within a restless dead's reach of where it rose, or a garrison's of its post, levels counted as tiles. */
export function withinLeash(leash: Leash, tile: TileIndex, ctx: TickContext): boolean {
  const map = ctx.world.map;
  const at = leash.tile;
  return Math.max(Math.abs(map.xOf(tile) - map.xOf(at)), Math.abs(map.yOf(tile) - map.yOf(at)), Math.abs(map.zOf(tile) - map.zOf(at))) <= leash.reach;
}

/** The same: it lets go of a quarry out of its sight or its reach, and stands where it is. */
function letGo(m: EntityId, pos: TileIndex, leash: Leash, ctx: TickContext): void {
  const combat = ctx.world.services.combat;
  const quarry = combat?.targetOf(m) ?? 0;
  if (quarry === 0) return;
  const at = positionOf(quarry, ctx);
  if (at >= 0 && withinLeash(leash, at, ctx) && ctx.readers.pathing.lineOfSight(pos, at)) return;
  combat?.clearTarget(m);
  ctx.world.services.movement?.stopWalking(m);
}

/** § Stealth: a hidden member is seen: a thief runs, an ambush is sprung. `byId`: the dead who saw it, or 0. */
function spotted(m: EntityId, H: Hostile, P: Party | undefined, byId: EntityId, ctx: TickContext): void {
  H.stealthed = false;
  H.spotted = true;
  if (P?.purpose === 'thief') {
    ctx.emit({ type: 'ThiefSpotted', id: m, ...(byId === 0 ? {} : { byId }) });
    if (P.state !== 'retreat') P.stateSince = ctx.tick;
    P.state = 'retreat';
    P.outcome = P.loot.length > 0 || (P.escapedLootCount ?? 0) > 0 ? 'looted' : 'withdrew';
  } else if (P?.purpose === 'ambush') {
    springAmbush(H.partyId, P, ctx, m);
  }
}

/** § Stealth; 08 § Habits, `signal`: a sentry animal has called at the hidden `m`, as a guard animal's bark. */
export function spottedBySentry(m: EntityId, ctx: TickContext): void {
  const H = ctx.world.entities.get(m, C.Hostile);
  if (H?.stealthed !== true || H.spotted || !ctx.world.entities.alive(m)) return;
  spotted(m, H, H.partyId === 0 ? undefined : ctx.world.entities.get(H.partyId, C.Party), 0, ctx);
}


export function memberThink(m: EntityId, H: Hostile, P: Party | undefined, ctx: TickContext, targets?: readonly FortressTarget[]): void {
  const entities = ctx.world.entities;
  if (!entities.alive(m)) return;
  if (H.leftBehind !== undefined) return leftBehindThink(m, H, ctx);
  const body = entities.get(m, C.Body);
  const down = senseless(entities, m);
  // A great beast is its whole party: its time to go home begins when it can walk.
  if (down && P?.purpose === 'beast' && P.state === 'retreat') P.stateSince = ctx.tick;
  if (P?.state === 'retreat' && ctx.tick - P.stateSince >= RETREAT_GIVE_UP_DAYS * TICKS_PER_DAY && inParty(entities, m) && !isShutIn(P, m) && !beset(P, ctx)) {
    if (down) leaveBehind(m, H, P, ctx);
    else vanish(m, H.partyId, P, ctx);
    return;
  }
  if (down) return;
  // The keeper of a barrow minds only what 18 § Cavern monsters gives it.
  if (H.keeper !== undefined) return;
  // One of the far dead that nobody has struck minds only its own things (`grave-walk.ts`).
  if ((H.quiet === true || H.hadEnough !== undefined) && P === undefined) return;
  // A sleeper and a watch at a place of 27's hear and see by 27's rules alone, and one who binds a prisoner minds nothing else.
  if ((H.behaviorState === 'asleep' || H.behaviorState === 'watch' || H.behaviorState === 'bind') && H.wakesNear === false) return;

  const pos = positionOf(m, ctx);
  if (pos < 0) return;
  if (P?.purpose === 'beast') return beastThink(m, H, P, pos, ctx, targets);

  // 0. The rockgnaw (18 § Siege breakers, T-825): loose, it is nobody's; chained, it slips its chain
  // once its driver falls or runs.
  if (rockgnawChain(m, H, P, pos, ctx)) return;
  // 0b. The catapult (18 § Siege breakers, the catapult): a machine, it neither spots, fights, flees nor follows.
  if (engineThink(m, H, P, pos, ctx)) return;

  // 1. Stealth and spotting
  const seen = H.stealthed && checkSpotted(m, pos, ctx, targets);
  const byId = H.stealthed && !seen ? seenByTheDead(m, pos, ctx) : 0;
  if (seen || byId !== 0) spotted(m, H, P, byId, ctx);

  if (H.behaviorState === 'wreck' && P?.state !== 'loiter') H.behaviorState = P?.state ?? 'approach';

  // 2. Retreating
  const atBay = P !== undefined && P.state === 'retreat' && isShutIn(P, m);
  if (P && P.state === 'retreat' && !atBay) {
    // One over a wall by a ladder goes home the way it came (18 § Siege breakers, ladders).
    if (ladderClimb(m, H, P, pos, ctx)) return;
    // The last bands of a party that has turned home for the frost finish what they are at (§ Party AI, Freezing).
    if (P.wreck?.last === true && wreckStep(m, H, P, pos, ctx)) return;
    retreatMember(m, H, P, pos, ctx);
    return;
  }

  // 2b. § What an old hall is worth: a party that has called somebody out stands and waits.
  if (P !== undefined && callMemberThink(m, H, P, pos, ctx, () => loiterSpot(m, P, pos, ctx))) return;

  // 3. Losing its nerve (18 § Morale, Nerve): below its nerve the raider runs on its own, for good.
  const mindless = P !== undefined && mindlessParty(P, ctx);
  const stands = mindless || speciesHas(ctx.registry, entities.get(m, C.Creature)?.species, 'mindless');
  if (P !== undefined && !stands && H.nerveLost !== true && P.state !== 'retreat' && hasMorale(P) && moraleOf(P) < nerveOf(m, H, ctx)) {
    loseNerve(m, H, P, pos, ctx);
  }

  // 3b. Fleeing on low blood, or with its nerve lost: never a mindless creature (18 § Party AI).
  if (!stands && !atBay && body && body.maxBlood > 0) {
    const creature = entities.get(m, C.Creature);
    if (creature && creature.faction !== 'deep') {
      const spTable = ctx.registry.table<{ id: string; temper: string; fleeBloodPercent: number | null }>('creatures');
      const sp = spTable.byIndex(creature.species);
      const fleeThresh = sp?.fleeBloodPercent ?? (sp?.temper === 'aggressive' ? null : 50);
      if (H.nerveLost === true || (fleeThresh !== null && H.cornered !== true && ((body.blood / body.maxBlood) * 100) < fleeThresh)) {
        if (H.behaviorState !== 'flee') {
          H.behaviorState = 'flee';
          ctx.emit({ type: 'HostileFled', id: m });
          if (P !== undefined) {
            countCasualty(P, H, 'fled', ctx.tick);
            checkPartyCasualties(H.partyId, P, ctx);
            if (P.state === 'retreat') {
              retreatMember(m, H, P, pos, ctx);
              return;
            }
          }
        }
        // One over a wall by a ladder runs back over it.
        if (P !== undefined && ladderClimb(m, H, P, pos, ctx)) return;
        // It keeps the way it took (as in retreat): chosen again on every step, two ways of a length held it between them.
        if (!walkOff(m, H, H.retreat?.stateSince ?? ctx.tick, P?.edge ?? 'n', pos, ctx)) return;
        if (P) despawnMember(m, H.partyId, P, ctx);
        else offTheMap(m, true, ctx);
        return;
      }
    }
  }

  // 3c. A Gloam powder crew's fuse burns (18 § Siege breakers, T-826): its party steps back from the face.
  if (P !== undefined && P.state !== 'retreat' && powderStepBack(m, P, pos, ctx)) return;

  // 4. Combat targeting (except stealthed thieves)
  if (!H.stealthed && !(atBay && H.quiet === true)) {
    const isLoitering = P?.state === 'loiter';
    const isArcher = shootsFromRange(H.role);
    const allowUnreachable = isLoitering && isArcher;
    const leash = H.rose === undefined ? H.post ?? (atBay ? undefined : roadLeash(P, ROAD_REACH)) : { tile: H.rose, reach: RESTLESS_LEASH };
    if (leash !== undefined) letGo(m, pos, leash, ctx);
    const near = leash === undefined ? targets : (targets ?? fortressTargets(ctx)).filter((t) => withinLeash(leash, t.tile, ctx));
    const found = findCombatTarget(m, pos, H.role, ctx, near, !allowUnreachable);
    const target = found === 0 ? 0 : keepHeldTarget(m, pos, found, isArcher, !allowUnreachable, ctx);
    if (target !== 0) {
      // § Party composition, The dead who rise: one of them has a dwarf in reach.
      if (H.rose !== undefined && entities.has(target, C.Brain) && ctx.world.services.combat?.targetOf(m) !== target) {
        ctx.emit({ type: 'RestlessNear', id: m, targetId: target, tile: positionOf(target, ctx) });
      }
      ctx.world.services.combat?.setTarget(m, target);
      H.behaviorState = 'attack';
      if (P && P.stalled !== true && (P.state === 'approach' || (P.state === 'loiter' && !allowUnreachable))) {
        const targetPos = positionOf(target, ctx);
        if (targetPos >= 0 && strikeTile(ctx.readers, entities, m, pos, targetPos) >= 0) {
          P.state = 'engage';
          P.stateSince = ctx.tick;
        }
      }
      return;
    } else if ((ctx.world.services.combat?.targetOf(m) ?? 0) !== 0) {
      // Let 16 finish its TARGET_LOSE_TICKS check; an AI fallback walk must not
      // replace that combat path while the target is still held.
      H.behaviorState = 'attack';
      return;
    }
  }

  if (H.behaviorState === 'attack' && ctx.world.services.combat?.targetOf(m) === 0) {
    H.behaviorState = P?.state ?? 'approach';
  }

  // 4b. Shut in (§ Party AI, Shut in): it works at the way out, or stands at bay before it.
  if (atBay) return shutInStep(m, H, P as Party, pos, ctx);

  // 5. Break blocking doors; loot only in loiter. The ram crew works its face on purpose, the
  // picklock its lock, the sapper and the rockgnaw their tunnels, the driver goads its beast, and
  // the powder crew packs its charge (18 § Siege breakers).
  if (P !== undefined && (ramThink(m, H, P, pos, ctx) || picklockThink(m, H, P, pos, ctx, targets) || sapperThink(m, H, P, pos, ctx, targets) ||
    rockgnawThink(m, H, P, pos, ctx, targets) || driverThink(m, H, P, pos, ctx) || powderThink(m, H, P, pos, ctx) ||
    ladderThink(m, H, P, pos, ctx) || engineerThink(m, H, P, pos, ctx) || ladderClimb(m, H, P, pos, ctx))) return;
  const creature = entities.get(m, C.Creature);
  const spTable = ctx.registry.table<{ id: string; breaksDoors?: boolean; flags?: { breaksDoors?: boolean } }>('creatures');
  const spRow = creature ? spTable.byIndex(creature.species) : undefined;
  const breaksDoors = spRow?.flags?.breaksDoors === true || spRow?.breaksDoors === true;
  if (breaksDoors) {
    // A dropped ram's crew leave the face it was working (T-852): they do not strike it again.
    const lockedDoor = findAdjacentLockedDoor(pos, ctx, H.leftFaceId ?? 0);
    if (lockedDoor !== 0) {
      H.breakingDoorId = lockedDoor;
      ctx.emit({ type: 'DoorBreakAttempt', id: m, doorId: lockedDoor });
      return;
    } else {
      H.breakingDoorId = 0;
    }
  }

  // 18 § Siege breakers, Wrecking: a member of a band is out at what stands outside.
  if (P?.wreck !== undefined && wreckStep(m, H, P, pos, ctx)) return;

  if (P && P.state === 'loiter') {
    if (canLootItem(m, P, ctx)) {
      const lootItem = findUnattendedItemWithinRadius(pos, LOOT_RADIUS, ctx, P);
      if (lootItem !== 0) {
        let itemTile = -1;
        if (ctx.readers.has('13')) {
          itemTile = ctx.readers.of<ItemsReader>('13').tileOf(lootItem);
        }
        if (itemTile === pos) {
          pickUpLoot(m, lootItem, P, ctx);
          return;
        } else if (itemTile >= 0) {
          ctx.world.services.movement?.walkTo(m, itemTile, 'combat', ctx);
          return;
        }
      }
    }
  }

  // 6. Movement / following leader
  if (H.role === RISEN_ROLE) { risenWalk(m, pos, ctx, targets); return; }
  if (!P) {
    // § Party AI, Left behind: one let out of its cage after its party's end, with nobody here to fight, goes home.
    // Whom a cage took was counted to its party (§ Morale); the foes that came with none stay.
    if (H.moraleLoss !== undefined) H.leftBehind = ctx.tick;
    return;
  }

  if (P.state === 'approach' && P.goalTile === 0) {
    chooseGoal(P, ctx);
  }
  if (P.goalTile === 0) return;

  if (P.purpose === 'thief') {
    if (P.goalEntity === 0) return;
    let targetTile = P.goalTile;
    if (P.goalEntity !== 0) {
      if (entities.has(P.goalEntity, C.Item)) {
        if (ctx.readers.has('13')) {
          const curTile = ctx.readers.of<ItemsReader>('13').tileOf(P.goalEntity);
          if (curTile >= 0) targetTile = curTile;
        }
      } else if (entities.has(P.goalEntity, C.Creature)) {
        const curTile = positionOf(P.goalEntity, ctx);
        if (curTile >= 0) targetTile = curTile;
      }
    }
    if (atArmsLength(ctx.world.map, ctx.readers.pathing, pos, targetTile)) {
      if (P.goalEntity !== 0) {
        pickUpLoot(m, P.goalEntity, P, ctx);
      }
      P.state = 'retreat';
      P.stateSince = ctx.tick;
      P.outcome = 'looted';
      return;
    }
    ctx.world.services.movement?.walkTo(m, targetTile, 'combat', ctx);
    return;
  }

  if (m === P.leaderId) {
    // § Heard of the gateway: the captain waits at the edge for the one who goes ahead.
    if (P.wary === true && P.captainIds?.includes(m) === true && stillArriving(P, ctx)) return;
    const map = ctx.world.map;
    // At a corner that two walls close it has not arrived: it goes on round.
    const arrived = (at: TileIndex): boolean => atArmsLength(map, ctx.readers.pathing, at, P.goalTile);

    if (arrived(pos)) {
      // Whoever a mindless party came for may have walked on.
      if (P.goalUnreachable || mindless) {
        if (P.state === 'approach') waitAtGoal(P, mindless, ctx);
      } else if (P.purpose === 'bandits') {
        if (P.state === 'approach') {
          banditPartyLootStockpile(P, ctx);
        }
      }
      return;
    }

    const outcome = ctx.world.services.movement?.walkTo(m, P.goalTile, 'combat', ctx);
    if (outcome === 'unreachable') {
      if (P.state === 'approach') {
        P.walkUnreachable = true;
        if (!P.goalUnreachable) {
          P.goalUnreachable = true;
          let nearest = ctx.readers.pathing.nearestReachable(pos, P.goalTile, 'walker', 3000);
          // Its own goal back, though the walk failed: a door is shut to it and not locked.
          if (mindless && nearest === P.goalTile) nearest = beforeShutDoor(ctx, m, pos, P.goalTile);
          P.goalTile = nearest >= 0 ? nearest : pos;
          if (arrived(positionOf(m, ctx))) waitAtGoal(P, mindless, ctx);
        } else {
          waitAtGoal(P, mindless, ctx);
        }
      }
    } else {
      if (outcome === 'arrived' || arrived(positionOf(m, ctx))) {
        if (P.goalUnreachable) {
          if (P.state === 'approach') waitAtGoal(P, mindless, ctx);
        } else if (P.purpose === 'bandits') {
          if (P.state === 'approach') {
            banditPartyLootStockpile(P, ctx);
          }
        }
      }
    }
  } else {
    // 18 § Party AI, Loiter: a loitering member stands in its own place near the loiter tile, a
    // clump and not a stack; one that breaks doors keeps beside its leader.
    if (P.state === 'loiter' && !breaksDoors) {
      const spot = loiterSpot(m, P, pos, ctx);
      if (spot >= 0) {
        if (spot !== pos) ctx.world.services.movement?.walkTo(m, spot, 'combat', ctx);
        return;
      }
    }
    const leaderPos = positionOf(P.leaderId, ctx);
    if (leaderPos >= 0) {
      const canReachLeader = ctx.readers.pathing.reachable(pos, leaderPos, 'walker');
      if (!canReachLeader) {
        ctx.world.services.movement?.walkTo(m, P.goalTile, 'combat', ctx);
      } else {
        const distToLeader = chebyshevDist(pos, leaderPos, ctx.world.map);
        if (distToLeader > (breaksDoors ? 1 : FOLLOW_RADIUS)) {
          ctx.world.services.movement?.walkTo(m, leaderPos, 'combat', ctx);
        }
      }
    } else {
      ctx.world.services.movement?.walkTo(m, P.goalTile, 'combat', ctx);
    }
  }
}

interface LoiterSpots {
  tick: number;
  goal: TileIndex;
  revision: number;
  tiles: TileIndex[];
}

/** One party's loiter places, made once a tick; a pure function of the map, so the cache never changes a result. */
const loiterSpotCache = new WeakMap<Party, LoiterSpots>();

/**
 * 18 § Party AI, Loiter: the tiles a loitering party spreads over. A walk outward from the loiter
 * tile over the walker's steps on its level, every tile within `FOLLOW_RADIUS` of it, in the order
 * the walk reaches them (each tile's steps by tile index). A door's tile is no place and the walk
 * does not pass it: a raider waiting in a doorway would hold the door open against its lock.
 * Empty when the loiter tile cannot be stood on.
 */
export function loiterSpots(P: Party, ctx: TickContext): readonly TileIndex[] {
  const pathing = ctx.readers.pathing;
  const revision = pathing.connectivityRevision();
  const cached = loiterSpotCache.get(P);
  if (cached !== undefined && cached.tick === ctx.tick && cached.goal === P.goalTile && cached.revision === revision) return cached.tiles;
  const map = ctx.world.map;
  const goal = P.goalTile;
  const tiles: TileIndex[] = [];
  const buildings = ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null;
  const door = (t: TileIndex): boolean => buildings !== null && buildings.doorAt(t);
  if (map.validIndex(goal) && pathing.passable(goal, 'walker') && !door(goal)) {
    const z = map.zOf(goal);
    const seen = new Set<TileIndex>([goal]);
    let frontier: TileIndex[] = [goal];
    while (frontier.length > 0) {
      const next: TileIndex[] = [];
      for (const cur of frontier) {
        tiles.push(cur);
        const steps = pathing.edges(cur, 'walker').map(([t]) => t).sort((a, b) => a - b);
        for (const t of steps) {
          if (seen.has(t)) continue;
          seen.add(t);
          if (map.zOf(t) !== z || chebyshevDist(t, goal, map) > FOLLOW_RADIUS || door(t)) continue;
          next.push(t);
        }
      }
      frontier = next;
    }
  }
  loiterSpotCache.set(P, { tick: ctx.tick, goal, revision, tiles });
  return tiles;
}

/**
 * 18 § Party AI, Loiter: a member's place among {@link loiterSpots} other than the leader's tile, by
 * its position in the party's list without the leader: `CROWD_FREE` to a tile while there are tiles
 * enough, evenly over them when there are not. -1 when it has none it can reach (it follows its
 * leader as before).
 */
export function loiterSpot(m: EntityId, P: Party, pos: TileIndex, ctx: TickContext): TileIndex {
  const at = P.members.indexOf(m);
  if (at < 0) return -1;
  const lead = P.members.indexOf(P.leaderId);
  const k = lead >= 0 && lead < at ? at - 1 : at;
  const n = P.members.length - (lead >= 0 ? 1 : 0);
  const tiles = loiterSpots(P, ctx);
  const leaderTile = tiles.indexOf(positionOf(P.leaderId, ctx));
  const count = tiles.length - (leaderTile >= 0 ? 1 : 0);
  if (count <= 0) return -1;
  const perTile = Math.max(CROWD_FREE, Math.ceil(n / count));
  const j = Math.min(count - 1, Math.floor(k / perTile));
  const spot = tiles[leaderTile >= 0 && j >= leaderTile ? j + 1 : j] as TileIndex;
  const cls = ctx.world.entities.get(m, C.Motion)?.movementClass ?? 'walker';
  return ctx.readers.pathing.reachable(pos, spot, cls) ? spot : -1;
}

export function stepThreatMembers(ctx: TickContext): void {
  const entities = ctx.world.entities;
  const hostiles = entities.with(C.Hostile);
  if (hostiles.length === 0) return;
  const targets = fortressTargets(ctx);
  for (const m of hostiles) {
    if (!entities.alive(m)) continue;
    const H = entities.get(m, C.Hostile);
    if (!H) continue;
    const P = H.partyId !== 0 ? entities.get(H.partyId, C.Party) : undefined;
    memberThink(m, H, P, ctx, P !== undefined && sparesHerd(P) ? withoutHerd(targets) : targets);
  }
}

export function stepThreatParties(ctx: TickContext): void {
  const entities = ctx.world.entities;
  const parties = entities.with(C.Party);
  if (parties.length === 0) return;
  const targets = fortressTargets(ctx);
  for (const partyId of parties) {
    if (!entities.alive(partyId)) continue;
    const P = entities.get(partyId, C.Party);
    if (!P || P.state === 'gone') continue;
    partyThink(partyId, P, ctx, sparesHerd(P) ? withoutHerd(targets) : targets);
  }
}
