/**
 * The port through which 27 has a fight fought. A fight is a second small world, and only the app puts systems
 * together (`src/app/sortie-port.ts`), so the app hands this in; a hall without one (a fixture of this system
 * alone) finds every place empty.
 */

import type { Film } from '@core/film';
import type { PocketInput, PocketMeans, PocketResult } from '@core/pocket';
import type { EntityId, Tick } from '@core/types';
import type { SortieOrder } from './order';

/** Who stepped off the map, and where to: all that a fight's record is made from besides the hall itself. */
export interface Departure {
  /** The order, its hands and animals those who came to the muster. */
  readonly order: SortieOrder;
  /** The fighters who went, ascending. */
  readonly members: readonly EntityId[];
  /** Which visit of the hall's to the place this is, from 1. */
  readonly visit: number;
  /** What they took along for the wall of a hold. */
  readonly means?: PocketMeans;
  /** The hall's clock when they come to the place. */
  readonly startTick: Tick;
}

/** One fight under way. */
export interface Fight {
  /** Work it out as far as its tick `tick`; true when it is over. */
  runTo(tick: number): boolean;
  /** The whole of it, and its end. */
  seal(): PocketResult;
  /** What there was to see of it, once it is over (§ The tale, *The film*). Absent: nobody filmed it. */
  filmed?(): Film;
}

export interface SortiePort {
  /** The record of the fight they go to, taken while they still stand on the map. It changes nothing. */
  record(departure: Departure): PocketInput | null;
  /** The same fight, made again as they come to a lair that was empty when they left: who is at home now. Absent: a port that knows no lairs. */
  meets?(input: PocketInput, order: SortieOrder, startTick: Tick): PocketInput;
  open(input: PocketInput): Fight;
}
