/**
 * The tuning constants of `02-systems/24-ui-and-input.md` § Tuning constants.
 *
 * `24` is owned by `ui/`, which is not a system directory, and its rows are not in
 * `01-architecture/constants.md`; they live here verbatim, as `src/render/constants.ts` holds 23's
 * rows (docs/process/tooling.md § Where code constants live outside the systems).
 */
import { TICKS_PER_DAY } from '@core/constants';
import { ISO_ZOOM_LEVELS } from '@render/constants';
import type { UserSettings } from './settings';

/** The things done with map tools that `Ctrl+Z` can take back (24 § Input model, Taking back). */
export const UNDO_BATCHES_MAX = 10;

/** Animals cap editor bounds and Shift increment (24). */
export const BREEDING_CAP_MIN = 0;
export const BREEDING_CAP_MAX = 100;
export const BREEDING_CAP_BIG_STEP = 10;

/** Threat interruptions of one job within a day after which the Jobs panel says dwarves flee from it. */
export const JOB_THREAT_FLIGHTS = 3;

/** Days with no way to a job that nothing else waits for, after which the Jobs panel sets it aside. */
export const JOB_ASIDE_DAYS = 10;

/** The tiles looked through for what keeps the dwarves from a job (24 § Tuning constants, `no-way.ts`; *unmeasured*). */
export const NO_WAY_SEARCH = 40_000;

/** Tiles from the emergence base within which the Threats panel counts the Hollow-born "at the vein". */
export const HOLLOW_AT_VEIN_RADIUS = 8;

/** Log lines kept in memory. */
export const LOG_MAX_LINES = 2000;

/** Log lines written to the `ui` save section. */
export const LOG_SAVED_LINES = 200;

/** Repeated identical announcements within this many ticks merge with a count. */
export const LOG_DEDUP_TICKS = 100;

/** The fortress's engagement line stays open while its blows come within this many ticks of each other; a blow after a longer quiet opens a new one. */
export const LOG_ENGAGEMENT_TICKS = 300;
/** 08 § Registrations: after this many of the hall's animals killed one after another, each within so many ticks (two days) of the last, the rest are one line. */
export const LOG_ANIMALS_KILLED_MIN = 3;
export const LOG_ANIMALS_KILLED_TICKS = 2400;
/** `24`: And this long a line stays theirs when the same two go on: a blow between two it names already only refreshes it (half a day). */
export const LOG_ENGAGEMENT_SAME_TICKS = 600;
/** A civilian's lone fight outside under Calm says how to send help once it has lasted this long (an hour). */
export const FIGHT_HELP_TICKS = 50;
/** How near a way just made to a cavern one of ours must be to say a word over it (T-1785). */
export const WAY_WORD_TILES = 12;

/**
 * A fight (a raid, a siege, an ambush, a beast attack) ends when no hostile is on the map, or when no
 * blow of it has come for this many ticks (a day); its first death pauses, the later ones do not.
 */
export const FIGHT_QUIET_TICKS = 1200;
/** `24`: The tiles a level counts for how far a blow lies from another, or a soldier from his post: sight reaches 14 tiles, or two levels (16 § Targeting). */
export const FIGHT_LEVEL_TILES = 7;
/** `24`: A blow this many tiles or fewer (a level counting `FIGHT_LEVEL_TILES`) from a fight's last one is of that fight; one farther off, by a foe of no party in it, is a fight of its own. */
export const FIGHT_NEAR_TILES = 28;
/** `16` § Squads: The military panel says that a kill order's squad comes one by one when its last is this many steps behind its first. */
export const ONE_BY_ONE_STEPS = 24;
/** `24`: A soldier on duty this near his squad's station (a level counting `FIGHT_LEVEL_TILES`) fights at his post: his sight. */
export const GUARD_TILES = 14;

/** A `FireStarted` within this many ticks of a `LightningStrike` on its tile is that strike's fire (two materials ticks). */
export const LIGHTNING_FIRE_TICKS = 20;

/** A fire's line names the zone or building nearest it within this many tiles; farther, it burns out in the wilds. */
export const LIGHTNING_PLACE_RADIUS = 30;
/** 05 § Player-facing behavior, a fire that spreads: the tiles a fire has taken when it is told (*unmeasured*). */
export const FIRE_TOLD_TILES = 10;
/** It is the forest that burns, not the grass, once this many trees have caught. */
export const FIRE_FOREST_TREES = 3;
/** A fire that starts within this many tiles of a burning one is part of it. */
export const FIRE_JOIN_TILES = 3;
/** A fire's line says which way it goes once its burning tiles lie this far from its first, on the average. */
export const FIRE_HEADING_TILES = 3;
/** A fire's last line names this many kinds of goods it took, the most first, and counts the rest. */
export const FIRE_TOOK_KINDS = 3;
/** It names at most this many of those it burned; more are counted. */
export const FIRE_BURNED_NAMES = 4;

/** The immigrants line names each newcomer, with their best skill, in a wave of at most this many; a larger wave is counted. */
export const LOG_IMMIGRANT_NAMES = 4;
/** 18 § The revenant: the line of his fall says how often the hall has struck him down from this many times. */
export const REVENANT_TIMES_TOLD = 3;

/** The miserable line gives this many reasons: a dwarf's strongest negative thoughts, the day's line the ones weighing most over its dwarves. */
export const LOG_MISERABLE_REASONS = 3;

/** The day's line of animals bleeding with no dressing (17) names at most this many; more are counted. */
export const LOG_BLEEDING_NAMES = 3;

/** The day's line of the starving, or of those dying of thirst, names at most this many; more are counted. */
export const LOG_STARVING_NAMES = 6;
/** The starving line stops the game once a spell when one in so many of the hall is dying of the same need, from the least to the most. */
export const DIRE_ONE_IN = 5;
export const DIRE_LEAST = 3;
export const DIRE_MOST = 10;
/** A dry or a hungry spell is over when nobody has been dying of it for this many days. */
export const DIRE_SPELL_DAYS = 3;

/**
 * News that a fight, or a bad week, brings to one dwarf after another: the day's of a key are one line that names each dwarf once
 * (24 § Announcements and the log, A day's wounded). Each has a `.many` string of its own.
 */
export const LOG_CROWDS: readonly string[] = Object.freeze([
  'announce.patient_admitted', 'announce.dwarf_unconscious', 'announce.limb_lost', 'announce.no_dressing',
  'announce.dressing_promised', 'announce.dressing_held', 'announce.dressing_shut_out', 'announce.dressing_out_of_reach',
  'announce.dressing_shut_out.depot', 'announce.dressing_out_of_reach.depot',
  'announce.put_to_flight', 'announce.sulk.day_off', 'announce.sulk.argue', 'announce.sulk.weep',
]);

