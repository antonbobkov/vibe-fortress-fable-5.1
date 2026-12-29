import type { TileIndex } from '@core/types';
import type { RngState } from '@core/rng';
import type { WaterBody } from './fishing';

export interface ForagingStateV1 {
  stateVersion: 1;
  huntable: number[];
  /** Of them, the species that fight back and that anybody with Hunting on goes after; omitted when there are none. */
  anybody?: number[];
  hunterAssignments: [number, number][];
  waterBodies: WaterBody[];
  bodyOfTile: [TileIndex, number][];
  bodiesStale: boolean;
  version: number;
  nextBodyId: number;
  nextFishTick: [number, number][];
  dailyDue: boolean;
  /** Animals whose hunt the player cancelled, and until when each is left alone; omitted when there are none. */
  spared?: [number, number][];
  rng: RngState;
}
