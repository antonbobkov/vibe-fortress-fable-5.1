/**
 * The held shot: `02-systems/16-combat.md` § Ranged resolution.
 *
 * A shooter with a launcher, ammunition or a channel's bolt (25 § Casting), holds its shot while a
 * creature of its own faction stands on the projectile's ray before the target, or up to
 * `HELD_SHOT_TILES_PAST` tiles behind it, where a miss would fly on into it, and shoots the
 * nearest other hostile it can reach with a clear line, or waits, unless it is careless this time:
 * below `CARELESS_SAFE_SKILL` in its shooting skill, one draw decides whether it fires through. Past one
 * of its own who is in a melee a shooter of the hall is never careless ({@link meleeOnLine}, T-1626); a raid's still is.
 * A soldier on duty that waits steps aside to a tile with a clear line (`clearLineTile` in
 * `kiting.ts`). The line check itself draws nothing, so friendly fire after the shot stays real.
 */

import { isBodiless } from '@core/species-flags';
import { C } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { RngStream } from '@core/rng';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { CARELESS_SAFE_SKILL, CARELESS_SHOT_PERCENT } from './constants';
import { isGuest } from './factions';

/**
 * The percent chance that a shooter at `skill` fires through an ally on its line: `CARELESS_SHOT_PERCENT`
 * at skill 0, falling evenly to 0 at `CARELESS_SAFE_SKILL` (50, 45, … 5, 0 at the defaults).
 */
export function carelessPercent(skill: number): number {
  if (skill >= CARELESS_SAFE_SKILL) return 0;
  return Math.floor((CARELESS_SHOT_PERCENT * (CARELESS_SAFE_SKILL - Math.max(0, skill))) / CARELESS_SAFE_SKILL);
}

/**
 * The one draw of a shooter with an ally on its line, on the shooter's own system stream (16 for a
 * launcher with ammunition, 25 for a caster). Nothing is drawn when the chance is 0.
 */
export function carelessThisTime(rng: RngStream, skill: number): { drew: boolean; careless: boolean } {
  const percent = carelessPercent(skill);
  if (percent <= 0) return { drew: false, careless: false };
  return { drew: true, careless: rng.int(0, 99) < percent };
}

/** A candidate's tile and 16's projectile ray toward it and `HELD_SHOT_TILES_PAST` tiles on, or null when there is no line of sight. */
export type RayTo = (target: EntityId) => { tile: TileIndex; ray: readonly TileIndex[] } | null;

/**
 * § Held shot, guests (T-1607): a fortress shooter holds for a caravan's people and beasts as for its own, but not
 * while it is sent against them (its squad has a kill order on one) or the foe it holds is one of them.
 */
function sparesGuests(ctx: TickContext, shooterId: EntityId): boolean {
  const entities = ctx.world.entities;
  if (isGuest(entities, ctx.world.services.combat?.targetOf(shooterId) ?? 0)) return false;
  return !entities.with(C.Squad).some((squadId) => {
    const squad = entities.get(squadId, C.Squad);
    return squad?.members.includes(shooterId) === true && squad.orders.some((o) => o.kind === 'kill' && isGuest(entities, o.targetId));
  });
}

/** Whom {@link alliesOn} counts as the shooter's own; null for a shooter of no faction. */
function ownOf(ctx: TickContext, shooterId: EntityId, guests: boolean): ((id: EntityId) => boolean) | null {
  const entities = ctx.world.entities;
  const faction = entities.get(shooterId, C.Creature)?.faction;
  if (faction === undefined) return null;
  return (id) => id !== shooterId && !isBodiless(entities, id) && (entities.get(id, C.Creature)?.faction === faction ||
    (guests && faction === 'fortress' && isGuest(entities, id) && sparesGuests(ctx, shooterId)));
}

/**
 * The creatures of the shooter's own faction (for a fortress shooter, any fortress creature, and with
 * `guests` those of a caravan at its depot: {@link sparesGuests}) that
 * stand on a tile of `ray` other than `targetTile`, which a miss passes over, the nearest first.
 * `ray` is 16's projectile ray from the shooter toward the target and a little past it ({@link RayTo}).
 */
function* alliesOn(ctx: TickContext, shooterId: EntityId, targetTile: TileIndex, ray: readonly TileIndex[], guests = true): Generator<{ id: EntityId; tile: TileIndex }> {
  const own = ownOf(ctx, shooterId, guests);
  if (own === null) return;
  for (const tile of ray) {
    if (tile === targetTile) continue;
    for (const id of ctx.readers.spatial.at(tile)) if (own(id)) yield { id, tile };
  }
}

/** The first of {@link alliesOn}; 0 when there is none. */
export function allyOn(ctx: TickContext, shooterId: EntityId, targetTile: TileIndex, ray: readonly TileIndex[], guests = true): EntityId {
  for (const ally of alliesOn(ctx, shooterId, targetTile, ray, guests)) return ally.id;
  return 0;
}

