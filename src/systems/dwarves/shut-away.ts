/**
 * 10 § Behavior selection, step 1, *Shut away from the foe*: whether every hostile near a dwarf is kept
 * from it by a shut door it cannot open, and the tiles that are kept from them with it.
 */
import { C } from '@core/components';
import { mayMind } from '@core/keeper';
import type { MoverOptions } from '@core/pathfinding';
import type { TickContext } from '@core/system';
import type { EntityId, MovementClass, TileIndex } from '@core/types';
import type { CombatReader } from '@systems/combat/reader';
import { attacksFromRange, walksTo } from '@systems/combat/threats';
import { CIVILIAN_FLEE_NODE_LIMIT, THREAT_RADIUS } from './constants';

/** The words of a `creatures` row about doors. */
interface DoorRow {
  readonly id: string;
  readonly breaksDoors?: boolean;
  readonly flags?: { readonly opensDoors?: boolean; readonly breaksDoors?: boolean };
}

function doorRow(ctx: TickContext, id: EntityId): DoorRow | undefined {
  return ctx.registry.table<DoorRow>('creatures').byIndex(ctx.world.entities.get(id, C.Creature)?.species ?? -1);
}

/** The movement class and mover options a creature paths with (22 § Passability). */
export function moverOf(ctx: TickContext, id: EntityId): { cls: MovementClass; mover: MoverOptions } {
  const creature = ctx.world.entities.get(id, C.Creature);
  return {
    cls: ctx.world.entities.get(id, C.Motion)?.movementClass ?? 'walker',
    mover: { faction: creature?.faction, size: creature?.sizeClass,
      opensDoors: doorRow(ctx, id)?.flags?.opensDoors === true,
      tame: ctx.world.entities.has(id, C.Tame) },
  };
}

type Tiles = (tile: TileIndex) => boolean;

/** The tiles around `from` that a creature could walk to from there, or null when they hold `foe` or are more than the search visits. */
function closedOff(ctx: TickContext, from: TileIndex, foe: TileIndex, cls: MovementClass, mover: MoverOptions): Tiles | null {
  const steps = ctx.readers.pathing.searchEdges(cls, mover);
  const area = new Set<TileIndex>([from]);
  const queue = [from];
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    if (cursor >= CIVILIAN_FLEE_NODE_LIMIT) return null;
    steps(queue[cursor] as TileIndex, (to) => {
      if (area.has(to)) return;
      area.add(to);
      queue.push(to);
    });
    if (area.has(foe)) return null;
  }
  return (tile) => area.has(tile);
}

/**
 * The tiles shut away from one hostile with the dwarf on `from`; null when the hostile can come at it or shoot
 * it; `'parted'` when 22's labels have no way between them, so that no dwarf can run into it either.
 */
function shutFrom(ctx: TickContext, foe: EntityId, from: TileIndex): Tiles | 'parted' | null {
  const { map, entities } = ctx.world;
  const pos = entities.get(foe, C.Position);
  if (pos === undefined) return null;
  const at = map.index(pos.x, pos.y, pos.z);
  if (pos.z === map.zOf(from) && Math.max(Math.abs(pos.x - map.xOf(from)), Math.abs(pos.y - map.yOf(from))) <= 1) return null;
  // No door is trusted against one that breaks doors, nor while the hostile is at work on one.
  const row = doorRow(ctx, foe);
  if (row?.flags?.breaksDoors === true || row?.breaksDoors === true || (entities.get(foe, C.Hostile)?.breakingDoorId ?? 0) !== 0) return null;
  if (attacksFromRange(entities, ctx.registry, foe) && ctx.readers.pathing.lineOfFire(at, from)) return null;
  if (!walksTo(ctx.readers, entities, foe, at, from)) return 'parted';
  // The labels take a shut door that is not locked for a way. They are right for a hostile that opens doors, and
  // for a large one, whose labels no door is in; for the rest the steps are searched.
  const { cls, mover } = moverOf(ctx, foe);
  if (mover.opensDoors === true || cls === 'large') return null;
  return closedOff(ctx, from, at, cls, mover);
}

/**
 * The tiles shut away with dwarf `id`, by a door that is shut and not locked, from the hostile it holds as its
 * threat and from every other hostile within `THREAT_RADIUS` on its level; null when one of them can come at it,
 * when none is kept off by a shut door, or when a hostile shooter's line of fire (`underFire`, 19) is on its
 * tile. A hidden hostile is not known of, and does not count.
 */
export function shutAway(ctx: TickContext, id: EntityId, threatId: EntityId, underFire: Tiles | null): Tiles | null {
  if (!ctx.readers.has('pathing')) return null;
  const { map, entities } = ctx.world;
  const pos = entities.get(id, C.Position);
  if (pos === undefined) return null;
  const from = map.index(pos.x, pos.y, pos.z);
  if (underFire?.(from) === true) return null;
  const combat = ctx.readers.has('16') ? ctx.readers.of<CombatReader>('16') : undefined;
  const foes = [threatId];
  for (const other of ctx.readers.spatial.onLevel(from, THREAT_RADIUS, 'creature')) {
    if (other === id || other === threatId || combat?.isHostile(id, other) !== true) continue;
    const hostile = entities.get(other, C.Hostile);
    if (hostile?.stealthed !== true && mayMind(map, hostile, id, from)) foes.push(other);
  }
  const areas: Tiles[] = [];
  for (const foe of foes) {
    const area = shutFrom(ctx, foe, from);
    if (area === null) return null;
    if (area !== 'parted') areas.push(area);
  }
  return areas.length === 0 ? null : (tile) => areas.every((inside) => inside(tile));
}
