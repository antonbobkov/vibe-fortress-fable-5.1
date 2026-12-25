/** `02-systems/27-sorties.md` § Tuning constants. */

/** The kinds of place of this wave and the waves before it are built; the others are drawn and not shown. */
export const PLACE_WAVE_BUILT = 1;
/** How far, in land travel cost, a hall hears of places and may send a party. */
export const SORTIE_REACH = 12;
/** Days on the road for each point of travel cost, one way. */
export const SORTIE_DAYS_PER_COST = 1;
/** A scouts' report tells the count for this many days. */
export const SCOUT_FRESH_DAYS = 28;
/** A trading people talks of places from this standing. */
export const PLACE_TALK_MIN_STANDING = 0;
/** What a known place shows of its goods: the dearest of them. */
export const PLACE_KNOWN_GOODS = 3;

/** The deepness from which cave crawlers come up into a region's caves, and their weight there. */
export const CAVE_CRAWLER_DEEPNESS = 140;
export const CAVE_CRAWLER_WEIGHT = 30;
/** The grain from which a crawlers' cave has a giant cave spider besides. */
export const CAVE_SPIDER_GRAIN = 700;
/** One point of a cave's strength is a beast of this size; a larger one counts for more. */
export const CAVE_BEAST_SIZE = 45;
/** No beast counts for a smaller one than this: a wolf's size. */
export const CAVE_BEAST_LEAST = 35;

/** § The order. The grown dwarves who stay home, whatever is sent; 21's `KIN_POPULATION`. */
export const SORTIE_HOME_FLOOR = 7;
export const SORTIE_MAX_SQUADS = 2;
export const SORTIE_MAX_HANDS = 2;
export const SORTIE_MAX_BEASTS = 4;
export const SORTIE_MAX_FIRST = 3;
export const SCOUTS_MAX = 2;
/** Of the chosen squads, at least this many must be able to go. */
export const SORTIE_MIN_FIGHTERS = 2;
/** Food and drink left for those at home, in days. */
export const SORTIE_LARDER_KEEP_DAYS = 14;
/** Days a meal lasts a dwarf, on the road and at home; drinks each has in five days. */
export const SORTIE_MEAL_DAYS = 4;
export const SORTIE_DRINKS_PER_5_DAYS = 2;
export const SORTIE_DAYS_AT_PLACE = 1;
/** The least peril of a hall's region whose passes stay open in winter. */
export const SORTIE_WINTER_PERIL = 3;
/** Units of weight a dwarf in its kit carries home, and a grown tame animal of each species that carries. */
export const CARRY_DWARF = 6;
export const BEAST_CARRIES: Readonly<Record<string, number>> = { mule: 30, camel: 40, yak: 25, horse: 20, reindeer: 15 };
