/** `21-immigration.md` tuning constants. */
export const IMMIGRATION_SPIRIT_MIN = 55;
/** 21 § Evaluation: how much less spirit is asked in the spring after a great midwinter feast (*unmeasured*). */
export const FEAST_WORD_SPIRIT = 5;
/** 21 § Evaluation: a hall below this many dwarves (a founding party) calls its kin whatever its spirit, and a wave makes it up to this many. */
export const KIN_POPULATION = 7;
export const IMMIGRATION_PERMILLE = 700;
export const REP_PERMILLE_PER_POINT = 2;
export const WEALTH_PER_WAVE = 2000;
export const GUARANTEED_SIZE_MIN = 2;
export const GUARANTEED_SIZE_MAX = 4;
export const IMMIGRANT_BASE = 2;
export const WEALTH_PER_IMMIGRANT = 3000;
export const SPIRIT_SIZE_STEP = 2;
export const REP_PER_IMMIGRANT = 25;
export const WAVE_MAX = 12;
export const COVERAGE_SKILL = 5;
export const UNCOVERED_WEIGHT = 2;
export const PEASANT_PERMILLE = 200;
export const PRIMARY_MIN = 2;
export const PRIMARY_MAX = 7;
export const FAMILY_PERMILLE = 300;
export const CHILDREN_MAX = 2;
export const PET_PERMILLE = 150;
export const TOOL_STOCK_MIN = 2;
/** 21 § Composition, step 6: the metal of the pick or axe an immigrant brings when the fortress is short. */
export const IMMIGRANT_TOOL_METAL = 'iron';
export const ARRIVAL_INTERVAL_TICKS = 20;
/** 21 § Arrival: the party kinds newcomers wait for, on the map or warned of; an ambush counts once it has sprung. */
export const WAVE_WAITS_FOR: readonly string[] = ['raid', 'siege', 'bandits'];
/** 21 § Arrival: the longest a wave waits on the road before it comes in whatever is about (*unmeasured*). */
export const WAVE_WAIT_DAYS = 14;
/** 21 § Arrival, Hunters on the way: the longest a wave waits for what hunts near its way in (*unmeasured*). */
export const HUNTER_WAIT_DAYS = 3;
/** How near the way in, on open ground, what hunts dwarves is in the way of newcomers, and within how many levels (*unmeasured*). */
export const HUNTER_TILES = 20;
export const HUNTER_LEVELS = 4;
/** `ImmigrantsWaiting.kind` of a wave that waits for them. */
export const HUNTERS = 'hunters';
/** How long a wave finds no way in before the player is told: a gate shut for an alarm opens again sooner. */
export const WAVE_SHUT_OUT_TICKS = 600;
export const FINE_INDEX = 2;
/** 21 § Arrival, Their work: a hall with fewer grown dwarves than this needs every hand for everything (*unmeasured*). */
export const TRADES_FROM_ADULTS = 20;
/** 21 § Arrival, Their work: what every newcomer does. Hunting has a rule of its own: who never shot a bow does not hunt. */
export const PLAIN_LABORS: readonly string[] = ['hauling', 'cleaning', 'construction', 'farming', 'hunting'];
export const POPULATION_CAP_MIN = 20;
export const POPULATION_CAP_MAX = 200;
/** `21` Composition: related skill 1..3, child age 3..11, equal dog/cat draw. */
export const SECONDARY_MIN = 1;
export const SECONDARY_MAX = 3;
export const CHILD_AGE_MIN = 3;
export const DOG_PERMILLE = 500;

