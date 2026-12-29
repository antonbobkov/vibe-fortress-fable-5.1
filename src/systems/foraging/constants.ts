/** 02-systems/09-hunting-gathering-fishing.md § Tuning constants. */
export const HUNT_MIN_SIZE = 10;
export const FISH_PER_TILE = 2;
export const FISH_BANK_DROP = 2;
export const FISH_REGEN_PERCENT = 5;
export const MIN_FISHING_TILES = 6;
export const FISH_TICKS = 200;
export const FISH_BASE_PERMILLE = 350;
export const FISH_PER_SKILL = 30;
export const FISH_RETRY_TICKS = 100;
export const BUTCHER_TICKS = 120;
export const BUTCHER_ROT_LIMIT = 2;
export const MEAT_PER_SIZE = 12;
export const HIDE_MIN_SIZE = 15;
export const BONE_PER_SIZE = 25;
export const FAT_PER_SIZE = 30;
export const SKULL_MIN_SIZE = 30;
export const LARGE_HIDE_SIZE = 120;
export const AMMO_FETCH = 20;
export const HUNT_GIVE_UP_TICKS = 300;
/** `09` § Hunting, somebody on the line: ticks a hunter waits and steps aside for a clear shot before it gives the hunt up (*unmeasured*). */
export const HUNT_HELD_TICKS = 100;
/** How far it steps aside for one, in tiles walked, and how often it looks for such a tile (*unmeasured*). */
export const HUNT_ASIDE_STEPS = 6;
export const HUNT_ASIDE_LOOK_TICKS = 10;
/** `09` § Hunting: how long the animal of a hunt the player cancelled in Jobs is left alone (*unmeasured*). */
export const HUNT_SPARED_TICKS = 1200;
/** `09` § Hunting, *What fights back*: the crossbow or bow level asked of who hunts a `territorial` beast, and an `aggressive` one. */
export const HUNT_SKILL: Readonly<Record<string, number>> = Object.freeze({ territorial: 4, aggressive: 14 });
/** Nobody goes after such a beast, whatever his level, while another of its kind is this near it (*unmeasured*). */
export const HUNT_COMPANY_TILES = 10;
export const CARRY_MAX_SIZE = 100;
export const FIELD_BUTCHER_PERCENT = 60;
export const CORPSE_WAIT_TICKS = 20;
/** `09` § Gathering: a gatherer of a shrub tagged `stings` (the wild nettle) is stung this often. */
export const NETTLE_STING_PERMILLE = 100;

/** `09` § Fishing: the meat of a water's fish, by the kind of the body. */
export const FISH_MATERIAL: Readonly<Record<'river' | 'lake' | 'cavern' | 'sea', string>> = Object.freeze({ river: 'trout_meat', lake: 'perch_meat', cavern: 'blindfish_meat', sea: 'herring_meat' });
/** `09` § Fishing: the item a fish is landed as. */
export const FISH_ITEM = 'raw_fish';

/** `11` § Standing orders: "`autoButcher` (09: butcher any butcherable corpse)". */
export const AUTO_BUTCHER = 'autoButcher';
