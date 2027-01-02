/**
 * Tuning constants for threats, monsters and raids.
 * `02-systems/18-threats-monsters-and-raids.md` § Tuning constants.
 */

export const THREATS_CADENCE = 50;
export const THREATS_PHASE = 31;

/** 18 § Renown: marks a unit of carry weight at which an item counts in full toward renown (13 § Portable value). */
export const RENOWN_PORTABLE_CAP = 20;
/** § Renown: the most of an artifact's worth that counts, unless its ordinary value is more. */
export const ARTIFACT_RENOWN_CAP = 14_000;
/** 18 § Renown: marks of portable wealth per renown point. */
export const RENOWN_GOODS_DIVISOR = 700;
/** 18 § Renown: food's and drink's share of their portable value, percent. */
export const RENOWN_FOOD_PERCENT = 10;
/** 18 § Renown: renown per dwarf. */
export const RENOWN_POP_WEIGHT = 0.2;
/** 18 § Renown: marks traded with caravans per renown point. */
export const RENOWN_TRADE_DIVISOR = 400;
/** 18 § Renown: days a trade is talked of. */
export const RENOWN_TRADE_DAYS = 112;
/** 18 § Renown: the span in days of the exponential mean that smooths renown's daily sum. */
export const RENOWN_SMOOTH_DAYS = 28;
/** 18 § Schedule peril: each multiple of this renown reads the schedule one peril higher (unmeasured). */
export const RENOWN_PERIL_STEP = 60;
/** 18 § Renown: what opening a treasure vault adds to renown, for good (03 § Sealed vaults). */
export const RENOWN_TREASURE_VAULT = 10;
/** Renown the first taking of a goblin hold adds, for good. */
export const RENOWN_HOLD_TAKEN = 10;
/** 18 § The Deep: a Hollow vault opened raises the pressure as this many deepsilver tiles mined would (03 § Sealed vaults). */
export const VAULT_HOLLOW_TILES = 6;
/** 18 § Cavern monsters, a king's tomb's guardian: it hunts fortress creatures this near its tomb (Chebyshev, every level), and walks home without one. */
export const VAULT_GUARDIAN_REACH = 12;
/** 18 § Cavern monsters, the keeper of a barrow: how far from home it goes by night and by day (Chebyshev, every level; unmeasured). */
export const WIGHT_REACH_NIGHT = 12;
export const WIGHT_REACH_DAY = 2;
/** 18 § Cavern monsters, the keeper of a barrow: tiles beyond its reach within which it sees who brings a good back, and lets them be on their way out. */
export const KEEPER_TRUCE_RING = 2;
/** 18 § Cavern monsters, the keeper of a barrow: how long it turns back after a chase that would have taken it out of its reach. */
export const KEEPER_BALK_TICKS = 40;
/** 18 § Cavern monsters: a sleeping cavern monster wakes when a dwarf comes this near it (Chebyshev, every level, through rock). */
export const MONSTER_WAKE_RADIUS = 12;
/** The highest peril: the schedule never reads a row above it. */
export const PERIL_MAX = 4;
/** `threat-schedules.md`: Hillfolk bandits appear only below reputation 50. */
export const BANDIT_REPUTATION_LIMIT = 50;
export const WARNING_DAYS = 1;
/** 18 § Mist nights: days from the end of one mist night, or the mere's first hour, to the next mist night. */
export const MIST_DAYS_MIN = 12;
export const MIST_DAYS_MAX = 28;
/** Keep ended raid data long enough for legend events to be recorded. */
export const PARTY_HISTORY_DAYS = 1;
export const ARRIVAL_SPREAD = 2;
export const ARRIVAL_TICKS = 100;
export const STEAL_MAX_SIZE = 30;
export const THIEF_WAIT_DAYS = 1;
/** A thief still approaching its quarry this long after arrival withdraws (unmeasured). */
export const THIEF_APPROACH_DAYS = 2;
export const FOLLOW_RADIUS = 4;
export const ENGAGE_IDLE_TICKS = 150;
/** 18 § Engage: an engaged party none of whose members strikes a blow this long loiters, and stays out of the fight (unmeasured). */
export const ENGAGE_STALL_TICKS = 600;
/**
 * 18 § Engage: a fight in which no one on either side falls this long is a stalemate, and the party
 * stalls: two days, past the pauses of a real fight (a three-member ambush that had felled four went
 * 1,880 ticks without another fall while its wounded victims bled; unmeasured).
 */