/** The line of a fight names at most this many kinds on a side and counts the others. */
export const LOG_FIGHT_KINDS = 3;

/** The line of the dwarves shut outside names at most this many; more are counted. */
export const LOG_SHUT_OUT_NAMES = 3;
/** That line says "at … and near" when all it tells of stand within this many tiles of the first. */
export const SHUT_OUT_NEAR_TILES = 12;
/** The line of the dwarves cut off from the stores names at most this many; more are counted. */
export const LOG_CUT_OFF_NAMES = 3;
/** The line of the dwarves cut off from the stores comes at most once in this many ticks, the largest group first (a quarter of a day; *unmeasured*). */
export const CUT_OFF_REST_TICKS = TICKS_PER_DAY / 4;
/** What that line named is not named again within this many days: a door locked again on the same dwarf is meant (*unmeasured*). */
export const CUT_OFF_MEANT_DAYS = 7;
/** The build tool says of a part of the hall with no room in it that a placement shuts it off when it has at least this many tiles. */
export const SEAL_PART_TILES = 6;
/** The tiles looked through for another way up when a dig box takes the walls that ramps lean on; past them there is one (24 § Tuning constants; *unmeasured*). */
export const DIG_WAY_SEARCH = 8_000;
/** The tiles of a part looked through for what keeps dwarves with no way home there (24 § Tuning constants; *unmeasured*). */
export const NO_WAY_HOME_SEARCH = 4_000;
/** Ticks after which the build tool looks again at whom a placement under the pointer would shut in or out. */
export const SEAL_PREVIEW_TICKS = 50;
/** Ticks that line waits, when an alert's locks left no dwarf at home, for 14's own line of it (`FortressShutOut`). */
export const SHUT_OUT_WAIT_TICKS = 50;

/** The day's burial line (14) names at most this many of the dead; more are counted. */
export const LOG_BURIED_NAMES = 3;
/** The last days of winter in which the log tells that the hall's wealth fell below the mark spring's newcomers ask (21; *unmeasured*). */
export const WEALTH_FELL_DAYS = 7;
/** This many days before a season turns, the log tells that newcomers may come to a hall short of food for them (21; *unmeasured*). */
export const NEWCOMERS_FOOD_LEAD_DAYS = 5;
/** 21: short of food for newcomers: the stores hold less than this many days' eating for the hall with them in it (*unmeasured*). */
export const NEWCOMERS_FOOD_DAYS = 14;

/**
 * The standing alerts (24 § Announcements and the log): alerts that tell of a condition rather than an
 * event, so the same one coming again on the next day folds into its line of the day before, marked
 * with the days in a row it has come. Each key names the placeholders that tell one such condition
 * from another (one animal, one place, one kind of container); a key with none is the fortress's own.
 */
/** 08 § Player-facing behavior: a pasture whose grass lasts fewer days than this at its grazers is told of (an alert, its panel line in the alert colour). */
export const PASTURE_BARE_WARN_DAYS = 7;
/** From this many days before winter (the middle of summer) an outdoor pasture's grass line says that none regrows in it (08 § Player-facing behavior; *unmeasured*). */
export const PASTURE_WINTER_NOTE_DAYS = 42;

/** `ui-screens/panels.md` § Zones: the dead a tomb's panel names, the latest first; the rest are counted. */
export const TOMB_NAMES = 5;

/** 24 § Announcements and the log, food: under the Hearth alert, food for fewer days than this is told of (unmeasured). */
export const HEARTH_FOOD_DAYS = 14;
/** 08 § Player-facing behavior: the days before winter that the winter-feeding note comes, for a herd on surface pastures. */
export const HERD_WINTER_NOTE_DAYS = 20;

/** 13 § Rot, the alert before food rots: with a surplus (a season's eating left after the rot) it is a note, at most once in this many days. */
export const ROT_SURPLUS_NOTE_DAYS = 28;
/** As above, but when this much of the stores is about to rot at once the note comes again after so many days: 196 cabbages went unsaid because 38 mushrooms had been told of. */
export const ROT_SURPLUS_BIG_PERCENT = 33;
export const ROT_SURPLUS_BIG_DAYS = 7;
/** 08 § Hives: days a hive stands empty for want of flowers before the log says why. */
export const HIVE_EMPTY_DAYS = 10;

export const LOG_STANDING_ALERTS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  'announce.rot_soon': [],
  'announce.workshop_no_container': ['container'],
  'announce.workshop_blocked': [],
  'announce.miasma_from': [],
  'announce.animal_starving': ['animal'],
  'announce.animal_starving.pasture': ['animal', 'pasture'],
  'announce.animal_starving.spare': ['animal'],
  'announce.animal_starving.shut': ['animal'],
  'announce.animal_starving.shut_none': ['animal'],
  'announce.animal_starving.shut_waits': ['animal'],
  'announce.animal_starving.pasture_spare': ['animal', 'pasture'],
  'announce.pasture_bare': ['pasture'],
  'announce.fishing_no_path': ['zone'],
  'announce.pasture_bare.spare': ['pasture'],
  'announce.pasture_bare.now': ['pasture'],
  'announce.pasture_bare.now.spare': ['pasture'],
  'announce.unburied': [],
  'announce.unburied.awaited': [],
  'announce.unburied.few': [],
  'announce.unburied.free': [],
  'announce.starving_shut_in': ['dwarf'],
  'announce.thirsting_shut_in': ['dwarf'],
  'announce.starving_forbidden': ['dwarf'],
  'announce.thirsting_forbidden': ['dwarf'],
  'announce.unburied.order': [],
  'announce.unburied.shut': [],
  'announce.unburied.shut_coffin': [],
  'announce.unburied.order_no_tomb': [],
  'announce.unburied.few_order': [],
  'announce.unburied.placed': [],
  'announce.unburied.ordered': [],
  'announce.unburied.hearth': [],
  'announce.unburied.tomb_full': [],
  'announce.unburied.tombs_full': [],
  'announce.unburied.unreachable': [],
  'announce.unburied.unreachable_slab': [],
  'announce.hospital_no_dressing': [],
  'announce.no_hospital': [],
  'announce.wounded_wait': [],
});

