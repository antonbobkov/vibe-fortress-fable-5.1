import type { RngState } from '@core/rng';
import type { EntityId, TileIndex } from '@core/types';
import type { DwarfRecord } from '@systems/dwarves/rules/make-dwarf';
import type { GuestsState } from './guests';
import type { TravellerState } from './traveller';

export interface PlannedImmigrant {
  record: DwarfRecord;
  profession: string;
  spouseIndex: number;
  parentIndex: number;
  pet: 'dog' | 'cat' | null;
  tile: TileIndex;
}

export interface PendingWave {
  planned: PlannedImmigrant[];
  ids: EntityId[];
  nextIndex: number;
  nextSpawnTick: number;
  guaranteed: boolean;
  /** Word of a midwinter feast brought it (10). */
  feast?: true;
  /** The finest room they had heard of (§ Evaluation). */
  heard?: { zoneId: EntityId; type: string; tier: string };
  /** Since when it waits, or first waited, for a battle or a warned raid (omitted while it never did). */
  waitSince?: number;
  /** Since when it waits, or first waited, for what hunts dwarves near its way in, which kind that is and how many (`species`, its index), and `over` when it waits no more. */
  hunted?: { since: number; species: number; n: number; over?: true };
  /** Since when no way leads in from the edge (omitted while one does), and that the player has been told of it. */
  shutOutSince?: number;
  shutOutTold?: true;
}

export interface ImmigrationStateV1 {
  stateVersion: 1;
  wavesSoFar: number;
  guaranteedDone: [boolean, boolean];
  lastWave: { tick: number; count: number } | null;
  deferredUntilTick: number;
  deferredSeason: number;
  deferredYear: number;
  lastSkipReason: string | null;
  /** The wealth and the bar at a wealth skip; missing after any other skip and in older saves. */
  lastSkipWealth?: { wealth: number; need: number };
  pending: PendingWave | null;
  raidOngoing: boolean;
  /** § The traveller snowed in: the last who came; missing before the first and in older saves. */
  traveller?: TravellerState;
  /** `28`: who is here or on the way, and what is remembered of those before; missing before the first and in older saves. */
  guests?: GuestsState;
  rng: RngState;
}
