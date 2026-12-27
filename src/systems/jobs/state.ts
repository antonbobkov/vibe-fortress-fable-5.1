/**
 * 11 jobs' saved state: `04-implementation/schemas/system-state.md` `JobsState` and `Job`, and
 * `02-systems/11-jobs-and-labor.md` § The job record, § State. Private to the system.
 */

import type { EntityId, Priority, Tick, TileIndex } from '@core/types';
import type { DeathPlace } from './death-place';

export type JobState =
  | 'open'
  | 'claimed'
  | 'fetching'
  | 'travelling'
  | 'working'
  | 'completing'
  | 'blocked'
  | 'cancelled'
  | 'done';

export type TargetKind = 'tile' | 'entity' | 'building' | 'zone' | 'pair';

/** `schemas/system-state.md` `ItemFilter`. */
export interface ItemFilter {
  type?: number;
  /** Any of these item types (a superset: building inputs name alternatives; D-070). */
  types?: number[];
  /** Exactly this item (a superset: a haul job's one input; D-072). */
  itemId?: EntityId;
  category?: string;
  tag?: string;
  materialClass?: string;
  materialId?: number;
  /** One of several materials, retained through job reservation and save. */
  materialIds?: number[];
  /** None of these materials: the units kept for another order (`12` § Materials kept for orders). */
  excludeMaterialIds?: readonly number[];
  minQuality?: number;
  edible?: boolean;
  drinkable?: boolean;
  emptyContainer?: string;
  unoccupied?: boolean;
  /** An item with an occupant: the cage a built cage is placed from. */
  occupied?: boolean;
  excludeIds?: EntityId[];
  /** Marked item flag required by a workshop input (T-M5-06). */
  requiredFlags?: number;
  /** Only an item with no enchantment: a transform recipe's input 0 (`12` § Work orders). */
  noEnchant?: boolean;
  /** Only an item without a name of its own (`12` § Operation). */
  unnamed?: boolean;
  /** No artifact (`13` § Artifacts); set at the search, never saved. */
  noArt?: boolean;
}

export interface JobInput {
  filter: ItemFilter;
  count: number;
  wholeItem?: true;
  reserved: EntityId[];
  delivered: EntityId[];
}

export type Tool = 'pick' | 'axe' | 'ranged' | 'bucket';

export interface Job {
  id: number;
  key: string;
  /** Registry index of the job type (`jobTypes`). */
  type: number;
  producer: string;
  priority: Priority;
  target: { kind: TargetKind; ref: number; ref2?: number };
  workTile: TileIndex | 'adjacent' | 'at' | 'ranged';
  inputs: JobInput[];
  tool: Tool | null;
  state: JobState;
  blockedReason: string | null;
  /** A real walk failed despite connected labels: a reachability trigger retries it, or the timer at `retryTick` (`FAILED_WALK_RETRY_TICKS`). */
  failedWalk?: true;
  retryTick: Tick;
  workerId: EntityId;
  /** 0 … 1000 of the work step; kept on interruption. */
  progress: number;
  createdTick: Tick;
  claimedTick: Tick;
  /**
   * Producer data, plus 11's own: `effort` (work done, in skill-scaled hundredths of a tick
   * times percent; D-055), `standTile` (the chosen work tile), `toolToFetch`, `ammoToFetch` (the ammunition a ranged job still fetches),
   * `lifted` (a `carry_patient` job's worker has the patient in its arms),
   * `turns`, `turnTick`, `turnFrom`, `turnTile` (the flights off the job, § Job steps, *Turned back*),
   * `unreachableItem` (the item a failed fetch walk was bound for, passed by in the next input search).
   */
  data: Record<string, unknown>;
}

export interface JobsStateV1 {
  stateVersion: 1;
  /** Ascending id. */
  jobs: Job[];
  nextJobId: number;
  /** Per labor registry index (index 0 unused), 1 … 9. */
  laborPriorities: number[];
  standingOrders: Record<string, boolean>;
  assignQueue: EntityId[];
  blockedRetryCursor: number;
  /**
   * T-661: per holder of a pick, axe or launcher that cannot use it (down or a patient; a soldier keeps its own),
   * the first tick it was seen so, ascending holder id; omitted when none, absent in older saves means none.
   */
  toolAway?: [EntityId, Tick][];
  /** § Job steps, *Turned back*: the tick the player was last told of each danger; omitted when none. */
  turnsTold?: [string, Tick][];
  /** § Assignment, *The tile behind*: per digger that has just dug a tile, the tile, until when he is asked first, the jobs kept for him, and whether it is far from the hall, ascending digger id; omitted when none. */
  faces?: [EntityId, TileIndex, Tick, number[], boolean][];
  /** § Blocking and retry, *Where one of us fell*: the places kept in mind, in the order of the deaths; omitted when none. */
  deaths?: DeathPlace[];
  /** 11 has ticked once: its producers and 13's items are connected (D-082). */
  ticked?: boolean;
}
