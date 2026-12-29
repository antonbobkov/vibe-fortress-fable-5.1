/**
 * The order for a raid of the hall's own, and what is said of it before it is given:
 * `02-systems/27-sorties.md` § The order. These are the shapes; the rules are in `rules.ts`.
 */

import type { RejectReason } from '@core/command-types';
import type { Film } from '@core/film';
import type { PocketInput, PocketMeans, PocketOutcome, PocketResult, PocketTaking } from '@core/pocket';
import type { Civ, Edge, EntityId, Tick, TileIndex } from '@core/types';
import type { TaleLine } from './tale';

/** How a party goes in; `scout`: one or two go to look and nobody goes in. */
export const SORTIE_WAYS = ['storm', 'sneak', 'scout'] as const;
export type SortieWay = (typeof SORTIE_WAYS)[number];

/** When the party turns for home: at the first of it down, at a third, at half, or never. */
export const TURN_BACKS = ['first', 'third', 'half', 'never'] as const;
export type TurnBack = (typeof TURN_BACKS)[number];

/** The whole order, sealed at the gate: the fields of `SendSortie`. */
export interface SortieOrder {
  /** `placeKey`. */
  readonly place: string;
  readonly way: SortieWay;
  /** One or two squads, whole; none for scouts. */
  readonly squads: readonly EntityId[];
  /** The one or two who go to scout; empty for a raid. */
  readonly members: readonly EntityId[];
  /** Up to two who go along and do not fight unless they must. */
  readonly hands: readonly EntityId[];
  /** Up to four grown tame animals that carry. */
  readonly beasts: readonly EntityId[];
  /** Up to three goods to take first, as the place's goods name them. */
  readonly first: readonly string[];
  readonly turnBack: TurnBack;
  /** The confirmations given (`SortieConfirmation.id`). */
  readonly confirmed: readonly string[];
}

/** Why somebody of a chosen squad does not go. */
export type StaysWhy = 'child' | 'hurt' | 'mood' | 'idea' | 'caged' | 'away';

/**
 * Why one who is called is not there: he cannot go (`StaysWhy`), or is dead; he sleeps, eats or drinks first; has a foe
 * before him (`foe`), keeps to the shelter while the alarm stands, is on the way, or has his hands full.
 */
export type MissingWhy = StaysWhy | 'dead' | 'sleeps' | 'eats' | 'drinks' | 'foe' | 'shelter' | 'walks' | 'busy';

/** Who of a party that is called has come, and who has not. */
export interface Muster {
  readonly here: readonly EntityId[];
  readonly missing: readonly { readonly id: EntityId; readonly why: MissingWhy; /** He had come, and is gone again. */ readonly came?: true }[];
  /** The time is up and somebody is missing: the player is asked, and with no answer it is called off then. */
  readonly asks?: Tick;
}

/** One reason the order would be refused, with the numbers its line names. */
export interface SortieRefusal {
  readonly reason: RejectReason;
  /** `home_floor`: the grown dwarves who would stay; `out_of_reach`: the days each way; `short_supplies`: what lies in the hall. */
  readonly n?: number;
  /** `short_supplies`: what is needed, and of what. */
  readonly needs?: number;
  readonly what?: 'meals' | 'drinks';
  /** `one_out`: the place the other party is out for. */
  readonly place?: string;
  /** `too_few`: who of the chosen can go. */
  readonly ids?: readonly EntityId[];
  /** `threat_near`: the kind of 18's party. */
  readonly kind?: string;
}

/**
 * A second yes the order owes. `artifact:<item id>`: the artifact goes with who bears it, and stays where he falls.
 * `robs:<people>`: the place is a settlement of a people that trades with the hall; `standing`, what they think of it now, and
 * what they will.
 */
export type SortieConfirmation = { readonly id: string; readonly given: boolean } & (
  | { readonly kind: 'artifact'; readonly itemId: EntityId; readonly dwarfId: EntityId }
  | { readonly kind: 'robs'; readonly civ: Civ; readonly standing: { readonly now: number; readonly after: number } }
);

/** Meals or drinks for the road: what the order takes, what lies in the hall, and for how many whole days the rest is enough for those at home, a guest among them. */
export interface SupplyCount {
  readonly needs: number;
  readonly has: number;
  readonly left: number;
}

/** All that is said of an order before it is given. `SendSortie` refuses with the first of `refusals`. */
export interface SortieCheck {
  readonly refusals: readonly SortieRefusal[];
  readonly confirmations: readonly SortieConfirmation[];
  /** Who goes: the fighters (or the scouts), ascending. */
  readonly goes: readonly EntityId[];
  /** Who of the chosen squads does not, and why. */
  readonly stays: readonly { readonly id: EntityId; readonly why: StaysWhy }[];
  /** Grown dwarves left at home. */
  readonly home: number;
  readonly days: { readonly out: number; readonly there: number; readonly home: number; readonly total: number };
  /** The tick it is due home, if it left now. */
  readonly due: Tick;
  readonly supplies: { readonly meals: SupplyCount; readonly drinks: SupplyCount };
  /** At a hold whose people are at home: how they are through its wall. Absent elsewhere, and where they have nothing to go over it with. */
  readonly means?: PocketMeans;
  /** What dwarves and animals can carry home, in units of weight. */
  readonly room: number;
  /** The worth of what they wear and hold, in marks. */
  readonly kitWorth: number;
}

