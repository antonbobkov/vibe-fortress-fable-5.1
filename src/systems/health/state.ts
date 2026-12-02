/**
 * Health system persistent state: `04-implementation/schemas/system-state.md` § HealthState.
 */

import type { RngState } from '@core/rng';
import type { EntityId } from '@core/types';

export interface HealthStateV1 {
  stateVersion: 1;
  wounded: EntityId[];
  hospitals: EntityId[];
  patientJobs: [EntityId, string[]][];
  /** Failed still-needed wound treatments, retained independently of admission. */
  pendingTreatments?: [EntityId, string[]][];
  /** Creatures held unconscious by a stun, and the tick it ends; absent when none, and in older saves. */
  stunnedUntil?: [EntityId, number][];
  /** The season (`year × 4 + season`) of the last `Frostbitten` alert; absent when none, and in older saves. */
  frostbiteAlerted?: number;
  /** The dwarves that slept on the floor since the last `DayPassed` (their infection chance doubles); absent when none, and in older saves. */
  floorSleepers?: EntityId[];
  /** Each wounded creature's last attacker, the killer named if it dies of its wounds; absent when none, and in older saves. */
  lastAttacker?: [EntityId, EntityId][];
  /** Each patient's hospital tier, which its `PatientHealed` carries; absent when none, and in older saves. */
  lastHospitalTier?: [EntityId, number][];
  rng: RngState;
}
