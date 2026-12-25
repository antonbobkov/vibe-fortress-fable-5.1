/** `readers.of('27')`: `02-systems/27-sorties.md` § Interfaces › Reader. */

import type { SizeBand } from '@systems/threats/reader';
import type { Way } from '@systems/worldgen';
import type { Holders } from './holders';
import type { HeldGood } from './holds';
import type { HeardPlace, Knowing } from './state';

/** A place as the hall may be told of it: what it does not know is not there. */
export interface PlaceView {
  readonly key: string;
  readonly kind: string;
  readonly known: Knowing;
  readonly glyph: string;
  /** A palette colour. */
  readonly fg: string;
  /** Its name; absent from a rumour. */
  readonly name?: string;
  readonly region: number;
  /** Days on the road, one way. */
  readonly days: number;
  readonly way: Way;
  readonly learned: number;
  readonly from: HeardPlace['from'];
  readonly civ?: string;
  /** Known: the most numerous of its holders, and about how many hold it in all. */
  readonly holder?: { readonly species: string; readonly size: 'one' | SizeBand };
  /** From a fresh scouts' report: the count. */
  readonly holders?: readonly Holders[];
  /** Whole days since the scouts looked it over. */
  readonly scoutedDays?: number;
  /** Known: the dearest of its goods; scouted: all of them. */
  readonly goods?: readonly HeldGood[];
}

export interface SortiesReader {
  /** What the hall may be told of the places it has heard of, the nearest first. */
  seen(): readonly PlaceView[];
  /** The same of one place; undefined for one it has not heard of. */
  seenPlace(key: string): PlaceView | undefined;
  /** The places heard of as they truly are, the nearest first: for the fight and the loot, never for a panel. */
  places(): readonly HeardPlace[];
  place(key: string): HeardPlace | undefined;
  /** The strength of a heard-of place now; 0 for one it has not heard of. */
  strength(key: string): number;
  /** Who holds it now, by species. */
  holders(key: string): readonly Holders[];
}
