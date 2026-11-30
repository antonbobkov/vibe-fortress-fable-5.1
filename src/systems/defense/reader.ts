import type { EntityId, TileIndex } from '@core/types';
import type { TrapMode, TrapStatus } from './state';

export interface DefenseReader {
  trapAt(tile: TileIndex): EntityId;
  trapState(id: EntityId): TrapStatus | null;
  trapMode(id: EntityId): TrapMode | null;
  /** The items an armed blast trap on the tile holds ([] for none): 03's chain takes their kegs into a blast that reaches it. */
  trapLoadAt(tile: TileIndex): EntityId[];
  retreatTile(dwarfId: EntityId): TileIndex;
  plateActive(id: EntityId): boolean;
  stationOf(animalId: EntityId): EntityId;
}
