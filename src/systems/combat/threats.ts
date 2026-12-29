/**
 * Combat threat scanning: `02-systems/16-combat.md` § Threat detection.
 *
 * "Each tick, for each hostile-to-fortress creature that is not stealthed (18),
 * any fortress creature within THREAT_RADIUS that the hostile can come at is sent
 * ThreatNearby { id, hostileId } (throttled to one per creature per THREAT_THROTTLE_TICKS).
 * 10 reacts for civilians; war animals (08) react by attacking."
 */

import { isBodiless } from '@core/species-flags';
import { C } from '@core/components';
import { mayMind } from '@core/keeper';
import { groundUnder } from '@core/movement';
import type { EntityStore } from '@core/entities';
import { atArmsLength, type MoverOptions } from '@core/pathfinding';
import type { ReaderSetLike, TickContext } from '@core/system';
import type { Registry } from '@core/registry';
import type { EntityId, MovementClass, Tick, TileIndex } from '@core/types';
import { THREAT_RADIUS, THREAT_THROTTLE_TICKS } from './constants';
import { isSenseless } from './factions';
import { weaponOf } from './melee';

/** Whether a creature attacks from range: its species' natural ranged attack (the wyrm's breath), or a launcher or channel in hand. */
export function attacksFromRange(entities: Pick<EntityStore, 'get' | 'alive'>, registry: Registry, id: EntityId): boolean {
  const creature = entities.get(id, C.Creature);
  if (creature === undefined) return false;
  const row = registry.table<{ id: string; attacks?: { range?: number }[] }>('creatures').byIndex(creature.species);
  if (row?.attacks?.some((a) => typeof a.range === 'number' && a.range > 0) === true) return true;
  return weaponOf(entities, registry, id)?.weaponDef.launcher !== undefined;
}

/**
 * § Threat detection: whether a hostile standing on `from` can come at a creature on `to`. It can when
 * its walker label (22, in its own movement class) is the label of `to` or of a tile beside `to` from which a blow
 * reaches it, or, for one that attacks from range, when it has a clear line of fire to `to`. A hostile
 * on a tile its class has no label for (0) is taken to come. A monster sealed in rock, behind a wall
 * or across a cavern band it cannot climb does not.
 */
export function hostileReaches(
  readers: ReaderSetLike,
  entities: EntityStore,
  registry: Registry,
  hostileId: EntityId,
  from: TileIndex,
  to: TileIndex,
): boolean {
  if (!readers.has('pathing')) return true;
  if (walksTo(readers, entities, hostileId, from, to)) return true;
  return attacksFromRange(entities, registry, hostileId) && readers.pathing.lineOfFire(from, to);
}

/**
 * § Threat detection's walk: whether creature `id` on `from` can walk to `to` or to a tile beside it on
 * its level (its walker label, in its own movement class). On a tile its class has no label for, it can.
 */
export function walksTo(readers: ReaderSetLike, entities: EntityStore, id: EntityId, from: TileIndex, to: TileIndex): boolean {
  const pathing = readers.pathing;
  let cls = (entities.get(id, C.Motion)?.movementClass ?? 'walker') as MovementClass;
  // 22 § Flight: a flier, which has no labels, comes at what stands on the ground beneath it: the walker label of
  // the tile it would land on, so one over a walled yard open to the sky comes at the yard, and none comes under a roof.
  if (cls === 'flier') {
    from = groundUnder(readers.map, from);
    cls = 'walker';
  }
  return pathing.labelOf(from, cls) === 0 || classWalksTo(readers, cls, from, to);
}

/** Whether a creature of a class on `from` can walk to `to` or to a tile at arm's length of it, by 22's labels; not from a tile its class has no label for. */
export function classWalksTo(readers: ReaderSetLike, cls: MovementClass, from: TileIndex, to: TileIndex): boolean {
  const pathing = readers.pathing;
  const label = pathing.labelOf(from, cls);
  if (label === 0) return false;
  if (pathing.labelOf(to, cls) === label) return true;
  const map = readers.map;
  const at = map.unpack(to);
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if ((dx === 0 && dy === 0) || !map.inBounds(at.x + dx, at.y + dy, at.z)) continue;
      const beside = map.index(at.x + dx, at.y + dy, at.z);
      if (pathing.labelOf(beside, cls) === label && atArmsLength(map, pathing, beside, to)) return true;
    }
  }
  return false;
}

