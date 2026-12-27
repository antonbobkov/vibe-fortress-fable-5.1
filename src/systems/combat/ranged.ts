/**
 * Combat system: ranged combat resolution and projectile simulation.
 * `02-systems/16-combat.md` § Ranged resolution.
 * `02-systems/22-pathfinding-and-spatial.md` § Line of sight.
 */

import { C, type Body, type Projectile } from '@core/components';
import { crowdTicks } from '@core/crowding';
import { hastedTicks, immuneToBurn } from '@core/effects';
import type { EntityStore } from '@core/entities';
import { TileFlag, TileKind, type Map3D } from '@core/map3d';
import { skyFoot } from '@core/pathfinding';
import { isQuiet } from '@core/keeper';
import type { Registry } from '@core/registry';
import { BEAST_HOLDS_BACK_PERCENT } from '@systems/threats/constants';
import type { RngStream } from '@core/rng';
import type { TickContext } from '@core/system';
import type { BodySlot, DamageType, EntityId, TileIndex } from '@core/types';
import { grantXp } from '@systems/dwarves';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import { artifactEffects, itemEffect, kindPercent } from '@systems/items/item-effects';
import { applyEnchantOnHit, applySpellOnHit, castAtTarget, castBolt, igniteWhereItLands } from '@systems/magic/cast';
import { effectSum, itemEnchantEffects } from '@systems/magic/enchant';
import {
  AMMO_BREAK_PERMILLE,
  BLUNT_THROUGH_PERCENT,
  FORTIFICATION_COVER_PERCENT,
  PROJECTILE_SPEED,
} from './constants';
import {
  afterToughness,
  armorReduction,
  attackCooldownTicks,
  shieldBlocks,
  getAttribute,
  getSkill,
  isConscious,
  isAsleep,
  isFleeing,
  shieldOf,
  throughEnchantedArmor,
  weaponOf,
  weightedPickPart,
  type WieldedWeapon,
} from './melee';

interface MaterialRow {
  readonly id: string;
  readonly class: string;
  readonly sharpness?: number;
}

interface MetalRow {
  readonly id: string;
  readonly weaponMult: number;
  readonly armorMult: number;
  readonly bluntBonus?: number;
}

interface BodyPlanRow {
  readonly id: string;
  readonly parts: Record<BodySlot, { hit: number; hpFactor: number }>;
}

interface LauncherDef {
  readonly range: number;
  readonly power: number;
  /** Absent: a channel (`25` § Channels). */
  readonly ammo?: string;
  readonly metalPower?: number;
  readonly yewPower?: number;
}

export interface AmmoRow {
  readonly id: string;
  readonly name: string;
  readonly damageType: DamageType;
  readonly damage: number;
}

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

/**
 * 2D Bresenham line algorithm between (x0, y0) and (x1, y1).
 */
export function bresenham2D(x0: number, y0: number, x1: number, y1: number): Point2D[] {
  const points: Point2D[] = [];
  let x = x0;
  let y = y0;
  const dx = Math.abs(x1 - x);
  const dy = -Math.abs(y1 - y);
  const sx = x < x1 ? 1 : -1;
  const sy = y < y1 ? 1 : -1;
  let err = dx + dy;

  for (;;) {
    points.push({ x, y });
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }

  return points;
}

/**
 * Chebyshev distance between two tiles on a map.
 */
export function chebyshevBetween(map: Map3D, a: TileIndex, b: TileIndex): number {
  return Math.max(
    Math.abs(map.xOf(a) - map.xOf(b)),
    Math.abs(map.yOf(a) - map.yOf(b)),
    Math.abs(map.zOf(a) - map.zOf(b)),
  );
}

/**
 * Returns true if a tile has an adjacent fortification on the same z-level.
 */
export function hasAdjacentFortification(map: Map3D, tile: TileIndex): boolean {
  for (const n of map.neighbors8(tile)) {
    if (map.kindAt(n) === TileKind.Fortification) return true;
  }
  return false;
}

/**
 * 16 § Ranged resolution, Cover (T-842): whether a shot from `from` to `to` on one level comes in
 * through a fortification that stands beside the target and not beside the shooter, so the target
 * stands behind it. Two creatures at the same slit, one either side, have no cover from each other.
 */
export function behindFortification(map: Map3D, from: TileIndex, to: TileIndex): boolean {
  if (map.zOf(from) !== map.zOf(to)) return false;
  const line = bresenham2D(map.xOf(from), map.yOf(from), map.xOf(to), map.yOf(to));
  const z = map.zOf(from);
  for (let i = 1; i < line.length - 1; i += 1) {
    const pt = line[i];
    if (pt === undefined) continue;
    const tile = map.index(pt.x, pt.y, z);
    if (map.kindAt(tile) !== TileKind.Fortification) continue;
    if (chebyshevBetween(map, tile, to) <= 1 && chebyshevBetween(map, tile, from) > 1) return true;
  }
  return false;
}

/**
 * Checks whether a tile blocks a projectile entering it.
 * Blocked by: Wall, Tree, Boulder, closed doors, raised bridges, closed floodgates,
 * and Fortifications unless the fortification is adjacent to `from` or `to`.
 */
