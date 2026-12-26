/**
 * 19 § Hearth alert retreat, the line of fire: the tiles a hostile shooter in sight can shoot into.
 * Dwarves shelter, flee and work away from them, and the map shows them (23 § Compositor step 8).
 */
import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { hasAdjacentFortification, linesOfSightFrom } from '@systems/combat/ranged';
import { hasShotToHand, rangeOf } from '@systems/combat/threats';
import { shunnedRadius } from '@systems/threats/beast-ground';
import { RESCUE_MAX_SHOOTERS } from './constants';

/** The tiles civilians keep out of: those under fire, and those of them under heavy fire: more than `RESCUE_MAX_SHOOTERS` shooters can shoot into them. */
export interface FireLine {
  readonly tiles: TileIndex[];
  readonly heavy: TileIndex[];
  /** Those of them on the ground a great beast let be keeps (18 § Great beasts). */
  readonly shunned: TileIndex[];
}

/** The ground a great beast let be keeps, on its level under the open sky (18 § Great beasts), into `out`. */
function shun(ctx: TickContext, id: EntityId, out: Set<TileIndex>): void {
  const { entities, map } = ctx.world;
  const radius = shunnedRadius(entities, ctx.registry, id);
  const at = entities.get(id, C.Position);
  if (radius === 0 || at === undefined) return;
  for (let y = Math.max(0, at.y - radius); y <= Math.min(map.h - 1, at.y + radius); y += 1) {
    for (let x = Math.max(0, at.x - radius); x <= Math.min(map.w - 1, at.x + radius); x += 1) {
      const tile = map.index(x, y, at.z);
      if (map.hasFlag(tile, TileFlag.Outdoor) && ctx.readers.pathing.passable(tile, 'walker')) out.add(tile);
    }
  }
}

/**
 * Every tile in a hostile shooter's line of fire, by index: for each hostile of a party or of the Deep
 * that is shown (not stealthed, or spotted), conscious and not caged, with a launcher or a natural
 * ranged attack and a shot to hand, each tile a walker may stand on within its range that it has a
 * line of fire to (16's ranged line: on its level, or one level down through the fortification it
 * stands beside). Those that more than `RESCUE_MAX_SHOOTERS` shooters have a line to are under heavy fire.
 */
export function fireLineTiles(ctx: TickContext): FireLine {
  const entities = ctx.world.entities;
  const map = ctx.world.map;
  const readers = ctx.readers;
  if (!readers.has('pathing')) return { tiles: [], heavy: [], shunned: [] };
  const buildings = readers.has('14') ? readers.of<BuildingsReader>('14') : undefined;
  // The shooters by tile and range (T-1438): shooters standing together trace the same lines, so each group is
  // traced once and counts as many as it holds. Only whether a tile is under fire, and under heavy fire, is read.
  const groups = new Map<number, { from: TileIndex; range: number; shooters: number }>();
  const shunned = new Set<TileIndex>();
  const traced: { from: TileIndex; range: number; shooters: number }[] = [];
  for (const id of entities.with(C.Hostile)) {
    const hostile = entities.get(id, C.Hostile);
    if (hostile?.quiet === true) shun(ctx, id, shunned);
    if (hostile === undefined || hostile.quiet === true || (hostile.stealthed && hostile.spotted !== true) || !entities.alive(id)) continue;
    const creature = entities.get(id, C.Creature);
    if (creature === undefined || creature.faction === 'fortress' || (creature.cagedIn ?? 0) !== 0) continue;
    if (entities.get(id, C.Body)?.conscious === false) continue;
    const range = rangeOf(entities, ctx.registry, id);
    if (range === undefined || range <= 0 || !hasShotToHand(readers, entities, ctx.registry, id)) continue;
    const pos = entities.get(id, C.Position);
    if (pos === undefined || !map.inBounds(pos.x, pos.y, pos.z)) continue;
    const from = map.index(pos.x, pos.y, pos.z);
    // A range past 1023 (none in the content) is a group of its own.
    const key = range < 1024 ? from * 1024 + range : -1 - groups.size;
    const group = groups.get(key);
    if (group !== undefined) group.shooters += 1;
    else {
      const fresh = { from, range, shooters: 1 };
      groups.set(key, fresh);
      traced.push(fresh);
    }
  }
  // How many shooters have a line to each tile, counted no further than heavy fire needs.
  const out = new Map<TileIndex, number>();
  for (const { from, range, shooters } of traced) {
    const pos = map.unpack(from);
    // One level down only past a fortification beside the shooter (16 § Ranged resolution, the overlook).
    const levels = hasAdjacentFortification(map, from) && pos.z > 0 ? [pos.z, pos.z - 1] : [pos.z];
    for (const z of levels) {
      const reach = z === pos.z ? range : range - 2;
      const sees = linesOfSightFrom(map, from, z, range, buildings);
      for (let y = Math.max(0, pos.y - reach); y <= Math.min(map.h - 1, pos.y + reach); y += 1) {
        for (let x = Math.max(0, pos.x - reach); x <= Math.min(map.w - 1, pos.x + reach); x += 1) {
          const tile = map.index(x, y, z);
          const seen = out.get(tile) ?? 0;
          if (seen > RESCUE_MAX_SHOOTERS) continue;
          const kind = map.kindAt(tile);
          if (kind === TileKind.Wall || kind === TileKind.Open || !readers.pathing.passable(tile, 'walker')) continue;
          if (sees(x, y)) out.set(tile, seen + shooters);
        }
      }
    }
  }
  const tiles = Array.from(new Set([...out.keys(), ...shunned])).sort((a, b) => a - b);
  return { tiles, heavy: tiles.filter((tile) => (out.get(tile) ?? 0) > RESCUE_MAX_SHOOTERS), shunned: tiles.filter((tile) => shunned.has(tile)) };
}
