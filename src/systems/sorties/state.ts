/** System 27's saved state: `04-implementation/schemas/system-state.md` § SortiesState. */

import type { EntityId, Tick } from '@core/types';
import type { HeldGood } from './holds';
import type { SortieOrder, SortieState } from './order';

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

/** A raid of the hall's own, from its order to its end. */
export interface Sortie {
  readonly id: number;
  readonly order: SortieOrder;
  state: SortieState;
  readonly ordered: Tick;
  /** Who goes: the fighters or the scouts, ascending; the hands and the animals are the order's. */
  members: EntityId[];
  hands: EntityId[];
  beasts: EntityId[];
  /** Meals and drinks for the road. */
  supplies: { meals: number; drinks: number };
  left?: Tick;
  due?: Tick;
}

export interface SortiesStateV1 {
  stateVersion: 1;
  /** Every raid ordered, the oldest first; absent: none. */
  sorties?: Sortie[];
  /** By the order they were heard of; absent: none. */
  places?: HeardPlace[];
}
