/**
 * 02 Embark & loadout tuning constants: every row of `02-systems/02-embark-and-loadout.md`
 * § Tuning constants, verbatim.
 */

/** Years. */
export const EMBARK_AGE_MIN = 18;
/** Years. */
export const EMBARK_AGE_MAX = 65;
/** Marks. */
export const EMBARK_REROLL_COST = 25;
/** Added to an item's or animal's value for its catalog price (`embarkRulePrice`). */
export const EMBARK_MARKUP_PERCENT = 20;
/** Tiles from the map's centre within which a clear wagon site is preferred to clearing trees (T-1191). */
export const ARRIVAL_SEARCH_RADIUS = 20;
/** Columns from a wagon site's centre that hold no magma (a volcano's open pipe; T-1191). */
export const ARRIVAL_MAGMA_CLEARANCE = 6;
/** Logs from deconstructing the wagon. */
export const WAGON_LOGS = 3;
/** The world map's biome whose regions are open sea: a local map's edge beside one faces the ocean (`seaEdges`). */
export const SEA_BIOME = 'ocean';
/** Elevation difference to a neighbour per relief level above 1 (`relief = 1 + floor(maxDiff / RELIEF_DIFF_STEP)`). */
export const RELIEF_DIFF_STEP = 96;
/** Most dwarves a testing embark can bring (`02` § Testing mode). */
export const EMBARK_TESTING_MAX_DWARVES = 50;
/** Most units of one catalog entry or one free item line in a testing embark. */
export const EMBARK_TESTING_MAX_COUNT = 999;
/** `02` § Ruins: the share of an ended fortress's constructed tiles that have fallen by the next embark (*unmeasured*). */
export const RUIN_COLLAPSE_PERMILLE = 250;
/** `02` § Ruins: the chance an ordinary item (furniture, stone, wood, containers, tools) is still there (*unmeasured*). */
export const RUIN_ITEM_KEEP_PERMILLE = 500;
/** `02` § Ruins: the chance a valuable item (bars, gems, crafts, weapons, armor, ammunition) escaped the looters (*unmeasured*). */
export const RUIN_ITEM_VALUABLE_PERMILLE = 200;
/** `02` § Ruins: the most items one ruin keeps (*unmeasured*). */
export const RUIN_ITEMS_MAX = 60;
/** `02` § Ruins (T-690): the chance a piece of furniture still stands where it was built (*unmeasured*). */
export const RUIN_FURNITURE_STAND_PERMILLE = 500;
/** `02` § Ruins (T-690): the most pieces of furniture one ruin keeps standing (*unmeasured*). */
export const RUIN_FURNITURE_MAX = 40;
/** `02` § Ruins (T-692): the most wrecks (workshops, the hearth, depots, wells) one ruin keeps (*unmeasured*). */
export const RUIN_WRECKS_MAX = 20;
/** `02` § Ruins (T-695): the chance an armed weapon, cage or stone-fall trap is still armed (*unmeasured*). */
export const RUIN_TRAP_ARMED_PERMILLE = 250;
/** `02` § Ruins (T-695): the most mechanisms and traps (wrecked or armed) one ruin keeps (*unmeasured*). */
export const RUIN_MECHANISMS_MAX = 20;