export function blocksProjectile(
  map: Map3D,
  tile: TileIndex,
  from: TileIndex,
  to: TileIndex,
  buildings?: BuildingsReader,
  throughGlass = false,
): boolean {
  if (!map.validIndex(tile)) return true;
  const kind = map.kindAt(tile);
  // Sight passes a constructed glass wall (`22` § Line of sight); a projectile never does.
  if (kind === TileKind.Wall) return !(throughGlass && map.isGlassAt(tile));
  if (kind === TileKind.Tree || kind === TileKind.Boulder) return true;
  if (buildings && buildings.blocksSightAt(tile)) return true;
  if (kind === TileKind.Fortification) {
    const nearFrom = chebyshevBetween(map, tile, from) <= 1;
    const nearTo = chebyshevBetween(map, tile, to) <= 1;
    if (!nearFrom && !nearTo) return true;
  }
  return false;
}

/**
 * 22 § Line of sight, corners (T-1789): whether the step from (x0, y0) to (x1, y1) on level `z` is a diagonal one
 * between two tiles that both stop a missile. They touch there, and nothing passes, as no walker does. A slit cut in
 * a room's corner is made to be shot through: the steps onto it and off it are never shut.
 */
export function cornerShut(
  map: Map3D, x0: number, y0: number, x1: number, y1: number, z: number,
  from: TileIndex, to: TileIndex, buildings?: BuildingsReader, throughGlass = false,
): boolean {
  return x0 !== x1 && y0 !== y1
    && map.kindAt(map.index(x0, y0, z)) !== TileKind.Fortification && map.kindAt(map.index(x1, y1, z)) !== TileKind.Fortification
    && blocksProjectile(map, map.index(x1, y0, z), from, to, buildings, throughGlass)
    && blocksProjectile(map, map.index(x0, y1, z), from, to, buildings, throughGlass);
}

/** {@link cornerShut} for one step of a missile's flight. A step down past a slit goes out first and then drops, so the higher level's corner counts. */
export function stepShut(map: Map3D, prev: TileIndex, next: TileIndex, from: TileIndex, to: TileIndex, buildings?: BuildingsReader): boolean {
  return cornerShut(map, map.xOf(prev), map.yOf(prev), map.xOf(next), map.yOf(next), Math.max(map.zOf(prev), map.zOf(next)), from, to, buildings);
}

/** Whether nothing stands on `line` between its two ends, and no corner shuts a step of it, on one level. */
function clearLine(
  map: Map3D, line: readonly Point2D[], z: number, from: TileIndex, to: TileIndex, buildings: BuildingsReader | undefined, throughGlass: boolean,
): boolean {
  for (let i = 1; i < line.length; i += 1) {
    const was = line[i - 1] as Point2D;
    const pt = line[i] as Point2D;
    if (i < line.length - 1 && blocksProjectile(map, map.index(pt.x, pt.y, z), from, to, buildings, throughGlass)) return false;
    if (cornerShut(map, was.x, was.y, pt.x, pt.y, z, from, to, buildings, throughGlass)) return false;
  }
  return true;
}

/**
 * Line of sight for ranged combat (`16` § Ranged resolution, `22` § Line of sight).
 * Same z-level: Bresenham ray with no blocking tiles in between, and no step of it between two that touch at a corner.
 * Cross z-level: only allowed if shooter is at target.z + 1 and shooter has an overlook
 * fortification (adjacent to a fortification overlooking the target).
 */
export function lineOfSightRanged(
  map: Map3D,
  from: TileIndex,
  to: TileIndex,
  range: number,
  buildings?: BuildingsReader,
  throughGlass = false,
): boolean {
  if (!map.validIndex(from) || !map.validIndex(to)) return false;
  if (from === to) return true;

  const zFrom = map.zOf(from);
  const zTo = map.zOf(to);
  const xFrom = map.xOf(from);
  const yFrom = map.yOf(from);
  const xTo = map.xOf(to);
  const yTo = map.yOf(to);

  const dx = Math.abs(xTo - xFrom);
  const dy = Math.abs(yTo - yFrom);
  const dz = Math.abs(zTo - zFrom);
  const dist = Math.max(dx, dy) + dz * 2;
  if (dist > range) return false;

  if (zFrom === zTo) {
    return clearLine(map, bresenham2D(xFrom, yFrom, xTo, yTo), zFrom, from, to, buildings, throughGlass);
  }

  // 22 § Line of sight, the sky: up to a flier in the open air over a shooter with nothing roofing it, the line
  // runs on the flier's level from the tile above the shooter.
  const foot = skyFoot(map, from, to);
  if (foot >= 0) {
    const high = zTo > zFrom ? to : from;
    const line = bresenham2D(map.xOf(foot), map.yOf(foot), map.xOf(high), map.yOf(high));
    return clearLine(map, line, map.zOf(high), from, to, buildings, throughGlass);
  }

  // Cross-level overlook rule:
  // Shooter must be exactly 1 level above target
  if (zFrom !== zTo + 1) return false;

  const line = bresenham2D(xFrom, yFrom, xTo, yTo);
  if (line.length < 2) return false;

  // Shooter must overlook through/adjacent to a fortification on shooter's level
  const step1 = line[1];
  if (!step1) return false;
  const tile1AtZFrom = map.index(step1.x, step1.y, zFrom);
  const hasOverlookFort =
    map.kindAt(tile1AtZFrom) === TileKind.Fortification || hasAdjacentFortification(map, from);
  if (!hasOverlookFort) return false;

  // As the missile flies ({@link bresenhamRay}): out over the first tile on the shooter's level, whatever is under it (a slit
  // stands on the wall of the passage it looks into, T-1746), down through the next, which must be open, and on along the target's.
  if (line.length > 2 && blocksProjectile(map, tile1AtZFrom, from, to, buildings, throughGlass)) return false;
  const drop = line[2] ?? step1;
  if (map.kindAt(map.index(drop.x, drop.y, zFrom)) !== TileKind.Open) return false;
  // The steps out and down are on the shooter's level, corners and all; the rest on the target's.
  return clearLine(map, line.slice(0, 2), zFrom, from, to, buildings, throughGlass)
    && (line.length < 3 || !cornerShut(map, step1.x, step1.y, drop.x, drop.y, zFrom, from, to, buildings, throughGlass))
    && (line.length < 4 || !blocksProjectile(map, map.index(drop.x, drop.y, zTo), from, to, buildings, throughGlass))
    && clearLine(map, line.slice(2), zTo, from, to, buildings, throughGlass);
}