/** 24 § Announcements and the log: a standing alert is told on its first day and on this one, in the days it has come; from then on it stands in Jobs. */
export const LOG_STANDING_AGAIN_DAY = 3;

/** The standing alerts of a life in danger: told every day. */
export const LOG_DAILY_ALERTS: readonly string[] = Object.freeze([
  'announce.animal_starving', 'announce.animal_starving.pasture', 'announce.animal_starving.spare', 'announce.animal_starving.shut', 'announce.animal_starving.shut_none',
  'announce.animal_starving.shut_waits', 'announce.animal_starving.pasture_spare', 'announce.starving_shut_in', 'announce.thirsting_shut_in',
  'announce.starving_forbidden', 'announce.thirsting_forbidden',
]);

/** Some standing alerts come and go (rot with every heap, an empty barrel with every brew) or come once a week (a body out of reach): days without one end its run only when they are more than this. */
export const LOG_ROT_GAP_DAYS = 7;
export const LOG_ROT_ALERTS: readonly string[] = Object.freeze([
  'announce.rot_soon', 'announce.miasma_from', 'announce.workshop_no_container', 'announce.unburied.unreachable', 'announce.unburied.unreachable_slab',
]);

/** The Jobs panel's "Waits for you" list shows this many of them; the rest are counted. */
export const WANTS_SHOWN = 4;

/**
 * The seasonal notes (24 § Announcements and the log): notes of a condition that, once told, stands
 * for a while (a stockpile full, emptied a little and filled again each day; a workshop with nothing
 * for one of its orders), told once a season: a line of the key and the same words, but for a count
 * in brackets, already in the log from this season takes the repeat silently.
 */
export const LOG_SEASON_NOTES: readonly string[] = Object.freeze([
  'announce.stockpile_full', 'announce.workshop_missing_input', 'announce.workshop_missing_input.order', 'announce.workshop_cloth_kept', 'announce.workshop_food_kept',
  'announce.weather.snow', 'announce.weather.storm',
]);

/** An entry of the stock bar (24 § Fortress screen layout): the stocked types it counts and the stock category whose picture it shows. */
export interface HudStock {
  readonly key: 'food' | 'drink' | 'wood' | 'stone' | 'bars' | 'cloth' | 'ammo';
  /** Every edible type (13's `edible`). */
  readonly edible?: true;
  /** Every drinkable type (13's `drinkable`). */
  readonly drinkable?: true;
  /** Every type filed under this category path. */
  readonly category?: string;
  /** But those filed under this one, which Stocks shows as a row of its own (soil loads under stone). */
  readonly except?: string;
  /** The category whose picture (`item-cat:`, a top-level one, which every stock has) the entry shows in graphics mode. */
  readonly icon: string;
}

/**
 * The stock bar's entries, left to right: food and drink, whose running out kills; wood, the
 * first year's want for beds, barrels, charcoal and building; stone (raw stone, blocks, gems, as
 * Stocks' stone row counts it, soil aside), for blocks, workshops and walls; metal bars, for the arms and armour raids call for; cloth, without which no wound is
 * dressed; ammunition, the marksdwarves' bolts and arrows and the slingers' stones.
 */
export const HUD_STOCKS: readonly HudStock[] = [
  { key: 'food', edible: true, icon: 'food' },
  { key: 'drink', drinkable: true, icon: 'drink' },
  { key: 'wood', category: 'wood/log', icon: 'wood' },
  { key: 'stone', category: 'stone/raw', icon: 'stone' },
  { key: 'bars', category: 'bar/metal', icon: 'bar' },
  { key: 'cloth', category: 'textile/cloth', icon: 'textile' },
  { key: 'ammo', category: 'ammo', icon: 'ammo' },
];

/** The keyboard cursor keeps at least this many tiles between itself and the edge of the map view; the camera scrolls to keep it. */
export const CURSOR_SCROLL_MARGIN = 3;
/** Device px a left press on the map moves before it is a drag that pans (graphics mode, no tool). */
export const MAP_DRAG_PX = 4;
/** Tiles a thing clicked to open a panel keeps from the map view's right edge (the panel's side) and its left edge; nearer, the view moves it to the middle of the view's width. */
export const PANEL_REVEAL_MARGIN = 2;

/** The views Look's Backspace returns through, the oldest dropped first (24 § Inspection). */
export const LOOK_BACK_MAX = 8;

/** Rejection reason display time in the status bar (D-U4: four seconds). */
export const STATUS_HINT_SECONDS = 4;

/** Rows the depot panel gives its warning that caravans cannot reach the depot (`panels.md` § Depot). */
export const DEPOT_WARNING_ROWS = 9;
/** The kinds of goods the depot panel offers to send, a digit key each (`panels.md` § Depot). */
export const DEPOT_OFFERS = 9;
/** The goods it offers: what a hall makes to sell, by category. */
export const DEPOT_OFFER_CATEGORIES: readonly string[] = ['craft', 'stone/gem_cut', 'textile/cloth', 'drink', 'food/meal', 'food/fish/cured', 'food/meat/cured', 'food/cheese', 'food/honey'];
/** The days of the hall's own eating and drinking that stay out of what it offers. */
export const DEPOT_OFFER_DAYS = 28;
/** The bandages and cloth, for each dwarf of the hall, that stay out of what it offers: at least what its hospitals keep. */
export const DEPOT_OFFER_DRESSINGS_PER_DWARF = 1;
/** The marks a kind is worth, all of it, to be offered. */
export const DEPOT_OFFER_MIN_VALUE = 10;

/** How long the game menu shows what saving did (24 § Game menu). */
export const GAME_MENU_MESSAGE_MS = 3000;

/** `02` § Presets: the preset the embark screen opens with (D-U3). */
export const EMBARK_DEFAULT_PRESET = 'balanced';

/** Hints are evaluated once per this many game hours. */
export const HINT_CHECK_HOURS = 1;

/** `hint_quality` shows at the first item made of this quality tier or better (2, fine). */
export const QUALITY_HINT_TIER = 2;

/** `hint_thane`: the living dwarves at two season changes in a row with no Thane, at which the hint shows. */
export const THANE_HINT_DWARVES = 20;


/**
 * `hint_walk_beds`, `hint_walk_food`: shown when the fortress's last `WALK_HINT_ERRANDS` sleeps (or meals
 * and drinks) were walked to over `WALK_HINT_TILES` tiles on average (10's `walked`).
 */
export const WALK_HINT_TILES = 20;
export const WALK_HINT_ERRANDS = 20;