/**
 * § Targeting: the tile creature `id` on `from` goes to so as to strike a creature on `to`: `to` itself where it can walk there
 * and stand, else the nearest tile at arm's length of `to` that it can: before the doorway, for one that no door lets in. -1 for none.
 * 22's labels take an unlocked door for a way to every class but `large`; with its `mover` options a wolf or one of the
 * dead, whom no door lets in either, comes up beside it as well.
 */
export function strikeTile(readers: ReaderSetLike, entities: EntityStore, id: EntityId, from: TileIndex, to: TileIndex, mover?: MoverOptions): TileIndex {
  const { pathing, map } = readers;
  const cls = entities.get(id, C.Motion)?.movementClass ?? 'walker';
  const reaches = pathing.reachable(from, to, cls);
  if (reaches && (mover === undefined || pathing.passable(to, cls, mover))) return to;
  if (!reaches && cls !== 'large') return -1;
  const at = map.unpack(from);
  const near = map.unpack(to);
  let best = -1;
  let least = Infinity;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if ((dx === 0 && dy === 0) || !map.inBounds(near.x + dx, near.y + dy, near.z)) continue;
      const tile = map.index(near.x + dx, near.y + dy, near.z);
      // Straight before the doorway rather than at its corner, of two as near.
      const far = Math.max(Math.abs(near.x + dx - at.x), Math.abs(near.y + dy - at.y)) * 2 + (dx !== 0 && dy !== 0 ? 1 : 0);
      if (far >= least || !pathing.reachable(from, tile, cls) || (mover !== undefined && !pathing.passable(tile, cls, mover)) || !atArmsLength(map, pathing, tile, to)) continue;
      best = tile;
      least = far;
    }
  }
  return best;
}

/**
 * § Squads (T-NEW soldier takes unreachable target): whether soldier `id` on `from` can come at a
 * creature on `to`: walk to it as § Threat detection's test has it, or strike it from where it stands,
 * with a launcher or channel in hand (or a natural ranged attack) whose range takes in the distance
 * (§ Targeting's: the larger horizontal offset plus twice the levels) and a clear line of fire.
 */
export function soldierReaches(
  readers: ReaderSetLike,
  entities: EntityStore,
  registry: Registry,
  id: EntityId,
  from: TileIndex,
  to: TileIndex,
): boolean {
  if (!readers.has('pathing')) return true;
  if (walksTo(readers, entities, id, from, to)) return true;
  const range = rangeOf(entities, registry, id);
  if (range === undefined) return false;
  const map = readers.map;
  const a = map.unpack(from);
  const b = map.unpack(to);
  if (Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) + Math.abs(a.z - b.z) * 2 > range) return false;
  return readers.pathing.lineOfFire(from, to);
}

/** The range a creature attacks from, as § Targeting's attack step takes it: its launcher's (12 unset), else its natural ranged attack's. */
export function rangeOf(entities: EntityStore, registry: Registry, id: EntityId): number | undefined {
  const launcher = weaponOf(entities, registry, id)?.weaponDef.launcher;
  if (launcher !== undefined) return launcher.range ?? 12;
  const creature = entities.get(id, C.Creature);
  if (creature === undefined) return undefined;
  const row = registry.table<{ id: string; attacks?: { range?: number }[] }>('creatures').byIndex(creature.species);
  return row?.attacks?.find((x) => typeof x.range === 'number' && x.range > 0)?.range;
}

/**
 * 10 § Behavior selection step 5 (T-1224): whether creature `id` has a shot to hand: it holds no launcher
 * that shoots ammunition (a channel's bolt and a natural ranged attack need none), or it has ammunition
 * for its launcher in its quiver or carried. A marksdwarf out of bolts has none.
 */