const [UNREAD, CLEAR, SHUT, SLIT] = [0, 1, 2, 3];
let sightRead = new Uint8Array(0);

/**
 * {@link lineOfSightRanged} from one tile to many on one level, all at one moment (the line of fire, 19): each tile
 * on the way is read once however many lines cross it, and no line is written out. `z`: the shooter's own level, or
 * the one below it past a fortification that it stands beside; the answer is for a walker's tile within `range` of the shooter.
 */
export function linesOfSightFrom(map: Map3D, from: TileIndex, z: number, range: number, buildings?: BuildingsReader): (x: number, y: number) => boolean {
  const [xFrom, yFrom, below] = [map.xOf(from), map.yOf(from), map.zOf(from) - z];
  // A shooter up in the air sees down by the sky's rule.
  if (below !== 0 && map.kindAt(from) === TileKind.Open) return (x, y) => lineOfSightRanged(map, from, map.index(x, y, z), range, buildings);
  const across = 2 * range + 1;
  if (sightRead.length < across * across) sightRead = new Uint8Array(across * across);
  else sightRead.fill(0, 0, across * across);
  const read = sightRead;
  const readAt = (x: number, y: number): number => {
    const at = (y - yFrom + range) * across + x - xFrom + range;
    const known = read[at] as number;
    if (known !== UNREAD) return known;
    const tile = map.index(x, y, z);
    const kind = map.kindAt(tile);
    const shut = kind === TileKind.Wall || kind === TileKind.Tree || kind === TileKind.Boulder || buildings?.blocksSightAt(tile) === true;
    return (read[at] = shut ? SHUT : kind === TileKind.Fortification ? SLIT : CLEAR);
  };
  // A slit lets the shots of whoever stands beside it through, and those at him.
  const stops = (x: number, y: number, xTo: number, yTo: number): boolean => {
    const is = readAt(x, y);
    return is === SHUT || (is === SLIT && Math.max(Math.abs(x - xFrom), Math.abs(y - yFrom)) > 1 && Math.max(Math.abs(x - xTo), Math.abs(y - yTo)) > 1);
  };
  return (xTo, yTo) => {
    const dx = Math.abs(xTo - xFrom);
    const dy = Math.abs(yTo - yFrom);
    const far = Math.max(dx, dy);
    if (far + 2 * below > range) return false;
    if (far === 0) return below === 0;
    // From above the way is the missile's own, which goes out on the shooter's level and comes down past the slit.
    if (below !== 0) return lineOfSightRanged(map, from, map.index(xTo, yTo, z), range, buildings);
    // `bresenham2D`, without its two ends, and the corners of its diagonal steps, theirs too.
    const sx = xFrom < xTo ? 1 : -1;
    const sy = yFrom < yTo ? 1 : -1;
    let [x, y, err] = [xFrom, yFrom, dx - dy];
    for (let step = 1; step <= far; step += 1) {
      const x0 = x;
      const y0 = y;
      const e2 = 2 * err;
      if (e2 >= -dy) { err -= dy; x += sx; }
      if (e2 <= dx) { err += dx; y += sy; }
      if (step < far && stops(x, y, xTo, yTo)) return false;
      if (x !== x0 && y !== y0 && stops(x, y0, xTo, yTo) && stops(x0, y, xTo, yTo) && readAt(x0, y0) !== SLIT && readAt(x, y) !== SLIT) return false;
    }
    return true;
  };
}

/**
 * Builds the sequence of tiles a projectile travels along from `from` towards `to`
 * up to Chebyshev distance `maxRange`. Does not include `from`. What stops it on the way, a tile or a shut corner
 * ({@link stepShut}), is read as it flies.
 */
export function bresenhamRay(
  map: Map3D,
  from: TileIndex,
  to: TileIndex,
  maxRange: number,
): TileIndex[] {
  const zFrom = map.zOf(from);
  const zTo = map.zOf(to);
  const xFrom = map.xOf(from);
  const yFrom = map.yOf(from);
  const xTo = map.xOf(to);
  const yTo = map.yOf(to);

  const tiles: TileIndex[] = [];
  let x = xFrom;
  let y = yFrom;
  const dx = Math.abs(xTo - xFrom);
  const dy = -Math.abs(yTo - yFrom);
  const sx = xTo >= xFrom ? 1 : -1;
  const sy = yTo >= yFrom ? 1 : -1;
  let err = dx + dy;

  let currentDist = 0;
  while (currentDist < maxRange) {
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
    currentDist += 1;

    // Determine z for this tile (step down to zTo if cross-level overlook)
    // (a shot up into the sky flies on the target's level from the first tile: 22 § Line of sight, the sky)
    const z = zFrom === zTo || zTo > zFrom ? zTo : currentDist === 1 ? zFrom : zTo;
    if (!map.inBounds(x, y, z)) break;
    const tile = map.index(x, y, z);
    tiles.push(tile);
  }

  return tiles;
}

