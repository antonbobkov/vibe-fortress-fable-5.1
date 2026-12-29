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
