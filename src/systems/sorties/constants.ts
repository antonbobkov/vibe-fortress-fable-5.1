/** `02-systems/27-sorties.md` § Tuning constants. */

/** The kinds of place of this wave and the waves before it are built; the others are drawn and not shown. */
export const PLACE_WAVE_BUILT = 5;
/** How far, in land travel cost, a hall hears of places and may send a party. */
export const SORTIE_REACH = 12;
/** Days on the road for each point of travel cost, one way. */
export const SORTIE_DAYS_PER_COST = 1;
/** § The first cave: it lies so far off, in land travel cost, and its grain is one of the first so many: a little less holds it and lies in it. */
export const FIRST_CAVE_TRAVEL: readonly [number, number] = [3, 5];
export const FIRST_CAVE_GRAINS = 500;
/** § The hold and the neighbours: a hall with no goblin hold, or no steading or grove, this near is given one in a region so many days off, */
export const GIVEN_TRAVEL: readonly [number, number] = [5, 8];
/** a hold only where its own region's peril is this or more. No hold is told of that lies nearer than the first of the two. */
export const GIVEN_HOLD_PERIL = 2;
/** § The lair, *While the beast is out*: days from a great beast's leaving the hall until it is at home. */
export const LAIR_HOME_DAYS = 1;
/** The same: ticks from an order until the party has left, as the send screen reckons who is at the lair first. */
export const LAIR_MUSTER_TICKS = 600;
/** § The lair: the great beasts that do not live alone, and how many are at home. Only one of them ever comes to a hall. */
export const LAIR_HOLDERS: Readonly<Record<string, number>> = { black_hound: 2 };
/** § What the hall knows: of the places with what the hall lacks those this near come before any farther off. */
export const NEWS_NEAR_TRAVEL = 4;
/** From this year on the traders talk of a great beast's lair as of any other place; before it once such a beast has been at the hall. */
export const NEWS_LAIR_YEAR = 3;
/** § Strength: a place no farther off than this has its kind's `near` fewer in it. */
export const NEAR_TRAVEL = 3;
/** A scouts' report tells the count for this many days. */
export const SCOUT_FRESH_DAYS = 28;
/** No great beast has its lair nearer to a hall than this. */
export const LAIR_TRAVEL_LEAST = 2;
/** § What the hall knows, *Who can go*: the traders talk of places to a hall with this many armed dwarves in its squads (*unmeasured*), */
export const NEWS_ARMED = 4;
/** and to any hall from this year on (*unmeasured*). */
export const NEWS_YEAR = 2;
/** A trading people talks of places from this standing. */
export const PLACE_TALK_MIN_STANDING = 0;
/** What a known place shows of its goods: what it was told of for, then the dearest lots. */
export const PLACE_KNOWN_GOODS = 3;
/** § What the hall lacks: the goods worth a walk to a hall that has none, the most wanted first. */
export const RARE_GOODS: readonly string[] = ['flux', 'brimstone', 'iron', 'halite', 'tin', 'silver', 'gold', 'diamond', 'ruby', 'sapphire', 'emerald', 'platinum', 'bismuth', 'zinc'];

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
/** With food or drink left for fewer days than these for those at home, the send screen says for how many. */
export const SORTIE_LARDER_KEEP_DAYS = 14;
/** Days a meal lasts a dwarf, on the road and at home; drinks each has in five days. */
export const SORTIE_MEAL_DAYS = 4;
export const SORTIE_DRINKS_PER_5_DAYS = 2;
export const SORTIE_DAYS_AT_PLACE = 1;
/** The least peril of a hall's region whose passes stay open in winter. */
export const SORTIE_WINTER_PERIL = 3;
/** What a grown dwarf makes at home in a day, in marks: halls of 12 to 50 dwarves gained 3 to 7. The send screen holds a raid's goods against it. */
export const HOME_DAY_WORTH = 5;
/** § What each people does back: so many days nobody takes the place of those our raid killed there. */
export const FALLEN_DAYS = 56;
/** Units of weight a dwarf in its kit carries home, and a grown tame animal of each species that carries. */
export const CARRY_DWARF = 10;
export const BEAST_CARRIES: Readonly<Record<string, number>> = { mule: 30, camel: 40, yak: 25, horse: 20, reindeer: 15 };

