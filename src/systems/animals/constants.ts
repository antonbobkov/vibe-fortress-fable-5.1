/**
 * 08 Animals & domestication tuning constants: every row of
 * `02-systems/08-animals-and-domestication.md` § Tuning constants, verbatim, plus the literals the
 * rules of § Perception and brains, § Wild behavior and § Wild spawning name in prose and the
 * trait hooks of `03-content/regions-biomes-and-traits.md`.
 */

/** Think interval when far from dwarves. */
export const WILD_THINK_TICKS = 10;
/** performance-budget.md § Load shedding rules; only far wild brains (D-210). */
export const WILD_LOAD_SHEDDING_THINK_TICKS = 20;
export const NEAR_DWARF_RADIUS = 20;
export const WANDER_RADIUS = 16;
export const GRAZE_TICKS = 60;
export const TERRITORY_RADIUS = 5;
/** T-446: tiles from the fortress within which a territorial animal keeps no home chunk (*unmeasured*). */
export const TERRITORY_AVOID_RADIUS = 16;
export const FLEE_TICKS = 200;
/** Default flee threshold; defined in 16; species override it with their `flee` column. */
export { FLEE_BLOOD_PERCENT } from '@systems/combat/constants';
export const PREDATOR_HUNGER_DAYS = 3;
export const EAT_CORPSE_TICKS = 300;
/** Consecutive unseen ticks before a held wild attack ends. */
export const ATTACK_PERCEPTION_GRACE_TICKS = 50;
export const WILD_LIFETIME_DAYS = 42;
/** Per species per day when below cap. */
export const SPAWN_PERMILLE = 150;
/** T-545: days after a dangerous surface group arrives in which no other dangerous species rolls to spawn (not on `beastwood`). */
export const DANGEROUS_QUIET_DAYS = 28;
/** Tiles from any dwarf. */
export const SPAWN_MIN_DISTANCE = 25;
/** `08` § Wild herds: a herd's spawn chance a day at weight 100, below its cap (*unmeasured*). */
export const HERD_SPAWN_PERMILLE = 30;
/** `08` § Wild herds: the stream the herds draw on, so the ordinary wild spawning draws as before. */
export const HERDS_STREAM = '08.herds';
/** `08` § Fauna: the stream of the later animals: their arrivals, their brains and the vermin, so every older draw stays where it was. */
export const FAUNA_STREAM = '08.fauna';
/** `08` § Habits: ticks between a forager's looks for a target (each look reads kept lists, never the map; *unmeasured*). */
export const FORAGE_LOOK_TICKS = 100;
/** `08` § Habits: a forager gives up what it set out for after this long (*unmeasured*). */
export const FORAGE_MAX_TICKS = 2400;
/** `08` § Habits: candidates of a class a forager asks 22 about in one look, the nearest first (*unmeasured*). */
export const FORAGE_TRIES = 6;
/** `08` § Habits, `nest`: tiles from its home within which a nest tree is picked (*unmeasured*). */
export const NEST_RADIUS = 24;
/** `08` § Habits, `signal`: ticks between a sentry's looks about it. */
export const SENTRY_LOOK_TICKS = 10;
/** `08` § The pale hart: how often it is looked for, and how far off a dwarf has a sight of it (farther than it lets one come; *unmeasured*). */
export const HART_LOOK_TICKS = 10;
export const HART_SEEN_TILES = 16;
/** `08` § Habits, `signal`: a sentry does not call twice within this (*unmeasured*). */
export const SENTRY_QUIET_TICKS = 600;
/** `08` § Vermin: tiles within which a ratter goes for vermin (*unmeasured*). */
export const RATTER_RADIUS = 10;
/** `08` § Vermin: the largest ratter; a larger one does not fit behind the barrels. */
export const RATTER_MAX_SIZE = 30;
/** `08` § Vermin: one rat in this many a pet kills is left on its dwarf's bed. */
export const RATTER_GIFT_ONE_IN = 3;
/** `08` § Fauna: how near a timid animal notices a wild hunter of the word `stealth`, in place of its perception. */
export const STEALTH_NOTICE_RADIUS = 4;
/** `08` § Habits, `nest`: what a nest sometimes holds that was never the hall's. */
export const NEST_TRINKET = 'ring';
export const NEST_TRINKET_MATERIAL = 'silver';
/** `08` § Products, The camel spits: a milking or shearing of a spitting species ends in a spit this often (*unmeasured*). */
export const SPIT_PERMILLE = 50;
/** `08` § Products, The camel spits: the species that spit. */
export const SPITTING_SPECIES: readonly string[] = ['camel'];
/** Growing-season capacity allowance, measured to hold a shared pasture's grazers through Spring 1 to Autumn 28; winter needs accessible cave moss. */
export const GRASS_PER_GRAZER = 64;
/** `08` § Grazing shrubs: a grazable shrub counts as `1 / SHRUB_GRAZE_WEIGHT` of a grass tile in a pasture's capacity. */
export const SHRUB_GRAZE_WEIGHT = 4;
/**
 * `08` § Pastures and feeding, *Resting* (T-1355): grazers out of their pasture go back once its grass is
 * this much a grazer assigned to it, or half its ground if that is less (*unmeasured*).
 */
