/** `20-trade-and-caravans.md` tuning constants. */
export const CARAVAN_DAY_MIN = 5;
export const CARAVAN_DAY_MAX = 18;
export const CARAVAN_BAN_REP = -50;
export const CARAVAN_BAN_YEARS = 2;
export const WEATHER_SKIP_PERMILLE = 150;
export const MERCHANTS_MIN = 2;
export const MERCHANTS_MAX = 3;
export const GUARDS_BASE = 2;
export const GUARDS_PER_PERIL = 1;
export const PACK_VALUE = 800;
export const CARAVAN_VALUE_BASE = 2500;
export const CARAVAN_VALUE_PER_RENOWN = 150;
export const CARAVAN_VALUE_PER_REP = 20;
export const REQUEST_SHARE = 30;
/** Marks a unit that a good worth nothing counts for in a caravan's draw and requests (20 § Party). */
export const CARAVAN_GOOD_VALUE_MIN = 1;
export const REQUEST_MAX = 8;
/** § Requests: what a request brings, at most: this many of a thing that comes singly, or lots of one that comes in lots. */
export const REQUEST_LOTS_MAX = 3;
/** § Requests: a trader misreads an order this often (permille, once a caravan) and brings it until the request share is spent (*unmeasured*). */
export const REQUEST_MISREAD_PERMILLE = 50;
/** § Requests: how many ways the traders have of saying so. */
export const REQUEST_MISREAD_LINES = 5;
/** § Requests: the stream of how many come and of the misreading, asked for only by a caravan with a request. */
export const REQUEST_STREAM = '20.requests';
export const DEPOT_WAIT_DAYS = 3;
/** Tiles the search for where a caravan's way to the depot breaks visits at most (20 § Movement step 6). */
export const CARAVAN_GAP_SEARCH_TILES = 40000;
export const CARAVAN_STAY_DAYS = 5;
/** A caravan nothing was traded with says it leaves this many days before its stay ends (20 § The session). */
export const CARAVAN_LEAVING_WARN_DAYS = 1;
/** The party kinds whose warning or presence stops a stay's clock (20 § Movement step 4): a raid, a siege, bandits. */
export const RAIDING: readonly string[] = ['raid', 'siege', 'bandits', 'beast'];
/** T-517: a leave's limit, and how long within it a guard keeps fighting. */
export const CARAVAN_LEAVE_DAYS = 2;
export const CARAVAN_GUARD_FIGHT_DAYS = 1;
/** T-1605: days a caravan lies with nobody of it awake before its people come for it (20 § Movement step 4); *unmeasured*. */
export const CARAVAN_GIVE_UP_DAYS = 4;
/** Tiles from the depot at which its guards go for a band sent to wreck it, or a caravan with none packs up (20 § Movement step 5); *unmeasured*. */
export const DEPOT_DEFEND_RADIUS = 6;
export const DEPOT_HAUL_PRIORITY = 3;
/** The `trade` job's priority, above the depot's hauls, so the trader does not wait behind the goods (20 § The session). */
export const TRADE_JOB_PRIORITY = 2;
/** Ticks of walking from the depot beyond which a Broker at a need leaves the trade to another trading dwarf (20 § The session); *unmeasured*. */
export const TRADER_AWAY_TICKS = 200;
export const MERCHANT_MARKUP = 120;
/** § Valuation: percent of its species' value an animal trained for war or the hunt is worth, and one not yet grown (*unmeasured*). */
export const TRAINED_VALUE_PERCENT = 150;
export const YOUNG_VALUE_PERCENT = 50;
/** Percent: a merchant good whose material the site lacks costs this much more (20 § The scarcity price). */
export const SCARCITY_MARKUP = 250;
export const MARGIN_BASE = 15;
export const MARGIN_MIN = 3;
export const MARGIN_PER_SKILL = 0.5;
export const MARGIN_REP_DIVISOR = 20;
export const TRADE_XP = 15;
/** A favour (reputation above 0) fades toward 0 by this much a year; a grudge (below 0) by `REP_DRIFT_GRUDGE_PER_YEAR` (20 § Reputation effects). */
export const REP_DRIFT_FAVOUR_PER_YEAR = 1;
export const REP_DRIFT_GRUDGE_PER_YEAR = 3;
/** `20` § Reputation effects: the day of spring on which one line tells the standings the turn of the year lowered. */
export const STANDING_DAY = 4;
export const GIFT_REPUTATION_CAP = 10;
export const GIFT_REPUTATION_VALUE = 100;
/** The most reputation the trades of one visit give, and the share (percent) of what the caravan brought that earns it (20 § Reputation effects). */
export const TRADE_REPUTATION_CAP = 15;
export const TRADE_REPUTATION_SHARE = 25;
/** § Requests: the least the fortress is taken to afford, in ☼, whatever its last year of trade (*unmeasured*). */
export const REQUEST_AFFORD_MIN = 100;
/** A visit whose goods taken are worth more than this gives at least `TRADE_REPUTATION_BIG_DELTA` (20 § Reputation effects). */
export const TRADE_REPUTATION_BIG = 100;
export const TRADE_REPUTATION_BIG_DELTA = 2;
export const TRADE_XP_VALUE = 1000;
export const EXOTIC_CAGED_PREFERENCE = 200;
export const REPUTATION_MIN = -100;
export const REPUTATION_MAX = 100;