/** Key professions from 21 Composition, using their primary and related skill ids. */
export const KEY_PROFESSIONS = [
  { id: 'miner', primary: 'mining', secondary: 'pick', tool: 'pick' },
  { id: 'farmer', primary: 'farming', secondary: 'herbalism' },
  { id: 'woodcutter_carpenter', primary: 'woodcutting', secondary: 'carpentry', tool: 'axe' },
  { id: 'mason', primary: 'masonry', secondary: 'building' },
  { id: 'brewer', primary: 'brewing', secondary: 'farming' },
  { id: 'cook', primary: 'cooking', secondary: 'butchery' },
  { id: 'smith', primary: 'weaponsmithing', secondary: 'smelting' },
  { id: 'soldier', primary: 'axe', secondary: 'armor_use' },
  { id: 'medic', primary: 'medicine', secondary: 'herbalism' },
  { id: 'hunter', primary: 'hunting', secondary: 'crossbow', tool: 'crossbow' },
  { id: 'mechanic', primary: 'mechanics', secondary: 'building' },
  { id: 'weaver', primary: 'weaving', secondary: 'clothesmaking' },
  // The craft professions whose main skill at COVERAGE_SKILL brings a workshop (12 § Studies, Brought).
  { id: 'crafter', primary: 'crafting', secondary: 'masonry' },
  { id: 'potter', primary: 'pottery', secondary: 'crafting' },
  { id: 'gem_cutter', primary: 'gem_cutting', secondary: 'crafting' },
  { id: 'butcher', primary: 'butchery', secondary: 'tanning' },
  { id: 'animal_trainer', primary: 'animal_training', secondary: 'animal_care' },
  { id: 'leatherworker', primary: 'leatherworking', secondary: 'tanning' },
] as const;
/** `21` § Evaluation: what word of a great midwinter feast adds to the spring's chance of a wave, permille, and to its size (*unmeasured*). */
export const FEAST_WORD_PERMILLE = 200;
export const FEAST_WORD_SIZE = 2;
/** `21` § Evaluation, Word of a fine room: the marks less that the next wave asks for a room of this tier (*unmeasured*). */
export const ROOM_WORD: Readonly<Record<string, number>> = Object.freeze({ grand: 500, royal: 1500 });
/** `21` § Evaluation: the rooms word goes round of, the best of each; the best room of any other kind is the third. */
export const ROOM_WORD_HALLS: readonly string[] = ['dining_hall', 'hearth_hall'];

/** `21` § The traveller snowed in: the first winter one may come (year 1 is the first), and the years from one to the next at the least: one winter in three. */
export const TRAVELLER_FIRST_YEAR = 2;
export const TRAVELLER_REST_YEARS = 3;
/** The chance of one in a winter that may have one, permille (*unmeasured*). */
export const TRAVELLER_PERMILLE = 500;
/** The day of winter from which the first snowfall brings them, drawn, and the last on which it still does. */
export const TRAVELLER_DAY_MIN = 2;
export const TRAVELLER_DAY_MAX = 10;
export const TRAVELLER_LAST_DAY = 16;
/** Hours they wait at the door for an answer. */
export const TRAVELLER_WAIT_HOURS = 24;
/** The hour the hall sits down and they with it. */
export const TRAVELLER_SUPPER_HOUR = 19;
/** What they take of an evening; one who drinks for two takes twice the drink (*unmeasured*). */
export const TRAVELLER_MEALS = 1;
export const TRAVELLER_DRINKS = 1;
/** Evenings running with nothing on the table after which they go on. */
export const TRAVELLER_HUNGRY_DAYS = 3;
/** Evenings after which a flaw is told of. */
export const TRAVELLER_FLAW_DAYS = 4;
/** Within so many tiles of the hearth, east and west and north and south, a vault lies "right under it" in the tale. */
export const TRAVELLER_UNDER_TILES = 5;
export const TRAVELLER_FLAW_PERMILLE = 250;
/** Their level in their trade, and what an evening of it teaches the best of the hall below it (*unmeasured*). */
export const TRAVELLER_SKILL_MIN = 7;
export const TRAVELLER_SKILL_MAX = 10;
export const TRAVELLER_TEACH_XP = 20;
/** Days a leave may take; after them they are gone, unless they lie unconscious. */
export const TRAVELLER_LEAVE_DAYS = 3;
/** The chance that one turned away gets home, permille. */
export const TRAVELLER_HOME_PERMILLE = 700;
/** The peoples they may be of, by weight. */
export const TRAVELLER_CIVS = [['mountainhome', 2], ['hillfolk', 1], ['wildwood', 1]] as const;
/** What they pay with in spring, by weight; only one of the Mountainhome, a dwarf, may stay. */
export const TRAVELLER_PAYS = [['tale', 1], ['mark', 1]] as const;
export const TRAVELLER_DWARF_PAYS = [['stay', 2], ['tale', 1], ['mark', 1]] as const;
/** Why they were on the road, by what they will pay with: a hint for who reads it. */
export const TRAVELLER_WHYS = { tale: ['songs', 'wedding', 'bet'], mark: ['map', 'hills', 'surveyor'], stay: ['hall', 'home', 'road'] } as const;
/** § Tuning: the tiles of the hearth hall nearest the hearth they sit on, another every six hours. */
export const TRAVELLER_SEATS = 6;

