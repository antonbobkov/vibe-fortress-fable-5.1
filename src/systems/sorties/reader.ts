/** `readers.of('27')`: `02-systems/27-sorties.md` § Interfaces › Reader. */

import type { SizeBand } from '@systems/threats/reader';
import type { Way } from '@systems/worldgen';
import type { GrudgeView } from './grudge';
import type { LostThing } from './grudge-things';
import type { Holders } from './holders';
import type { HeldGood } from './holds';
import type { AwayView, CallIn, SortieCheck, SortieChoice, SortieOrder, SortieView, TaleFight } from './order';
import type { HeardPlace, HeldDwarf, Knowing } from './state';
import type { Civ, EntityId, TileIndex } from '@core/types';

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
  /** Known, a settlement: whose it is. */
  readonly people?: Civ;
  /** Known: the most numerous of its holders, and about how many hold it in all. */
  readonly holder?: { readonly species: string; readonly size: 'one' | SizeBand };
  /** From a fresh scouts' report: the count. */
  readonly holders?: readonly Holders[];
  /** Whole days since the scouts looked it over. */
  readonly scoutedDays?: number;
  /** Nobody holds it now, and the hall knows it: it won there. `season`: from when somebody may (an index of `SEASON_NAMES`), of `year` where that is not this one; absent: nobody ever will. */
  readonly empty?: { readonly season?: number; readonly year?: number; readonly now?: true };
  /** Its people know the hall and do not sleep. */
  readonly wary?: true;
  /** So many fewer hold it than when our last raid came: those it killed, whose place nobody has taken yet. */
  readonly fewer?: number;
  /** A lair whose beast is at the hall now, or on its way home from it: nobody is at home. */
  readonly here?: true;
  /** Of such a lair: when its beast is at home, if nobody drives it off or feeds it before; absent also where nobody can tell. */
  readonly home?: number;
  /** Known: the dearest of its goods; scouted: all of them. */
  readonly goods?: readonly HeldGood[];
  /** What the traders told of it for: one of `RARE_GOODS`. */
  readonly said?: string;
  /** It was the player's own, in an earlier game: when it ended. */
  readonly ended?: number;
  /** Known, an old hall: who lived there and how it fell, a sentence each. */
  readonly story?: readonly string[];
  /** What lies there that was the hall's (§ The grudge book); absent: nothing. */
  readonly ours?: readonly LostThing[];
  /** Scouted: the name of the hall's artifact that its captain has. */
  readonly carries?: string;
  /** A line of the grudge book is open against it; absent: none. */
  readonly owes?: true;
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
  /**
   * Who may hold it by all the hall has been told, each as likely as the others: the count of a fresh scouts' report
   * alone, or else what a place of its kind is at every grain that fits the word for its size. For the trial fights.
   */
  guesses(key: string): readonly (readonly Holders[])[];
  /** What may be sent now: the squads with who of them can go, the hands, the scouts and the animals. */
  choices(): SortieChoice;
  /** What is said of an order before it is given: why it would be refused, what it asks a second yes for, its supplies and days. */
  check(order: SortieOrder): SortieCheck;
  /** The raid that is mustering, away or on its way in; undefined for none. One is out at a time. */
  current(): SortieView | undefined;
  /** What would come of calling in the party that waits in the hills; undefined while none does, or where nobody can step on. */
  callIn(): CallIn | undefined;
  /** Every raid the hall has sent, the oldest first, as the hall knows of them. */
  sent(): readonly SortieView[];
  /** What the fight of a tale is watched from; undefined for one that cannot be watched any more, or never was a fight. */
  taleFight(sortieId: number): TaleFight | undefined;
  /** Where one who is off the map with a raid is, and until when; undefined for anybody else. */
  awayAt(id: EntityId): AwayView | undefined;
  /** Those of the hall whom a people holds, the longest held first. */
  held(): readonly HeldDwarf[];
  /** § What the hall lacks: `RARE_GOODS` ids, those its own rock does not bear first. */
  lacks(): readonly string[];
  /** Where a dwarf or an animal of a raid that is on the map is called to (the muster, the map's edge, home from it), or -1: 10 and 08 walk it there. */
  marchTile(id: EntityId): TileIndex;
  /** What one who is called sees to before setting out: thirst, hunger and rest from these marks on; null for one who is not called. */
  marchNeeds(id: EntityId): Readonly<Record<'thirst' | 'hunger' | 'rest', number>> | null;
  /** Whether the dwarf is one of a raid that has left the depot for the edge of the map. */
  setOut(id: EntityId): boolean;
  /** Whether he is, and is not yet about his place there: who sleeps gets up. */
  rises(id: EntityId): boolean;
  /** § The muster, *Who waits*: the marks from which one who has come, or is out on the way to the edge, eats, drinks and sleeps where he is; null for any other. */
  campNeeds(id: EntityId): Readonly<Record<'thirst' | 'hunger' | 'rest', number>> | null;
  /** Whether one of a raid that gathers is where it is called to: 10 lets a tired one lie down there. */
  waits(id: EntityId): boolean;
  /** The grudge book, the newest line first, struck lines among them. */
  grudges(): readonly GrudgeView[];
  /** The hall's own things that lie in a place, each with the key {@link SortiesSystem.settleGrudges} knows it by. */
  lostAt(key: string): readonly { readonly key: string; readonly thing: LostThing }[];
  /** How many small things were lost that no line names. */
  smallLosses(): number;
}