/**
 * Returns creature size from content, default 60 (dwarf size).
 */
export function getCreatureSize(entities: EntityStore, registry: Registry, id: EntityId): number {
  const creature = entities.get(id, C.Creature);
  if (!creature) return 60;
  const spTable = registry.table<{ id: string; size: number }>('creatures');
  const sp = spTable.byIndex(creature.species);
  return sp?.size ?? 60;
}

/** 16 § Ranged resolution (T-1420): a creature other than the target on the path is hit at half the chance, rounded down. */
export function bystanderChance(hit: number): number {
  return Math.floor(hit / 2);
}

/**
 * Multiplier for ammunition material (16 § Ranged resolution): a metal's `weaponMult`; any wood 0.4
 * and any bone 0.5, whatever its sharpness (ironwood arrows too); another material its sharpness.
 */
export function getAmmoMaterialMult(registry: Registry, materialIndex: number): number {
  const matRow = registry.table<MaterialRow>('materials').byIndex(materialIndex);
  if (matRow === undefined) return 1.0;
  if (matRow.class === 'metal') {
    const metalRow = registry.table<MetalRow>('metals').byId(matRow.id);
    if (metalRow !== undefined) return metalRow.weaponMult / 1000;
  } else if (matRow.class === 'wood') {
    return 0.4;
  } else if (matRow.class === 'bone') {
    return 0.5;
  } else if (matRow.sharpness !== undefined) {
    return matRow.sharpness / 1000;
  }
  return 1.0;
}

/**
 * Returns the launcher power multiplier from content.
 */
export function getLauncherPower(registry: Registry, weapon: WieldedWeapon): number {
  const launcher = weapon.weaponDef.launcher as LauncherDef | undefined;
  if (!launcher) return 1.0;
  const matRow = registry.table<MaterialRow>('materials').byIndex(weapon.material);
  if (matRow?.class === 'metal' && launcher.metalPower !== undefined) {
    return launcher.metalPower / 1000;
  }
  if (matRow?.id === 'yew' && launcher.yewPower !== undefined) {
    return launcher.yewPower / 1000;
  }
  return launcher.power / 1000;
}

/**
 * Calculates ranged hit chance (percentage 3..95) according to `16` § Ranged resolution.
 * hit = 40 + skill(shooter, launcherSkill) * 3 - distance * 2 + (size(target) - 60) / 4 - skill(target, 'dodge') * 2 + (target unconscious ? 40 : 0)
 */
export function calculateRangedHit(
  entities: EntityStore,
  registry: Registry,
  shooterId: EntityId,
  targetId: EntityId,
  weaponSkill: string,
  distance: number,
  /** Added before the clamp: enchanted ammunition's `to_hit` (25 § Enchantments in combat). */
  bonus = 0,
): number {
  const launcherSkill = getSkill(entities, registry, shooterId, weaponSkill);
  const dodgeSkill = getSkill(entities, registry, targetId, 'dodge');
  const targetSize = getCreatureSize(entities, registry, targetId);
  const targetUnconscious = !isConscious(entities, targetId);

  return shotHitChance(launcherSkill, distance, targetSize, dodgeSkill, targetUnconscious, bonus);
}

/** The formula of {@link calculateRangedHit} from its terms. */
export function shotHitChance(skill: number, distance: number, targetSize: number, dodge: number, helpless: boolean, bonus: number): number {
  const hit =
    40 +
    skill * 3 -
    distance * 2 +
    Math.floor((targetSize - 60) / 4) -
    dodge * 2 +
    (helpless ? 40 : 0) +
    bonus;

  return Math.max(3, Math.min(95, hit));
}

/** A shot's damage before the armor: the missile's own × the launcher's power × the missile's material, rounded. */
export function rawShot(ammoDamage: number, power: number, ammoMult: number): number {
  return Math.round(ammoDamage * power * ammoMult);
}

/**
 * Finds matching ammo item on shooter (in quiver or carried).
 */
export function findAmmoForShooter(
  entities: EntityStore,
  registry: Registry,
  shooterId: EntityId,
  wantedAmmoId: string,
  carriedItems?: readonly EntityId[],
): EntityId {
  const equip = entities.get(shooterId, C.Equipment);
  const itemsTable = registry.table<{ id: string }>('items');

  if (equip && equip.quiver !== 0 && entities.alive(equip.quiver)) {
    const qItem = entities.get(equip.quiver, C.Item);
    if (qItem) {
      const qRow = itemsTable.byIndex(qItem.type);
      if (qRow?.id === wantedAmmoId && qItem.count > 0) {
        return equip.quiver;
      }
    }
  }

  // Check carried items
  for (const id of carriedItems ?? entities.with(C.Item)) {
    const item = entities.get(id, C.Item);
    if (item && item.carriedBy === shooterId && item.count > 0) {
      const row = itemsTable.byIndex(item.type);
      if (row?.id === wantedAmmoId) {
        return id;
      }
    }
  }

  return 0;
}

/**
 * Drop or destroy an ammunition item after a projectile finishes or hits an obstacle.
 */
export function dropOrBreakAmmo(
  ctx: TickContext,
  rng: RngStream,
  itemId: EntityId,
  tile: TileIndex,
): void {
  const breaks = rng.chance(AMMO_BREAK_PERMILLE);
  const items = ctx.world.services.items;
  if (items === null) return;
  if (breaks) items.destroy(itemId, 'projectile_break');
  else {
    items.setOwner(itemId, 0);
    items.dropAt(itemId, fetchable(ctx, tile));
  }
}