export const ENGAGE_STALEMATE_TICKS = 2400;
export const LOOT_RADIUS = 6;
export const LOITER_DAYS_RAID = 2;
export const LOITER_DAYS_SIEGE = 5;
/** 18 § Party AI, A sure end: a party that has seen nobody fall on either side for this many days goes home, whatever it is doing (unmeasured). */
export const QUIET_END_DAYS = 10;
/** § Wrecking (T-1563): a raid or siege that has had no way in for this long gives up looking for one, four hours. */
export const WRECK_LOOK_TICKS = 200;
/** 18 § Party AI, Shut in (T-1751): how often a party shut in looks for its way out again, and how long one stands between two gates before it knows. */
export const SHUT_IN_LOOK_TICKS = 200;
/** The same: days shut in without food until they offer to pay their way out, grow weak, rush the door, and die of it. */
export const SHUT_IN_OFFER_DAYS = 2;
export const SHUT_IN_WEAK_DAYS = 3;
export const SHUT_IN_RUSH_DAYS = 5;
export const SHUT_IN_END_DAYS = 7;
/** The same: days they live on the hall's food, if they are shut in with it. */
export const SHUT_IN_FED_DAYS = 3;
/** The same: slower blows and slower steps, percent, for each day of weakness. */
export const SHUT_IN_NUMB = 80;
export const SHUT_IN_SLOW = 15;
/** The same: days of work at one door, wall or lock before they give it up. */
export const SHUT_IN_WORK_DAYS = 5;
/** The same: ticks the raiders wait on a yes for the way to open. */
export const SHUT_IN_TRUCE_TICKS = 1200;
/** 18 § Renown: raiders let go by the hall's word speak well of it at home, for good. */
export const RENOWN_WORD_KEPT = 3;
/** 18 § Siege breakers, Wrecking, Said through the door (T-1749): the ticks between two words, the words in all, and how near the hearth a dwarf has to be. */
export const SIEGE_TALK_TICKS = 100;
export const SIEGE_TALK_LINES = 6;
export const SIEGE_TALK_HEARTH_TILES = 8;
/** § Wrecking: with nothing outside to wreck it goes home after this, a raid and a siege: half a day, a day. */
export const WRECK_NOTHING_TICKS = { raid: 600, siege: 1200 } as const;
/** 18 § Party AI, Freezing: with nothing left to break, a party goes home after this long in a cold that wounds: half a day, a siege a day. */
export const FROST_PATIENCE_TICKS = { raid: 600, siege: 1200, ambush: 600, bandits: 600 } as const;
/** § Wrecking: the share of what stands outside, of each kind and of the whole, that a raid and a siege wreck. */
export const WRECK_SHARE_PERCENT = { raid: 35, siege: 60 } as const;
/** § Wrecking: the bands a party sends out at most, half of it at most in all, and the raiders in each. */
export const WRECK_BANDS = 4;
export const WRECK_BAND = 3;
/** § Wrecking: how far from the party's loiter tile its bands go. */
export const WRECK_RADIUS = 40;
/** § Wrecking: a roofed tile this many steps from the open, with no door between, is outside too. */
export const WRECK_ROOF_TILES = 5;
/** § Wrecking: the raiders' ticks of work to break a building, set one or a pile of goods alight, tread nine tiles of a field, pull down a piece of fence. */
export const WRECK_TICKS = { building: 1200, torch: 300, crops: 600, fence: 900 } as const;
/** § Wrecking: a band that has done no work this long leaves the thing it cannot come at. */
export const WRECK_GIVE_UP_TICKS = 600;
export const RETREAT_LOSS_PERCENT = 50;
/** 18 § Morale: a party's morale on arrival, by purpose; a purpose not named has none. */
export const MORALE_START: Readonly<Partial<Record<string, number>>> = { siege: 100, raid: 90, ambush: 75, bandits: 60 };
/** 14 § The pyre: how long goblins remember a great pyre's light, and what it takes from a party's morale as it arrives. */
export const PYRE_FEAR_DAYS = 14;
export const PYRE_FEAR = 10;
/** A party breaks when its morale falls to this. */
export const MORALE_BREAK = 20;
/** A party that has lost every captain it arrived with breaks below this once it is out of a fight. */
export const MORALE_BREAK_LEADERLESS = 50;
/** Morale a member's casualty costs, for a party of ten (scaled by 10 / members); its worst counts. */
export const MORALE_CASUALTY = { fled: 5, down: 8, caged: 10, dead: 10 } as const;
/** Morale the loss of the party's last captain costs, once. */
export const MORALE_CAPTAIN_LOST = 30;
/** Morale a trap that springs on a member and does not miss costs. */
export const MORALE_TRAP = 3;
/** 18 § Morale: what a trap of the hall costs a party that has heard of its gateway, the first time it takes one of it. */
export const MORALE_TRAP_HEARD = 11;
/** 18 § Morale: up to so many members a trap costs a party its whole shock; a larger party's shrinks by its size, never below 1. */
export const MORALE_TRAP_PARTY = 25;
/** 18 § Morale: a trap takes the morale of a party larger than that no lower than this (T-1745). */
export const MORALE_TRAP_FLOOR = 60;
/** 18 § Morale: what each of the hall who first draws blood costs a party larger than that, a point for each trap that has hurt it, at most this (T-1745). */
export const MORALE_TRAP_FOE = 5;
/** Morale a hit from one of its own costs (a careless archer's arrow). */
export const MORALE_OWN_FIRE = 2;
/** Morale a fortress creature killed or downed by a member gives. */
export const MORALE_FOE_FELLED = 5;
/** Morale an item of loot picked up gives. */
export const MORALE_LOOT = 2;
/** A raider's nerve (the morale below which it runs) is its species' `fleeBloodPercent` less this, plus its spread. */
export const NERVE_BELOW_FLEE_BLOOD = 20;
/** The spread of nerve between raiders of one species: 0 .. NERVE_SPREAD - 1, from the entity id. */
export const NERVE_SPREAD = 20;
export const RETREAT_STUCK_TICKS = 600;
export const RETREAT_GIVE_UP_DAYS = 2;
/** 18 § Party AI, Retreat: days more, at the most, that a party with no way home stays while the hall is at it. */
export const RETREAT_FOUGHT_DAYS = 1;
/** The same: how near a dwarf who has one of them for a quarry stands, in tiles, seen or not (from the next step of a stair), and with it in sight. */
export const RETREAT_FOUGHT_NEAR = 3;
export const RETREAT_FOUGHT_TILES = 12;
/** 18 § Party AI, Left behind: hours one left behind lies senseless in a cold that wounds before it dies of it. */
export const LEFT_FROST_HOURS = 240;
export const SPOT_RADIUS = 6;
/** 18 § Stealth, the hum: days without a hum before an artifact tells of a thief, or of a party that goes home. */
export const HUM_REST_DAYS = 28;
export const SPOT_RADIUS_DOG = 10;
export const WEB_TICKS = 100;
/** § Cavern monsters, *Webs in the hall*: so many dwarves held in a day are told of (unmeasured). */
export const WEB_HELD_LINE = 3;
/** And not again for so many days (unmeasured). */
export const WEB_LINE_REST_DAYS = 7;
/** The most webs hanging together with one that held a dwarf that are gathered with it (unmeasured). */
export const WEB_PATCH_TILES = 24;
export const CAVE_SEEK_RADIUS = 20;
export const CAVE_RETURN_TICKS = 600;
export const CAVE_BALK_TICKS = 100;
/** How long one goes for nobody out of its sight after the hall is told that it can walk in (T-1782). */
export const CAVE_WAY_TICKS = 600;
export const CAVE_FAR_SHORE = 40;
/** Tiles of its ground a piece of a cavern must have for one of its creatures to be laid there for the hall's sake (T-1782). */
export const CAVE_HOME_LEAST = 60;
/** How many dwarves a creature of a cavern wounds before it has its fill and goes home, by the region's peril (T-1782). */
export const CAVE_FILL: readonly number[] = [1, 3, 3, 4, 4];
/** Days that it lets the hall be then (T-1782). */
export const CAVE_ENOUGH_DAYS = 28;
/** Hours that one laid in the hall's own piece sleeps on after the way is open, `[least, most]` (T-1782). */
export const CAVE_SLEEP_HOURS: readonly [number, number] = [24, 96];
/** Levels up and down within which such a sleeper hears a dwarf near it (T-1782): the hall above does not wake it. */
export const CAVE_HEARS_LEVELS = 2;
export const DEEP_PRESSURE_PER_TILE = 10;
export const DEEP_THRESHOLDS = [50, 150, 300, 500] as const;
export const EMERGENCE_TILES = 4;
export const HOLLOW_WAVE_DAYS = 28;
/** 25 § Hexers: the first year a raid or siege brings hexers, by peril; a peril not named brings none. */
export const HEXER_FIRST_YEAR: Readonly<Record<number, number>> = { 3: 3, 4: 2 };
/** Hexers a raid brings on top of its size. */
export const HEXERS_PER_RAID = 1;
/** Hexers a siege brings on top of its size. */
export const HEXERS_PER_SIEGE = 2;
/** 25 § Hexers, The bone-caller: the schedule peril at which a raid or siege brings one, and the first year. */
export const BONECALLER_PERIL = 4;
export const BONECALLER_FIRST_YEAR = 3;
/** The dead draw one sooner: from this schedule peril, with this many raisable bodies under the sky when the party is warned of (*unmeasured*). */
export const BONECALLER_DEAD_PERIL = 2;
export const BONECALLER_DEAD_BODIES = 10;
/** Bone-callers a raid brings on top of its size, and a siege. */
export const BONECALLERS_PER_RAID = 1;
export const BONECALLERS_PER_SIEGE = 1;
/** 25 § Hexers: a hexer whose entity id is a multiple of this carries the dread hexer kit; no draw. */
export const DREAD_HEXER_EVERY = 3;
export const RESTLESS_PER_NIGHT_MIN = 2;
export const RESTLESS_PER_NIGHT_MAX = 8;
/** 18 § Party composition, The dead who rise: a restless dead takes no quarry farther than this many tiles from where it rose, and lets go of one. */
export const RESTLESS_LEASH = 7;
/** 18 § Stealth: an ambush is told of as sprung on the dwarf nearest the raider that was seen, when one is within this many tiles of it. */
export const AMBUSH_ON_TILES = 12;
/** 18 § The revenant: how far from where his skull lay he may rise, or his axe lie, in tiles. */
export const REVENANT_SHIFT = 5;
/** § Party AI, A mindless party: tiles searched from the walker, and from its goal, for the one before the shut door. */
export const SHUT_DOOR_SEARCH = 12_000;
/** § The Deep, Behind a shut door: tiles searched from its goal for how near one that no door leads to can come. */
export const DOOR_NEAR_SEARCH = 3000;
/** § The revenant: tiles searched for the one nearest a dwarf he cannot come at. */
export const REVENANT_SEARCH = 3000;
/** 18 § Siege breakers: breaker work that makes progress holds a loiter clock for at most this many days more (T-822). */
export const BREAKER_HOLD_DAYS = 3;
/** 18 § Siege breakers: a breaker that found no face it can reach looks again after this many ticks. */
export const BREACH_REPLAN_TICKS = 600;
/** 18 § Siege breakers: the most tiles a breaker's search for a face visits (from the goal outward). */
export const BREACH_SEARCH_LIMIT = 20000;
/** 18 § Siege breakers, the picklock (T-823): a fortress dwarf or guard animal this near its lock (on its level or one either side) hears it at work. */
export const PICK_HEAR_RADIUS = 8;
/** 18 § Siege breakers, the picklock: one locked door in this many that it comes by on its way it picks instead of its own (by its id and the door's; no draw). */
export const WRONG_DOOR_ODDS = 3;
/** 18 § Siege breakers, the picklock: after a lock gives, it looks for the next this soon. */
export const PICK_REPLAN_TICKS = 10;
/** 18 § Siege breakers, the sapper (T-824): ticks of digging a tile of soil, or a stair through a floor (two hours). */
export const SAPPER_DIG_TICKS = 100;
/** 18 § Siege breakers, the sapper: the most levels its tunnel goes below or above the level it starts on (under a moat cut into soil). */
export const SAPPER_DEPTH = 2;
/** 18 § Siege breakers, the sapper: how far from its party's loiter tile (Chebyshev, on the party's own ground) its tunnel may start. */
export const SAPPER_START_RADIUS = 8;
/** 18 § Siege breakers, the sapper: the most tiles a tunnel plans to dig (a siege's stay and hold, at a tile each two hours, with room to spare). */
export const TUNNEL_MAX_TILES = 60;
/** 18 § Siege breakers, digging heard: a conscious fortress dwarf this near the tunnel's face (in every direction) hears it. */
export const TUNNEL_HEAR_RADIUS = 12;
/** 18 § Siege breakers, digging heard: a dwarf with the mining labor hears it this far. */
export const TUNNEL_HEAR_RADIUS_MINER = 24;
/** 18 § Siege breakers, digging heard: a tunnel with this many tiles or fewer left to dig is close (the danger line). */
export const TUNNEL_CLOSE_TILES = 4;
/** 18 § Siege breakers, the rockgnaw (T-825): ticks it gnaws a tile, per point of the material's hardness (`materials.md`): granite (150) 300, six hours. */
export const ROCKGNAW_TICKS_PER_HARDNESS = 2;
/** 18 § Siege breakers, the rockgnaw: the least ticks a tile takes it (soil and soft stone: three hours). */
export const ROCKGNAW_TICKS_MIN = 150;
/** 18 § Siege breakers, the rockgnaw: the most ticks a tile takes it (granite and harder: six hours). */
export const ROCKGNAW_TICKS_MAX = 300;
/** 18 § Siege breakers, the rockgnaw: on each day it works, one chance in this many that it slips its chain at its first stroke (by its id and the day; no draw). */
export const ROCKGNAW_SLIP_ODDS = 6;
/** 18 § Siege breakers, the rockgnaw: a loose rockgnaw turns on what is near for this many ticks (four hours), then burrows away. */
export const ROCKGNAW_LOOSE_TICKS = 200;
/** 18 § Siege breakers, the rockgnaw: how near (Chebyshev, and on its level or one either side) a loose rockgnaw finds a creature to turn on. */
export const ROCKGNAW_LOOSE_RADIUS = 8;
/** 18 § Siege breakers, the rockgnaw: it gnaws only while its driver stands this near (Chebyshev, in every direction). */
export const ROCKGNAW_DRIVE_RADIUS = 2;
/** 18 § Siege breakers, the rockgnaw: ticks its driver spends defacing an engraved wall the beast has come to (three hours). */
export const DEFACE_TICKS = 150;
/** 18 § Siege breakers, the powder crew (T-826): ticks of packing a charge of one keg (a day). */
export const POWDER_PACK_TICKS = 1200;
/** 18 § Siege breakers, the powder crew: ticks of packing a great charge (`BLAST_GREAT_KEGS` kegs: a day and a half). */
export const POWDER_GREAT_PACK_TICKS = 1800;
/** 18 § Siege breakers, the powder crew: the kegs a raid's porter carries; a siege's carries `POWDER_KEGS_SIEGE`, a great charge. */
export const POWDER_KEGS_RAID = 1;
export const POWDER_KEGS_SIEGE = 2;
/** 18 § Siege breakers, the powder crew: with its fuse lit, the crew and its party step back at least this far (Chebyshev) from the face. */
export const POWDER_STEP_BACK = 6;
/** 18 § Siege breakers, the powder crew: each blow that hits its packer at work sets the charge off early one time in this many (by its id and the tick; no draw). */
export const POWDER_HIT_MISFIRE_ODDS = 6;
/** 18 § Siege breakers, the powder crew: the most tiles of rock a charge's face may be, and a great charge's (the cube's reach past the face). */
export const POWDER_ROCK_TILES = 1;
export const POWDER_ROCK_TILES_GREAT = 2;
/** 18 § Siege breakers, the powder crew: before this year a party that brings a rockgnaw brings no powder crew. */
export const POWDER_WITH_ROCKGNAW_YEAR = 6;
/** 18 § Siege breakers, ladders: the scaling ladders a raid's crews carry, and a siege's (two warriors to a ladder). */
export const LADDERS_RAID = 1;
export const LADDERS_SIEGE = 2;
/** 18 § Siege breakers, ladders: ticks its two carriers take to raise a ladder at its wall's foot (an hour). */
export const LADDER_RAISE_TICKS = 50;
/** 18 § Siege breakers, ladders: ticks a raider takes to climb a ladder and come down on its far side (one at a time). */
export const LADDER_CLIMB_TICKS = 20;
/** 18 § Siege breakers, ladders: ticks a fortress dwarf at a ladder's head takes to push it down (half an hour). */
export const LADDER_PUSH_TICKS = 25;
/** 18 § Siege breakers, ladders: a ladder pushed down breaks one time in this many (by its party, its wall and the push; no draw). */
export const LADDER_BREAK_ODDS = 2;
/** 18 § Siege breakers, the catapult: ticks between its stones (three hours). */
export const ENGINE_RELOAD_TICKS = 150;
/** 18 § Siege breakers, the catapult: the strikes (14's, without a ram) a stone that hits does to its face. */
export const ENGINE_SHOT_STRIKES = 600;
/** 18 § Siege breakers, the catapult: one stone in this many misses its face (by the engine's id and the stone; no draw). */
export const ENGINE_MISS_ODDS = 3;
/** 18 § Siege breakers, the catapult: the farthest (Chebyshev, on the map) it throws, and the nearest it will stand to its face. */
export const ENGINE_RANGE = 14;
export const ENGINE_MIN_RANGE = 5;
/** 18 § Siege breakers, the catapult: the most levels its firing tile lies above or below its face. */
export const ENGINE_LEVELS = 2;
/** 18 § Siege breakers, the catapult: its crew must stand this near it (Chebyshev, any level) for it to throw. */
export const ENGINE_CREW_RADIUS = 2;
/** 18 § Siege breakers, the catapult: only a siege of at least this many (a horde) brings one. */
export const ENGINE_MIN_SIZE = 16;
/** 18 § Siege breakers, the catapult: oak logs a catapult the fortress takes gives, and one smashed leaves. */
export const ENGINE_TAKEN_LOGS = 6;
export const ENGINE_WRECK_LOGS = 2;
/** 18 § Party AI, the risen: ticks between two looks for someone to walk to. */
export const RISEN_LOOK_TICKS = 25;
/** 18 § Party AI, the risen: it goes on its way while a fortress creature is this near its end. */
export const RISEN_FOLLOW_TILES = 8;
/** 18 § Party AI, the risen: how many of the nearest it takes in turn. */
export const RISEN_WAYS = 3;
/** `18`: Artifacts in captains' hands: the chance, permille, that a raid's captain carries one. */
export const ARTIFACT_CAPTAIN_PERMILLE = 150;
/** `18`: The same for a siege's captain. */
export const ARTIFACT_SIEGE_PERMILLE = 300;
/** `18`: The schedule peril from which a captain may carry an artifact. */
export const ARTIFACT_CAPTAIN_PERIL = 2;
/** `18`: The year from which a captain may carry an artifact. */
export const ARTIFACT_CAPTAIN_YEAR = 3;
/** `18`: The same at schedule peril 4 (`PERIL_MAX`). */
export const ARTIFACT_CAPTAIN_YEAR_WORST = 2;
/** `18`: The chance, permille, that such a captain carries one taken from the hall, when any is away. */
export const ARTIFACT_RETURN_PERMILLE = 500;

