import type { Civ, EntityId } from '@core/types';
import type { KeptArtifact } from '@core/artifacts';
import type { RngState } from '@core/rng';
import type { CaravanSchedule } from './schedule';

export interface TradeRequest { itemType: string; material?: string; priority: 1 | 2 | 3 }
export interface OfferLine { itemId: EntityId; count: number }
export interface TradeSession {
  depotId: EntityId;
  traderId: EntityId;
  merchantId: EntityId;
  give: OfferLine[];
  take: OfferLine[];
  woodOffered: EntityId[];
  woodWarning: boolean;
  /** 20 § Trading: an offer of this session has held star steel, and the merchant asked (absent: no). */
  starSteelAsked?: boolean;
}
/** `barrow`: the barrow that changed it (03 § Barrows), by its place in the list; absent for every other reason. */
export interface ReputationEntry { tick: number; civ: Civ; delta: number; reason: string; barrow?: number }

export interface ActiveCaravan {
  partyId: EntityId;
  civ: Civ;
  /** `stranded`: its depot is gone (T-1577), or the way to it is shut, and it waits where it stands for one it can reach. */
  state: 'toDepot' | 'waiting' | 'unload' | 'atDepot' | 'stranded' | 'pack' | 'leave';
  depotId: EntityId;
  edgeTile: number;
  arrivedTick: number;
  stateSince: number;
  merchants: EntityId[];
  guards: EntityId[];
  animals: EntityId[];
  destinations: Record<number, number>;
  goods: EntityId[];
  dead: EntityId[];
  boughtValue: number;
  soldValue: number;
  attacked: boolean;
  lost: boolean;
  giftedThisCaravan?: number;
  /** § Requests: the order its trader misread, told as it stands at the depot (omitted when none, and once told). */
  misread?: { itemType: string; material: string; count: number };
  /** § Reputation effects: the price of what it brought, old work apart, taken as it unloads (absent in older saves: reckoned from what is left). */
  broughtPrice?: number;
  /** § Reputation effects: the reputation this visit's trades have given so far (omitted while none). */
  tradeRegard?: number;
  /** § Meals: the meals of ours it has taken this visit, sold or given (omitted while none). */
  mealsTaken?: number;
  /** A `TradeOpen` sent while the caravan walked to the depot, or while none of its merchants was awake: the trade job is made when it reaches it, or one wakes (omitted while false). */
  tradeAsked?: boolean;
  /** The day-before-leaving alert has been raised for this stay (omitted while false). */
  leavingWarned?: boolean;
  /** On its way from a depot that is gone to another: the ticks of its stay already over (omitted otherwise). */
  stayed?: number;
  /** § Movement step 4: since when its unconscious hold it up: one of them on the way in, all of them at any time (omitted while none do). */
  downSince?: number;
  /** § Movement step 5: the members struck by a missile of the fortress's meant for another, and whose it was (omitted while none). */
  astray?: Record<number, EntityId>;
  /** § Old work: the artifact it brought to sell, until the fortress buys it; `last` the second time (omitted when none). */
  oldWork?: { itemId: EntityId; last?: true };
  /** § Reputation effects: the cages with the hall's caught Hillfolk bandits, which it takes home and does not sell (omitted when none). */
  outlaws?: EntityId[];
}

export interface TradeStateV1 {
  stateVersion: 1;
  schedule: Record<string, CaravanSchedule>;
  activeCaravan: ActiveCaravan | null;
  requests: Record<string, TradeRequest[]>;
  lastBrought: Record<string, string[]>;
  session?: TradeSession | null;
  reputationLog?: ReputationEntry[];
  /** The fortress's trades of the last year: when, and the valuation it gave (omitted while empty). */
  recentTrades?: { tick: number; given: number }[];
  /** § Old work: by civilization, the artifact its last caravan took home unsold and its next brings once more (omitted while empty). */
  heldArtifact?: Partial<Record<Civ, KeptArtifact>>;
  /** § Movement step 4: the peoples whose caravan froze here and now comes in furs: `first` until the first such has come (omitted while empty). */
  furs?: Partial<Record<Civ, 'first' | 'again'>>;
  rng: RngState;
}