/** Under a chest or a statue it flew over nobody could take it up: it lies on the first tile beside that can be walked. */
function fetchable(ctx: TickContext, tile: TileIndex): TileIndex {
  const { pathing } = ctx.readers;
  if (ctx.world.map.buildingAtTile(tile) === 0 || pathing.passable(tile, 'walker')) return tile;
  return ctx.world.map.neighbors8(tile).filter((t) => t >= 0 && pathing.passable(t, 'walker')).sort((x, y) => x - y)[0] ?? tile;
}

/**
 * Resolves a projectile hit against a defender (target or bystander). Returns the damage dealt: 0
 * when a shield blocked it or the armour took it all.
 */
export function resolveProjectileHit(
  ctx: TickContext,
  entities: EntityStore,
  registry: Registry,
  rng: RngStream,
  shooterId: EntityId,
  defenderId: EntityId,
  rawDamage: number,
  damageType: DamageType,
  weaponDef: WieldedWeapon['weaponDef'],
  options?: {
    skipXp?: boolean | undefined;
    out?: { part: BodySlot | null } | undefined;
    /** A missile, which a shield may turn better than a blow (`block_missile`); absent: a bolt, breath or bloom. */
    missile?: boolean | undefined;
    /** The launcher it left, when that has a killer's trait. */
    launcherId?: EntityId | undefined;
    /** Whom it was meant for, when that is not the defender: the event says so (`aimedAt`, 0 for nobody). */
    aimedAt?: EntityId | undefined;
  },
): number {
  if (options?.out !== undefined) options.out.part = null;
  const astray = options?.aimedAt === undefined ? {} : { aimedAt: options.aimedAt };
  // Shield block check
  const shieldId = shieldOf(entities, registry, defenderId);
  const defConscious = isConscious(entities, defenderId);
  const defFleeing = isFleeing(entities, defenderId, ctx.tick);

  // 16 § Ranged resolution (T-1407): a sleeper, like the unconscious and the fleeing, does not block.
  if (shieldId !== 0 && defConscious && !defFleeing && !isAsleep(entities, ctx.world.map, defenderId)) {
    const block = shieldBlocks(entities, registry, defenderId, shieldId, options?.missile === true);
    if (rng.int(0, 99) < block) {
      ctx.emit({
        type: 'AttackResolved',
        attackerId: shooterId,
        defenderId,
        targetId: defenderId,
        part: null,
        damageType,
        amount: 0,
        outcome: 'blocked',
        ...astray,
      });
      if (!options?.skipXp) {
        grantXp(entities, registry, defenderId, 'shield', 2, (e) => ctx.emit(e));
      }
      return 0;
    }
  }

  // Pick body part
  const plansTable = registry.table<BodyPlanRow>('bodyPlans');
  const creatureD = entities.get(defenderId, C.Creature);
  const speciesTable = registry.table<{ id: string; plan: string; naturalArmor?: number }>('creatures');
  const spD = creatureD ? speciesTable.byIndex(creatureD.species) : undefined;
  const plan = spD ? plansTable.byId(spD.plan) : undefined;
  const bodyD = entities.get(defenderId, C.Body) as Body | undefined;
  let part: BodySlot = 'torso';
  if (plan !== undefined) {
    part = weightedPickPart(rng, plan, bodyD, !defConscious);
  }

  // 25 § Enchantments in combat: a killer launcher's percent against the kind it struck.
  const kind = kindPercent(entities, registry, options?.launcherId ?? 0, defenderId);
  if (kind !== 0) rawDamage = (rawDamage * (100 + kind)) / 100;

  // Armor reduction
  const red = armorReduction(entities, registry, defenderId, part, damageType, ctx.tick);

  let damage = Math.max(0, rawDamage - red);
  if (damageType === 'blunt' && red > 0) {
    damage = Math.max(damage, (rawDamage * BLUNT_THROUGH_PERCENT) / 100);
  }
  // 25 § Enchantments in combat: a fire or frost hit through an enchanted piece's share.
  damage = throughEnchantedArmor(entities, registry, defenderId, part, damageType, damage);

  // Toughness reduction
  damage = afterToughness(damage, getAttribute(entities, defenderId, 'tou'));
  // 25 § Effects: under `fire_immune` a burn does nothing.
  if (immuneToBurn(entities, defenderId, damageType, ctx.tick)) damage = 0;
  if (options?.out !== undefined) options.out.part = part;

  ctx.emit({
    type: 'DamageDealt',
    defenderId,
    part,
    damageType,
    amount: damage,
    attackerId: shooterId,
    weaponId: 0,
  });

  ctx.emit({
    type: 'AttackResolved',
    attackerId: shooterId,
    defenderId,
    targetId: defenderId,
    part,
    damageType,
    amount: damage,
    outcome: 'hit',
    ...astray,
  });

  if (!options?.skipXp) {
    grantXp(entities, registry, shooterId, weaponDef.skill, 3, (e) => ctx.emit(e));
    if (red > 0) {
      grantXp(entities, registry, defenderId, 'armor_use', 1, (e) => ctx.emit(e));
    }
  }
  return damage;
}

/**
 * The attack cooldown of a shot (§ Attack cooldown): `size × 3 + 10 − Agility / 10`, at least
 * `MIN_ATTACK_COOLDOWN`, slowed by a crowd on the shooter's tile (22) and shortened by `haste` (25).
 */
