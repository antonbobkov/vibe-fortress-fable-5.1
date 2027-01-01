/**
 * 14 Buildings & rooms tuning constants: every row of `02-systems/14-buildings-and-rooms.md`
 * § Tuning constants, verbatim.
 */

/** Between a trigger and the mechanism acting. */
export const LINK_DELAY_TICKS = 100;
/** How long a finished wall's builder waits for a creature standing on its tile before the job is given back. */
export const BUILD_WAIT_TICKS = 100;
/** Work at each end of a mechanism link (`jobs.md`). */
export const LINK_WORK_TICKS = 150;
/** 14 § Burial, A name on a slab: the work of cutting a dead dwarf's name into a blank slab. */
export const NAME_CUT_TICKS = 150;
export const PLATE_RESET_TICKS = 100;
/** Time a ram needs at a wooden or bone door (half a day); a breaker without one takes `RAM_STRIKES` times as long. */
export const DOOR_BREAK_TICKS = 600;
/** T-822: at a door of stone or glass (a day). */
export const DOOR_BREAK_TICKS_STONE = 1200;
/** T-822: at a metal door (two days). */
export const DOOR_BREAK_TICKS_METAL = 2400;
/** T-841: a ram's strike counts as this many strikes of a breaker without one (a lone trollkin, a troll). */
export const RAM_STRIKES = 2;
/** T-822: a ram at a built wall or fortification of wood or bone (two days). */
export const WALL_BREAK_TICKS = 2400;
/** T-822: at a built wall or fortification of stone, glass or anything else (two and a half days). */
export const WALL_BREAK_TICKS_STONE = 3000;
/** T-822: at a built wall or fortification of metal (three days). */
export const WALL_BREAK_TICKS_METAL = 3600;
/** T-823: a picklock at the lock of a wooden or bone door or hatch (half a day). */
export const LOCK_PICK_TICKS = 600;
/** T-823: at a lock of stone, glass or anything else but metal (a day); a metal lock is barred. */
export const LOCK_PICK_TICKS_STONE = 1200;
/** Max bridge side. */
export const BRIDGE_MAX = 5;
/** Damage units to a random part (17). */
export const BRIDGE_CRUSH_DAMAGE = 60;
export const WELL_DEPTH = 10;
/** 19 § Hearth alert retreat (T-1473): the most tiles one search of the alert's doors' sides from the hearth visits. */
export const GATE_SEARCH_LIMIT = 65536;
/** 14 § Placement (T-1561): the tiles one search for the way home visits on a side of a building that shuts its tiles. */
export const WAY_HOME_LIMIT = 4096;
/** Tiles that count toward size. */
export const ROOM_SIZE_CAP = 40;
/** Score multiplier for enclosed rooms. */
export const ENCLOSED_PERCENT = 150;
/** Default build time, for a type whose row gives none (the wagon; T-1415); types override. */
export const BUILD_BASE_TICKS = 100;
/** The implicit hall and comfort light cover a 5×5 square around the built hearth. */
export const HEARTH_HALL_SIDE = 5;
/** 14 § Carry the hearth: on the old hearth's level, the fewest tiles (Chebyshev) from it to where it may go. */
export const HEARTH_MOVE_MIN = 6;
/** Temperature added inside the hearth's 5×5 comfort area. */
export const HEARTH_WARMTH_C = 2;
/** 14 § Beds: the percent a made-up bed (one holding its bedding) rests at. */
export const MADE_UP_REST_PERCENT = 110;
/** Build time of a workshop of blocks against its logs, percent (14 § Placement, Workshops of stone). */
export const STONE_WORKSHOP_TICKS_PERCENT = 150;
/** 14 § Placement 2, Any material: materials worth this or less are alike to a build of a finished piece of any, and the nearest is taken (*unmeasured*). */
export const ANY_COMMON_VALUE = 3;
/** 14 § Placement 2, Any material: a build of raw stuff passes by metal at hand for stone or wood no farther than this (11's estimated distance; *unmeasured*). */
export const ANY_SPARE_METAL_WAY = 40;

/** `door` modes (14 § Doors and hatches); `open` is the default. */
export const DOOR_MODES: readonly string[] = Object.freeze(['open', 'locked', 'no_pets', 'lock_on_alert']);
/** `hatch` modes (14 § Doors and hatches); `open` is the default. */
export const HATCH_MODES: readonly string[] = Object.freeze(['open', 'locked', 'lock_on_alert']);
/**
 * The wagon's container: "capacity unlimited" (`02` § Arrival step 3), held as the largest safe
 * integer so the container's room arithmetic stays exact (D-074).
 */
export const WAGON_CAPACITY = Number.MAX_SAFE_INTEGER;

/** 14 § Burial: the free coffins a tomb keeps standing until the player sets its `coffins ready`. */
export const TOMB_COFFINS_READY = 2;
/** 14 § Burial, Ancestors: the built coffins with a body a tomb needs. */
export const ANCESTORS_MIN_DEAD = 5;
/** 14 § Burial, Ancestors: the least tier of a tomb with ancestors (fine). */
export const ANCESTORS_MIN_TIER = 3;

/** 14 § The drying rack: the units a rack holds over its drying rows. */
export const RACK_CAPACITY = 5;

/** 14 § Candle stands and lanterns: the candles a stand holds. */
export const STAND_CANDLES = 5;
/** 14 § Candle stands and lanterns: the days a tallow candle burns. */
export const CANDLE_DAYS_TALLOW = 7;
/** 14 § Candle stands and lanterns: the days a beeswax candle burns. */
export const CANDLE_DAYS_WAX = 14;
/** 14 § Candle stands and lanterns, 18 § Stealth: how much farther a creature in comfort light spots, or is spotted. */
export const CANDLE_SPOT_BONUS = 2;
/** 14 § Candle stands and lanterns: per mille an hour, `smoky_hall` for a dwarf lit only by tallow (10's draw). */
export const TALLOW_SMOKE_PERMILLE = 20;

/** 14 § The pyre: one unit of wood for so many bodies, on top of the one that starts it. */
export const PYRE_BODIES_PER_FUEL = 10;
/** 14 § The pyre: the ticks a fire burns: ten hours, from dusk till about dawn. */
export const PYRE_BURN_TICKS = 500;
/** 14 § The pyre: the hours from dusk in which it is lit, and in the first of them it waits for bodies on their way. */
export const PYRE_LIGHT_HOURS = 4;
export const PYRE_WAIT_HOURS = 2;
/** 14 § The pyre: the bodies whose ash makes one bone ash. */
export const PYRE_ASH_BODIES = 4;
/** 14 § The pyre: the bodies of a great one, which is seen from the hills. */
export const PYRE_GREAT = 20;
/** 14 § The pyre: the degrees a burning one adds within so many tiles, and how far its comfort light reaches. */
export const PYRE_WARMTH_C = 15;
export const PYRE_WARM_RADIUS = 3;
export const PYRE_LIGHT_RADIUS = 5;
/** 14 § The pyre: the days in which a dwarf comes to watch once. */
export const PYRE_WATCH_DAYS = 14;

/** 14 § Zones, A room in one order: the most tiles, and the most pieces of furniture, one plan holds (*unmeasured*). */
export const ROOM_PLAN_MAX_TILES = 400;
export const ROOM_PLAN_MAX_PIECES = 8;
