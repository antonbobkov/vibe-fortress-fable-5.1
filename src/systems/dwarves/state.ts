/**
 * 10 dwarves' saved state: `schemas/system-state.md` `DwarvesState`, and `10-dwarves.md` § State.
 * Private to the system.
 */

import type { EmbersState } from './embers';
import type { HarvestState } from './harvest';
import type { MidwinterState } from './midwinter';
import type { RngState } from '@core/rng';
import type { EntityId, TileIndex } from '@core/types';
import type { InspirationState } from './inspiration';
import type { UnlaidDead } from './lingering';
import type { NeedName } from './needs';

export type TitleName = 'thane' | 'warden' | 'broker' | 'chief_medic';

/**
 * A remembered threat: the hostile, the scan tick and its last seen tile; `caught` while it holds a
 * civilian it caught fleeing (`10` § Behavior selection). Absent means not caught.
 */
export interface ThreatMemory {
  hostileId: EntityId;
  tick: number;
  tile?: TileIndex;
  caught?: true;
  /** § *Let it lie*: since when the dwarf has hidden from it asleep; absent: it has not, or lets it lie. */
  asleepSince?: number;
  /** § *Let it lie*: the dwarf has hidden from it long enough, and minds it only awake. Absent: no. */
  letLie?: true;
}

export interface ActivityPlan {
  need: string;
  phase: 'travel' | 'seat' | 'use';
  itemId: EntityId;
  partner: EntityId;
  target: TileIndex;
  until: number;
  ownBed: boolean;
  atTable: boolean;
  roomTier: number;
  startedRest: number;
  /** A sit in the hearth hall taken at `LEISURE_MARK`, before work. Absent on every other plan. */
  hall?: true;
  /** A thirsty dwarf's last resort: a drinkable plant (a cactus) eaten for its water. Absent on every other plan. */
  plant?: true;
  /** 10 § Mourning: a hall errand at a wake: the name of the dead it is kept for. Absent on every other plan. */
  wake?: string;
  /** 10 § Mourning, The Night of Names: a stand by the hearth while the names are read. Absent on every other plan. */
  names?: true;
  /** 14 § Carry the hearth: at the old hearth for the embers, or on the way with them. Absent on every other plan. */
  embers?: true;
  /** 10 § The midwinter feast: a hall errand at it. Absent on every other plan. */
  feast?: true;
  /** 10 § Mourning: a visit to this dead dwarf's coffin or slab. Absent on every other plan. */
  visit?: EntityId;
  /** 10 § Social, comfort, joy, At the pyre: the pyre it stands by. Absent on every other plan. */
  fire?: EntityId;
  /**
   * 10 § Eating and drinking, § Sleeping: the tiles walked on the errand's way, before its `use`
   * phase, and the tile last counted from. Absent on a plan of an older save (counted from its next step).
   */
  walked?: number;
  walkTile?: TileIndex;
}

export interface DwarvesStateV1 extends InspirationState {
  stateVersion: 1;
  titles: Record<TitleName, EntityId>;
  populationCached: number;
  children: EntityId[];
  rng: RngState;
  /**
   * The idle anchor while there is no hearth hall: the wagon tile of the arrival (`creature-brains.md`
   * `goal = hearthHallTile(id) or wagonTile`; D-057). -1 when there was no arrival.
   */
  wagonTile: TileIndex;
  /** Dwarf ids whose next selection must reconsider needs (T-M4-06 consumes the flag). */
  interruptFlags: EntityId[];
  hungerMaxSince: [EntityId, number][];
  thirstMaxSince: [EntityId, number][];
  starvingAnnounced: [EntityId, number][];
  activities?: [EntityId, ActivityPlan][];
  idleAnnounced?: EntityId[];
  /** T-M5-07: each dwarf remembers individual masterwork items seen on room entry. */
  sawMasterworks?: [EntityId, EntityId][];
  /** A fortress dwarf has stood in the `starfall` crater (`10` § Movement). Absent while false. */
  craterEntered?: true;
  /** `10` § The Thane's whim: the whim of the season (its row id, the tick it was set, a `tier` whim's tier, whether it was met already, and the units made for a `stock` whim). Absent: none. */
  whim?: { id: string; setTick: number; target?: number; met?: true; made?: number };
  /** `10` § The Thane's whim: the season turned and its wish is still to be drawn (`WISH_DAY`): the last season's row, and whether it was missed. Absent: none is. */
  whimDue?: { id?: string; missed?: true };
  /** `10` § The Thane's whim: the wishes of the last two years, oldest first: the row id and the tick it was set. Absent: none yet, and in older saves. */
  wished?: [string, number][];
  /** `10` § The Thane's whim, A missed wish: the wishes missed and not met since: the row id, the tick it was missed and how near the fortress was (`whimNear`). Absent: none, and in older saves. */
  missedWishes?: [string, number, number][];
  /** `10` § The midwinter feast: this winter's, or the last. Absent: none was ever offered. */
  midwinter?: MidwinterState;
  /** `10` § The harvest evening: this year's, or the last. Absent: none was ever offered. */
  harvest?: HarvestState;
  /** `10` § The lingering: the dead not laid to rest and not lingering yet, oldest first. Absent: none; a save from before the lingering keeps none of its old dead. */
  unlaid?: UnlaidDead[];
  /** § The lingering, The line of the week: when the log last spoke of the dead; absent: none linger. */
  lingerQuiet?: number;
  needRetryUntil?: [EntityId, NeedName, number][];
  shutOut?: EntityId[];
  shelterCheckPending?: boolean;
  threatened?: [EntityId, ThreatMemory][];
  /** § Behavior selection: each dwarf that gave up a fight it could not win, the hostile and the tick it stops ignoring it. Absent means none. */
  gaveUp?: [EntityId, EntityId, number][];
  /** § *Let it lie*: the sleeping beasts that somebody was told to go about past, still on the map; absent: none. */
  toldAsleep?: EntityId[];
  /** Talks in passing: the two dwarves, lower id first, and the tick the talk ends. Absent means none. */
  talks?: [EntityId, EntityId, number][];
  /** Ticks of eating, drinking and sitting in the hearth hall counted toward the next hearth visit. Absent means none. */
  hearthTicks?: [EntityId, number][];
  /** Per dwarf, the tick before which it takes no hall errand before work. Absent means none. */
  hallRetryUntil?: [EntityId, number][];
  /** `10` § Tipsy: per tipsy dwarf, the tick its tipsiness ends. Absent means none. */
  tipsyUntil?: [EntityId, number][];
  /** 10 § Mourning, The Night of Names: who is to read and since when the hall gathers. Absent: no reading waits. */
  reading?: { readerId: EntityId; since: number };
  /** 14 § Carry the hearth: the walk of the embers under way. Absent: none. */
  embers?: EmbersState;
  /** 10 § Mourning: the dead buried in a coffin since the last wake. Absent: none. */
  wake?: EntityId[];
  /** 10 § Mourning: the dead each dwarf has sat with. Absent: none. */
  visited?: [EntityId, EntityId[]][];
}