/** The embark screen's hint line turns over after this many seconds of real time. */
export const EMBARK_HINT_SECONDS = 5;

/** A saved loadout's name is at most this many characters (`02` § Loadouts). */
export const EMBARK_LOADOUT_NAME_MAX = 32;

/** `hint_food`: the stock of edible items is below this many days of eating for the population. */
export const HINT_FOOD_DAYS = 5;
/** Days one edible item feeds one dwarf at the base hunger rate (a meal takes 100 of the 24 hunger a day brings, rounded down to four). */
export const HINT_FOOD_DAYS_PER_ITEM = 4;
/** `24`: the panels and `hint_no_room` say that things wait for room with this many dwarves idle, this many things (stacks) waiting, and this many of their kinds named. */
export const ROOM_WAIT_IDLE = 10;
export const ROOM_WAIT_THINGS = 300;
export const ROOM_WAIT_KINDS = 3;
/** 18 § Siege breakers, A hall in soil: this many rooms are named, and the rest counted. */
export const SOIL_ROOMS_NAMED = 6;
/** 18 § Renown, What loot does: the renown spare arms and armor come to, and their share of the whole in percent, for the line about them. */
export const LOOT_RENOWN_MIN = 5;
export const LOOT_RENOWN_PERCENT = 20;
/** They name bins too when this share of the things would go into bins and no stockpile that takes them has any. */
export const ROOM_WAIT_BIN_PERCENT = 25;
/** In a small hall fewer do: this share of its dwarves idle, and this many things waiting for each of them. */
export const ROOM_WAIT_IDLE_SHARE = 1 / 3;
export const ROOM_WAIT_THINGS_EACH = 6;
/** The drink line and the stock bar's colour: the hall's drink is below this many days of its drinking. */
export const DRINK_LOW_DAYS = 5;
/** 24 § Announcements and the log, Drink runs low: the day of autumn from which water that freezes in winter no longer counts as water in reach. */
export const DRINK_FROST_DAY = 14;
/** Days one drink slakes one dwarf, by the UI's drink line (a drink takes the thirst of two and a half days; 12's kept food counts three). */
export const DRINK_DAYS_PER_ITEM = 3;
/** 13 § Rot: the stocks panel counts, and the alert warns of, food that rots within this many days (24 § Panels). */
export const ROT_ALERT_DAYS = 3;
/** 08 § Vermin: the stocks panel's food row counts the loose food from this many units, what one rat lives on (24 § Panels). */
export const LOOSE_FOOD_NOTE_MIN = 40;
/** Rows under the stocks tree for the selected row's usable line (`panels.md` § Stocks). */
export const STOCKS_USE_ROWS = 2;
/** The most it takes, for a row with many reasons. */
export const STOCKS_USE_ROWS_MAX = 4;
/** The magma-safe materials in stock a magma workshop's material line names at most (14 § Player-facing behavior). */
export const BUILD_MAGMA_NAMED = 3;
/** The quality tier (12's common, the ordinary make) that a Stocks row does not name (`panels.md` § Stocks). */
export const STOCKS_PLAIN_QUALITY = 1;

/** The most rows the Civilizations panel gives the goods a caravan last brought. */
export const CIV_BROUGHT_ROWS = 6;
/** The Mood panel's summary: how many of the thoughts held by most dwarves it lists (`panels.md` § Mood). */
export const MOOD_SUMMARY_THOUGHTS = 5;
/** The fewest cells the Units list leaves its activity column when it widens the name column (`fortress-screen.md` § Sidebar open). */
export const UNITS_ACTIVITY_MIN_COLS = 10;
/** The cells it leaves while an activity shown needs them: "Unconscious" is read whole. */
export const UNITS_ACTIVITY_WHOLE_COLS = 11;
/** The most of the Units panel's rows the section of ideas takes, percent (`panels.md` § Units, Inspirations). */
export const IDEAS_PANEL_PERCENT = 45;
/** The least rows it may take when it needs them, so that one idea shows whole. */
export const IDEAS_MIN_ROWS = 9;

/** Width of a body part's health meter in the creature inspector. */
export const HEALTH_PART_BAR_CELLS = 5;
/** Width of a need's meter in the creature inspector: two needs share a row of the sidebar. */
export const NEED_BAR_CELLS = 4;
/** Width of a skill's meter (the progress to its next level) in the creature inspector. */
export const SKILL_BAR_CELLS = 5;

/** The values and defaults of ui-keymap-and-screens.md § Settings. */
export const SETTINGS_ZOOM_OPTIONS = ['auto', 0.75, 0.875, 1, 1.5, 2] as const;
/** How the game draws: the glyph grid or the graphical mode (23 § Graphical mode). */
export const SETTINGS_DISPLAY_OPTIONS = ['glyphs', 'graphics'] as const;
export const SETTINGS_SNAPSHOT_OPTIONS = [2, 4, 8] as const;
export const SETTINGS_COMBAT_LOG_OPTIONS = ['all', 'hits only', 'off'] as const;
export const SETTINGS_INTRO_OPTIONS = ['first time', 'always', 'off'] as const;
export const SETTINGS_INTRO_STYLE_OPTIONS = ['deep', 'hall'] as const;
/** Where a notch of the wheel up over the map takes the view (T-673): the default goes deeper. */
export const SETTINGS_WHEEL_UP_OPTIONS = ['down a level', 'up a level'] as const;
/** The graphics zoom (23 § Graphical mode › Camera): `auto` or a level of `ISO_ZOOM_LEVELS`. */
export const SETTINGS_GRAPHICS_ZOOM_OPTIONS: readonly (number | 'auto')[] = ['auto', ...ISO_ZOOM_LEVELS];
export const DEFAULT_USER_SETTINGS: Readonly<UserSettings> = Object.freeze({
  autoPauseDanger: true,
  autoPauseAlert: false,
  hints: true,
  colorblind: false,
  zoom: 'auto',
  display: 'graphics',
  edgeScrolling: false,
  autosave: true,
  snapshotsKept: 4,
  combatLog: 'hits only',
  music: true,
  musicVolume: 50,
  sounds: true,
  soundVolume: 50,
  masterVolume: 80,
  mute: false,
  ambience: true,
  ambienceVolume: 50,
  intro: 'first time',
  introSeen: false,
  tutorialOffered: false,
  introStyle: 'deep',
  reducedMotion: false,
  wheelUp: 'down a level',
  graphicsZoom: 'auto',
  minimap: true,
  embarkPreset: '',
  interfaceSizeReset: true,
});

