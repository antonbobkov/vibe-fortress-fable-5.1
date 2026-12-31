/**
 * Threats system state schema: `04-implementation/schemas/system-state.md` § ThreatsState.
 */

import type { PartyAim } from '@core/components';
import type { AimState } from './aims';
import type { CaptainArt } from './captain-art';
import type { BeastState } from './beast-schedule';
import type { MistState } from './mist';
import type { RngState } from '@core/rng';
import type { EntityId, TileIndex } from '@core/types';
import type { GraveDebt } from './grave-walk';
import type { RevenantState } from './revenant';
import type { WebsHeld } from './web-chore';

export interface ScheduleEntryState {
  nextTick: number;
  earliestTick: number;
  pendingSpawnTick: number;
}

export interface PendingArrivalState {
  kind: string;
  civ: string;
  size: number;
  arrivalTick: number;
  edge: 'n' | 'e' | 's' | 'w';
  warningEmitted: boolean;
  /** 18 § Arrival and warning: the members its warning counted for its band; absent (an older save): `size`. */
  members?: number;
  /** 18 § Siege breakers: the breaker roles its warning named; absent: none (or an older save, decided at arrival). */
  breakers?: string[];
  /** 25 § Hexers: its warning named a bone-caller; absent: none. */
  bonecaller?: true;
  /** 18 § Party AI, Heard of the gateway: its warning said so; absent: no. */
  wary?: true;
  /** 18 § Artifacts in captains' hands: what its first captain will carry; absent: nothing. */
  captainArt?: CaptainArt;
  /** 18 § The answer: the far place it comes for (27's `placeKey`); absent: it comes by the schedule. */
  cause?: string;
  /** 18 § What an old hall is worth: what it comes for; absent: the hearth. */
  aim?: PartyAim;
}

/** 18 § The answer: one goblin raid that comes for what the hall did at a far place. */
export interface OwedRaid {
  /** 27's `placeKey`. */
  place: string;
  size: number;
  /** It is warned of on no day before this. */
  notBefore: number;
}

export interface PendingSpawnState {
  partyId: EntityId;
  species: string;
  role: string;
  tile: TileIndex;
  tick: number;
  gearTier: number;
  isCaptain: boolean;
}

export interface ThreatsStateV1 {
  stateVersion: 1;
  schedule: [string, ScheduleEntryState][];
  renown: number;
  /** 18 § Schedule peril: the perils renown lifts the schedule (absent: 0). */
  renownStep?: number;
  /** 18 § Renown: renown earned by deeds, kept on top of wealth and population (a treasure vault opened, 03 § Sealed vaults). Absent: 0. */
  renownEarned?: number;
  /** 18 § Siege breakers, the rockgnaw (T-825): the year a party was last named with one. Absent: none. */
  rockgnawYear?: number;
  /** 18 § Renown: the smoothed parts of renown, goods, trade and people. Absent: the next day's parts start the mean. */
  renownParts?: { goods: number; trade: number; people: number };
  /** 18 § Renown: the trades talked of, `[day, marks]` of the last `RENOWN_TRADE_DAYS`. Absent: none. */
  trades?: [number, number][];
  /** 18 § Party AI, Heard of the gateway (T-1562): the peoples that lost a captain to a trap of this hall, sorted. Absent: none. */
  heardOfTraps?: string[];
  deepsilverTiles: TileIndex[];
  cavernSpawnCounts: [number, number][];
  /**
   * 18 § State, the cavern monsters (T-1450): `[id, tier, lairTile, noTargetTicks]` of each living one in the order
   * they spawned, which is the order they wander and draw on 18's stream; tier 0 is a tomb's guardian. Omitted when
   * none; absent in an older save: rebuilt from the `Hostile` components (the cavern from where each stands).
   */
  cavernMonsters?: [EntityId, number, TileIndex, number][];
  webs: [TileIndex, EntityId][];
  namedCaptains: [string, EntityId][];
  /** 18 § The answer: what the goblins owe the hall, the first owed first; absent: nothing. */
  owed?: OwedRaid[];
  /** 18 § The answer: a camp of theirs is taken, and none of their raids comes by the schedule before `until`; absent: no. */
  lull?: { place: string; until: number };
  /** 18 § Schedule, After a siege: until when no raid is warned of, once a siege is over; absent: no siege ended lately. */
  siegeRest?: number;
  /** 18 § Cavern monsters, Keep out: the caverns nobody goes to until what is about there is gone, ascending, each with the tiles that shuts off as runs `[first, how many]`; absent: none. */
  keptOut?: [number, [number, number][]][];
  /** 18 § The answer: when the hall took a camp of theirs, those of the last year, the first first; absent: none. */
  taken?: number[];
  pendingArrivals?: PendingArrivalState[];
  pendingSpawns?: PendingSpawnState[];
  nextHollowWaveTick?: number;
  /** 18 § Party composition, restless dead: the last hour was night (dusk raises them, dawn ends them; T-1451). Omitted by day; absent: day. */
  night?: true;
  hollowWaveIndex?: number;
  /** 18 § The Deep, Behind a shut door: the doors the Hollow-born stand at and what the hall was told of each. Absent: none. */
  hollowDoors?: [EntityId, 'breaks' | 'held'][];
  /** 18 § The revenant: the named dead of an old battlefield. Absent: none. */
  revenant?: RevenantState;
  /** § What a grave wants back. Absent: nothing. */
  graves?: GraveDebt[];
  /** § Cavern monsters, *Webs in the hall*. Absent: nobody was ever held. */
  webHeld?: WebsHeld;
  /** 18 § Mist nights: the black mere's schedule and its dead. Omitted on a map without a mere; absent in an older save of one: its first hour starts it. */
  mist?: MistState;
  /** 18 § Great beasts: their schedule. Omitted before the first day one could be due, and at peril 0; absent in an older save past that day: its next day starts it. */
  beasts?: BeastState;
  /** 18 § What an old hall is worth: what the next raid means to come for, and who felled captains. Absent: nothing yet. */
  aims?: AimState;
  rng: RngState;
}