/** The first roll of a schedule: 1 to this many days after its first day, or its interval if that is shorter. */
export const FIRST_ROLL_DAYS = 20;
/** 18 § Great beasts: the renown below which none is rolled for. */
export const BEAST_RENOWN_MIN = 30;
/** 18 § Great beasts: the hour of its last day at which a beast goes. */
export const BEAST_GOES_HOUR = 18;
/** 18 § Great beasts: ticks a unit it takes, and between two looks round while it finds nothing. */
export const BEAST_BITE_TICKS = 10;
export const BEAST_LOOK_TICKS = 100;
/** 18 § Great beasts: how long it goes after one animal. */
export const BEAST_CHASE_TICKS = 300;
/** 18 § Great beasts: how near a `territorial` one that charges lets anyone come. */
export const BEAST_CHARGE_GROUND = 9;
/** 18 § Great beasts, The ground a beast keeps: how long one let be minds nobody after a blow of its own went home. */
export const BEAST_POINT_TICKS = 1200;
/** 18 § Great beasts, The ground a beast keeps: the share of its harm, in percent, that a blow of one let be does: it drives off, and does not mean to kill. */
export const BEAST_HOLDS_BACK_PERCENT = 50;
/** 18 § Great beasts, The ground a beast keeps: how long after it went for someone a blow at it still counts as struck in defence. */
export const BEAST_DEFENCE_TICKS = 50;
/** 18 § Great beasts: the most tiles of its ground it looks over. */
export const BEAST_GROUND_LIMIT = 60_000;
/** 18 § Great beasts: how near an outer door, or a fortress creature under the open sky, a hidden beast's eyes show. */
export const BEAST_EYES_RADIUS = 12;
/** 18 § Great beasts, A beast that flies: how far from the hearth it perches. */
export const BEAST_PERCH_RADIUS = 30;
/** 18 § Great beasts, A beast that flies: the tiles of one leg of a long flight. */
export const BEAST_LEG_TILES = 24;
/** 18 § Great beasts, A beast that flies: how long it stands to whoever has come up to it, and how far off it lands next. */
export const BEAST_HOP_TICKS = 60;
export const BEAST_HOP_TILES = 4;
/** 18 § Great beasts, A beast that flies: how long one that dives hangs in the air after a blow, and how many levels up. */
export const BEAST_DIVE_REST_TICKS = 60;
export const BEAST_DIVE_LEVELS = 2;
/** 18 § Great beasts, What it breaks and Old root: ticks to knock a building down, tiles between two saplings, and how long one that catches burns. */
export const BEAST_BREAK_TICKS = 100;
export const BEAST_SOW_TILES = 10;
export const BEAST_ALIGHT_TICKS = 200;
/** 18 § Great beasts, The rime wyrm: how far its cold reaches, the tiles it goes before 05 hears of it, the °C at which its cold slows whoever stands in it, by what percent, how much longer it takes between two blows, and for how long. */
export const BEAST_CHILL_RADIUS = 8;
export const BEAST_CHILL_MOVES = 2;
/** How far from the hearth the rime wyrm lies by water the hall has no well or fishing zone at (*unmeasured*). */
export const BEAST_WATER_REACH = 30;
export const BEAST_COLD_C = -20;
export const BEAST_COLD_SLOW = 30;
export const BEAST_COLD_NUMB = 100;
export const BEAST_COLD_TICKS = 20;
/** 18 § Great beasts, A beast that flies: the side of the piece of a field it burns, how long it waits for a building to be clear, and how near powder it lets a thing be. */
/** 18 § Great beasts, By night: hours before sunrise it turns in; how far it looks for ground to lie in; the stones in its heap. */
export const BEAST_TURNS_HOURS = 2;
export const BEAST_BED_RADIUS = 8;
/** 18 § Great beasts, The black hound: how near its dwarf it comes out of the dark, and how long before dusk the player is told again whom it wants. */
export const BEAST_SPRING_TILES = 6;
export const BEAST_MARK_HOURS = 3;
/** 18 § Great beasts: how long before a beast that takes animals comes a herd is kept in under a roof (08; *unmeasured*). */
export const BEAST_HERD_TICKS = 1200;
export const BEAST_BED_STONES = 3;
export const BEAST_BURN_SIDE = 5;
export const BEAST_BURN_TICKS = 100;
export const BEAST_POWDER_RADIUS = 3;
/** 18 § Player-facing behavior, The hall lies open: how often the Threats panel's answer is looked for again, an hour. */
export const OPEN_HALL_TICKS = 50;

