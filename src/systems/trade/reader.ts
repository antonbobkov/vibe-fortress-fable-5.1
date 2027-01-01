import type { Civ, Edge, EntityId, TileIndex } from '@core/types';
import type { ReputationEntry, TradeRequest, TradeSession } from './state';

export interface TradeReader {
  /**
   * The caravan here or on its way: its depot, and whether a trade was asked for before it reached it
   * (20 § The session). `daysRemaining` counts down its stay at the depot, or, while it waits at the
   * edge (`state` `waiting`, with that `edge`), its wait (§ Movement step 2);
   * `held`: raiders or a great beast hold the clock of its stay at the depot (step 4).
   */
  activeCaravan(): { civ: Civ; state: string; daysRemaining: number; depotId?: EntityId; tradeAsked?: boolean; merchantsDown?: true; held?: true; edge?: Edge } | null;
  schedule(): Readonly<Record<string, string>>;
  /** The next caravan to come, its day and its edge, as 18's goblins learn of it; null with none. Never told to the player. */
  nextDue(): { readonly civ: Civ; readonly tick: number; readonly edge: Edge } | null;
  /** The year in which that people's next caravan is due, in the season {@link schedule} names. */
  dueYear(civ: Civ): number;
  isBanned(civ: Civ): boolean;
  /** The year a people that stays away comes again: 0 while they come, Infinity while the standing is too low for them to come at all. */
  awayUntil(civ: Civ): number;
  reputation(civ: Civ): number;
  reputationLog(civ: Civ): readonly ReputationEntry[];
  marginPercent(civ: Civ): number;
  valuation(civ: Civ, itemId: EntityId): number;
  price(civ: Civ, itemId: EntityId): number;
  /** The reputation a trade that takes goods of that price would add now (20 § Reputation effects). */
  tradeRegard(price: number): number;
  /** The reputation a gift of that valuation would add now, under the caravan's cap (20 § Reputation effects). */
  giftRegard(value: number): number;
  /** A cooked meal, of which a caravan pays only so many in full (20 § Meals). */
  isMeal(itemId: EntityId): boolean;
  /** The meals of ours the caravan here has taken this visit (20 § Meals). */
  mealsTaken(): number;
  /** A merchant good priced at the scarcity price: its material the site lacks (20 § The scarcity price). */
  isScarce(itemId: EntityId): boolean;
  /** A good that people take offence at when it is offered: wood to the Wildwood (20 § The session). */
  dislikes(civ: Civ, itemId: EntityId): boolean;
  /** A good no merchant takes, as goods or as a gift: an ill-omened artifact (20 § Old work). */
  refuses(itemId: EntityId): boolean;
  /** What a request may cost before it comes only once: the fortress's trade of the last year, at least `REQUEST_AFFORD_MIN` (20 § Requests). */
  affordable(): number;
  depotItems(): readonly EntityId[];
  /** Fortress goods still being carried to that depot: its `haul_to_depot` jobs (20 § Moving goods to the depot). */
  depotHauls(depotId: EntityId): number;
  merchantItems(): readonly EntityId[];
  requests(civ: Civ): readonly TradeRequest[];
  lastBrought(civ: Civ): readonly string[];
  /**
   * For each trading civilization, its edge and whether a walker from that edge reaches any of
   * `tiles` (a depot's footprint, built or about to be placed): 20 § Movement step 2.
   */
  caravanReach(tiles: readonly TileIndex[]): readonly { civ: Civ; edge: Edge; reaches: boolean }[];
  /**
   * Where `civ`'s caravan's way to `tiles` breaks (20 § Movement step 6): the tile it reaches
   * nearest them and the tile across the gap on their side; null when it reaches them or the search
   * finds nothing. A caravan of `civ` waiting at its edge searches from where it stands.
   */
  caravanGap(civ: Civ, tiles: readonly TileIndex[]): { readonly tile: TileIndex; readonly depotSide: TileIndex } | null;
  sessionOpen(): boolean;
  session(): TradeSession | null;
}