/** 24 § Tuning constants: the seed of the tutorial's world, generated at the standard size (`menus-and-world.md` § Tutorial). */
export const TUTORIAL_WORLD_SEED = 'tutorial-vale';
/** Width of the tutorial's box, cells. */
export const TUTORIAL_BOX_COLS = 44;
/** Tiles marked for digging at once that end the tutorial's step on digging: more than its passage of three (*unmeasured*). */
export const TUTORIAL_DIG_TILES = 9;
/** Logs in stock that end the tutorial's step on felling trees. */
export const TUTORIAL_LOGS = 12;
/** Longest time between two checks of the tutorial's step while no key or click comes, ms. */
export const TUTORIAL_CHECK_MS = 250;
/** Between two frames of a screen on which nothing moves while work behind it wants the processor (the trials of a raid), ms. */
export const CALM_FRAME_MS = 250;

/** 24 § Tuning constants: the intro's stage, in cells (`intro.md` § Stage). */
export const INTRO_STAGE_COLS = 64;
export const INTRO_STAGE_ROWS = 16;
/** 24 § Tuning constants: how long an intro cue shows each frame when its row gives no step. */
export const INTRO_FRAME_MS = 250;
/** 24 § Tuning constants: how long the intro's still title shows with Reduced motion before the main menu opens, ms. */
export const INTRO_STILL_MS = 4000;
/** 24 § Tuning constants: how far below its place each column of a rising piece of intro art starts. */
export const INTRO_RISE_ROWS = 6;
/** 24 § Tuning constants: the deep intro's strip, in art pixels (`deep-intro.md` § Stage). */
export const DEEP_INTRO_STAGE_COLS = 80;
export const DEEP_INTRO_STAGE_ROWS = 30;
/** 24 § Tuning constants: how often the deep intro's static and speckle are drawn anew, ms. */
export const DEEP_INTRO_NOISE_MS = 80;
/** 24 § Tuning constants: how often a shake of the deep intro moves the strip, ms. */
export const DEEP_INTRO_SHAKE_MS = 40;
/** 24 § Tuning constants: the stone blocks of the pillars beside the deep intro's strip, art pixels. */
export const DEEP_INTRO_BLOCK_COLS = 8;
export const DEEP_INTRO_COURSE_ROWS = 4;

/** The music and sound volumes run from 0 to 100 in steps of this many (ui-keymap-and-screens.md § Settings). */
export const SETTINGS_VOLUME_STEP = 10;

/** 24 § Music: the silence between two fortress pieces is drawn between these, in seconds. */
export const MUSIC_SILENCE_MIN_S = 20;
export const MUSIC_SILENCE_MAX_S = 60;
/** 24 § Music: the pause before the main-menu theme plays again. */
export const MUSIC_MENU_GAP_S = 8;
/** 24 § Music: the pause before the tense piece plays again while the danger stands. */
export const MUSIC_TENSE_GAP_S = 3;
/** 24 § Music: the pause after a change of mood (or music turned on) before the next piece. */
export const MUSIC_CHANGE_GAP_S = 3;
/** 24 § Music: how long a stopped piece takes to fade out. */
export const MUSIC_FADE_S = 2.5;
/** 24 § Music: how far ahead of the audio clock notes are handed to the synthesizer. */
export const MUSIC_LOOKAHEAD_S = 1;
/** 24 § Music: the time a piece's last notes take to die away, added to its length. */
export const MUSIC_TAIL_S = 2;
/** 24 § Music: the loudest the music plays, at volume 100. */
export const MUSIC_MASTER_GAIN = 0.6;
/** 24 § Music: the length of the cave reverb, in seconds. */
export const MUSIC_REVERB_S = 2.4;
/** 24 § Music: how long after music turns off (or the volume reaches 0) the audio context is suspended, so the last piece has faded. */
export const MUSIC_SUSPEND_DELAY_S = 3;
/** 24 § Music: the view is deep under the mountain this many levels or more below the ground of its centre's column. */
export const MUSIC_DEEP_LEVELS = 10;

/** 24 § Sound effects: the loudest the sound effects play, at volume 100. */
export const SOUND_MASTER_GAIN = 0.8;
/** 24 § Sound effects: the longest a sound's sample lasts, seconds. */
export const SOUND_MAX_S = 2.5;
/** 24 § Sound effects: a sound this many levels above or below the view's level is still heard. */
export const SOUND_LEVELS = 1;
/**
 * 24 § Sound effects (T-1474): a sound under the open sky below the view's level, which the view
 * looks down on through the open air, is heard this many levels down, as one `SOUND_LEVELS` off.
 */
export const SOUND_OPEN_LEVELS = 4;
/** 24 § Sound effects: a sound is this much quieter for each level it is off the view's level. */
export const SOUND_LEVEL_GAIN = 0.4;
/** 24 § Sound effects: a sound this many tiles outside the columns in view is still heard. */
export const SOUND_EDGE_TILES = 2;
/** 24 § Sound effects: the share of its loudness a sound loses from the view's centre to its edge. */
export const SOUND_FALLOFF = 0.7;
/** 24 § Sound effects: how far to the side a sound at the view's edge is placed (1: all the way). */
export const SOUND_PAN = 0.6;
/** 24 § Sound effects: how often the working dwarves in view are looked at, seconds. */
export const SOUND_SCAN_S = 0.1;
/** 24 § Sound effects: at most this many sounds start a second, over a while. */
export const SOUND_MAX_PER_S = 8;
/**
 * 24 § Sound effects: the routine sounds, whose `Gap` is counted in game time: at speed 4 it lasts
 * four times as long on the clock, so a fast game does not turn a busy hall's eating, drinking,
 * hauling and doors into one sound repeating every second (T-1165), nor a siege's ladders and
 * catapult into a drumroll (T-1469). The others' gaps (the work sounds, the fights) are wall-clock
 * time.
 */
export const SOUND_GAME_GAPS: readonly string[] = ['eat', 'drink', 'door', 'haul_drop', 'ladder', 'rungs', 'catapult', 'stone_strike', 'stone_thud'];
/** 24 § Sound effects: at most this many sounds start at once, after a quiet while. */
export const SOUND_BURST = 4;
/** 24 § Sound effects: at most this many events wait for the next frame's sounds; later ones are let go. */
export const SOUND_QUEUE_MAX = 512;