/** § The answer. A goblin raid that comes for a camp of theirs: its least size, and the marks taken from there that bring one goblin more. */
export const REPRISAL_BASE = 6;
export const REPRISAL_LOOT_DIVISOR = 500;
/** Days after the hall's party is home, least and most, and the first days of spring that one put off by the winter comes in. */
export const REPRISAL_DELAY_MIN = 20;
export const REPRISAL_DELAY_MAX = 40;
export const REPRISAL_SPRING_DAYS = 9;
/** The days it is warned ahead: they are angry, and loud. */
export const REPRISAL_WARNING_DAYS = 3;
/** The days no goblin raid comes by the schedule once the hall has taken a camp: two seasons, for the second within a year one season more, for a third none. */
export const LULL_DAYS: readonly number[] = [56, 28];
/** § Schedule, After a siege: the days from a siege's end in which no raid is warned of. */
export const SIEGE_REST_DAYS = 10;

/** § What a grave wants back: days from one of the robbed dead to the next, the first counted from the party's return; and the nights one comes at the most. */
export const GRAVE_DAYS: readonly [number, number] = [3, 7];
export const GRAVE_NIGHTS = 3;
/** The steps it is sure to do in an hour of the night, by which it comes up near enough the last time. On open ground it does about five. */
export const GRAVE_PACE = 4;
/** § Great beasts, A lair robbed: days until it comes for its own. */
export const ROBBED_BEAST_DAYS: readonly [number, number] = [6, 14];