/** `28` § When: kin come from the autumn of the first year, makers and Thanes from the second year on, never in winter. */
export const GUEST_FIRST_DAY = 57;
export const GUEST_LATER_YEAR = 2;
/** Days from the end of one visit to the next at the least, and the quiet days before one (*unmeasured*). */
export const GUEST_REST_DAYS = 30;
export const GUEST_QUIET_DAYS = 10;
/** The chance of one on a day that may bring one, permille: so much for each day since anything was asked of the player, and at the most. */
export const GUEST_PERMILLE_A_DAY = 6;
export const GUEST_PERMILLE_MAX = 90;
/** Hours they wait at the door, or a rider for his answer. */
export const GUEST_WAIT_HOURS = 24;
export const GUEST_REMIND_HOURS = 6;
/** Evenings running with nothing on the table after which they go. */
export const GUEST_HUNGRY_DAYS = 2;
/** Days a leave may take. */
export const GUEST_LEAVE_DAYS = 3;
/** Who comes, by weight, of those who can. */
export const GUEST_WEIGHTS = Object.freeze({ kin: 6, mother: 6, maker: 4, thane: 2 } as const);
/** A Thane's in summer. It is 2 in spring, so that over both it is as if it were 4 in each: a Thane comes in no other season but for a day. */
export const GUEST_THANE_SUMMER = 7;

/** `28` § The maker: what a piece that is no artifact is worth at the least to be heard of (*unmeasured*). */
export const MAKER_PIECE_WORTH = 250;
/** Days they stay once they have seen it. */
export const MAKER_LOOK_DAYS = 3;
/** What they offer, percent of its worth, and the least (*unmeasured*). */
export const MAKER_OFFER_PERCENT = 160;
/** The chance that a maker has come to take it, permille; the hour of the night they do; and how near a guard or a dog must be to see to it. */
export const MAKER_THIEF_PERMILLE = 300;
export const MAKER_THIEF_HOUR = 3;
export const MAKER_WATCH_TILES = 8;
/** What the best of the hall in their trade learns of them (*unmeasured*). */
export const MAKER_XP = 200;
export const MAKER_SKILL_MIN = 8;
export const MAKER_SKILL_MAX = 11;

/** `28` § Kin: the days from a death to somebody asking, and the years after which nobody does. */
export const KIN_AFTER_DAYS = 12;
export const KIN_YEARS = 2;
/** Days they wait for a grave, and days they sit by one. */
export const KIN_WAIT_DAYS = 6;
export const KIN_SIT_DAYS = 2;
/** The chance that one of the Mountainhome who found a grave stays, permille (*unmeasured*). */
export const KIN_STAY_PERMILLE = 250;

/** `28` § The captain's mother: the days from his death, and how long no raid is sent for what she was given (*unmeasured*). */
export const MOTHER_AFTER_DAYS = 6;
export const MOTHER_LAST_DAYS = 112;
export const MOTHER_LULL_DAYS = Object.freeze({ bones: 28, earth: 14 } as const);
/** Days a guest looks for a way to what they came for before they give it up. */
export const GUEST_FIND_DAYS = 2;

/** `28` § The Thane next door: days of warning, how many come, the hour, and the days they wait on the road for a quiet one. */
export const THANE_WARN_DAYS = 18;
export const THANE_PARTY = 5;
export const THANE_HOUR = 10;
export const THANE_PUT_OFF_DAYS = 6;
/** The days before it that the log says what is still wanting. */
export const THANE_SOON_DAYS = 3;
/** The hall that is worth a visit, and the tier of dining hall they think well of (*unmeasured*). */
export const THANE_POPULATION = 10;
export const THANE_HALL_TIER = 3;
/** The hours of the feast, of the latest one, and of the leave next morning. */
export const THANE_FEAST_HOUR = 18;
export const THANE_LAST_HOUR = 22;
export const THANE_LEAVE_HOUR = 9;
/** The chance that one of them is left behind under a table the ale of which did not run short, permille (*unmeasured*). */
export const THANE_LEFT_PERMILLE = 350;
/** How near a foe must be for them to put down the cup. */
export const THANE_FIGHT_TILES = 10;