export const PASTURE_REST_GRASS = 32;
export const CONDITION_PER_HOUR = 2;
export const CONDITION_PER_GRASS = 25;
/** Days at condition 100 before a grazer dies. */
export const ANIMAL_STARVE_DAYS = 10;
/** Days before its death that a grazer starving in a crate or cage is told of again (*unmeasured*). */
export const SHUT_IN_WARN_DAYS = 3;
/** Per species. */
export const BREEDING_CAP_DEFAULT = 12;
export const BREED_RADIUS = 10;
/** Per eligible female per day. */
export const BREED_PERMILLE = 60;
export const HATCH_DAYS = 12;
export const TRAIN_TICKS = 400;
/** `08` § Training and taming (T-1156): how long a finished animal job waits for an animal that does not come, two hours. */
export const ANIMAL_WAIT_TICKS = 100;
export const TRAIN_BASE_PERMILLE = 300;
/** Per skill level. */
export const TRAIN_PER_SKILL = 35;
export const WAR_ANIMAL_RADIUS = 8;
/** Per cat per season. */
export const ADOPT_PERMILLE = 250;

/** `08` § Fliers: tiles from its roost a roost flier flits by night (*unmeasured*). */
export const FLIT_RADIUS = 8;
/** `08` § Fliers: tiles from its home a crag eagle circles (*unmeasured*). */
export const CIRCLE_RADIUS = 14;
/** `08` § Fliers: levels over the ground a crag eagle circles at (*unmeasured*). */
export const SOAR_LEVELS = 2;
/** `08` § Fliers: a dwarf, a hostile or a carnivore this near (Chebyshev, any level) startles a cave bat (*unmeasured*). */
export const BAT_STARTLE_RADIUS = 4;
/** `08` § Fliers: how long a startled colony flits before it settles again (*unmeasured*). */
export const BAT_STARTLE_TICKS = 300;
/** `08` § Fliers: a flitting bat fouls the floor under it at the end of a flit this often (*unmeasured*). */
export const BAT_GUANO_PERMILLE = 20;
/** `08` § Fliers: tiles (Chebyshev, any level) within which a hungry predator flier picks a quarry it sees (*unmeasured*). */
export const SWOOP_RADIUS = 10;
/** `08` § Fliers: the largest quarry, in percent of the flier's own size (*unmeasured*). */
export const SWOOP_SIZE_PERCENT = 600;
/** `08` § Fliers: a swoop's longest; it ends at its first blow that lands (*unmeasured*). */
export const SWOOP_TICKS = 240;
/** `08` § Fliers: ticks a predator flier circles between swoops (*unmeasured*). */
export const SWOOP_REST_TICKS = 600;
/** `08` § Fliers: swoops a crag eagle makes unfed before it gives up and leaves (*unmeasured*). */
export const SWOOPS_BEFORE_LEAVING = 6;
/** `08` § Fliers: schedule peril steps for each crag eagle more in a group, and in the cap (*unmeasured*). */
export const FLIER_PERIL_STEP = 3;

/** The workshop tag/type used for training and taming animals (`08` § Taming and training). */
export const KENNEL_WORKSHOP = 'kennel';

/**
 * Success probability for training or taming an animal (permille: 0..1000).
 * `08` § Taming: `TRAIN_BASE_PERMILLE + skill × TRAIN_PER_SKILL`.
 */
export function trainingSuccessChance(skill: number): number {
  return Math.max(0, Math.min(1000, TRAIN_BASE_PERMILLE + skill * TRAIN_PER_SKILL));
}

// ---------- literals the rules name in prose ----------