/** § What an old hall is worth. The renown from which a goblin raid may come for something of its own, and the chance that it does. */
export const OLD_HALL_RENOWN = 150;
export const AIM_PERMILLE = 650;
/** The road: the caravan it waits for is due within so many days; it is warned of so many ahead; it camps so many tiles down the road, for so many days, and goes so far after anybody. */
export const ROAD_LOOK_DAYS = 21;
export const ROAD_WARNING_DAYS = 3;
export const ROAD_TILES = 14;
export const ROAD_DAYS = 6;
export const ROAD_REACH = 24;
/** The call: days of warning, tiles before the way in, the captain's patience, the time a duel begun is given, and how far he goes from his place. */
export const CALL_WARNING_DAYS = 2;
export const CALL_TILES = 12;
export const CALL_DAYS = 1;
export const CALL_DUEL_DAYS = 0.5;
export const CALL_REACH = 14;
/** The kit and the skill of a captain who calls somebody out: the best his people have. */
export const CALL_GEAR_TIER = 4;
/** What he brings for a dwarf in plate: it bruises through (16 § Melee resolution). */
export const CALL_WEAPON = 'warhammer';

/** § Siege breakers, the roles. They stand here, in a module that imports none of the circle `breakers.ts` is in, so that each of it may read them while it loads (T-1954). */
export const RAM_ROLE = 'ram';
export const PICKLOCK_ROLE = 'picklock';
export const SAPPER_ROLE = 'sapper';
/** T-825: the rockgnaw, a beast its driver (role `driver`) goads through rock. */
export const ROCKGNAW_ROLE = 'rockgnaw';
export const DRIVER_ROLE = 'driver';
