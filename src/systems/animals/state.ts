/**
 * 08 animals' saved state: `04-implementation/schemas/system-state.md` `AnimalsState`, and
 * `02-systems/08-animals-and-domestication.md` § State. Private to the system.
 *
 * Supersets: `dailyDue` (the `DayPassed` seen in step 4 is worked off in 08's own tick, D-089),
 * `provoked` (who attacked whom, which a `neutral` animal fears — 16 fills it in M6) and
 * `cavernTilesStale` (the cached walkable cavern floors, rebuilt on load; D-082).
 */

import type { RngState } from '@core/rng';
import type { Wild } from '@core/components';
import type { EntityId, TileIndex } from '@core/types';
import type { BestiaryKept } from './bestiary';
import type { HartState } from './hart';
import type { HerdAct } from './herd';
import type { PassageDue } from './passage';

export interface SpeciesCount {
  wild: number;
  tame: number;
}

/** An egg waiting in a nest box (`08` § Products). */
export interface EggRecord {
  box: EntityId;
  laidTick: number;
  species: number;
}

export interface AnimalsStateV1 {
  stateVersion: 1;
  initializedCaverns?: number[];
  /** T-545: the tick the last dangerous surface group arrived; omitted when none has (older saves too). */
  lastDangerousTick?: number;
  /** `08` § Products, The camel spits: the day of the last spit's note; omitted while there has been none (older saves too). */
  spatOnDay?: number;
  /** Read from older saves only: until T-1623 the later fauna kept a tick of its own; the later of the two is the spell's. */
  lastFaunaDangerousTick?: number;
  /** `08` § Habits, `nest`: each nest tree and the things in it; omitted when none. */
  hoards?: [TileIndex, EntityId[]][];
  /** `08` § Habits: the day of each species' last note, by species id; omitted when none. */
  actedOnDay?: [string, number][];
  /** `08` § Vermin: the season (year × 4 + season) of each species' last notice, by species id; omitted when none. */
  verminNoticed?: [string, number][];
  /** `08` § Habits, `signal`: each sentry's last call; omitted when none. */
  called?: [EntityId, number][];
  /** `08` § Habits, `signal`: the dangerous animals already called out; omitted when none. */
  calledOut?: EntityId[];
  /** `08` § Habits, `signal`: the due ticks of the war parties told of; omitted when none. */
  heralded?: number[];
  /** `08` § The pale hart: omitted before it is set down (older saves too). */
  hart?: HartState;
  /** `08` § Habits, `herd_response`: the herds running or in a ring; omitted when none. */
  herds?: HerdAct[];
  /** `08` § Habits, `herd_response`: the tick of each species' last run, by species id; omitted when none. */
  herdsRan?: [string, number][];
  /** `08` § Habits, `works_terrain`: the dam tiles that stand; omitted when none. */
  dams?: TileIndex[];
  /** `08` § Habits, `works_terrain`: the tick of each species' last work, by species id; omitted when none. */
  worked?: [string, number][];
  /** `08` § Habits, `passage`: the herds due this season; omitted when none. */
  passages?: PassageDue[];
  /** `08` § Habits, `brings`: each tame animal's errand; omitted when none. */
  errands?: [EntityId, Wild][];
  breedingCaps: [number, number][];
  speciesCounts: [number, SpeciesCount][];
  nestBoxes: EntityId[];
  caged: [EntityId, EntityId][];
  rng: RngState;
  dailyDue: boolean;
  provoked: [EntityId, EntityId][];
  grazedPending: number[];
  /** Tiles whose grazing event has gone out and whose grass 07 has not yet cleared. */
  grazeEmitted?: number[];
  /** Grazer, grass tile and the tick until which the grazer passes over it; omitted in older saves means none. */
  grazeSkips?: [EntityId, number, number][];
  hourlyDue: boolean;
  seasonDue: boolean;
  eggs: [EntityId, EggRecord][];
  /** Products whose job has not been made or finished yet. */
  ready: [string, EntityId][];
  announcedProducts: string[];
  starvingSince: [EntityId, number][];
  starvingAnnounced: [EntityId, number][];
  /** `08` § Pastures and feeding, *Breaking out*: each pasture and the season (year × 4 + season) of its line; omitted when none (older saves too). */
  brokeOutAnnounced?: [EntityId, number][];
  lastTameThink: [EntityId, number][];
  pendingTrain?: [EntityId, 'war' | 'hunting'][];
  pendingTame?: [EntityId, EntityId][];
  /** `08` § Bat roosts: the roosts' drop tiles, in generation order; omitted when the map has none (older saves too). */
  roosts?: TileIndex[];
  /** `08` § Bat roosts: the first roost has been found (`RoostFound`); omitted while it has not. */
  roostFound?: boolean;
  /** `08` § Fliers: the roosts (by index, ascending) whose colony has come; omitted when none (older saves too). */
  colonized?: number[];
  /** `08` § Hives: built hives, ascending; omitted when there are none (older saves too). */
  hives?: EntityId[];
  /** `08` § Hives: each comb lying in a hive, `[comb, hive]` by comb; omitted when none. */
  combs?: [EntityId, EntityId][];
  /** `08` § Bestiary: each species' entry, by species id; omitted while nothing is written (older saves too). */
  bestiary?: [string, BestiaryKept][];
}