/** 26 § Ducking: the sounds that duck the music, the world and the ambience. */
export const AUDIO_DUCK_SOUNDS: readonly string[] = ['alarm', 'war_horn', 'roar', 'toll'];
/** 26 § Ducking: the share of their loudness the ducked buses keep. */
export const AUDIO_DUCK_GAIN = 0.4;
/** 26 § Ducking: seconds the duck holds after a ducking sound starts. */
export const AUDIO_DUCK_HOLD_S = 2.5;
/** 26 § Ducking: seconds the ducked buses take to come back. */
export const AUDIO_DUCK_RELEASE_S = 1.5;
/** 26 § Ambience: a fall, a fire, a feast or one of the lingering dead this many tiles outside the columns in view is just not heard. */
export const AMBIENCE_NEAR_TILES = 24;
/** 26 § Ambience: nor one more than this many levels off the view's. */
export const AMBIENCE_NEAR_LEVELS = 4;
/** 26 § Ambience: the share of its loudness such a place keeps for each level it is off the view's. */
export const AMBIENCE_NEAR_LEVEL_GAIN = 0.6;
/** 26 § Ambience: how many tiles of falls and of fires are looked at, at most. */
export const AMBIENCE_NEAR_LOOKS = 128;
/** 26 § Ambience: burning tiles for a fire's full level; a pyre has it alone. */
export const AMBIENCE_FIRE_TILES = 6;
/** 26 § Ambience: guests at the table for the feast's full level. */
export const AMBIENCE_FEAST_GUESTS = 8;
/** 26 § Ambience: the hours at the evening's end over which the feast dies away, and what is left of it then. */
export const AMBIENCE_FEAST_LAST_HOURS = 3;
export const AMBIENCE_FEAST_LAST = 0.25;
/** 26 § Ambience: the `ghost` layer's level for one of the dead whom somebody has seen; for one nobody has, 1. */
export const AMBIENCE_GHOST_SEEN = 0.4;
/** 26 § Ambience: what a mist night leaves of the wind, the rain, the birds and the insects. */
export const AMBIENCE_MIST_HUSH = 0.15;
/** 26 § Ambience: the loudness of the ambience at volume 100. */
export const AMBIENCE_MASTER_GAIN = 0.5;
/** 26 § Ambience: a loop's loudness at its layer's level 1. */
export const AMBIENCE_LOOP_GAIN = 0.6;
/** 26 § Ambience: how often the view's place is read, seconds. */
export const AMBIENCE_PLACE_S = 0.5;
/** 26 § Ambience: seconds a loop takes to reach a new level (the crossfade). */
export const AMBIENCE_FADE_S = 3;
/** 26 § Ambience: the length of a loop, seconds. */
export const AMBIENCE_LOOP_S = 8;
/** 26 § Ambience: the stride of the tiles looked at for magma. */
export const AMBIENCE_SAMPLE_TILES = 4;
/** 26 § Ambience: the share of the tiles looked at that holds magma for the full rumble. */
export const AMBIENCE_MAGMA_SHARE = 0.05;
/** 26 § Ambience: the least magma level at the Sea of Fire. */
export const AMBIENCE_SEA_LEVEL = 0.6;
/** 26 § Ambience: the cave layer's level in the dug halls, out of a cavern. */
export const AMBIENCE_HALLS_LEVEL = 0.35;
/** 26 § Ambience: the least random share of a cue's loudness. */
export const AMBIENCE_CUE_MIN = 0.4;
/** 26 § Ambience: the farthest to the side a cue is placed. */
export const AMBIENCE_CUE_PAN = 0.7;
/** 26 § Ambience: the roost bats in view for the roost layer's full level. */
export const AMBIENCE_ROOST_BATS = 4;
/** 26 § Ambience: what a sleeping bat counts for in the roost layer: a hanging colony only stirs. */
export const AMBIENCE_ROOST_ASLEEP = 0.3;

/** `command-catalog.md` `AddWorkOrder`: "count 1–999 or maintain threshold 1–999" (the picker's bounds, D-U5). */
export const ORDER_COUNT_MIN = 1;
export const ORDER_COUNT_MAX = 999;

/** D-U5: "`+`/`-` ±1, `Shift` ±10". */
export const ORDER_COUNT_BIG_STEP = 10;

/** The threshold a once order takes when it is first switched to `keep ≥ N`. */
export const ORDER_KEEP_DEFAULT = 20;

/** D-U5: recipes "with recent first": how many recently ordered recipes the picker lists. */
export const ORDER_RECENT_MAX = 5;

/** Finished orders the order list keeps as `done` rows for `[r] repeat`. */
export const ORDER_FINISHED_MAX = 3;

/**
 * The labor manager (`ui-screens/panels.md` § Labor manager; UI audit M5). The column heads are the
 * labor names written downward, cut to this many rows; every labor name is unique within them.
 */
export const LABOR_HEADER_ROWS = 9;

/** A window at least this many rows tall writes every labor name in full down its column head. */
export const LABOR_TALL_WINDOW_ROWS = 55;

/** A dwarf's skill in a labor's skill: the levels from which the manager's cell colour changes. */
export const LABOR_SKILL_VALUE_LEVEL = 5;
export const LABOR_SKILL_GOOD_LEVEL = 10;

/** The dwarf-name column of the labor manager, in cells: as wide as the screen allows between these. */
export const LABOR_NAME_COLS_MIN = 14;
export const LABOR_NAME_COLS_MAX = 24;

/** The fewest cells the dwarf's name keeps on the labor manager's row 2 before it goes and the cell's facts stand alone. */
export const LABOR_INFO_WHO_MIN = 4;

/** One labor column of the labor manager, in cells: as wide as the screen allows between these. */
export const LABOR_CELL_COLS_MIN = 2;
export const LABOR_CELL_COLS_MAX = 4;

/**
 * The profession templates of the labor manager: applying one turns exactly these labors on and
 * every other labor off (D-246). Hauling stays on in the working professions because haul jobs
 * rank below default work (`HAUL_PRIORITY`, 11 § Tuning constants); a soldier keeps none.
 */
export const LABOR_TEMPLATES: readonly { readonly id: string; readonly labors: readonly string[] }[] = Object.freeze([
  { id: 'miner', labors: ['mining', 'hauling'] },
  { id: 'hauler', labors: ['hauling'] },
  { id: 'farmer', labors: ['farming', 'herbalism', 'brewing', 'cooking', 'hauling'] },
  { id: 'crafter', labors: ['carpentry', 'masonry', 'crafts', 'mechanics', 'gem_cutting', 'leather', 'textiles', 'smelting', 'smithing', 'hauling'] },
  { id: 'soldier', labors: [] },
  { id: 'none', labors: [] },
]);

