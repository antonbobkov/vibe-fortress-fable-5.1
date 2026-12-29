import type { ReaderSetLike } from '@core/system';
import type { EntityId, Tick } from '@core/types';

import type { GuestView } from './guests';
import type { TravellerView } from './traveller';

export interface ImmigrationReader {
  cap(): number;
  wavesSoFar(): number;
  lastWave(): { tick: number; count: number } | null;
  /**
   * Whether the evaluation to come (a deferred one, or the next season's), or the one of `at` (a season
   * index and a year), can bring a wave, why not, and whether it is one of Year 1's guaranteed waves.
   */
  eligibility(at?: { season: number; year: number }): { eligible: boolean; reasons: string[]; guaranteed: boolean };
  /** The wave that waits on the road: how many, and the kind of party it waits for (`raid`, `siege`, `bandits`, `ambush`), or `hunters` with the kind and how many there are; null for none. */
  waiting(): { count: number; kind: string; species?: number; n?: number } | null;
  nextEvaluation(): string;
  lastSkipReason(): string | null;
  /** The fortress's wealth and what the next evaluation asks of it: `WEALTH_PER_WAVE × wavesSoFar` less what word of its fine rooms takes off, or 0 for one of Year 1's guaranteed waves and in the spring after a great midwinter feast. */
  wealthBar(): WealthBar;
  /** § Evaluation, Word of a fine room: the rooms newcomers have heard of, the finest first, and how much less wealth each makes them ask. */
  heardOf(): HeardRoom[];
  /** Whether the evaluation to come is the spring after a great midwinter feast, which asks no wealth and less spirit. */
  feastWord(): boolean;
  /** The hall spirit that the evaluation to come asks: `IMMIGRATION_SPIRIT_MIN`, less `FEAST_WORD_SPIRIT` in the spring after a great midwinter feast. */
  spiritAsked(): number;
  /** How many the evaluation to come would bring if it brings a wave; null while it cannot, or for one of Year 1's guaranteed waves (whose size nobody knows). */
  waveToCome(): number | null;
  /** The wealth and the bar at the last skip when it was for wealth; null otherwise, and for an older save. */
  lastSkipWealth(): WealthBar | null;
  /** § The traveller snowed in: who is at the door, by the hearth or on their way out; null for nobody. */
  traveller(): TravellerView | null;
  /** `28`: who else is at the door, in the hall, on the way here or going; null for nobody. */
  guest(): GuestView | null;
  /** `28` § The Thane next door: how many guests the hall is to feast on an evening to come; 0 for none. */
  supperGuests(): number;
  /** `28` § The Thane next door: the tick by which they sit down to it, as things stand; now for none. */
  supperAt(): Tick;
}

export interface HeardRoom {
  readonly zoneId: EntityId;
  readonly type: string;
  /** `grand` or `royal`. */
  readonly tier: string;
  readonly less: number;
}

export interface WealthBar {
  wealth: number;
  need: number;
}

/** What a guest of the hall takes from the stores: the units a day, and the days till they go. */
export interface GuestFare {
  readonly aDay: number;
  readonly days: number;
}

const NO_GUEST: GuestFare = { aDay: 0, days: 0 };

/** § The traveller snowed in, and 28: what a guest takes of the hall's meals or drinks, till they go. */
export function guestFare(readers: ReaderSetLike, part: 'meals' | 'drinks'): GuestFare {
  const reader = readers.has('21') ? readers.of<ImmigrationReader>('21') : null;
  const guest = reader?.traveller() ?? null;
  // 28: whoever else eats here; one visitor at a time.
  const other = guest === null ? reader?.guest?.() ?? null : null;
  if (other !== null && other.phase === 'guest' && other.aDay > 0) return { aDay: other.aDay, days: other.stays };
  if (guest === null || guest.phase !== 'guest' || guest.days <= 0) return NO_GUEST;
  const need = guest.parts.find((p) => p.part === part)?.need ?? 0;
  return need === 0 ? NO_GUEST : { aDay: need / guest.days, days: guest.days };
}

/** The units that guest takes over the next `days` days. */
export function guestTakes(readers: ReaderSetLike, part: 'meals' | 'drinks', days: number): number {
  const { aDay, days: stay } = guestFare(readers, part);
  return aDay * Math.min(stay, days);
}