/** `creature-brains.md` § Caravan AI: party decisions every 50 ticks. */
export const CARAVAN_THINK_TICKS = 50;

/** `caravan-goods.md` § Reputation events. */
export const REP_NO_DEPOT = -2;
export const REP_FORTRESS_KILL = -50;
export const REP_CARAVAN_LOST = -10;
/** 20 § Movement step 5: a missile of the fortress's gone astray into a caravan, once a visit, and a member who dies of one, with no ban (*unmeasured*). */
export const REP_STRAY_HIT = -2;
export const REP_STRAY_KILL = -10;
export const REP_BANDIT_KILLED = -1;
export const REP_BANDIT_CAGED = 3;
/** One of a people whom a raid of the hall's let out of a cage and who went home (27 § The freed). */
export const FREED_REP: Readonly<Record<string, number>> = { hillfolk: 10, mountainhome: 2 };
/** 20 § The session: each disliked good offered (wood to the Wildwood), once per item per session. */
export const REP_DISLIKED_GOOD = -2;
/** 20 § Reputation effects: a Hillfolk barrow opened (03 § Barrows), and what they give back, once a barrow, when its goods are (unmeasured). */
export const BARROW_REP = -10;
/** § Reputation effects: a settlement of theirs robbed by a raid of the hall's (27 § The settlement). */
export const SETTLEMENT_REP = -40;
/** `20` § Reputation effects: the Wildwood's standing for old root felled (18 § Great beasts). */
export const OLD_ROOT_REP = -5;
export const BARROW_AMENDS = 5;
/** 20 § The session: the most disliked goods one offer is charged for, so an offer costs at most −6. */
export const REP_DISLIKED_OFFER_STACKS = 3;

/** Unit multipliers in `caravan-goods.md`'s three lists. */
export const CARAVAN_BUNDLE_UNITS: Readonly<Record<string, number>> = {
  easy_meal: 10, fine_meal: 10, raw_meat: 10, cheese: 5, flour: 10,
  seed: 10, plant_food: 20, drink: 20, arrow: 25, brightleaf: 5,
  bandage: 4, splint: 4, chicken: 4, rune_vial: 5,
};

/**
 * Never in any list or request (20 § Never sold), beside deepsilver below `DEEPSILVER_SALE_REP`:
 * item types and materials. Aged and vintage goods are never drawn, since a list names no age.
 */
export const NEVER_SOLD_ITEMS: readonly string[] = ['wyrmscale', 'hollow_ichor', 'giant_skull'];
export const NEVER_SOLD_MATERIALS: readonly string[] = ['star_steel', 'silk_cloth', 'wyrmscale', 'hollow_ichor'];
/** 20 § Trading: the metal a merchant asks about ("Where did you get this?"), once a session. */
export const STAR_STEEL = 'star_steel';
/**
 * 20 § Blasting oil: from this year, a caravan carries one cask of blasting oil with
 * `OIL_CARAVAN_PERMILLE` (about one in six), on its own stream `OIL_STREAM`; of those, one in
 * `1000 / OIL_WAGON_LOST_PERMILLE` lost the cask's wagon on the road and arrives without it.
 */
export const OIL_FROM_YEAR = 3;
export const OIL_CARAVAN_PERMILLE = 167;
export const OIL_WAGON_LOST_PERMILLE = 250;
export const OIL_STREAM = '20.oil';
/** The item a caravan's cask of blasting oil is. */
export const BLASTING_OIL_ITEM = 'blasting_oil';

/** The reputation from which a people brings its rare goods (`caravan-goods.md`, the `Rare` column). */
export const RARE_GOODS_REP = 50;
/** The reputation at which deepsilver is drawn and may be requested. */
export const DEEPSILVER_SALE_REP = 75;
/** `20`: A caravan's chance, permille, of bringing an artifact to sell. */
export const ARTIFACT_TRADE_PERMILLE = 150;
/** `20`: The reputation a caravan with an artifact needs: one good trade. */
export const ARTIFACT_TRADE_REP = 5;
/** `20`: The year from which a caravan may bring one. */
export const ARTIFACT_TRADE_YEAR = 3;
/** `20`: The reputation from which the Mountainhome's old work may also be of `ARTIFACT_TRADE_DEEP_METAL`. */
export const ARTIFACT_TRADE_DEEP_REP = 20;
export const ARTIFACT_TRADE_DEEP_METAL = 'deepsilver';
/** `20` § Meals: the meals a caravan pays in full on one visit, and what it pays for the rest, in percent. */
export const MEALS_FULL_PRICE = 30;
export const MEALS_REST_PERCENT = 50;

/** § Movement, the road held: the days a caravan waits short of the valley before it turns back; § Reputation effects: what clearing its road is worth. */
export const ROAD_WAIT_DAYS = 4;
export const REP_ROAD_CLEARED = 10;

/** `28` § What they say at home: reputation with a guest's people by `GuestGone`'s end, or its kind and end (*unmeasured*); and for one who died here. */
export const GUEST_REP: Readonly<Record<string, number>> = Object.freeze({
  'thane.declined': -2, 'kin.refused': -2, 'kin.sent': -1, hungry: -2, lesson: 1, sold: 3, sat: 2, stayed: 2, took: -2, without: -3, great: 10, fair: 3, poor: -5, fought: 8,
});
export const REP_GUEST_DIED = -5;
