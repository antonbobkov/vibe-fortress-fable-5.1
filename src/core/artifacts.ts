/**
 * What the systems that make artifacts say to 13 (`02-systems/13-items-and-storage.md` § Artifacts):
 * types, and one mark of time, everything by content id, so that any system's state may hold a design.
 */

import type { ItemArt } from './components';
import type { EntityId, Tick } from './types';

/** The `fromTick` of an artifact an older hall left in its ruin (`02` § Ruins): it is of no year of this one. */
export const OLDER_THAN_THE_HALL = -1;

/** How an artifact came to be. */
export type ArtifactRoad = ItemArt['road'];
/** How an artifact became the hall's. */
export type ArtifactGain = 'vault' | 'bought' | 'taken' | 'made' | 'regained' | 'found';
/** How one left. One stolen, looted or carried off can come back in a captain's hand (`18`). */
export type ArtifactLoss = 'stolen' | 'looted' | 'carried_off' | 'sold' | 'gifted' | 'destroyed' | 'left_abroad';

/** What a road asks of the generator. */
export interface ArtifactSpec {
  readonly road: ArtifactRoad;
  /** Points of traits. */
  readonly budget: number;
  /** The type, or the list one draw picks it from (a type listed twice is twice as likely). */
  readonly type?: string;
  readonly types?: readonly string[];
  /** The material, or the list one draw picks it from; the word `lesser` is one more draw among `lesser`. */
  readonly material?: string;
  readonly materials?: readonly string[];
  readonly lesser?: readonly string[];
  /** The chance of a quirk where one fits; absent: `QUIRK_PERMILLE`. */
  readonly quirkPermille?: number;
  /** First name words in place of the hall names' (a captain's Gloam prefixes). */
  readonly firstNames?: readonly string[];
  /** A name it already has (a king's relic): none is drawn. */
  readonly name?: string;
}

/** An artifact as drawn, not yet an item. */
export interface ArtifactDesign {
  readonly type: string;
  readonly material: string;
  /** `itemTraits` ids, in the order drawn. */
  readonly traits: readonly string[];
  /** The killer's `killerKinds` id. */
  readonly kind?: string;
  /** The `itemQuirks` id. */
  readonly quirk?: string;
  readonly name: string;
  /** Whose likeness a statue is: the name of one of the hall's dead (`10` § Inspiration). */
  readonly of?: string;
}

/** An artifact apart from its entity: enough to lay it again. */
export interface KeptArtifact {
  design: ArtifactDesign;
  quality: number;
  road: ArtifactRoad;
  fromTick: Tick;
  from?: string;
  floor?: number;
  bearers?: string[];
  kills?: number;
  crafterId?: EntityId;
  /** A channel's gem, by material id. */
  stone?: string;
  /** The stone set in it, by `enchants` id. */
  enchant?: { id: string; tier: number };
}

/** How `items.layArtifact` lays one, beside its design and quality. A {@link KeptArtifact} spreads into it. */
export interface LayOptions {
  /** The new item's flags: `Foreign` in a captain's hand, `Merchant` in a caravan. */
  readonly flags?: number;
  /** Set when it is the hall's at once: `vault`, `made`. */
  readonly how?: ArtifactGain;
  readonly road: ArtifactRoad;
  /** The tick it came to be; absent: now. */
  readonly fromTick?: Tick;
  /** The maker's name, or "a goblin captain". */
  readonly from?: string;
  /** An inspired work's least worth. */
  readonly floor?: number;
  readonly crafterId?: EntityId;
  readonly stone?: string;
  readonly enchant?: { readonly id: string; readonly tier: number };
  readonly bearers?: readonly string[];
  readonly kills?: number;
}
