/**
 * The port through which 27 has a fight fought. A fight is a second small world, and only the app puts systems
 * together (`src/app/sortie-port.ts`), so the app hands this in; a hall without one (a fixture of this system
 * alone) finds every place empty.
 */

import type { PocketInput, PocketResult } from '@core/pocket';
import type { EntityId, Tick } from '@core/types';
import type { Holders } from './holders';
import type { SortieOrder } from './order';
import type { HeardPlace } from './state';

/** What stepped off the map, and where to: all that a fight's record is made from besides the hall itself. */
export interface Departure {
  readonly order: SortieOrder;
  readonly place: HeardPlace;
  readonly holders: readonly Holders[];
  /** Who went: the fighters, the hands and the animals, ascending. */
  readonly members: readonly EntityId[];
  readonly hands: readonly EntityId[];
  readonly beasts: readonly EntityId[];
  /** How often the hall had been there before. */
  readonly visit: number;
  /** The hall's clock when they come to the place. */
  readonly startTick: Tick;
}

/** One fight under way. */
export interface Fight {
  /** Work it out as far as its tick `tick`; true when it is over. */
  runTo(tick: number): boolean;
  /** The whole of it, and its end. */
  seal(): PocketResult;
}

export interface SortiePort {
  /** The record of the fight they go to, taken while they still stand on the map. It changes nothing. */
  record(departure: Departure): PocketInput;
  open(input: PocketInput): Fight;
}
