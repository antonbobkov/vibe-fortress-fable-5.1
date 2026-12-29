/**
 * 10 § Behavior selection, step 1, *Shut away from the foe*: whether every hostile near a dwarf is kept
 * from it by a shut door it cannot open, and the tiles that are kept from them with it.
 */
import { C } from '@core/components';
import { mayMind } from '@core/keeper';
import type { Map3D } from '@core/map3d';
import { atArmsLength, type MoverOptions } from '@core/pathfinding';
import type { TickContext } from '@core/system';
import type { EntityId, MovementClass, TileIndex } from '@core/types';
import type { CombatReader } from '@systems/combat/reader';
import { isSenseless } from '@systems/combat/factions';
import { attacksFromRange, walksTo } from '@systems/combat/threats';
import { CIVILIAN_FLEE_NODE_LIMIT, SHUT_SPACE_NODE_LIMIT, THREAT_RADIUS } from './constants';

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
      opensDoors: doorRow(ctx, id)?.flags?.opensDoors === true || ctx.world.entities.get(id, C.Hostile)?.opens === true,
      tame: ctx.world.entities.has(id, C.Tame) },
  };
}

type Tiles = (tile: TileIndex) => boolean;

/** The tiles one kind of mover can walk to from any of them; `shut` when that is all of them, not `SHUT_SPACE_NODE_LIMIT` of a larger space. */
interface Space {
  readonly tiles: ReadonlySet<TileIndex>;
  readonly shut: boolean;
}

/**
 * The spaces found on a map since its connectivity labels last changed, by kind of mover: a hall full of frightened
 * dwarves is searched once. Derived, never saved: a step goes both ways, so every tile of a space finds the same one.
 */
const found = new WeakMap<Map3D, { revision: number; readonly spaces: Map<string, Space[]> }>();

/** The spaces kept for a kind of mover, or null while the map has changes the labels have yet to take in (22: at the tick's end). */
function keptSpaces(ctx: TickContext, kind: string): Space[] | null {
  const { map } = ctx.world;
  for (let c = 0; c < map.chunkCount; c += 1) if (map.chunk(c)?.dirtyPath === true) return null;
  const revision = ctx.readers.pathing.connectivityRevision();
  let kept = found.get(map);
  if (kept?.revision !== revision) found.set(map, (kept = { revision, spaces: new Map() }));
  let spaces = kept.spaces.get(kind);
  if (spaces === undefined) kept.spaces.set(kind, (spaces = []));
  return spaces;
}

/** The space round `from`, searched over the mover's steps, at most `limit` tiles of it. */
function spaceOf(ctx: TickContext, from: TileIndex, cls: MovementClass, mover: MoverOptions, limit: number): Space {
  const steps = ctx.readers.pathing.searchEdges(cls, mover);
  const tiles = new Set<TileIndex>([from]);
  const queue = [from];
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    if (cursor >= limit) return { tiles, shut: false };
    steps(queue[cursor] as TileIndex, (to) => {
      if (tiles.has(to)) return;
      tiles.add(to);
      queue.push(to);
    });
  }
  return { tiles, shut: true };
}

/** The tiles around `from` that a creature could walk to from there, or null when they hold `foe` or are more than the search visits. */
function closedOff(ctx: TickContext, from: TileIndex, foe: TileIndex, cls: MovementClass, mover: MoverOptions): Tiles | null {
  const { pathing } = ctx.readers;
  // No door is in the labels of `large`: where they join the two, the foe has a way round every door. So the search
  // below is made only where a door, a stair or water parts them, and not for each dwarf that runs in the open.
  const open = pathing.labelOf(from, 'large');
  if (cls !== 'aquatic' && open !== 0 && open === pathing.labelOf(foe, 'large')) return null;
  let space: Space | undefined;
  if (pathing.passable(from, cls, mover)) {
    const spaces = keptSpaces(ctx, `${cls}|${mover.faction}|${mover.tame}`);
    space = spaces?.find((s) => s.tiles.has(from));
    if (space === undefined) {
      space = spaceOf(ctx, from, cls, mover, SHUT_SPACE_NODE_LIMIT);
      spaces?.push(space);
    }
  } else {
    // In a doorway, which is in no space of the foe's: both its sides, seen near by.
    space = spaceOf(ctx, from, cls, mover, CIVILIAN_FLEE_NODE_LIMIT);
  }
  const { tiles, shut } = space;
  return shut && !tiles.has(foe) ? (tile) => tiles.has(tile) : null;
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
  if (atArmsLength(map, ctx.readers.pathing, at, from)) return null;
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
 * tile. A hidden hostile is not known of, and does not count, nor does one who lies senseless.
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
    if (hostile?.stealthed !== true && !isSenseless(entities, other) && mayMind(map, hostile, id, from)) foes.push(other);
  }
  const areas: Tiles[] = [];
  for (const foe of foes) {
    const area = shutFrom(ctx, foe, from);
    if (area === null) return null;
    if (area !== 'parted') areas.push(area);
  }
  return areas.length === 0 ? null : (tile) => areas.every((inside) => inside(tile));
}