/** § Held shot (T-1626): only the hall's shooters mind who is in a melee. A raid's archers shoot into their own front, and a caravan's guards past their own. */
export function mindsMelee(entities: Pick<EntityStore, 'get'>, shooterId: EntityId): boolean {
  return entities.get(shooterId, C.Creature)?.faction === 'fortress';
}

/**
 * § Held shot (T-1626): whether one of {@link alliesOn} is in a melee: the shooter's target, or a foe of its own on its
 * feet, stands at arm's length of it. Nobody of the hall shoots carelessly past such a one ({@link mindsMelee}).
 */
export function meleeOnLine(ctx: TickContext, shooterId: EntityId, target: EntityId, targetTile: TileIndex, ray: readonly TileIndex[],
  isHostile: (a: EntityId, b: EntityId) => boolean): boolean {
  const entities = ctx.world.entities;
  const map = ctx.world.map;
  const beside = (a: TileIndex, b: TileIndex): boolean =>
    map.zOf(a) === map.zOf(b) && Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b))) <= 1;
  for (const ally of alliesOn(ctx, shooterId, targetTile, ray)) {
    if (beside(ally.tile, targetTile)) return true;
    for (const id of ctx.readers.spatial.onLevel(ally.tile, 1, 'creature', 0)) {
      const p = entities.get(id, C.Position);
      if (id === target || p === undefined || !beside(ally.tile, map.index(p.x, p.y, p.z))) continue;
      if (entities.get(id, C.Body)?.conscious !== false && isHostile(ally.id, id)) return true;
    }
  }
  return false;
}

/** Whether {@link allyOn} finds one. */
export function allyOnLine(ctx: TickContext, shooterId: EntityId, targetTile: TileIndex, ray: readonly TileIndex[]): boolean {
  const own = ownOf(ctx, shooterId, true);
  return own !== null && ray.some((tile) => tile !== targetTile && ctx.readers.spatial.someAt(tile, own));
}

/**
 * The creatures within `reach` of a tile that a held shot of the shooter could go to instead: hostile to it, and not the
 * one it holds. For {@link nearestClearTarget}'s `among`: a soldier that weighs the steps around it asks this once, not at
 * each of them (T-1797). Good while nobody moves, dies or takes another target: within one call, never kept.
 */
export function otherFoes(ctx: TickContext, shooterId: EntityId, heldTarget: EntityId, at: TileIndex, reach: number,
  isHostile: (a: EntityId, b: EntityId) => boolean): readonly EntityId[] {
  return ctx.readers.spatial.inRadius(at, reach, 'creature')
    .filter((id) => id !== shooterId && id !== heldTarget && ctx.world.entities.alive(id) && isHostile(shooterId, id));
}

/**
 * The nearest other target of a held shot (distance, then id): a creature hostile to the shooter
 * other than `heldTarget`, within `range` (Chebyshev on the level, each level between counting
 * two), that `canTake` allows, in line of sight (`rayTo` not null), and, when `keepLineClear`, with
 * no ally on its line. 0 when there is none. Distances are from `from` when given (a tile the shooter
 * weighs stepping to, with `rayTo` from it), else from where the shooter stands. `among`, when given, are {@link otherFoes}
 * of a place whose reach holds all of this one's.
 */
export function nearestClearTarget(
  ctx: TickContext,
  shooterId: EntityId,
  heldTarget: EntityId,
  range: number,
  isHostile: (a: EntityId, b: EntityId) => boolean,
  canTake: (target: EntityId) => boolean,
  rayTo: RayTo,
  keepLineClear: boolean,
  from?: TileIndex,
  among?: readonly EntityId[],
): EntityId {
  const entities = ctx.world.entities;
  const map = ctx.world.map;
  const at = entities.get(shooterId, C.Position);
  const pos = from === undefined ? at : { x: map.xOf(from), y: map.yOf(from), z: map.zOf(from) };
  if (pos === undefined) return 0;
  const origin = from ?? map.index(pos.x, pos.y, pos.z);
  let best = 0;
  let bestDist = Infinity;
  for (const id of among ?? otherFoes(ctx, shooterId, heldTarget, origin, range, isHostile)) {
    const p = entities.get(id, C.Position);
    if (p === undefined) continue;
    const dist = Math.max(Math.abs(p.x - pos.x), Math.abs(p.y - pos.y)) + Math.abs(p.z - pos.z) * 2;
    if (dist > range || dist > bestDist || (dist === bestDist && id > best)) continue;
    if (!canTake(id)) continue;
    const line = rayTo(id);
    if (line === null || (keepLineClear && allyOnLine(ctx, shooterId, line.tile, line.ray))) continue;
    best = id;
    bestDist = dist;
  }
  return best;
}
