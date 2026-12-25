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
