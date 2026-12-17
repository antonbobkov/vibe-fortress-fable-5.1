/**
 * 19 § Hearth alert retreat, the line of fire: the tiles a hostile shooter in sight can shoot into.
 * Dwarves shelter, flee and work away from them, and the map shows them (23 § Compositor step 8).
 */
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { hasAdjacentFortification, lineOfSightRanged } from '@systems/combat/ranged';
import { hasShotToHand, rangeOf } from '@systems/combat/threats';

/**
 * Every tile in a hostile shooter's line of fire, by index: for each hostile of a party or of the Deep
 * that is shown (not stealthed, or spotted), conscious and not caged, with a launcher or a natural
 * ranged attack and a shot to hand, each tile a walker may stand on within its range that it has a
 * line of fire to (16's ranged line: on its level, or one level down through the fortification it
 * stands beside).
 */
export function fireLineTiles(ctx: TickContext): TileIndex[] {
  const entities = ctx.world.entities;
  const map = ctx.world.map;
  const readers = ctx.readers;
  if (!readers.has('pathing')) return [];
  const buildings = readers.has('14') ? readers.of<BuildingsReader>('14') : undefined;
  const out = new Set<TileIndex>();
  for (const id of entities.with(C.Hostile)) {
    const hostile = entities.get(id, C.Hostile);
    if (hostile === undefined || (hostile.stealthed && hostile.spotted !== true) || !entities.alive(id)) continue;
    const creature = entities.get(id, C.Creature);
    if (creature === undefined || creature.faction === 'fortress' || (creature.cagedIn ?? 0) !== 0) continue;
    if (entities.get(id, C.Body)?.conscious === false) continue;
    const range = rangeOf(entities, ctx.registry, id);
    if (range === undefined || range <= 0 || !hasShotToHand(readers, entities, ctx.registry, id)) continue;
    const pos = entities.get(id, C.Position);
    if (pos === undefined || !map.inBounds(pos.x, pos.y, pos.z)) continue;
    const from = map.index(pos.x, pos.y, pos.z);
    // One level down only past a fortification beside the shooter (16 § Ranged resolution, the overlook).
    const levels = hasAdjacentFortification(map, from) && pos.z > 0 ? [pos.z, pos.z - 1] : [pos.z];
    for (const z of levels) {
      const reach = z === pos.z ? range : range - 2;
      for (let y = Math.max(0, pos.y - reach); y <= Math.min(map.h - 1, pos.y + reach); y += 1) {
        for (let x = Math.max(0, pos.x - reach); x <= Math.min(map.w - 1, pos.x + reach); x += 1) {
          const tile = map.index(x, y, z);
          if (out.has(tile)) continue;
          const kind = map.kindAt(tile);
          if (kind === TileKind.Wall || kind === TileKind.Open || !readers.pathing.passable(tile, 'walker')) continue;
          if (lineOfSightRanged(map, from, tile, range, buildings, false)) out.add(tile);
        }
      }
    }
  }
  return Array.from(out).sort((a, b) => a - b);
}