/** `08` § Wild behavior: "`idle` → after a random 20–100 ticks". */
export const IDLE_MIN_TICKS = 20;
export const IDLE_MAX_TICKS = 100;
/** `creature-brains.md` § Animal brain: `sleep` holds for `W.stateUntil = tick + 600`. */
export const SLEEP_TICKS = 600;
/** "`graze` (grazers, if grass in radius 6)". */
export const GRAZE_SEARCH_RADIUS = 6;
/** Ticks a grazer passes over a grass tile whose walk came back unreachable (unmeasured). */
export const GRAZE_SKIP_TICKS = 600;
/** "prey (species with `size < own size × 0.8` …)", in permille of the hunter's size. */
export const PREY_SIZE_PERMILLE = 800;
/** Maximum nearby living pack members contributing to the animal-prey size limit. */
export const PREY_PACK_MAX_MEMBERS = 3;
/** "ignores dwarves unless approached within 3 tiles". */
export const APPROACH_RADIUS = 3;

// ---------- a sleeper and noise (`08` § Wild behavior, `sleep`, T-540; all *unmeasured*) ----------

/** Tiles (Chebyshev, the same level) within which a sleeper hears a noise. */
export const NOISE_RADIUS = 4;
/** Wake chance of an attack on the sleeper itself that misses, is parried or is blocked. */
export const NOISE_MISS_PERMILLE = 600;
/** Wake chance of any attack on another creature, one tile away. */
export const NOISE_FIGHT_PERMILLE = 250;
/** Wake chance of a dwarf in metal armour one tile away, at each listen. */
export const NOISE_DWARF_METAL_PERMILLE = 100;
/** Wake chance of a dwarf in leather or no armour one tile away, at each listen. */
export const NOISE_DWARF_PERMILLE = 30;
/** A sleeper listens for dwarves near it once in this many ticks. */
export const NOISE_LISTEN_TICKS = 10;
/** The share of wild animals, in permille, that are heavy sleepers. */
export const HEAVY_SLEEPER_PERMILLE = 200;
/** T-1623: the share of its harm that a surface animal's blow does to a dwarf in a region of peril 0. */
export const QUIET_REGION_HARM_PERCENT = 50;
/** A heavy sleeper's wake chance from a noise is the ordinary chance divided by this. */
export const HEAVY_SLEEPER_NOISE_DIVISOR = 10;
/** `creature-brains.md` `flee`: "sampled 8 directions × 6 steps". */
export const FLEE_SAMPLE_DIRECTIONS = 8;
export const FLEE_SAMPLE_STEPS = 6;
/** `08` § Perception and brains: "a radius by species (`perception`, default 12)". */
export const DEFAULT_PERCEPTION = 12;
/** `creatures.md`: "Per-species caps per biome are `cap = weight / 5` (rounded up, minimum 2)". */
export const CAP_PER_WEIGHT = 5;
export const CAP_MIN = 2;

// ---------- region trait hooks (`regions-biomes-and-traits.md` § Traits, the `08` hooks) ----------

/** `beastwood`: "wolf and bear groups ×2, caps ×2; all wildlife caps ×1.5". */
export const BEASTWOOD_SPECIES: readonly string[] = Object.freeze(['wolf', 'bear']);
export const BEASTWOOD_SPECIES_FACTOR_PERCENT = 200;
export const BEASTWOOD_ALL_FACTOR_PERCENT = 150;
/** `serene_vale`: "herbivore caps ×2, no wolves, bears, snow leopards". */
export const SERENE_VALE_BANNED: readonly string[] = Object.freeze(['wolf', 'bear', 'snow_leopard']);
export const SERENE_VALE_HERBIVORE_FACTOR_PERCENT = 200;
/** `frostmarrow`: "adds `yak` (wild, tameable, group 2–4) and `snow_leopard` cap +2" (T-445). */
export const FROSTMARROW_YAK = 'yak';
/** The wild yak's spawn weight on a `frostmarrow` map, a percentage of the base rate (*unmeasured*). */
export const FROSTMARROW_YAK_WEIGHT = 20;
export const FROSTMARROW_YAK_GROUP: readonly [number, number] = Object.freeze([2, 4]) as readonly [number, number];
export const FROSTMARROW_SNOW_LEOPARD = 'snow_leopard';
export const FROSTMARROW_SNOW_LEOPARD_CAP_BONUS = 2;
/** `fungal_depths`: "08 and 18: cavern caps ×1.5". */
export const FUNGAL_DEPTHS_CAVERN_FACTOR_PERCENT = 150;

/** `tick-order.md`: "08 animals — every tick (think intervals inside)". */
export const ANIMALS_CADENCE = 1;
export const ANIMALS_PHASE = 0;

