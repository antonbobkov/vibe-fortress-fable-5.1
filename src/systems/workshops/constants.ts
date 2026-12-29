/** 12 Workshops & Professions, Tuning constants. */
export const MAGMA_POWER_LEVEL = 4;
export const MELT_RETURN_PERCENT = 60;

/** A current job nobody has taken looks for a runnable order ahead of it this often (T-527). */
export const ORDER_AHEAD_TICKS = 100;
/** How long a workshop skips an order whose inputs exist but lie out of its worker's reach before it looks again. */
export const OUT_OF_REACH_RETRY_TICKS = 100;

/** 12 § Fuel: a fuel job burns this many half fuels (`fuel_half`: peat bricks, dung cakes) in place of one bar. */
export const HALF_FUELS_PER_JOB = 2;
/** 12 § Smoke, salt and the smokehouse: the hunger a dwarf near a smokehouse gains when it finishes a batch. */
export const SMOKEHOUSE_HUNGER = 5;

/** 12 § Studies: points a trial adds at level 0 of the study's skill. */
export const STUDY_POINTS_BASE = 10;
/** 12 § Studies: more points a trial adds for each level of the study's skill. */
export const STUDY_POINTS_PER_LEVEL = 2;
/** 12 § Studies: the base work of one trial, skill-scaled as any job's. */
export const STUDY_TRIAL_TICKS = 300;
/** 12 § Studies: the experience a trial gives in the study's skill, before 10's Wits scaling. */
export const STUDY_TRIAL_XP = 8;
/** 12 § Studies: the level of a bringing craft at which a dwarf of the fortress makes the workshop known. */
export const CRAFT_KNOWN_LEVEL = 5;
/**
 * 12 § Studies, Which fortresses study: whether a new game begins with the study state at its
 * arrival (a testing fortress never does); the long fortress runs follow it too. Off: every
 * fortress knows everything.
 */
export const STUDIES_AT_EMBARK: boolean = true;

/**
 * 12 § Food kept for eating: the days one edible unit is counted to feed one dwarf, by which a
 * `maintain` order that turns food into what is not food keeps a season's eating (*unmeasured*).
 */
export const FOOD_KEPT_DAYS_PER_UNIT = 4;
/**
 * 12 § Food kept for eating: days one drink is counted to slake one dwarf (the sweep's dwarves drink
 * about a third of a unit a day), by which a hall whose drink would run out before its food brews it.
 */
export const FOOD_KEPT_DRINK_DAYS_PER_UNIT = 3;
/**
 * 12 § Work orders, Turns: with less food (or drink) than this many days' for its dwarves, a hall's
 * standing order for food (or drink) keeps its place before the `once` orders (*unmeasured*).
 */
export const HALL_SHORT_DAYS = 7;

/** 12 § Materials kept for orders: batches of a scarce material that a study under way keeps for each recipe it opens (*unmeasured*). */
export const STUDY_KEPT_BATCHES = 5;

/** 03 § Discovery, ore signs: the item a metal is made as, by which an order's metal is followed back to its ores. */
export const METAL_MADE_AS = 'bar';

/** 12 § Quality: what each level adds to the quality roll, up to `QUALITY_STEEP_LEVEL` and above it. */
export const QUALITY_PER_LEVEL = 5;
export const QUALITY_PER_LEVEL_ABOVE = 2;
/** 12 § Quality: the level up to which a level adds the whole `QUALITY_PER_LEVEL`. */
export const QUALITY_STEEP_LEVEL = 10;