/** The titles a dwarf can hold, in the title table's order (10 § Titles). */
export const TITLE_IDS = ['thane', 'warden', 'broker', 'chief_medic'] as const;

/** `RenameSquad`: a name of at most 32 characters (16's `renameSquad`). */
export const SQUAD_NAME_MAX_CHARS = 32;

/**
 * The function tags a lever or a plate can be linked to (14 § Mechanisms; `LinkMechanism` refuses
 * any other target with `not_linkable`). The building panel lists and names only these (U-05).
 */
export const LINKABLE_TAGS: readonly string[] = Object.freeze(['door', 'hatch', 'floodgate', 'bridge', 'trap:spike', 'trap:blast', 'cage']);

/** A pressure plate's smallest creature size changes by this much per `←` `→` (a dwarf is 60; U-05). */
export const PLATE_SIZE_STEP = 10;

/** The largest "smallest size" the plate editor offers. */
export const PLATE_SIZE_MAX = 300;

/** The deepest fluid a plate can wait for: the fluid grid has levels 0..7 (`SetPlateTrigger`). */
export const PLATE_LEVEL_MAX = 7;

/** The stockpile editor uses the quality tiers accepted by SetStockpileFilter. */
export const STOCKPILE_QUALITY_MIN = 0;
export const STOCKPILE_QUALITY_MAX = 5;

/** Responsive horizontal spacing for the minimum eighty-column viewport. */
export const UI_NORMAL_SPACING = 3;
export const UI_COMPACT_SPACING = 1;
export const EMBARK_PRESET_SPACING = 4;
/** The embark presets menu opens at most this many cells wide, room for each preset's description. */
export const EMBARK_PRESETS_WIDTH = 78;
/** Rows a notch of the mouse wheel scrolls an embark list. */
export const EMBARK_WHEEL_ROWS = 3;
/** A press held on an embark row acts again after the first of these, then every second of them, milliseconds. */
export const EMBARK_REPEAT_FIRST_MS = 340;
export const EMBARK_REPEAT_MS = 80;

/** The world map's site summary names at most this many species, layers or ores in a row, then "and N more". */
export const SITE_LIST_NAMES = 2;

/** How long the world map's cursor rests on a site before its local map is looked at for bat roosts, in milliseconds. */
export const SITE_SURVEY_REST_MS = 300;

/** The width of the site summary's row labels in the region panel ("Climate" and two spaces). */
export const SITE_LABEL_COLS = 9;

/** Where the words of the region panel's blocks Who comes here and Neighbours start ("Dangerous animals" and three spaces). */
export const COMES_LABEL_COLS = 20;

/**
 * The world map's starting cursor prefers a site that lacks no essential only within the world's size
 * divided by this of the centre (Chebyshev), so it never starts in a corner.
 */
export const START_SITE_REACH_DIVISOR = 4;

/** `ui-screens/menus-and-world.md` § World map: the highest peril a first hall is offered; at 1 and 2 goblins come, few and late enough to learn on. */
export const START_SITE_PERIL_MAX = 2;

/**
 * The biomes of an easy start, which the world map's starting cursor prefers to any other among the
 * sites that lack nothing within its reach (24 § Tuning constants; `ui-screens/menus-and-world.md` § World map).
 */
export const START_SITE_EASY_BIOMES: readonly string[] = ['temperate_grassland', 'temperate_forest'];

/** The biomes of a hard start, which the starting cursor takes after every other (mud and crocodiles, sand, cold, bare rock). */
export const START_SITE_HARD_BIOMES: readonly string[] = ['wetland', 'desert', 'tundra', 'alpine'];

/** How far inside its row a key cap sits at the top and the bottom in graphics mode, px: the lettering's air (24 § Graphical interface › Marks; *unmeasured*). */
export const GUI_KEYCAP_INSET_PX = 1;

/** How long an alert or danger line shows as a card over the map in graphics mode, seconds (24 § Graphical interface; *unmeasured*). */
export const GUI_FEED_SECONDS = 8;

/** Most cards shown at once over the map in graphics mode (*unmeasured*). */
export const GUI_FEED_CARDS = 4;

/** The narrowest a feed card is, in cells, while the map view has room; a card is half the view's width (*unmeasured*). */
export const GUI_FEED_MIN_COLS = 32;

/** The most rows a feed card's words take (*unmeasured*). */
export const GUI_FEED_ROWS = 4;

/** The minimap's width inside its frame, cells of 16 CSS px (fewer, larger cells above Interface size 1: `minimapCols`); its rows follow the world's shape (24 § Graphical interface; *unmeasured*). */
export const GUI_MINIMAP_COLS = 12;

/** The narrowest the minimap is made to fit a small map view, cells; narrower, neither box is drawn (*unmeasured*). */
export const GUI_MINIMAP_MIN_COLS = 6;

/** The level gauge's width with its frame, cells. */
export const GUI_GAUGE_COLS = 5;

/** The longest the minimap's picture is kept before it is drawn anew, ms (*unmeasured*). */
export const GUI_MINIMAP_REFRESH_MS = 500;

/**
 * Graphics mode: the share of the map view's rows under the stock bar that a panel, its title row
 * included, may take and still be laid over the map; a taller panel stands beside the map (24 §
 * Fortress screen layout; *unmeasured*).
 */
export const GUI_PANEL_OVER_SHARE = 0.75;

/**
 * Graphics mode: the fewest rows a panel taller than `GUI_PANEL_OVER_SHARE` whose lists scroll (a
 * workshop, a category's Build list) is cut to and laid over the map, so that the map does not
 * move as it opens; with fewer rows to take (a small window) it stands beside the map (24 §
 * Fortress screen layout; *unmeasured*).
 */
export const GUI_PANEL_SCROLL_MIN_ROWS = 32;

/** The seed of a playground's site, with its terrain's id after a bar (24 § Playground). */
export const PLAYGROUND_SEED = 'playground';

/** Levels under the surface at which the `rock` playground's view opens. */
export const PLAYGROUND_ROCK_DEPTH = 8;

/** The quality of an engraving a playground carves at once (12's tiers from 0: 3 is superior). */
export const PLAYGROUND_ENGRAVING_QUALITY = 3;

/** The systems a playground keeps quiet: the ones that bring creatures (08, 18, 20, 21, 25). */
export const PLAYGROUND_QUIET_SYSTEMS: readonly string[] = ['08', '18', '20', '21', '25'];

