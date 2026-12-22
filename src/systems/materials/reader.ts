/**
 * `readers.of('05')`: `02-systems/05-materials-and-temperature.md` § Interfaces › Reader.
 */

import type { TileIndex } from '@core/types';

export interface OreYield {
  readonly metal: number;
  readonly count: number;
}

export interface AlloyInput {
  readonly material: number;
  readonly count: number;
}

export type MaterialProperty = 'value' | 'density' | 'hardness' | 'sharpness' | 'meltsAtC' | 'burnable' | 'burnTicks' | 'magmaSafe' | 'color';

export interface MaterialsReader {
  temperatureAt(i: TileIndex): number;
  /** The tile's temperature at the coldest and the warmest hour of a clear day of a season, this one when none is given (06's `seasonDayTempsC`); a pinned tile's both ends are its pin. */
  seasonTempRangeAt(i: TileIndex, season?: number): readonly [number, number];
  /** The surface temperature this system is using (06's, or D-093's fallback). */
  surfaceTempC(): number;
  isBurning(i: TileIndex): boolean;
  /** Burning tiles, ascending. */
  burningTiles(): TileIndex[];
  /** The tile can catch fire (`05` § Fire, Burnable tiles). */
  burnableTile(i: TileIndex): boolean;
  propertyOf(material: number, property: MaterialProperty): number | boolean | string | undefined;
  hardness(material: number): number;
  meltsAt(material: number): number;
  burnable(material: number): boolean;
  value(material: number): number;
  classOf(material: number): string;
  /** `meltsAtC > MAGMA_C`. */
  isMagmaSafe(material: number): boolean;
  yieldsOf(ore: number): readonly OreYield[];
  alloyInputs(metal: number): readonly AlloyInput[];
  /** A `gemsprings` warm spring tile (`05` § Warm springs). */
  isWarmSpring(i: TileIndex): boolean;
  /** `05` § Smoke: the tile lies within `SMOKE_RADIUS` of a smoky workshop (23 tints it). */
  isSmoky(i: TileIndex): boolean;
  /** The tiles `isSmoky` holds for, each once. */
  smokyTiles(): TileIndex[];
}
