/** System 27's saved state: `04-implementation/schemas/system-state.md` § SortiesState. */

import type { Film } from '@core/film';
import type { PocketInput, PocketMarks, PocketResult } from '@core/pocket';
import type { EntityId, Tick, TileIndex } from '@core/types';
import type { GrudgesState } from './grudge';
import type { Holders } from './holders';
import type { HeldGood } from './holds';
import type { SortieOrder, SortieState, SortieTold, SortieView, TaleFight } from './order';
import type { PackedInput } from './record';
import type { TaleLine } from './tale';

/** How well the hall knows a place, the least first. */
export const KNOWINGS = ['rumoured', 'known', 'scouted'] as const;
export type Knowing = (typeof KNOWINGS)[number];

/**
 * Who told of it: a people's traders, the hall's own scouts, or what was carried off there (§ The grudge book); a great
 * beast's `tracks`; the Legends, of a hall of the player's own (`ruin`).
 */
export type PlaceSource = 'traders' | 'scouts' | 'loss' | 'tracks' | 'ruin';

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
  /** A cave's kind of beast, or a lair's great one: a creature id. */
  readonly beast?: string;
  /** A hall of the player's own, of an earlier game in this world: when it ended. */
  readonly ended?: number;
  /** What raids of the hall have changed of its ground; absent: nothing. */
  marks?: PocketMarks;
  /** What lies there. A raid that comes home writes down what it left. */
  goods: readonly HeldGood[];
  known: Knowing;
  /** When the hall last learned something of it. */
  learned: Tick;
  from: PlaceSource;
  /** The traders' people. */
  civ?: string;
  /** The good the traders told of it for, which the hall had none of: one of `RARE_GOODS`. */
  said?: string;
  /** When scouts, or a party that fought there, last looked it over. */
  scouted?: Tick;
  /** How often a party of the hall has gone there to fight; absent: never. */
  visits?: number;
  /** Its people have seen a party of the hall's and know that it may come again (places.md, `wary`); absent: no. */
  wary?: true;
  /** A place whose people come back stronger: how often the hall has taken it; absent: never. */
  taken?: number;
  /** Nobody holds it before this tick: the hall has won there. */
  emptyUntil?: Tick;
  /** A lair whose beast has been at the hall and left it: when it is at home again; absent: it never was here, or was slain. */
  backAt?: Tick;
  /** Those the hall's raids killed there, for whom nobody has come yet; absent: none. */
  fallen?: readonly Fallen[];
}

/** The dead of one raid at a place, missing there from the day the hall's party was home until others come. */
export interface Fallen {
  readonly from: Tick;
  readonly until: Tick;
  readonly slain: readonly Holders[];
}

/** Why an order was called off: the player's word, too few who came, a hostile party, no supplies left, no way off the map, nothing left to go over a hold's wall with. */
export type CancelWhy = 'player' | 'too_few' | 'threat' | 'short_supplies' | 'no_way' | 'no_way_in';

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
  /** When its state began. */
  since: Tick;
  /** While they are on the map and called: where each of them is to stand. */
  stands?: [EntityId, TileIndex][];
  /** Who has come to where they gather now, the depot or the edge, ascending: he has come, wherever he is by now; absent: nobody. */
  gathered?: EntityId[];
  /** When the time is up, where the player has given them longer; absent: after `MUSTER_DAYS` or `MARCH_DAYS`. */
  until?: Tick;
  /** Since when the player is asked whether to go without who is missing; absent: not asked. */
  asked?: Tick;
  /** Those of the order who stayed at home by the player's word, ascending; absent: nobody. */
  stayed?: EntityId[];
  /** The tile of the map's edge they leave by and come home by. */
  gate?: TileIndex;
  left?: Tick;
  due?: Tick;
  /** The beast of the lair they went to was out as they left: who is at home is seen when they come there. Absent: it was not, or they have come. */
  out?: true;
  /** When they came to such a lair, from which the fight's clock runs; absent: from `left`. */
  came?: Tick;
  /** What the fight is fought from, copied as they left; absent for scouts and for a place nobody held. */
  input?: PocketInput;
  /** Its end, sealed a day after they left. The hall has not heard of it before `told`, `runner` or `overdue` says so. */
  result?: PocketResult;
  /** The hall's empty cages they took along for what is to come home alive; absent: none. */
  cages?: EntityId[];
  /** The film of the fight, from its seal until the tale is told. */
  film?: Film;
  runner?: NonNullable<SortieView['runner']>;
  overdue?: true;
  /** The player called them in from the hills while there was a foe about; absent: no. */
  called?: true;
  /** The animal that came back alone. */
  stray?: EntityId;
  told?: SortieTold;
  /** As it was told in the hall, for good; absent: scouts, and one not told of yet. */
  tale?: TaleLine[];
  /** When they went in, from the day the tale is told: the record knows it no longer once it is forgotten. */
  fought?: Tick;
  /** From `told` on, in place of `input` and `result`: what the fight can be watched from, for the last `TALES_KEPT` and the pinned; and the digest it must come to. */
  fight?: { record: PackedInput; digest: string; film?: NonNullable<TaleFight['film']> };
  /** The player keeps this tale's fight. */
  pinned?: true;
}

/** One of the hall's in the cage of a people (§ The taken). */
export interface HeldDwarf {
  readonly id: EntityId;
  /** `placeKey`. */
  readonly place: string;
  readonly sortieId: number;
  /** When the hall was told of it. */
  readonly since: Tick;
  /** The squad he was in; he has his place again if there is one. */
  readonly squad?: EntityId;
  readonly gate?: TileIndex;
  /** What is asked for him; absent: nothing yet, or never. */
  ransom?: { readonly good: string; readonly material: string; readonly count: number; readonly asked: Tick };
  /** He is on his way, and when he is at the gate. */
  due?: Tick;
  how?: 'bought' | 'freed' | 'walked' | 'sent';
  /** What he had in his hand, which they keep; absent: nothing, or nobody wrote it down. */
  readonly arm?: string;
}

export interface SortiesStateV1 {
  stateVersion: 1;
  /** Every raid ordered, the oldest first; absent: none. */
  sorties?: Sortie[];
  /** Those a people holds, the longest held first; absent: nobody. */
  held?: HeldDwarf[];
  /** By the order they were heard of; absent: none. */
  places?: HeardPlace[];
  /** The grudge book; absent: nothing was ever written in it. */
  grudges?: GrudgesState;
}
