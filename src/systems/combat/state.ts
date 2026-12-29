/**
 * Combat system saved state: `02-systems/16-combat.md` § State.
 */

import type { Alert, EntityId, Tick, TileIndex } from '@core/types';
import type { ChargeRun } from './charge';
import type { FoesInside } from './foe-inside';
import type { SquadCall } from './squad-call';
import type { RaidWatch } from './raid-watch';

export interface CombatStateV1 {
  version: 1;
  alert: Alert;
  targets: [EntityId, EntityId][];
  cooldownUntil: [EntityId, Tick][];
  /** § Held shot, guests: each shooter that waits for guests alone on its line, its target and since when. Absent: none. */
  guestHeld?: [EntityId, EntityId, Tick][];
  engagements: [EntityId, Tick][];
  /**
   * § Targeting: each creature with a target, that target, the tick its fight last did harm and, when
   * different, the tick its own blow last did (T-871; absent in older saves: the same); absent when none.
   */
  harmless?: ([EntityId, EntityId, Tick] | [EntityId, EntityId, Tick, Tick])[];
  unreachableSince?: [EntityId, Tick][];
  threatThrottles?: [EntityId, Tick][];
  /**
   * § Training: each member whose next session is still to come, and the tick it may start, by id
   * (T-1448); absent when none, and in older saves (every member may start one at once).
   */
  sessionEnds?: [EntityId, Tick][];
  /** § Squads: each member on a patrol that goes to another than the first point of it next, and which, by id; absent when none, and in older saves (all begin at the first). */
  patrolAt?: [EntityId, number][];
  /**
   * § Equipment: the day refresh comes on each `DayPassed` whose day index plus this is a multiple of
   * `REEQUIP_CHECK_DAYS` (T-1448); absent at 0, and in older saves (the refresh days follow the calendar).
   */
  reequipPhase?: number;
  /** § Equipment: the dwarves in no squad who still hold a squad's kit to hand in, by id (T-1515); absent when none, and in older saves. */
  kitOwed?: EntityId[];
  /** § Squads, a breach: the tiles of the doors broken in, by index; absent when none, and in older saves. */
  brokenDoors?: TileIndex[];
  /** § Melee resolution, The charge: each creature with a charging attack and a target, and its run, by id; absent when none, and in older saves. */
  charges?: [EntityId, ChargeRun][];
  /** § Squads, up for a raid: the raid in view on the map; absent when none, and in older saves (its first tick is the alarm). */
  raid?: RaidWatch;
  /** § Squads, a foe inside the doors: who is in and since when; absent when nobody is, and in older saves. */
  inside?: FoesInside;
  /** § Squads, one of theirs is fought: each squad that is called, by id; absent when none, and in older saves. */
  calls?: [EntityId, SquadCall][];
}