export function shotCooldownTicks(ctx: TickContext, shooterId: EntityId, weaponSize: number): number {
  const entities = ctx.world.entities;
  const agiS = getAttribute(entities, shooterId, 'agi');
  const movement = ctx.world.services.movement;
  const crowd = movement === null ? 100 : movement.crowdPercentAt(movement.tileOf(shooterId));
  return hastedTicks(entities, shooterId, crowdTicks(attackCooldownTicks(weaponSize, agiS), crowd), ctx.tick);
}

/**
 * Fires a ranged weapon at a target (`16` § Ranged resolution).
 */
export function fireRanged(
  ctx: TickContext,
  shooterId: EntityId,
  targetId: EntityId,
  cooldownUntilMap: Map<EntityId, number>,
  options?: { skipXp?: boolean | undefined; instantAdvance?: boolean | undefined },
): boolean {
  const entities = ctx.world.entities;
  const map = ctx.world.map;
  const registry = ctx.registry;
  const rng = ctx.rng;

  const w = weaponOf(entities, registry, shooterId);
  const creatureS = entities.get(shooterId, C.Creature);
  const spTable = registry.table<{ id: string; attacks?: { name: string; type: string; damage: number; size: number; range?: number; ignites?: boolean }[] }>('creatures');
  const spRow = creatureS ? spTable.byIndex(creatureS.species) : undefined;
  const naturalRanged = spRow?.attacks?.find((a) => typeof a.range === 'number' && a.range > 0);

  if (!naturalRanged && (w === null || w.weaponDef.launcher === undefined)) return false;

  const launcher = w?.weaponDef.launcher;
  const range = launcher?.range ?? naturalRanged?.range ?? 0;

  const posS = entities.get(shooterId, C.Position);
  const posT = entities.get(targetId, C.Position);
  if (posS === undefined || posT === undefined) return false;

  const fromTile = map.index(posS.x, posS.y, posS.z);
  const toTile = map.index(posT.x, posT.y, posT.z);

  const dx = Math.abs(posT.x - posS.x);
  const dy = Math.abs(posT.y - posS.y);
  const dz = Math.abs(posT.z - posS.z);
  const distance = Math.max(dx, dy) + dz * 2;

  if (distance > range) return false;

  const buildingsReader = ctx.readers.has('14')
    ? ctx.readers.of<BuildingsReader>('14')
    : undefined;

  if (!lineOfSightRanged(map, fromTile, toTile, range, buildingsReader)) {
    return false;
  }

  let projectileItemId = 0;
  let rawDamage = 0;
  let ammoDamageType: DamageType = 'pierce';
  let weaponSkill = 'unarmed';
  let weaponSize = 6;
  let spell: number | undefined;
  let spellPower: number | undefined;

  if (naturalRanged) {
    projectileItemId = 0;
    rawDamage = naturalRanged.damage;
    ammoDamageType = (naturalRanged.type as DamageType) ?? 'burn';
    weaponSkill = 'unarmed';
    weaponSize = naturalRanged.size;
  } else if (launcher && w && launcher.ammo === undefined) {
    // A channel (`25` § Casting): a burst or a single is cast by 25 before anything is spawned;
    // a bolt of the stone's spell is paid for in rune at the cast and flies as a missile.
    if (castAtTarget(ctx, shooterId, w, targetId, cooldownUntilMap)) return true;
    const bolt = castBolt(ctx, shooterId, w, targetId);
    if (bolt === null) return false;
    projectileItemId = 0;
    rawDamage = bolt.rawDamage;
    ammoDamageType = bolt.damageType;
    weaponSkill = w.weaponDef.skill;
    weaponSize = w.weaponDef.size;
    spell = bolt.spell;
    spellPower = bolt.powerMilli;
  } else if (launcher && w && launcher.ammo !== undefined) {
    // Find ammo
    const carriedItems = ctx.readers.has('13') ? ctx.readers.of<ItemsReader>('13').carriedItems(shooterId) : undefined;
    const ammoId = findAmmoForShooter(entities, registry, shooterId, launcher.ammo, carriedItems);
    if (ammoId === 0) return false;

    // Split or take 1 ammo unit
    projectileItemId = ammoId;
    const ammoItem = entities.get(ammoId, C.Item);
    const items = ctx.world.services.items;
    if (items === null || ammoItem === undefined) return false;
    if (ammoItem.count > 1) projectileItemId = items.split(ammoId, 1);
    else {
      const equip = entities.get(shooterId, C.Equipment);
      if (equip?.quiver === ammoId) equip.quiver = 0;
    }
    const ammoTable = registry.table<AmmoRow>('ammo');
    const ammoRow = ammoTable.byId(launcher.ammo);
    const ammoBaseDamage = ammoRow?.damage ?? 16;
    ammoDamageType = ammoRow?.damageType ?? 'pierce';
    const launcherPower = getLauncherPower(registry, w);
    const ammoMatMult = ammoItem ? getAmmoMaterialMult(registry, ammoItem.material) : 1.0;
    rawDamage = rawShot(ammoBaseDamage, launcherPower, ammoMatMult);
    weaponSkill = w.weaponDef.skill;
    weaponSize = w.weaponDef.size;
  }

  // 18 § Great beasts, The ground a beast keeps: one let be drives off, and holds back.
  if (isQuiet(entities.get(shooterId, C.Hostile))) rawDamage *= BEAST_HOLDS_BACK_PERCENT / 100;

  // Compute hit chance and roll; enchanted ammunition adds its `to_hit` (25 § Enchantments in combat).
  const toHit = effectSum(itemEnchantEffects(entities, registry, projectileItemId), 'to_hit');
  const open = calculateRangedHit(entities, registry, shooterId, targetId, weaponSkill, distance, toHit);
  // 16 § Ranged resolution, Cover: a target behind a fortification is hard to hit through it.
  const hit = behindFortification(map, fromTile, toTile) ? Math.floor((open * FORTIFICATION_COVER_PERCENT) / 100) : open;
  const roll = rng.int(0, 99);
  const hitSucceeded = roll < hit;

  // Trajectory ray
  const line = bresenhamRay(map, fromTile, toTile, range);

  // Set cooldown
  cooldownUntilMap.set(shooterId, ctx.tick + shotCooldownTicks(ctx, shooterId, weaponSize));

  // Spawn projectile entity
  const projId = entities.create('projectile');
  entities.add(projId, C.Projectile, {
    itemId: projectileItemId,
    from: fromTile,
    to: toTile,
    progress: 0,
    shooterId,
    targetId,
    hitRoll: hitSucceeded ? 1 : 0,
    damage: rawDamage,
    damageType: ammoDamageType,
    line,
    skipXp: options?.skipXp,
    ...(spell === undefined ? {} : { spell, spellPower: spellPower ?? 1000 }),
    ...(naturalRanged?.ignites === true ? { ignites: true as const } : {}),
    ...(!naturalRanged && w !== null && artifactEffects(entities, registry, w.item).some((e) => e.kind === 'vs_kind_percent') ? { launcherId: w.item } : {}),
    ...(projectileItemId !== 0 && w !== null && itemEffect(entities, registry, w.item, 'pierce_through') > 0
      ? { pierce: itemEffect(entities, registry, w.item, 'pierce_through') } : {}),
  });
  if (projectileItemId !== 0) ctx.world.services.items?.attachToCarrier(projectileItemId, projId);
  entities.add(projId, C.Position, {
    x: posS.x,
    y: posS.y,
    z: posS.z,
  });

  ctx.emit({
    type: 'ProjectileFired',
    shooterId,
    targetId,
    itemId: projectileItemId,
  });

  if (options?.instantAdvance) {
    while (entities.has(projId, C.Projectile)) {
      advanceSingleProjectile(ctx, projId, rng, options);
    }
  }

  return true;
}