/**
 * The materials a playground builds in, the first its default, `x` cycling them with a building
 * tool: stones, woods, metals and the rest that read differently on the map.
 */
export const PLAYGROUND_MATERIALS: readonly string[] = [
  'granite', 'marble', 'limestone', 'slate', 'basalt', 'sandstone', 'obsidian', 'brick',
  'oak', 'pine', 'birch', 'ironwood', 'willow',
  'iron', 'copper', 'bronze', 'steel', 'silver', 'gold', 'star_steel',
  'glass', 'glowstone', 'bone',
];

/** How many rows of Look's tile list get a number to open them by, `[1]` to `[9]` (24 § Inspection). */
export const LOOK_NUMBERED_ROWS = 9;

/** The fewest columns at which New world and the world map take the large screen's layout (*unmeasured*). */
export const FRONT_WIDE_COLS = 100;

/** The fewest rows at which New world and the world map take the large screen's layout (*unmeasured*). */
export const FRONT_WIDE_ROWS = 40;

/** New world's setup column on a large screen, cells (*unmeasured*). */
export const FRONT_SIDE_COLS = 52;

/** Giant mushrooms in sight at a cavern's first sight that make them what its line tells of (24 § Announcements and the log, The great moments). */
export const CAVERN_WONDER_SHROOMS = 5;
/** 03 § Discovery, the word at the brink: how many things a dwarf names, how near a thing is simply here, from how far on a way is a long one, and how far off something is seen to move, in tiles. */
export const BRINK_THINGS = 3;
export const BRINK_HERE = 6;
export const BRINK_LONG = 30;
export const BRINK_STIRS = 30;

/** Wild animals that come together, of a kind the log has told of before, are told as a herd from this many, of a kind at least this large (`size`, 08) (24 § Announcements and the log). */
export const HERD_NEWS_MIN = 4;
/** 24 § Announcements and the log, Placed and waiting: a placed thing's build job this many days old that waits behind other work is told of, once in a hall (*unmeasured*). */
export const PLACED_WAIT_DAYS = 5;
/** 13 § Value, *Old treasure*: so many days after the line no other piece of one is told. */
export const TREASURE_QUIET_DAYS = 28;
/** 07 § Player-facing behavior: an empty farm plot whose `plant` jobs are this many days old says why, in its panel and once a season in the log (*unmeasured*). */
export const PLOT_WAIT_DAYS = 3;
/** Placed and waiting: the kinds of thing the line names at most, the most of a kind first (*unmeasured*). */
export const PLACED_WAIT_KINDS = 3;
export const HERD_NEWS_SIZE = 20;

/** 24 § Input model: so long after the wheel turned a list it does nothing to the map: the same turn of the finger went past the list's end, ms (*unmeasured*). */
export const WHEEL_LIST_MS = 500;

/**
 * 24 § Input model, A button held down: how long a `[-]` or `[+]` is held before it steps by itself, how often it steps
 * then, and how often once it has done so for `HOLD_FAST_AFTER_MS`, ms (*unmeasured*).
 */
export const HOLD_DELAY_MS = 400;
export const HOLD_STEP_MS = 100;
export const HOLD_FAST_AFTER_MS = 1000;
export const HOLD_FAST_MS = 30;
/** The button may move under the pointer as its number grows a digit: this many cells beside it still hold it. */
export const HOLD_SLACK_COLS = 3;

/** The line that says who has the picks or the axes (`panels.md` § Jobs): this many jobs that need one have been open for this many days (*unmeasured*). */
export const TOOL_LINE_JOBS = 10;
export const TOOL_LINE_DAYS = 2;
/** The log says that all the picks or the axes are with soldiers once that has lasted this many days, once a season (24 § Announcements and the log; *unmeasured*). */
export const TOOL_OUT_DAYS = 3;
/** The squad page says when a member keeps one of the hall's last this many picks or axes (*unmeasured*). */
export const TOOL_LINE_FEW = 3;

/** A room in one box (24 § Input model): rock dug at most between its door and the way, and how far out a way is looked for (*unmeasured*). */
export const ROOM_WAY_MAX = 3;
export const ROOM_WAY_LOOK = 12;
/** Another room like it: rooms along the wall it looks at each way, and places in a row that will not do before it turns (*unmeasured*). */
export const ROOM_REPEAT_STEPS = 16;
export const ROOM_REPEAT_MISSES = 2;

/** The last lines of the log among which the return of a party still offers its tale by a key (24 § Announcements and the log): the log strip's rows. */
export const TALE_LINE_ROWS = 3;

/** 24 § Announcements and the log, Loose and costly: the worth in marks of a thing (or a stack) that is told of, the days it has to lie first, and the kinds the line names at most (*unmeasured*). */
export const LOOSE_GOODS_WORTH = 50;
export const LOOSE_GOODS_DAYS = 7;
export const LOOSE_GOODS_KINDS = 3;

/** 24 § Inspection, What the hall tells of him: the deeds kept of a dwarf beside how it came, the lightest going first. */
export const PERSON_DEEDS = 8;
/** The lines of a card at most, how it came among them. */
export const PERSON_LINES = 5;
/** The dead of whom craft, traits and deed are kept, for their epitaphs. */
export const PERSON_DEAD = 300;

/** 24 § Announcements and the log, Quiet weeks: the hour of the evening the line comes at. */
export const QUIET_HOUR = 20;
/** Days in which no line named anybody of the hall before one of these does. */
export const QUIET_AFTER_DAYS = 3;
/** Days without an alert that is news. */
export const QUIET_ALERT_DAYS = 1;
/** Days between two of them. */
export const QUIET_EVERY_DAYS = 4;
/** Days, three years, before a line is told again. */
export const QUIET_AGAIN_DAYS = 336;
/** Days before one who was named is named again. */
export const QUIET_NAME_DAYS = 20;

/** 24 § Announcements and the log, Fine stone: a stone of this value or more is not to be made into anything that comes. */
export const FINE_STONE_VALUE = 3;

/** 18 § Player-facing behavior, The hall can work: how long a raid or a siege has waited with no way in, four hours, before the player is told so (unmeasured). */
export const HALL_SHUT_TICKS = 200;

/** 25 § The sanctum: the glowcap one press of [-] or [+] adds to what a sanctum leaves. */
export const GLOWCAP_KEPT_STEP = 5;

/** 12 § Player-facing behavior, What a study takes: the plot of glowcap its harvests are counted by. */
export const GLOWCAP_PLOT_TILES = 9;
