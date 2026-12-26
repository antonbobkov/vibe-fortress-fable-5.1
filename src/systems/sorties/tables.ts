/** The rows of `docs/03-content/places.md`, as 27 reads them. */

import type { Registry } from '@core/registry';
import type { Civ } from '@core/types';

/** One way a kind may lie in a region; what it states must all hold. */
export interface LiesRow {
  readonly volcano?: boolean;
  readonly river?: boolean;
  /** The least deepness. */
  readonly deepness?: number;
  /** The least peril. */
  readonly peril?: number;
  readonly biomes?: readonly string[];
  readonly people?: Civ;
  /** The travel cost to that people's home, least and most. */
  readonly travel?: readonly [number, number];
}

export interface StrengthRow {
  readonly base: number;
  readonly spread: number;
  /** Fixed: thousandths a year. */
  readonly perYear: number;
  readonly max: number;
  /** So many fewer where it lies within `NEAR_TRAVEL`. */
  readonly near?: number;
  readonly morale?: number;
  readonly emptyYears?: number;
  readonly backPercent?: number;
  readonly backMax?: number;
  readonly wary?: boolean;
}

export interface HolderRow {
  readonly species: string;
  readonly number: { readonly n?: number; readonly oneIn?: number; readonly each?: number; readonly perPoint?: number; readonly rest?: boolean };
  readonly onTop?: boolean;
  readonly strength?: number;
  readonly tier?: number;
  readonly grain?: readonly [number, number];
  readonly people?: Civ;
  /** One of 18's roles, and the gear tier it is armed by; absent: a hand-to-hand fighter, or what its species says. */
  readonly role?: string;
  readonly gear?: number;
  /** From this year on. */
  readonly year?: number;
}

export interface PlaceKindRow {
  readonly id: string;
  readonly name: string;
  readonly rumoured: string;
  readonly glyph: string;
  readonly fg: string;
  /** The chance in a thousand that a region it may lie in holds it. */
  readonly permille: number;
  readonly fixed: { readonly trait?: string; readonly ruins?: boolean; readonly beasts?: boolean };
  readonly ground: string;
  readonly offends: readonly Civ[];
  readonly wave: number;
  readonly lies: readonly LiesRow[];
  readonly strength: StrengthRow;
  readonly holders: readonly HolderRow[];
}

/** What a place may hold: an item or an animal by its id, or a sort of good a rule makes. */
export type HoldWhat = 'item' | 'animal' | 'products' | 'arms' | 'captive' | 'stolen' | 'wand' | 'artifact' | 'grave' | 'trophy' | 'took' | 'caravan';

export interface HoldRow {
  readonly kind: string;
  readonly what: HoldWhat;
  readonly goods?: readonly string[];
  readonly materials?: readonly string[];
  readonly ofTheRock?: 'gem' | 'flux' | 'ore';
  readonly count: readonly [number, number];
  readonly permille: number;
  readonly withAbove?: boolean;
  readonly on: string;
  readonly where?: { readonly volcano?: boolean; readonly tier?: number; readonly biome?: string; readonly beast?: string; readonly people?: Civ };
}

export interface PlaceNamesTable {
  readonly first: readonly string[];
  readonly forms: readonly {
    readonly kinds: readonly string[];
    readonly people?: Civ;
    readonly form: string;
    readonly first?: readonly string[];
    readonly second: readonly string[];
  }[];
}

export const placeKinds = (registry: Registry): readonly PlaceKindRow[] => registry.derived<readonly PlaceKindRow[]>('placeKinds');
export const placeKind = (registry: Registry, id: string): PlaceKindRow => {
  const row = placeKinds(registry).find((k) => k.id === id);
  if (row === undefined) throw new Error(`27 sorties: no kind of place "${id}"`);
  return row;
};
export const placeHolds = (registry: Registry): readonly HoldRow[] => registry.derived<readonly HoldRow[]>('placeHolds');
export const placeNames = (registry: Registry): PlaceNamesTable => registry.derived<PlaceNamesTable>('placeNames');

/** What a line of the grudge book is about (`places.md` § The grudge book). */
export type GrudgeKind = 'theft' | 'goblin_loot' | 'bandit_loot' | 'artifact' | 'kin_killed' | 'kin_held' | 'kit_left' | 'body_left' | 'beast_took';
export type GrudgeTaker = 'thief' | 'goblins' | 'bandits' | 'beast';

export interface GrudgeKindRow {
  readonly id: GrudgeKind;
  readonly taker?: GrudgeTaker;
  readonly places: readonly string[];
  readonly years?: number;
}

export const grudgeKinds = (registry: Registry): readonly GrudgeKindRow[] => registry.derived<readonly GrudgeKindRow[]>('grudgeKinds');