/**
 * Advances all active projectiles for one tick by up to PROJECTILE_SPEED (3) tiles.
 */
export function advanceProjectiles(
  ctx: TickContext,
  rng: RngStream,
  options?: { skipXp?: boolean | undefined },
): void {
  const entities = ctx.world.entities;
  const active = entities.with(C.Projectile);
  for (const projId of active) {
    advanceSingleProjectile(ctx, projId, rng, options);
  }
}

/**
 * 25 § Enchantments in combat: a missile that did damage carries its ammunition's enchantment,
 * read from the unit in flight before it drops or breaks. Plain ammunition does nothing here.
 */
function ammoOnHit(ctx: TickContext, itemId: EntityId, shooterId: EntityId, defenderId: EntityId, part: BodySlot | null, dealt: number): void {
  if (dealt <= 0 || part === null || itemId === 0) return;
  const effects = itemEnchantEffects(ctx.world.entities, ctx.registry, itemId);
  if (effects.length > 0) applyEnchantOnHit(ctx, effects, shooterId, defenderId, part, itemId);
}

/** 25 § Enchantments in combat, `pierce_through`: a missile that hit flies on, and hits this creature no more. False: it stops here. */
function fliesOn(proj: Projectile, hit: EntityId): boolean {
  if ((proj.pierce ?? 0) <= 0) return false;
  proj.pierce = (proj.pierce as number) - 1;
  proj.struck = [...(proj.struck ?? []), hit];
  return true;
}

/** § Ranged resolution, a breath that ignites: the ground under whom it was meant for, hit or missed, else where it ends, burns once as a set fire, under the open sky alone (05 § Fire). */
function breathLights(ctx: TickContext, proj: Projectile, tile: TileIndex): void {
  if (proj.ignites !== true || !ctx.world.map.hasFlag(tile, TileFlag.Outdoor)) return;
  delete proj.ignites;
  ctx.emit({ type: 'TileIgnited', tile, dwarfId: 0, set: true });
}

/**
 * Advances a single projectile by up to PROJECTILE_SPEED tiles.
 */