/** What may be chosen from. */
export interface SortieChoice {
  readonly squads: readonly {
    readonly id: EntityId;
    readonly name: string;
    readonly goes: readonly EntityId[];
    readonly stays: readonly { readonly id: EntityId; readonly why: StaysWhy }[];
  }[];
  /** Grown and fit and in no squad, ascending: the hands, and with the squads' members the scouts. */
  readonly hands: readonly { readonly id: EntityId; readonly as: readonly HandRole[] }[];
  readonly scouts: readonly EntityId[];
  readonly beasts: readonly { readonly id: EntityId; readonly species: string; readonly carries: number }[];
  /** Grown dwarves at home now. */
  readonly adults: number;
}

/** What a hand is good for on the road: it has some of the skill. */
export type HandRole = 'medic' | 'miner' | 'handler';

/**
 * `mustering`: to the depot; `leaving`: to the map's edge; `away`; `waiting`: home but for a battle on the map;
 * `returning`: from the edge to the depot. Then it is over: `home`, `lost` or `cancelled`.
 */
export type SortieState = 'mustering' | 'leaving' | 'away' | 'waiting' | 'returning' | 'home' | 'lost' | 'cancelled';

/** A raid as the hall knows it: nothing of how it went until the hall has been told. */
export interface SortieView {
  readonly id: number;
  readonly order: SortieOrder;
  readonly state: SortieState;
  /** Who goes: the fighters or the scouts, the hands and the animals. */
  readonly members: readonly EntityId[];
  readonly hands: readonly EntityId[];
  readonly beasts: readonly EntityId[];
  readonly supplies: { readonly meals: number; readonly drinks: number };
  readonly ordered: Tick;
  /** While it is on the map and called. */
  readonly muster?: Muster;
  /** Those of the order who stayed at home by the player's word; absent: nobody. */
  readonly stayed?: readonly EntityId[];
  /** When the last of it stepped off the map. */
  readonly left?: Tick;
  /** When it is due home. */
  readonly due?: Tick;
  /** `due` is past by `OVERDUE_DAYS`. */
  readonly overdue?: true;
  /** What the runner said: whether the place is taken or they were in and out again (absent from an older save), and who of the party is hurt or dead. */
  readonly runner?: { readonly tick: Tick; readonly id: EntityId; readonly outcome?: 'won' | 'slipped_out' | 'dead_lie' | 'empty'; readonly hurt: readonly EntityId[]; readonly dead: readonly EntityId[]; /** Absent: nobody. */ readonly taken?: readonly EntityId[] };
  /** How it went, once the hall has been told. */
  readonly told?: SortieTold;
  /** The tale of it, from the same day on; none of scouts. */
  readonly tale?: SortieTale;
}

/** § The road, *Calling them in*: what the player is told before he does it. */
export interface CallIn {
  readonly sortieId: number;
  /** The tile of the edge they would step on at. */
  readonly tile: TileIndex;
  readonly edge: Edge;
  /** Who would step on: the dwarves, and the animals. */
  readonly dwarves: readonly EntityId[];
  readonly beasts: number;
  /** Of the dwarves, those with a wound, and of these the senseless. */
  readonly hurt: number;
  readonly senseless: number;
  /** The enemies on the map that can be seen, and how many tiles the nearest is from there; absent: none is seen. */
  readonly foes?: { readonly seen: readonly EntityId[]; readonly tiles: number };
  /** With none on the map: when the one that is on its way is here, and by which edge. */
  readonly coming?: { readonly tick: Tick; readonly edge: Edge };
}

/** A raid as it was told in the hall. */
export interface SortieTale {
  readonly lines: readonly TaleLine[];
  /** When they went in; none where nobody was. */
  readonly fought?: Tick;
  /** Its fight can still be watched. */
  readonly watch: boolean;
  /** The player keeps it. */
  readonly pinned: boolean;
}

/** What a fight is watched from: its record, and the digest it came to. */
export interface TaleFight {
  readonly input: PocketInput;
  readonly digest: string;
  /** The fight as it was seen, and its end. Absent: one from before there were films, which has to be fought again. */
  readonly film?: { readonly film: Film; readonly end: FilmedEnd };
}

/** What a tale's screen has to know of a fight's end besides its film. */
export type FilmedEnd = Pick<PocketResult, 'outcome' | 'ticks' | 'going' | 'moments' | 'takings' | 'dead' | 'digest'> & { /** Those whom the people of the place keep; absent: nobody, or a film from before it was kept. */ readonly caged?: readonly EntityId[] };

/** `empty`: nobody held the place; `looked`: scouts. */
export type SortieOutcome = PocketOutcome | 'looked' | 'dead_lie';

export interface SortieTold {
  readonly outcome: SortieOutcome;
  readonly tick: Tick;
  /** Who came home, who is dead, and the animals that came home. */
  readonly home: readonly EntityId[];
  readonly dead: readonly EntityId[];
  readonly beasts: readonly EntityId[];
  /** Whom a people has in its cage; absent: nobody. */
  readonly taken?: readonly EntityId[];
  /** Those of ours held there whom this raid brought home; absent: nobody. */
  readonly freed?: readonly EntityId[];
  /** What they brought, by good, what they were to take first first; absent: nothing. */
  readonly takings?: readonly PocketTaking[];
}

/** Where one who is not on the map is. */
export interface AwayView {
  readonly sortieId: number;
  readonly place: string;
  /** When they are due home; of one held there, when he is given up. */
  readonly until: Tick;
  /** He is in its cage. */
  readonly held?: true;
}
