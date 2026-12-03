/**
 * Combat system saved state: `02-systems/16-combat.md` § State.
 */

import type { Alert, EntityId, Tick } from '@core/types';

export interface CombatStateV1 {
  version: 1;
  alert: Alert;
  targets: [EntityId, EntityId][];
  cooldownUntil: [EntityId, Tick][];
  engagements: [EntityId, Tick][];
  /**
   * § Targeting: each creature with a target, that target, the tick its fight last did harm and, when
   * different, the tick its own blow last did (T-871; absent in older saves: the same); absent when none.
   */
  harmless?: ([EntityId, EntityId, Tick] | [EntityId, EntityId, Tick, Tick])[];
  unreachableSince?: [EntityId, Tick][];
  threatThrottles?: [EntityId, Tick][];
}