/** § The muster. All are to be at the depot after so many days, and at the edge of the map in one more. */
export const MUSTER_DAYS = 2;
export const MARCH_DAYS = 1;
/** One is there within so many tiles of its place; looked at every so many ticks. */
export const MUSTER_REACH = 2;
export const MUSTER_LOOK_TICKS = 10;
/** Who has come once need only be within so many tiles, and so many levels, of his place when they step off. */
export const MUSTER_NEAR = 20;
export const MUSTER_NEAR_LEVELS = 3;
/** One in so many of a party may be missing when the time is up, or be unable to come: the others go without him and without a question. */
export const MUSTER_SPARE = 6;
/** Who is called eats, drinks and sleeps before setting out, from these marks on. Later he does so where he is, a want from its own mark. */
export const MUSTER_NEEDS = { thirst: 40, hunger: 40, rest: 30 } as const;
/** Somebody is missing when the time is up: so many days more the others wait, for the player's word or on it. */
export const MUSTER_WAIT_DAYS = 1;
/** § The fight, sealed. So many ticks after they left its end is written. */
export const SEAL_TICKS = 1200;
/** § Coming home. The runner is so many days ahead, where the walk home is at least this long. */
export const RUNNER_DAYS_AHEAD = 2;
export const RUNNER_MIN_ROAD = 3;
/** They come in when the next foe is still so far off: time to be at the depot before it. */
export const COME_IN_TICKS = 600;
/** § The road, *Calling them in*: with a foe nearer than this to where they left, they go round to the edge farthest from it. */
export const CALL_IN_CLEAR = 20;
/** Days after the day due: the hall worries, one animal comes back alone, and the raid is counted lost. */
export const OVERDUE_DAYS = 3;
export const STRAY_DAYS = 5;
export const LOST_DAYS = 10;
/** The most rolls for infection an open wound gets for the road, one a day. */
export const ROAD_INFECTION_ROLLS = 5;
/** § The taken. Days a held dwarf is hoped for, and until his wounds have healed. */
export const CAPTIVE_DAYS = 112;
export const CAPTIVE_MENDS_DAYS = 20;
/** The chance in a thousand, on the first day of each season, that one of them walks in, and the days he must have been there by then. */
export const CAPTIVE_WALKS_PERMILLE = 100;
export const CAPTIVE_WALKS_AFTER = 14;
/** The kinds of place that sell a dwarf back, the days until they ask, and the price in marks: the least, more for each level of his best skill, and the most. */
export const RANSOM_PLACES: readonly string[] = ['bandit_camp'];
export const RANSOM_ASK_DAYS = 6;
export const CAPTIVE_RANSOM_MIN = 300;
export const CAPTIVE_RANSOM_LEVEL = 30;
export const CAPTIVE_RANSOM_MAX = 600;
/** What they ask for: one of these, an item of a material. */
export const RANSOM_GOODS: readonly (readonly [string, string])[] = [
  ['drink', 'ale'], ['cheese', 'cheese'], ['cloth', 'wool_cloth'], ['cloth', 'flax_cloth'], ['leather_piece', 'leather'], ['bar', 'copper'], ['bar', 'iron'], ['bar', 'silver'], ['bar', 'gold'],
];
/** What one is made to do at each kind of place, or finds to do there. */
export const CAPTIVE_LEARNS: Readonly<Record<string, string>> = { bandit_camp: 'cooking', goblin_camp: 'weaponsmithing', goblin_hold: 'weaponsmithing', settlement: 'animal_care' };
/** The needs he comes home with; from a trading people, who fed him, he brings only the walk. */
export const CAPTIVE_NEEDS = { hunger: 70, thirst: 55, rest: 65, social: 60, comfort: 60 } as const;
export const GUEST_NEEDS = { hunger: 30, thirst: 30, rest: 40, social: 40, comfort: 30 } as const;
/** § The settlement. The days after which a trading people sends home whom it took. */
export const SETTLEMENT_HOLD_DAYS = 28;
/** The chance in a thousand that a freed dwarf of another hall asks to stay. */
export const STRANGER_STAYS_PERMILLE = 600;
/** Years a place stands empty that nobody takes again. */
export const EMPTY_FOR_GOOD = 10_000;
/** The last so many raids are kept with all that their fights can be watched from, and besides them the ones the player keeps, at most so many. */
export const TALES_KEPT = 12;
export const TALES_PINNED_MOST = 24;

/** § The grudge book. The kinds of thing worth remembering, by item category; food, drink, stone and logs are only counted. */
export const GRUDGE_KEPT: readonly string[] = ['weapon', 'armor', 'clothing', 'craft', 'tool', 'furniture', 'container', 'bar/metal', 'stone/gem_cut', 'stone/gem_rough', 'stone/fossil', 'textile/skull'];
/** From this quality a thing is remembered whatever it is worth: a masterwork. */
export const GRUDGE_QUALITY = 5;
/** Goods that raiders, or a flight of our own, left the hall without make a line from this worth together, in marks. */
export const GRUDGE_LEAST_WORTH = 100;
/** The most things one line keeps, the dearest; the rest are only counted. */
export const GRUDGE_THINGS_KEPT = 8;

/** § Old halls. What lies by the bones of the dead there, of these metals, and how well it has kept. */
export const WORN_ARMS: readonly string[] = ['axe', 'short_sword', 'mace', 'spear', 'helm', 'shield'];
export const WORN_METALS: readonly string[] = ['iron', 'bronze'];
export const WORN_QUALITY = 0;
/** The most points of an artifact found there. */
export const OLD_ART_BUDGET = 3;
/** Of a hall of the player's own: the artifacts still there, the kinds of other things, what one is worth at least and all of them at most, in marks. */
export const OWN_ART_MOST = 2;
export const OWN_THINGS_KINDS = 5;
export const OWN_THINGS_LEAST = 25;
export const OWN_THINGS_WORTH = 600;
/** § Barrow fields. The metals of a ring in a mound, each as likely. */
export const GRAVE_RINGS: readonly string[] = ['bronze', 'bronze', 'silver', 'gold'];
/** And how well its things have kept: they are of lesser folk than the lord of a barrow at home (03 § Barrows). */
export const GRAVE_QUALITY = 0;

/** § The old hall, its story: how many lived there, and for how many years. */
export const OLD_FOLK: readonly [number, number] = [18, 90];
export const OLD_YEARS: readonly [number, number] = [12, 240];
