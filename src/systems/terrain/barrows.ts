/**
 * `03-terrain-and-mining.md` § Barrows, Put it back: whether an open barrow has its goods again.
 */

import { C, type Item } from '@core/components';
import type { ComponentType } from '@core/entities';
import type { Map3D } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { inBarrowChamber } from './generate/barrows';

interface Goods {
  readonly entities: { alive(id: EntityId): boolean; get<T>(id: EntityId, type: ComponentType<T>): T | undefined };
  tileOf(id: EntityId): TileIndex;
}

/** § Barrows, Put it back: whether a grave good lies in its barrow's chamber, on a tile or in something that stands on one, in nobody's hands. */
export function liesInChamber(map: Map3D, centre: TileIndex, id: EntityId, items: Goods): boolean {
  if (!items.entities.alive(id)) return false;
  let holder = id;
  for (let depth = 0; depth < 8; depth += 1) {
    const it = items.entities.get<Item>(holder, C.Item);
    if (it === undefined || it.carriedBy !== 0) return false;
    if (it.containerId === 0) break;
    holder = it.containerId;
  }
  const at = items.tileOf(id);
  return at >= 0 && inBarrowChamber(map, { centre }, at);
}

/** § Barrows, Put it back: whether every good an open barrow was found with lies in its chamber. One destroyed, or gone from the map, never does. */
export function goodsBack(map: Map3D, b: { readonly centre: TileIndex; readonly laid?: readonly EntityId[] }, items: Goods): boolean {
  return b.laid !== undefined && b.laid.length > 0 && b.laid.every((id) => liesInChamber(map, b.centre, id, items));
}