/**
 * The `wander` state's safety timeout. `08` § Wild behavior ends a wander "on arrival or timeout"
 * but names no length; `FLEE_TICKS` is the only per-state duration the document gives, and the
 * same value keeps a wandering animal from holding a stale path for ever. docs/02-systems/08-animals-and-domestication.md § Perception and brains.
 */
export const WANDER_TIMEOUT_TICKS = 200;

/**
 * `08` § Pets: "A pet follows its dwarf loosely (within 5 tiles)"; `creature-brains.md` uses the
 * same 5 for `T.petOf and dist(owner) > 5`.
 */
export const PET_FOLLOW_RADIUS = 5;

/** `08` § Tame behavior, the pets' spot (T-482, a fun feature): at most this many idle pets heap on it. */
export const PET_PILE_MAX = 4;
/** `08` § Tame behavior: a tame animal that is no grazer and no larger than this is a pet that heaps (a wolf's 35: dogs, cats, foxes, chickens; not a pig). */
export const PET_PILE_SIZE_MAX = 35;

/** `08` § Products: eggs are laid as this item type into a `nest_box` building. */
export const EGG_ITEM = 'egg';
/** The function tag of the nest box building (`buildings-and-furniture.md`). */
export const NEST_BOX_TAG = 'nest_box';
/**
 * A tame animal's think interval. `08` § Perception and brains gives one only for wild animals;
 * a tame animal is never fleeing a threat it must react to every tick, so it uses the far interval
 * `WILD_THINK_TICKS`. docs/02-systems/08-animals-and-domestication.md § Perception and brains.
 */
export const TAME_THINK_TICKS = WILD_THINK_TICKS;
/** `08` § Tame behavior, *Before the hall* (T-675): the chance per think that an idle tame animal sets off on an amble (half for a grazer on grass). */
export const TAME_AMBLE_PERMILLE = 60;
/** `08` § Tame behavior, *Before the hall*: an amble's tiles lie within this many tiles of the wagon. */
export const TAME_AMBLE_RADIUS = 6;
/** `08` § Tame behavior, *Before the hall*: a cat roams farther. */
export const CAT_ROAM_RADIUS = 12;
/** `08` § Tame behavior, *Before the hall*: an amble never ends within this many tiles of a hostile the animal sees. */
export const TAME_AMBLE_SHY_RADIUS = 8;
/**
 * `08` § Tame behavior, *After the hall* (T-683): an unpastured grazer does not go out to the wagon's ground,
 * and one out there comes in, while a hostile, a deep creature or a wild carnivore stands within this many
 * tiles of the wagon (its ground, `TAME_AMBLE_RADIUS`, and the shy distance beyond it, `TAME_AMBLE_SHY_RADIUS`,
 * with two to spare). *Unmeasured*.
 */
export const TAME_GRAZE_WARY_RADIUS = 16;
/** The species that adopt a dwarf each season (`08` § Pets: "each `cat` not already a pet"). */
export const ADOPTING_SPECIES: readonly string[] = Object.freeze(['cat']);
/** The zone type a grazer is kept in (`08` § Pastures and feeding). */
export const PASTURE_ZONE = 'pasture';
/** `NameAnimal`: the same 1-24 characters `RenameDwarf` allows. */
export const ANIMAL_NAME_MAX = 24;

/** `08` § Dung: a pastured tame grazer drops one dung every this many days. */
export const DUNG_DAYS = 7;
/** `08` § Dung: the item (and material) a grazer drops. */
export const DUNG_ITEM = 'dung';
/** `08` § Bat roosts: a roost drops one guano every this many days (*unmeasured*). */
export const ROOST_DAYS = 7;
/** `08` § Bat roosts: how near a fortress dwarf stands to a discovered roost to count the bats (*unmeasured*). */
export const ROOST_NOTICE_RADIUS = 8;
/** `08` § Bat roosts: the item (and material) a roost drops. */
export const GUANO_ITEM = 'guano';

