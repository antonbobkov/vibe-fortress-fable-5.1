/**
 * The small map of the hall's own raids: what goes into it and what comes out.
 *
 * A pocket is a second, small world on which a party of the hall fights by the game's own rules
 * while the hall goes on. It is a pure function of a {@link PocketInput}, a plain record that
 * holds everything it reads: run again from the same record it is the same fight, whoever runs it,
 * whenever, and however the work is cut into slices. `src/app/pocket.ts` builds and runs it (only
 * the app may put systems together); these are the shapes a system or a screen may hold.
 */

import type { EntityKind } from './entities';
import type { EntityId, Tick, TileIndex } from './types';

export const POCKET_W = 48;
export const POCKET_H = 48;
export const POCKET_LEVELS = 3;
/** At this tick of the fight the party turns for home whatever its state. */
export const POCKET_TURN_TICKS = 2000;
/** At this one the fight stops: who is awake is counted out, the rest are left. */
export const POCKET_MAX_TICKS = 2400;
/** Ticks of a fight worked out in each tick of the hall, so that a day of the hall holds the longest fight. */
export const POCKET_TICKS_PER_HALL_TICK = 2;

/** One entity of the hall that goes along, under its own id, with the save's form of the components that cross. */
export interface CrossingRow {
  readonly id: EntityId;
  readonly kind: EntityKind;
  readonly components: Readonly<Record<string, unknown>>;
}

export interface PocketSquad {
  readonly name: string;
  readonly members: readonly EntityId[];
}

/** What left the gate, copied once. */
export interface PocketParty {
  /** Entity slots below this one are the hall's; the pocket's own creatures and items begin here. */
  readonly firstSlot: number;
  readonly rows: readonly CrossingRow[];
  readonly squads: readonly PocketSquad[];
  /** Those who stay at the edge and fight only what comes at them. */
  readonly hands: readonly EntityId[];
}

/** A holder that is a beast in its den, or one of a people under its captain. */
export type PocketHolder =
  | { readonly kind: 'beast'; readonly species: string; readonly asleep: boolean }
  | { readonly kind: 'raider'; readonly species: string; readonly role: string; readonly gearTier: number; readonly captain: boolean };

export interface PocketInput {
  readonly version: 1;
  /** The fight's own seed; every stream of the pocket comes from it. */
  readonly seed: string;
  readonly ground: { readonly kind: 'cave' | 'stockade'; readonly seed: string };
  /** The hall's clock at the first tick on the place: ticks held by wounds and things stay true. */
  readonly startTick: Tick;
  readonly party: PocketParty;
  readonly holders: readonly PocketHolder[];
  /** The party turns for home when this many of it are down or dead; 0: never. */
  readonly turnBack: number;
}

export type PocketOutcome = 'won' | 'turned_back' | 'lost';

export interface PocketMoment {
  /** Ticks since the party went in. */
  readonly at: number;
  readonly kind: 'woke' | 'first_blood' | 'down' | 'died' | 'holder_died' | 'broke' | 'turned' | 'away';
  readonly who?: EntityId;
  readonly by?: EntityId;
}

/** The end of a fight, sealed. */
export interface PocketResult {
  readonly outcome: PocketOutcome;
  readonly ticks: number;
  /** Party members by what became of them; each is in exactly one list. */
  readonly home: readonly EntityId[];
  readonly left: readonly { readonly id: EntityId; readonly tile: TileIndex }[];
  readonly dead: readonly { readonly id: EntityId; readonly cause: string; readonly tile: TileIndex }[];
  readonly holders: { readonly came: number; readonly dead: number; readonly fled: number; readonly down: number; readonly standing: number };
  readonly moments: readonly PocketMoment[];
  /**
   * Who and what comes home, as they are now. A row with an id of the hall (below `firstSlot`) says how that
   * very entity has changed; any other is a thing picked up there, new to the hall.
   */
  readonly back: readonly CrossingRow[];
  /** The hall's things that did not come home: where each lies, or -1 when it is used up. With `back`, every thing that went is named once. */
  readonly things: readonly { readonly id: EntityId; readonly tile: TileIndex }[];
  readonly digest: string;
}
