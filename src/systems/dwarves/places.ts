/** `10` § The lingering: the places of a dwarf's life a lingerer may stand by: the workshop of a trade, and a bed. */
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';

/** The built workshop nearest to `from` whose recipes use a skill (by its id), or 0. */
export function tradeShop(ctx: TickContext, trade: string, from: TileIndex): EntityId {
  const map = ctx.world.map;
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const recipes = ctx.registry.table<{ id: string; skill: string | null; workshop: string }>('recipes');
  const far = (b: EntityId): number => {
    const tile = buildings.get(b)?.footprint[0] ?? 0;
    return Math.max(Math.abs(map.xOf(tile) - map.xOf(from)), Math.abs(map.yOf(tile) - map.yOf(from)), Math.abs(map.zOf(tile) - map.zOf(from)));
  };
  const types = new Set(recipes.ids().map((r) => recipes.byId(r)).filter((r) => r?.skill === trade).map((r) => r?.workshop as string));
  return Array.from(types).flatMap((type) => buildings.byType(type)).filter((b) => buildings.get(b)?.state === 'built')
    .sort((a, b) => far(a) - far(b) || a - b)[0] ?? 0;
}

/** The bed of the bedroom a dwarf owns, or -1. */
export function bedTile(ctx: TickContext, id: EntityId): TileIndex {
  if (!ctx.readers.has('14')) return -1;
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const room = buildings.zone(buildings.bedroomOf(id));
  if (room === undefined) return -1;
  const beds = new Set(buildings.byTag('sleep'));
  return room.tiles.find((t) => beds.has(buildings.at(t))) ?? -1;
}