function advanceSingleProjectile(
  ctx: TickContext,
  projId: EntityId,
  rng: RngStream,
  options?: { skipXp?: boolean | undefined },
): void {
  const entities = ctx.world.entities;
  const map = ctx.world.map;
  const registry = ctx.registry;
  const proj = entities.get(projId, C.Projectile);
  if (proj === undefined) return;

  const buildingsReader = ctx.readers.has('14')
    ? ctx.readers.of<BuildingsReader>('14')
    : undefined;

  let progress = Math.floor(proj.progress);
  let prevTile = progress === 0 ? proj.from : (proj.line[progress - 1] ?? proj.from);

  for (let s = 0; s < PROJECTILE_SPEED; s += 1) {
    if (progress >= proj.line.length) {
      // Reached max range: drop or break; a fire arrow lights the ground it lands on.
      igniteWhereItLands(ctx, proj.itemId, proj.shooterId, prevTile);
      breathLights(ctx, proj, prevTile);
      if (proj.itemId !== 0) dropOrBreakAmmo(ctx, rng, proj.itemId, prevTile);
      entities.destroy(projId);
      return;
    }

    const nextTile = proj.line[progress];
    if (nextTile === undefined) break;
    progress += 1;
    proj.progress = progress;

    // Update projectile position
    entities.add(projId, C.Position, map.unpack(nextTile));

    // Check if nextTile blocks projectile
    if (blocksProjectile(map, nextTile, proj.from, proj.to, buildingsReader) || stepShut(map, prevTile, nextTile, proj.from, proj.to, buildingsReader)) {
      igniteWhereItLands(ctx, proj.itemId, proj.shooterId, prevTile);
      breathLights(ctx, proj, prevTile);
      if (proj.itemId !== 0) dropOrBreakAmmo(ctx, rng, proj.itemId, prevTile);
      entities.destroy(projId);
      return;
    }

    // Check creatures on nextTile
    const creaturesOnTile: EntityId[] = [];
    for (const c of entities.with(C.Position, C.Creature)) {
      if (entities.alive(c)) {
        const p = entities.get(c, C.Position);
        if (p && map.index(p.x, p.y, p.z) === nextTile) {
          creaturesOnTile.push(c);
        }
      }
    }

    // Is target on this tile?
    if (proj.struck?.includes(proj.targetId) !== true && (creaturesOnTile.includes(proj.targetId) || nextTile === proj.to)) {
      if (proj.hitRoll === 1) {
        // Hit target!
        const w = weaponOf(entities, registry, proj.shooterId);
        const wDef = w?.weaponDef ?? ({ skill: 'unarmed', size: 6 } as unknown as WieldedWeapon['weaponDef']);
        const out: { part: BodySlot | null } = { part: null };
        const dealt = resolveProjectileHit(
          ctx,
          entities,
          registry,
          rng,
          proj.shooterId,
          proj.targetId,
          proj.damage,
          proj.damageType,
          wDef,
          { out, skipXp: proj.skipXp, missile: proj.itemId !== 0, launcherId: proj.launcherId },
        );
        if (proj.spell !== undefined && dealt > 0) applySpellOnHit(ctx, proj.spell, proj.spellPower ?? 1000, proj.shooterId, proj.targetId, dealt);
        ammoOnHit(ctx, proj.itemId, proj.shooterId, proj.targetId, out.part, dealt);
        if (fliesOn(proj, proj.targetId)) {
          prevTile = nextTile;
          continue;
        }
        breathLights(ctx, proj, nextTile);
        if (proj.itemId !== 0) dropOrBreakAmmo(ctx, rng, proj.itemId, nextTile);
        entities.destroy(projId);
        return;
      } else {
        // Missed target: emit miss, grant dodge/weapon XP, continue to max range!
        const w = weaponOf(entities, registry, proj.shooterId);
        const wSkill = w?.weaponDef.skill ?? 'crossbow';
        ctx.emit({
          type: 'AttackResolved',
          attackerId: proj.shooterId,
          defenderId: proj.targetId,
          targetId: proj.targetId,
          part: null,
          damageType: proj.damageType,
          amount: 0,
          outcome: 'miss',
        });
        if (!options?.skipXp) {
          grantXp(entities, registry, proj.targetId, 'dodge', 2, (e) => ctx.emit(e));
          grantXp(entities, registry, proj.shooterId, wSkill, 1, (e) => ctx.emit(e));
        }
        // Who dodges a breath still stood where it came down.
        breathLights(ctx, proj, nextTile);
        // Projectile continues along ray!
        prevTile = nextTile;
        continue;
      }
    }

    // Check bystanders (creature other than target and shooter)
    const bystander = creaturesOnTile.find(
      (c) => c !== proj.targetId && c !== proj.shooterId && proj.struck?.includes(c) !== true,
    );
    if (bystander !== undefined) {
      // Half hit chance against bystander
      const w = weaponOf(entities, registry, proj.shooterId);
      const wDef = w?.weaponDef ?? ({ skill: 'unarmed', size: 6 } as unknown as WieldedWeapon['weaponDef']);
      const hit = calculateRangedHit(
        entities,
        registry,
        proj.shooterId,
        bystander,
        wDef.skill,
        chebyshevBetween(map, proj.from, nextTile),
      );
      const bystanderHitChance = bystanderChance(hit);
      if (rng.int(0, 99) < bystanderHitChance) {
        // Hit bystander! A bolt hits an ally in the way as surely as a bolt from a crossbow.
        const out: { part: BodySlot | null } = { part: null };
        const dealt = resolveProjectileHit(
          ctx,
          entities,
          registry,
          rng,
          proj.shooterId,
          bystander,
          proj.damage,
          proj.damageType,
          wDef,
          { out, skipXp: proj.skipXp, missile: proj.itemId !== 0, launcherId: proj.launcherId, aimedAt: proj.targetId },
        );
        if (proj.spell !== undefined && dealt > 0) applySpellOnHit(ctx, proj.spell, proj.spellPower ?? 1000, proj.shooterId, bystander, dealt);
        ammoOnHit(ctx, proj.itemId, proj.shooterId, bystander, out.part, dealt);
        if (fliesOn(proj, bystander)) {
          prevTile = nextTile;
          continue;
        }
        breathLights(ctx, proj, nextTile);
        if (proj.itemId !== 0) dropOrBreakAmmo(ctx, rng, proj.itemId, nextTile);
        entities.destroy(projId);
        return;
      }
      // Missed bystander: continue
    }

    prevTile = nextTile;
  }

  // If steps loop finished and reached end of line
  if (progress >= proj.line.length) {
    igniteWhereItLands(ctx, proj.itemId, proj.shooterId, prevTile);
    breathLights(ctx, proj, prevTile);
    if (proj.itemId !== 0) dropOrBreakAmmo(ctx, rng, proj.itemId, prevTile);
    entities.destroy(projId);
  }
}
