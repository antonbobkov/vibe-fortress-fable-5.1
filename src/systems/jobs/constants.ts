/**
 * 11 Jobs & labor tuning constants: every row of `02-systems/11-jobs-and-labor.md`
 * § Tuning constants, verbatim. `SKILL_TIME_BONUS_PERCENT` is "Shared with 03; defined there;
 * referenced here", so it is re-exported from 03's constants rather than restated.
 */

export { SKILL_TIME_BONUS_PERCENT } from '@systems/terrain/constants';

export const ASSIGN_WORKERS_PER_TICK = 8;
/** How many matches a search for units reads first: when one of them holds the units alone, no other is read (derived, no rule). */
export const FIND_UNITS_FIRST = 8;
export const CANDIDATE_LIMIT = 32;
/** Tiles of horizontal distance one z-level counts as. */
export const Z_DISTANCE_WEIGHT = 6;
export const RESERVE_KEEP_TICKS = 600;
/** § Job steps, *Goods kept for work*: so many mornings one after another nobody has taken the work up, and what was brought to it goes free (unmeasured). */
export const GOODS_KEPT_DAYS = 3;
/** § Labors, Trades left to better hands: the level from which a dwarf is better than a Novice at a trade. */
export const SKILLED_LEVEL = 4;
/** A job held by a worker away from work this long goes back to the board (unmeasured). */
export const JOB_HOLD_TICKS = 600;
/** A worker back at work this long (not less) has ended its absence; a shorter return keeps the timer of `JOB_HOLD_TICKS`. */
export const JOB_HOLD_BACK_TICKS = 100;
export const BLOCKED_RETRY_TICKS = 100;
export const BLOCKED_RETRIES_PER_TICK = 20;
/** A walk that failed despite connected labels waits this long for a reachability trigger, then retries (unmeasured). */
export const FAILED_WALK_RETRY_TICKS = 600;
/** § Job steps, *Turned back*: from this many flights off one job, it waits before anybody goes again (unmeasured). */
export const TURN_BACK_TIMES = 3;
/** The first such wait; each one after it is twice as long, up to `TURN_BACK_WAIT_MAX_TICKS` (unmeasured). */
export const TURN_BACK_WAIT_TICKS = 300;
export const TURN_BACK_WAIT_MAX_TICKS = 1200;
/** A job nobody was driven off for this long is counted from none again (longer than the longest wait; unmeasured). */
export const TURN_BACK_FORGET_TICKS = 2400;
/** T-530: a walk region that forbidden tiles close within this many tiles is a pocket the labels do not see (unmeasured). */
export const STAND_POCKET_TILES = 256;
/** A job for a patient at this priority calls a worker off interruptible work. */
export const PATIENT_SUMMON_PRIORITY = 1;
/** How soon a blocked job of a patient at `PATIENT_SUMMON_PRIORITY` is looked at again (T-1815); any other waits `BLOCKED_RETRY_TICKS`. */
export const LIFELINE_RETRY_TICKS = 20;
/** What 11 reckons for a tile of the way to a dressing and back, when a carer asks whether he may turn to another patient, or who holds a wound whether he may let go of it (18 § Cavern monsters, Keep out, *The wounded*; T-1815). */
export const LET_GO_TICKS_PER_TILE = 10;
/** § Assignment, a lever under the Hearth alert: every so many ticks it is looked who of the sheltering goes out to it. */
export const LEVER_LOOK_TICKS = 10;
/** The jobs that dig (`jobs.md`): what lies behind a tile is known by them (§ Assignment, *The tile behind*). */
export const DIGGING: readonly string[] = ['dig', 'channel', 'carve_stairs', 'carve_ramp'];
/** § Assignment, *The tile behind*: how long a digger waits for the tile behind the one just dug to be ready for work, and nobody else is given it (unmeasured). */
export const DIG_ON_TICKS = 5;
/** § Assignment, *The tile behind*: a digger this many steps from the hearth hall digs on before he goes home for company, comfort or joy: some eight hours' walk (unmeasured). */
export const FAR_FACE_STEPS = 56;
/** § Assignment, *The tile behind*: a far digger who eats, drinks and sleeps this near his face finds it kept for him when he is done (unmeasured). */
export const FACE_STAY_TILES = 24;
/** § Assignment, *A bench keeps its hand*: how long an open bench job waits for the best hand who could come. */
export const HAND_WAIT_TICKS = 200;
/** The same for a job in no hurry: one that fills up a stock that is still half full (12). */
export const HAND_WAIT_LONG_TICKS = 600;
/** And how long it then waits for the next best. */
export const HAND_SECOND_TICKS = 100;
/** § Assignment, *A bench keeps its hand*: who is farther than this from the bench is not waited for, in the distance of step 2 (unmeasured). */
export const HAND_NEAR_TILES = 48;
/** § Blocking and retry, *Where one of us fell*: how long nobody is sent to where a beast killed a dwarf while the beast is about, with no word from the player (unmeasured). */
export const DEATH_WAIT_DAYS = 4;
/** The beast is about there within this many tiles, a level counting for two (unmeasured). */
export const BEAST_ABOUT_TILES = 24;
/** Work this near the place waits. */
export const DEATH_PLACE_TILES = 8;
/** The body, and what fell with it: this near (unmeasured). */
export const BODY_TILES = 2;
/** A beast of the water that has killed within `SHORE_DAYS`: no work this near any water within `BEAST_ABOUT_TILES` of it and of the place (unmeasured). */
export const SHORE_TILES = 2;
export const SHORE_DAYS = 1;
/** With a building of the hall this near the body alone waits, and only while the beast is beside it (unmeasured). */
export const NEAR_HALL_TILES = 8;
/** Hauling is below default work. */
export const HAUL_PRIORITY = 6;
export const HAUL_PRIORITY_FOOD = 5;
/** § Assignment, *A haul that has waited*: each time so many days are gone, a haul goes before those that have waited less, however near they are (unmeasured). */
export const HAUL_WAIT_DAYS = 3;
/** § Hauling, *An armful for the depot*: the hauls whose worker takes along what lies beside his load for the same place. */
export const ARMFUL_JOBS: readonly string[] = ['haul_to_depot'];
/** The carry weight (13 § Portable value) a hauler takes at once of several goods: that of one heavy thing. One stack he takes whatever it weighs. */
export const ARMFUL_WEIGHT = 10;
/** What he takes along lies this near the first good, on its level (unmeasured). */
export const ARMFUL_TILES = 1;
export const IDLE_HAULER_WARNING = 200;
export const HAULER_WARNING_MIN_WORKERS = 3;

/** `11` § Standing orders: "All default on." */
export const STANDING_ORDERS: readonly string[] = [
  'autoHarvest',
  'autoCollectProducts',
  'autoButcher',
  'autoHaulRefuse',
  'autoRearmTraps',
  'autoMeltMarked',
];
