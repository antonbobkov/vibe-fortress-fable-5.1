/**
 * Combat system saved state: `02-systems/16-combat.md` § State.
 */

import type { Alert, EntityId, Tick, TileIndex } from '@core/types';

export interface CombatStateV1 {
  version: 1;
  alert: Alert;
  targets: [EntityId, EntityId][];
  cooldownUntil: [EntityId, Tick][];
  engagements: [EntityId, Tick][];
  /** § Targeting: each creature with a target, that target and the tick its fight last did harm; absent when none. */
  harmless?: [EntityId, EntityId, Tick][];
  unreachableSince?: [EntityId, Tick][];
  threatThrottles?: [EntityId, Tick][];
  /** § Squads, At a doorway: each soldier waiting beside a doorway, the doorway's tile and the tick it began; absent when none. */
  doorwayWaits?: [EntityId, TileIndex, Tick][];
  /** § Squads, At a doorway: the tiles where a door was broken; absent when none. */
  breaches?: TileIndex[];
}
