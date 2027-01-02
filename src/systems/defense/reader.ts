import type { EntityId, TileIndex } from '@core/types';
import type { TrapMode, TrapStatus } from './state';

export interface DefenseReader {
  trapAt(tile: TileIndex): EntityId;
  trapState(id: EntityId): TrapStatus | null;
  trapMode(id: EntityId): TrapMode | null;
  /** The weapons a weapon or spike trap strikes with ([] for any other). */
  trapArms(id: EntityId): EntityId[];
  /** The items an armed blast trap on the tile holds ([] for none): 03's chain takes their kegs into a blast that reaches it. */
  trapLoadAt(tile: TileIndex): EntityId[];
  retreatTile(dwarfId: EntityId): TileIndex;
  /** § Hearth alert retreat, the line of fire: whether a hostile shooter in sight can shoot into the tile. */
  underFire(tile: TileIndex): boolean;
  /** § Hearth alert retreat, the line of fire: whether more than `RESCUE_MAX_SHOOTERS` hostile shooters can shoot into the tile. */
  heavyFire(tile: TileIndex): boolean;
  /** 18 § Great beasts, The ground a beast keeps: whether the tile, one of `fireLine`, is on the ground of a great beast let be. */
  beastGround(tile: TileIndex): boolean;
  /** Every tile in a hostile shooter's line of fire or on a great beast's ground, by index (the map draws them). */
  fireLine(): readonly TileIndex[];
  plateActive(id: EntityId): boolean;
  stationOf(animalId: EntityId): EntityId;
}