export function hasShotToHand(readers: ReaderSetLike, entities: EntityStore, registry: Registry, id: EntityId): boolean {
  const ammo = weaponOf(entities, registry, id)?.weaponDef.launcher?.ammo;
  if (ammo === undefined) return true;
  const types = registry.table<{ id: string }>('items');
  const isAmmo = (item: EntityId): boolean => {
    const it = entities.get(item, C.Item);
    return it !== undefined && it.count > 0 && types.byIndex(it.type)?.id === ammo;
  };
  const quiver = entities.get(id, C.Equipment)?.quiver ?? 0;
  if (quiver !== 0 && entities.alive(quiver) && isAmmo(quiver)) return true;
  if (!readers.has('13')) return false;
  return readers.of<{ carriedItems(id: EntityId): EntityId[] }>('13').carriedItems(id).some(isAmmo);
}

export function threatScan(
  ctx: TickContext,
  throttles: Map<EntityId, Tick>,
  targetOfFn?: (id: EntityId) => EntityId,
): void {
  const entities = ctx.world.entities;
  const map = ctx.world.map;
  const spatial = ctx.readers.spatial;
  const tick = ctx.tick;
  // T-1436: the fortress creatures on a hostile's level within `THREAT_RADIUS` of its tile, by tile: hostiles
  // stand together (a band at a door), and nothing moves during the scan. Which of them a hostile reaches is
  // still its own question.
  const near = new Map<TileIndex, EntityId[]>();
  const fortressNear = (tile: TileIndex): EntityId[] => {
    let ids = near.get(tile);
    if (ids === undefined) {
      ids = spatial.onLevel(tile, THREAT_RADIUS, 'creature').filter((otherId) =>
        entities.alive(otherId) && entities.get(otherId, C.Creature)?.faction === 'fortress' && !isBodiless(entities, otherId) && entities.get(otherId, C.Position) !== undefined);
      near.set(tile, ids);
    }
    return ids;
  };

  for (const hostileId of entities.with(C.Creature)) {
    if (!entities.alive(hostileId)) continue;
    const creature = entities.get(hostileId, C.Creature);
    if (!creature || creature.bodiless === true) continue;

    // Check if stealthed (18)
    const hostileComp = entities.get(hostileId, C.Hostile);
    if (hostileComp?.stealthed) continue;

    // Check if hostile to fortress
    const fH = creature.faction;
    let hostileToFortress = false;
    if (fH.startsWith('hostile') || fH === 'deep') {
      hostileToFortress = true;
    } else if (fH === 'wild') {
      const wild = entities.get(hostileId, C.Wild);
      if (wild?.state === 'attack') {
        hostileToFortress = true;
      } else if (targetOfFn && targetOfFn(hostileId) !== 0) {
        const tgt = targetOfFn(hostileId);
        const tgtCreature = entities.get(tgt, C.Creature);
        if (tgtCreature?.faction === 'fortress') {
          hostileToFortress = true;
        }
      }
    }

    if (!hostileToFortress) continue;

    const posH = entities.get(hostileId, C.Position);
    if (!posH) continue;
    const tileH = map.index(posH.x, posH.y, posH.z);

    // One who lies senseless frightens nobody; a war animal goes for it all the same.
    const senseless = isSenseless(entities, hostileId);
    const nearby = fortressNear(tileH).filter((otherId: EntityId) => {
      if (otherId === hostileId || (senseless && entities.has(otherId, C.Brain))) return false;
      const p = entities.get(otherId, C.Position) as { x: number; y: number; z: number };
      if (!mayMind(map, hostileComp, otherId, map.index(p.x, p.y, p.z))) return false;
      // A threat must be able to come: a way for the hostile's class, or a line of fire for a shooter.
      return hostileReaches(ctx.readers, entities, ctx.registry, hostileId, tileH, map.index(p.x, p.y, p.z));
    });

    for (const fortressId of nearby) {
      const last = throttles.get(fortressId) ?? -THREAT_THROTTLE_TICKS;
      if (tick - last >= THREAT_THROTTLE_TICKS) {
        throttles.set(fortressId, tick);
        ctx.emit({
          type: 'ThreatNearby',
          id: fortressId,
          hostileId,
        });
      }
    }
  }
}
