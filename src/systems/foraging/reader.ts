import type { EntityId, TileIndex } from '@core/types';
import type { ButcherYieldsWithParts } from './butcher';
import type { WaterBody } from './fishing';

export interface ForagingReader {
  isHuntable(species: string | number): boolean;
  /** The hall has a bow or a crossbow: without one no hunt is made. */
  armed(): boolean;
  huntTargets(): EntityId[];
  /** § Hunting, *What fights back*: the crossbow or bow level a species asks of who hunts it; 0 for one that anybody may hunt. */
  huntSkill(species: string | number): number;
  /** The better of a dwarf's Crossbow and Bow levels. */
  shooting(dwarfId: EntityId): number;
  /** The player sends anybody after a species that fights back, skilled or not. */
  anybodyHunts(species: string | number): boolean;
  /** Whether a dwarf may go after this animal now: it runs, or he has the skill and it is alone, or anybody may. */
  mayHunt(dwarfId: EntityId, animalId: EntityId): boolean;
  /** How many more of its kind are within `HUNT_COMPANY_TILES` of a beast that fights back; 0 for any other animal. */
  company(animalId: EntityId): number;
  waterBodyAt(tile: TileIndex): WaterBody | undefined;
  fishPool(bodyId: number): number;
  canFishAt(tile: TileIndex): boolean;
  /**
   * The water body a bank tile fishes (its water by the bank-to-water lookup), as the bodies were last
   * flooded: no recount, so a read changes nothing. Undefined for a tile that is no bank, or water not
   * yet counted.
   */
  bankBody(tile: TileIndex): WaterBody | undefined;
  /**
   * The kind of the largest body of open water (not a cavern's) of at least `MIN_FISHING_TILES`
   * tiles that has a bank a fishing zone could take, or null (`09` § Fishing). A fresh flood fill
   * of the map that leaves the saved bodies untouched: a whole-map read, for a once-only hint.
   */
  fishableWater(): 'river' | 'lake' | 'sea' | null;
  /** A whole adult corpse's yields, with the species' butcher parts (`09` § Butchery). */
  butcherYields(species: string | number): ButcherYieldsWithParts;
}
