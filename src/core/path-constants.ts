/**
 * Tuning constants of the pathfinding, connectivity and movement modules.
 *
 * Every row of `02-systems/22-pathfinding-and-spatial.md` § Tuning constants, plus the two values
 * the passability and cost formulas of `04-implementation/algorithms/pathfinding-and-connectivity.md`
 * borrow from other system documents. They are not in `01-architecture/constants.md`, so they may
 * not live in `core/constants.ts`: that module is pinned name-for-name to the document by
 * `test/unit/constants.test.ts`. See docs/01-architecture/constants.md.
 *
 * Systems 06 and 19 re-export `SNOW_MOVE_COST_PERCENT` and `WADE_LARGE_SIZE` from here when they
 * arrive, rather than restating the value.
 */

/** `22` § A*: the per-z-level term of the heuristic. */
export const Z_HEURISTIC_COST = 1000;

/** `22` § A*: nodes expanded by one request before it fails `too_far`. */
export const PATH_NODE_LIMIT = 8000;

/** `22` § Far walks: nodes the second search of a far walk expands, along the guide of the regions, before it fails `too_far`. */
export const FAR_NODE_LIMIT = 8000;

/** `22` § Far walks: guides kept for the targets of far walks until the labels change; derived. */
export const FAR_GUIDES_KEPT = 16;

/** `22` § Connectivity labels, *A way round*: how far from a tile about to be shut the steps round it must meet. */
export const WAY_ROUND_TILES = 2;

/** `22` § Far walks: how long a mover whose walk failed `too_far` does not search for that place again. */
export const FAR_RETRY_TICKS = 100;

/** `22` § A*: nodes expanded across all requests in one tick. */
export const PATH_NODES_PER_TICK = 24000;

/** `22` § A*: in-progress searches kept across ticks. */
export const PATH_CONCURRENT = 16;

/** `22` § Path cache: number of cached routes, evicted least-recently-used first. */
export const PATH_CACHE_SIZE = 512;

/** `22` § Crowding: creatures a tile holds at no cost. */
export const CROWD_FREE = 2;

/** `22` § Crowding: added time for each creature beyond `CROWD_FREE`. */
export const CROWD_STEP_PERCENT = 25;

/** `22` § Crowding: the most a crowd adds. */
export const CROWD_MAX_PERCENT = 100;

/** `22` § Movement helper: attempts before the brain gives up the goal. */
export const REPATH_LIMIT = 3;

/** `22` § Line of sight: longest sight line, in tiles. */
export const LOS_MAX = 30;

/** `02-systems/06-weather-and-seasons.md` § Tuning constants: movement cost on a snow tile. */
export const SNOW_MOVE_COST_PERCENT = 150;

/** `02-systems/19-defense-and-traps.md` § Tuning constants: creatures this large drown only at 7. */
export const WADE_LARGE_SIZE = 180;

/** `22` § Costs: the price of one ordinary step, and the scale every other cost is written in. */
export const STEP_COST = 1000;

/** `22` § Costs: a diagonal step, `STEP_COST * sqrt(2)` rounded to the documented integer. */
export const DIAGONAL_COST_NUMERATOR = 1414;

/** `22` § Costs: the opening delay added when a door stands on the entered tile. */
export const DOOR_COST_PENALTY = 200;

/** `22` § Costs: multiplier for water at levels 1..`FLUID_WADE_LEVEL`. */
export const WADE_COST_MULTIPLIER = 2;

/** `22` § Costs: multiplier for a `restricted` tile entered by a fortress creature. */
export const RESTRICTED_COST_MULTIPLIER = 5;

/**
 * `22` § Costs: what a fortress mover's path (any urgency but `combat`) adds for each tile it enters in a
 * hostile shooter's line of fire (19's `underFire`), so a route out of the fire is taken when one is no
 * more than about four steps a tile longer. The path's walk is not slowed.
 */
export const FIRE_LINE_STEP_COST = 4000;

/** `22` § Costs: multiplier for a `web` tile. */
export const WEB_COST_MULTIPLIER = 3;

/**
 * `22` § Costs: what a fortress mover's path adds for each `web` tile it enters, about the steps a walker takes in the
 * `WEB_TICKS` it is held (18). The walk itself is slowed by the multiplier and the web, not by this.
 */
export const WEB_STEP_COST = 15000;

/** `22` § Path cache: node limit of the splice search from the requester to the cached path. */
export const PATH_CACHE_SPLICE_NODE_LIMIT = 512;

/** `04-fluids.md` fluid levels run 0..7; level 7 is the level a wading giant finally drowns at (the one constant, T-1416). */
export { FLUID_MAX_LEVEL } from './constants';

/** `22` § Flight: the extra price of a flier's climb of one level through open air, over the tile's own cost. */
export const FLIGHT_CLIMB_EXTRA = 500;

/** `22` § Flight: nodes one flier's search expands before it fails `too_far` (fliers are few; their searches stay small). */
export const FLIGHT_NODE_LIMIT = 3000;

/** `22` § Line of sight, the sky: the most levels a line may rise from a tile under open air to a flier above it. */
export const SKY_SIGHT_LEVELS = 2;
