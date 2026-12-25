/** System 27's saved state: `04-implementation/schemas/system-state.md` § SortiesState. */

import type { Tick } from '@core/types';
import type { HeldGood } from './holds';

/** How well the hall knows a place, the least first. */
export const KNOWINGS = ['rumoured', 'known', 'scouted'] as const;
export type Knowing = (typeof KNOWINGS)[number];

/** Who told of it: a people's traders, or the hall's own scouts. */
export type PlaceSource = 'traders' | 'scouts';

/**
 * A place the hall has heard of. It keeps all that makes it itself, so that no later change of the
 * tables, and no kind of place switched on, changes a place a hall has been told of.
 */
export interface HeardPlace {
  readonly kind: string;
  readonly region: number;
  readonly grain: number;
  readonly name: string;
  /** Land travel cost from the hall. */
  readonly travel: number;
  /** A cave's kind of beast: a creature id. */
  readonly beast?: string;
  readonly goods: readonly HeldGood[];
  known: Knowing;
  /** When the hall last learned something of it. */
  learned: Tick;
  from: PlaceSource;
  /** The traders' people. */
  civ?: string;
  /** When scouts last looked it over. */
  scouted?: Tick;
}

export interface SortiesStateV1 {
  stateVersion: 1;
  /** By the order they were heard of; absent: none. */
  places?: HeardPlace[];
}
