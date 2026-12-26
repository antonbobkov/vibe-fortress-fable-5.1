/** Water too deep to work in: `22` § Costs lets a walker through it, and `10` § Behavior selection lets nobody stop there. */
import { FLUID_WADE_LEVEL } from './constants';
import { FluidType, type Map3D } from './map3d';
import type { TileIndex } from './types';

/** Whether a tile lies under water of `FLUID_WADE_LEVEL` or more that is not frozen: nobody stops on it to work or to pick a thing up. */
export function underWater(map: Pick<Map3D, 'fluidLevelAt' | 'fluidTypeAt' | 'fluidFrozenAt'>, tile: TileIndex): boolean {
  return map.fluidLevelAt(tile) >= FLUID_WADE_LEVEL && map.fluidTypeAt(tile) === FluidType.Water && !map.fluidFrozenAt(tile);
}