/** `08` § Hives: a hive adds a comb on the day whose number plus its id is a multiple of this. */
export const HIVE_DAYS = 14;
/** `08` § Hives: the flower tiles a hive needs within `HIVE_FLOWER_RADIUS` to make anything. */
export const HIVE_FLOWERS_MIN = 3;
/** `08` § Hives: the reach of a hive's bees, Chebyshev on its level. */
export const HIVE_FLOWER_RADIUS = 6;
/** `08` § Hives: the combs a hive holds at most. */
export const HIVE_CAPACITY = 2;
/** `08` § Hives: the work of `collect_honey`. */
export const COLLECT_HONEY_TICKS = 60;
/** `08` § Cages: the work of `let_out_animal`: a crate opened and its animal led out. */
export const LET_OUT_TICKS = 40;
/** `08` § Hives: the collector is stung this often (permille). */
export const STING_PERMILLE = 100;
/** `08` § Hives: a dwarf this near a hive (Chebyshev, its level) may be stung in summer. */
export const HIVE_STING_RADIUS = 3;
/** `08` § Hives: a passer-by's chance an hour (permille). */
export const HIVE_PASSER_PERMILLE = 20;
/** `08` § Hives: the function tag of a hive building (`buildings-and-furniture.md`). */
export const HIVE_TAG = 'hive';
/** `08` § Hives: the item a hive fills with, of material `honey`. */
export const HONEYCOMB_ITEM = 'honeycomb';
/** `08` § Hives: the material of a comb. */
export const HONEY_MATERIAL = 'honey';
/** `Stung.source` of a bee sting (09's nettle is `nettle`). */
export const STING_SOURCE_BEES = 'bees';

/** `08` § Habits, herd_response: how near its kind a tame animal stands to be of one herd with it (*unmeasured*). */
export const HERD_SENSE_RADIUS = 10;
/** `08` § Habits, herd_response: the ticks a run may last, whatever stands in its way (*unmeasured*). */
export const HERD_RUN_TICKS = 300;
/** `08` § Habits, herd_response: a ring stands so long after the last foe near it (*unmeasured*). */
export const HERD_RING_TICKS = 200;
/** `08` § Habits, herd_response: how often a herd looks about for a foe. */
export const HERD_LOOK_TICKS = 10;
/** `08` § Habits, herd_response: a ring stands within this many tiles of its middle. */
export const HERD_RING_RADIUS = 2;
/** `08` § Habits, works_terrain: no dam within this many tiles of a building or zone of the fortress (*unmeasured*). */
export const DAM_HALL_RADIUS = 8;
/** `08` § Habits, works_terrain: no dam this near the map's edge, where the brook comes in and goes out. */
export const DAM_EDGE_TILES = 4;
/** `08` § Habits, works_terrain: two banks that ground joins within this many tiles are one, and no dam is laid between them (*unmeasured*). */
export const DAM_ROUND_TILES = 8;
/** `08` § Habits, passage: the chance that a season of the habit has its passage (*unmeasured*). */
export const PASSAGE_PERMILLE = 700;
/** `08` § Habits, passage: the passages' own stream, so no older draw moves. */
export const PASSAGE_STREAM = '08.passage';
/** `08` § Habits, passage: how far from its place in the crossing an animal strays before it walks on. */
export const PASSAGE_STRAY_TILES = 4;
/** `15` § Thoughts, `kept_awake_by_crickets`: how near a singing cage keeps a sleeper awake (*unmeasured*). */
export const CRICKET_RADIUS = 3;
/** `08` § Habits, `smell`: how near where the smell is it finds its meal. */
export const SMELL_EAT_RADIUS = 3;
/** `08` § Habits, A dwarf in danger: how near a beast that hunts dwarves is to one outdoors when the hall is told. Farther than it sees, or the word comes with the blow. */
export const BEAST_NEAR_RADIUS = 16;
/** `08` § Habits, A dwarf in danger: and how many levels up or down of it. */
export const BEAST_NEAR_LEVELS = 2;
/** `08` § Habits, What is said of a beast: the most alerts one beast has in a season, its coming among them. */
export const BEAST_ALERTS_SEASON = 3;
/** `08` § Habits, What is said of a beast: ticks between two alerts that a dwarf is in danger of it: half a day (*unmeasured*). */
export const BEAST_ALERT_TICKS = 600;
/** `08` § Habits, What is said of a beast: days between two notes of what it smells and eats, once it has had its alert (*unmeasured*). */
export const BEAST_NOTE_DAYS = 7;
/** `08` § Habits, `pilfer`: the tiles tried for a place to drop a thing. */
export const SCATTER_TRIES = 12;
/** `08` § Habits, herd_response: a run or a ring this near a dwarf is always told of; another only as the day's first. */
export const HERD_TOLD_RADIUS = 25;

/** `08` § Cages, *Sold*: the states of a caravan (20) with which an animal to be sold is led to the depot. */
export const SALE_STATES: readonly string[] = ['toDepot', 'unload', 'atDepot'];
