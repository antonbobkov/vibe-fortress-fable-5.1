/**
 * 13 Items & storage tuning constants: every row of `02-systems/13-items-and-storage.md`
 * § Tuning constants, verbatim.
 */

/** Items per bin. */
export const BIN_CAPACITY = 30;
/** Units of drink or food per barrel. */
export const BARREL_CAPACITY = 20;
/** Seeds or units of powder. */
export const BAG_CAPACITY = 25;
export const CHEST_CAPACITY = 20;
/** New haul jobs created per items tick. */
export const HAUL_JOBS_PER_TICK = 20;
/** Ticks (a day) an open haul to a stockpile waits untaken before it gives its slot to the next good waiting for room (13 § Stockpiles). */
export const HAUL_TURN_TICKS = 1200;
/** Goods without a home that go back to the wants set an items tick after a notice, in id order (13 § The "wants hauling" set). */
export const NO_HOME_RETURNS_PER_TICK = 1000;
/** How far from an item on a stockpile that does not take it a tile out of the way is looked for (13 § Stockpiles, T-677). */
export const ASIDE_RADIUS = 12;
/** How many items' job keys hauling keeps made before it starts again (derived, no rule). */
export const JOB_KEYS_KEPT = 65_536;
/** The lists of items in a container of a class kept at once (`containedItems`, by class and types); derived, never saved. */
export const CONTAINED_MEMO_KEPT = 64;
/** Rot speed inside a container in a stockpile. */
export const ROT_CONTAINER_PERCENT = 25;
export const ROT_HOT_C = 30;
export const ROT_COLD_C = 5;
/** Ticks. */
export const MIASMA_DURATION = 300;
/** Tiles. */
export const FIND_RADIUS_MAX = 48;
/** Marks. */
export const WEALTH_EVENT_STEP = 250;
/** Default; species may override. */
export const CORPSE_ROT_DAYS = 14;
/** `13` § Corpses, a body in the way: how near a built door, in tiles, a foe's or beast's body is fetched before other hauls (*unmeasured*). */
export const BODY_DOOR_RADIUS = 5;
/** `13` § Corpses, a body in the way: the priority its hauls get, that of ordinary work. */
export const BODY_HAUL_PRIORITY = 5;
/** `13` § Rot: days an item of material class `ice` takes to melt at full speed (*unmeasured*). */
export const ICE_MELT_DAYS = 7;
/** An enchanted item's value adds its stone's value times this. */
export const ENCHANT_STONE_VALUE_MULT = 3;
/** An enchanted item's value adds this for each rune vial its setting burned. */
export const ENCHANT_VIAL_VALUE = 15;
/** °C: the coolest a working cellar's tiles may be. */
export const CELLAR_MIN_C = 2;
/** °C: the warmest a working cellar's tiles may be. */
export const CELLAR_MAX_C = 14;
/** An aged item's value, percent of its young value. */
export const AGED_VALUE_PERCENT = 150;
/** A vintage item's value, percent of its young value. */
export const VINTAGE_VALUE_PERCENT = 250;
/** 13 § Corpses: a body of a larger species is never raised (25 § Summons, The risen). */
export const RAISE_MAX_SIZE = 99;
/** 13 § The compost heap: days rotten food lies on a heap before it turns to compost. */
export const COMPOST_DAYS_ROTTEN = 14;
/** 13 § The compost heap: days dung lies on a heap before it turns to compost. */
export const COMPOST_DAYS_DUNG = 7;
/** 13 § Putting a grave good back: ticks of daylight a bearer is given for each tile, a dwarf's plain walk and half as much again (unmeasured). */
export const RETURN_TICKS_PER_TILE = 15;
/** 13 § Portable value: the carry weight of one unit of a `light` item type. */
export const WEIGHT_UNITS_LIGHT = 1;
/** 13 § Portable value: the carry weight of one unit of a `medium` item type. */
export const WEIGHT_UNITS_MEDIUM = 3;
/** 13 § Portable value: the carry weight of one unit of a `heavy` item type. */
export const WEIGHT_UNITS_HEAVY = 10;
/** § Artifacts: the most traits one carries. */
export const ART_TRAITS_MAX = 3;
export const ART_BEARERS_KEPT = 8;
/** § Artifacts: the chance, permille, that one has a quirk where one fits. */
export const QUIRK_PERMILLE = 200;
/** § Artifacts: the generator draws only rows of the waves 1 to this. */
export const ARTIFACT_WAVE_BUILT = 3;
/** § Artifacts: how often a name already in use is drawn again. */
export const ART_NAME_TRIES = 8;
/** § Artifacts: how often every other trait stands on the list for once a killer that may be of a one-point kind (*unmeasured*). */
export const ART_TRIFLE_ODDS = 3;
/** § Artifacts: an inspired work's least worth, percent of the goods it consumed (`10` § Inspiration). */
export const INSPIRE_FLOOR_PERCENT = 125;

/**
 * `12-workshops-and-professions.md` § Quality, "Value multiplier" column, in permille, by quality
 * tier (poor, common, fine, superior, exceptional, masterwork). 13 § Value reads "12's tier table
 * (0.5 … 5.0)".
 */
export const QUALITY_VALUE_PERMILLE: readonly number[] = Object.freeze([500, 1000, 1500, 2000, 3000, 5000]);

/**
 * `12-workshops-and-professions.md` § Quality, "Craft value" column, in permille, by quality tier: a
 * craft's (`CRAFT_CATEGORY`) own value multipliers, steeper than the shared table above.
 */
export const CRAFT_QUALITY_VALUE_PERMILLE: readonly number[] = Object.freeze([500, 1000, 2000, 3000, 4000, 6000]);

/** 13 § Value: the category whose types (`craft/*`) take `CRAFT_QUALITY_VALUE_PERMILLE`. */
export const CRAFT_CATEGORY = 'craft';

/** The radii `findItem` expands through (`algorithms/jobs-and-hauling.md` § Item search). */
export const FIND_RADII: readonly number[] = Object.freeze([4, 8, 16, 32, FIND_RADIUS_MAX]);

/** `11` § Standing orders: "`autoHaulRefuse` (13)". */
export const AUTO_HAUL_REFUSE = 'autoHaulRefuse';
