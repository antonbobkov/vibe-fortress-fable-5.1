/**
 * The tuning constants of `02-systems/23-rendering.md` § Tuning constants.
 *
 * `23` is owned by `render/`, which is not a system directory, so these rows have no
 * `src/systems/<id>/constants.ts` to live in and they are not in `01-architecture/constants.md`
 * (which `test/unit/constants.test.ts` pins row for row). They live here, verbatim, for the same
 * reason `src/core/path-constants.ts` holds 22's rows. See docs/process/tooling.md § Where code constants live outside the systems.
 *
 * Global screen constants (`CELL_PX_ZOOM_1`, `ZOOM_LEVELS`, `MIN_VIEW_COLS`, `MIN_VIEW_ROWS`,
 * `SIDEBAR_COLS`, `STATUS_ROWS`, `LEVELS_VISIBLE_BELOW`, `TARGET_FPS`) stay in
 * `src/core/constants.ts`, because `constants.md` carries them.
 */

/** The grid the automatic zoom keeps at least: the largest level of 1 or more that leaves this many cells. */
export const AUTO_ZOOM_MIN_COLS = 100;
export const AUTO_ZOOM_MIN_ROWS = 56;

/**
 * Graphics mode's interface level between 0.75 and 1 (cells of 14 px, letters drawn at 1.75 times
 * the font, 23 § Atlas): `Auto` takes it where it leaves `GRAPHICS_AUTO_MIN_COLS` columns, so a
 * 1920 × 1080 screen holds 137 × 77 cells (owner, 2026-12-17: the interface was too large).
 */
export const GRAPHICS_FINE_ZOOM = 0.875;
/** The columns graphics mode's `Auto` keeps at least (its rows are `AUTO_ZOOM_MIN_ROWS`). */
export const GRAPHICS_AUTO_MIN_COLS = 128;

/**
 * The least grid of graphics mode at an interface size of 1 or more (23 § Canvas and cells): a
 * size the window cannot fit at `MIN_VIEW_COLS` × `MIN_VIEW_ROWS` shows this many cells or more,
 * larger, before it steps down; 1280 × 800 holds it at 1.5 (53 × 33 cells of 24 px).
 */
export const GRAPHICS_MIN_VIEW_COLS = 52;
export const GRAPHICS_MIN_VIEW_ROWS = 26;

/** Announcement strip above the status bar, in cell rows. */
export const LOG_ROWS = 3;

/** Colored atlases kept in the LRU. */
export const ATLAS_COLOR_CACHE = 128;

// Graphical mode: sprites

/** The side, in pixels, of one square page of the sprite atlas. */
export const SPRITE_PAGE_PX = 512;
/** Pictures nobody has asked for yet are drawn at the end of a frame until it has taken this long, ms; a frame of a hidden page, the second. */
export const ART_FRAME_MS = 8;
export const ART_HIDDEN_FRAME_MS = 100;

/** Material-tinted frames kept in the LRU, one per (frame, colour). */
export const SPRITE_TINT_CACHE = 2048;

/** A species colour whose relative luminance (sRGB, 0 … 1) is under this draws its creatures with a lit rim. */
export const CREATURE_RIM_LUMINANCE = 0.07;

/** How far a dark creature's rim colour is lifted from its species colour toward `text`. */
export const CREATURE_RIM_LIFT = 0.45;

/** Milliseconds per animation frame of a sprite. */
export const ISO_FRAME_MS = 125;

/** The bundled font's design grid: each glyph is this many pixels square (23 § Atlas). */
export const ATLAS_FONT_DESIGN_PX = 8;

/** The atlas reads the font's shapes at this many times its design size, one design pixel to a square of samples. */
export const ATLAS_FONT_SAMPLE = 4;

/**
 * The graphical interface's lettering: the design rows a pixel shorter each (the row under the
 * capitals' top and the descenders' row), so a letter at two or more px a design px is two px
 * shorter than its cell, with a pixel of air above and below.
 */
export const ATLAS_LETTER_SHORT_ROWS: readonly number[] = [1, 7];

/** Multiplier applied to every channel per dimming step. */
export const DIM_FACTOR = 0.55;

/** Milliseconds per animation phase of an active fluid tile. */
export const FLUID_ANIM_MS = 500;

/** An assigned designation's tint on its bright phase: every channel times this (23 § Animation). */
export const DESIGNATION_PULSE_FACTOR = 1.5;

/** Blend factor for zone backgrounds. */
export const ZONE_TINT_ALPHA = 0.25;

/** A tile in a hostile shooter's line of fire (19): its background blends `hostile` at this (the glyph map's dim red). */
export const FIRE_LINE_TINT_ALPHA = 0.3;

/** The graphical map's line of fire: the diamond's faint `hostile` wash, and its hatch's strength. */
export const ISO_FIRE_LINE_FILL_ALPHA = 0.16;
export const ISO_FIRE_LINE_HATCH_ALPHA = 0.55;

/** The least relative luminance of a zone's background: a tint on a black cell is lifted to it. */
export const ZONE_TINT_MIN_LUMA = 0.18;
/** The same for a tomb: a darker ground, so the grey stone of its coffins reads light on it. */
export const TOMB_TINT_MIN_LUMA = 0.05;

/** The selected zone's tiles blend at this many times `ZONE_TINT_ALPHA`. */
export const ZONE_SELECTED_ALPHA_FACTOR = 2;

/**
 * The graphical map's own zone colours, one hue each and bright enough to read on lit grass: the
 * palette's zone rows are dark grounds for glyphs, several of them near one olive or one grey.
 */
export const ISO_ZONE_COLORS: Readonly<Record<string, number>> = Object.freeze({
  pasture: 0x7ce05a,
  farm_plot: 0xd07a3a,
  gather: 0xd8d040,
  compost: 0x9a7040,
  dump: 0xb4ac80,
  archery_range: 0x40c8a0,
  barracks: 0x8494b8,
  tomb: 0xd0d0d0,
  meeting_area: 0x9c84f0,
  sanctum: 0x40d0e0,
  stockpile: 0x4c94f0,
  bedroom: 0xc864e0,
  dining_hall: 0xf0b840,
  hearth_hall: 0xf08030,
  hospital: 0xf06070,
  fishing: 0x3c6cf0,
});

/** The graphical map's zone border: how deep its band is, px (and the selected zone's), and the strength of the dark rule inside it. */
export const ISO_ZONE_BORDER_PX = 2;
export const ISO_ZONE_BORDER_SELECTED_PX = 3;
export const ISO_ZONE_RULE_ALPHA = 0.6;

/**
 * The graphical map's shadow under a loose item outdoors: its strength, how much wider than the
 * item's picture it is and the least it measures, px (it is half as tall as it is wide).
 */
export const ISO_ITEM_SHADOW_ALPHA = 0.4;
export const ISO_ITEM_SHADOW_GROW_PX = 4;
export const ISO_ITEM_SHADOW_MIN_W = 10;
export const ISO_ITEM_SHADOW_MIN_H = 6;

/** The graphical map's ring round the foot of a tree marked to chop: pale green, which the crown does not hide. */
export const ISO_CHOP_RING_COLOR = 0xc8ffb4;

/** Surface variety (23 § Compositor step 2): the period, in tiles, of the patch field that groups tints. */
export const SURFACE_PATCH_PERIOD = 7;

/** How far a grass tile leans toward its patch's tint, at most. */
export const GRASS_TINT_ALPHA = 0.55;

/**
 * The graphical map's outdoor grass leans toward its place between the biome's grass tints at this
 * share of `GRASS_TINT_ALPHA`, the same on every tile (the glyph map's half or whole by tile hash
 * would draw a quilt of diamonds).
 */
export const ISO_GRASS_TONE_STRENGTH = 0.75;

/**
 * The graphical map's outdoor grass in its season, by season (spring, summer, autumn, winter): the
 * colour its tone leans toward and how far, or null for none. Spring and summer keep the biome's
 * greens; autumn turns olive, winter a dull straw grey, as the trees turn.
 */
export const ISO_GRASS_SEASON: readonly ({ readonly color: number; readonly alpha: number } | null)[] = Object.freeze([
  null,
  null,
  Object.freeze({ color: 0xa69a52, alpha: 0.45 }),
  Object.freeze({ color: 0x9c987e, alpha: 0.6 }),
]);

/** The steps the graphical map blends two neighbouring grass tints in, along the patch field. */
export const ISO_GRASS_TONE_STEPS = 6;

/** How far the graphical map darkens wet grass (grass under mud) toward black. */
export const ISO_WET_GRASS_DARK = 0.3;

/** One wet grass tile in this many, by tile hash, shows a pool of rain water (T-1223: fewer, from 8). */
export const ISO_PUDDLE_ONE_IN = 24;

/** One mud tile in this many, by tile hash, shows a pool of rain water (T-1223: fewer, from 3). */
export const ISO_MUD_PUDDLE_ONE_IN = 9;

/** How far a pool of rain water on wet grass leans from the grass's colour toward the water's shallowest (`water_1`). */
export const ISO_PUDDLE_WATER_MIX = 0.3;

/** A pool's opacity over its ground. */
export const ISO_PUDDLE_ALPHA = 0.85;

/** How far a pool's glint leans from the water's shallowest colour toward white. */
export const ISO_PUDDLE_GLINT_LIGHT = 0.35;

/** Of a plant's or boulder's four side neighbours, how many outdoor grass ones put it on the meadow's grass, and how many wet grass ones make that grass wet. */
export const ISO_PLANT_GRASS_SIDES = 2;

/** How far a bare rock floor in a lichen or moss patch leans toward its tint. */
export const ROCK_TINT_ALPHA = 0.5;

/** The share (`Fixed`) of the patch field above which a bare rock floor carries lichen or moss. */
export const ROCK_TINT_FROM = 450;

/** A tree's or shrub's lighter shade: every channel times this. */
export const PLANT_SHADE_LIGHT = 1.25;

/** A tree's or shrub's darker shade: blended this far toward black. */
export const PLANT_SHADE_DARK = 0.3;

/** The bundled square bitmap font, loaded before the browser builds any atlas. */
export const BUNDLED_FONT_FAMILY = 'DeepholmMono';

// Graphical mode: projection

/** The floor diamond's width in px at zoom 1: one tile's step along `u` or `v` moves half of it across. */
export const ISO_TILE_W = 32;

/** The floor diamond's height in px at zoom 1: one tile's step along `u` or `v` moves half of it down. */
export const ISO_TILE_H = 24;

/** One level's height in px at zoom 1: the terrain basis' `c`. */
export const ISO_LEVEL_PX = 10;

/** A thing's height in px at zoom 1: the object basis' `c`, the box a standing sprite is drawn in. */
export const ISO_OBJECT_PX = 15;

/** The graphical map's integer zoom scales, smallest first. */
export const ISO_ZOOM_LEVELS: readonly number[] = [1, 2, 3, 4];

/** Levels below the view's level that the cut draws, where the space above them is open. */
export const ISO_LEVELS_BELOW = 8;

/** Lighting steps a level below the view's is darkened by, for each level down (a quarter: 0.86 a level). */
export const ISO_BELOW_LEVEL_STEPS = 0.25;

/**
 * The most lighting steps the depth below the view's level darkens a level by (two levels down and
 * deeper): the levels deeper still look the same from the view's level and the one above, so a
 * level change builds two levels' layers anew, not all eight.
 */
export const ISO_BELOW_STEPS_MAX = 0.5;

/** The lip's colour: the pale line along a floor's near edge where the ground beyond it drops a level. */
export const ISO_LIP_COLOR = 0xe4eeb0;

/** The lip's opacity. */
export const ISO_LIP_ALPHA = 0.9;

/** Tiles across the map view that the graphical `Auto` zoom keeps at least. */
export const ISO_AUTO_MIN_TILES = 24;

// Graphical mode: renderer

/**
 * Static layers a paced renderer builds in one frame while older ones of their places stand in (or
 * while a turn or a level change holds the view last drawn).
 */
export const ISO_LAYER_REDRAWS_PER_FRAME = 4;

/**
 * The ops a paced frame draws into the static layers it builds, at most (a tile's ops past it): a
 * layer larger is built over several frames. An op kept from the layer's older version is not counted.
 */
export const ISO_LAYER_BUILD_OPS_PER_FRAME = 300;

/**
 * What a tinted frame counts for in a paced frame's ISO_LAYER_BUILD_OPS_PER_FRAME when the layers it
 * builds ask for it and the renderer has not seen it asked for before (the canvas backend makes it
 * as it draws the layer, in the same frame): about as long as this many ops built and drawn. A
 * lighting step's tinted frames are so made over several frames.
 */
export const ISO_LAYER_TINT_OPS = 20;

/**
 * The same for the layers of a view held back while they are built (a turn or a level change), where
 * there is no clock: the held view's frames draw its picture as it was, with no moving pass, so they
 * build more. On the game's clock ISO_HELD_BUILD_MS alone bounds them.
 */
export const ISO_HELD_BUILD_OPS_PER_FRAME = 1600;

/**
 * The most time, ms, a held view's frame spends building on the game's clock: it stops at the tile
 * past it, so a slow machine builds fewer ops a frame.
 */
export const ISO_HELD_BUILD_MS = 5;

/**
 * How far the view's centre moves in one frame, tiles, for the frame to be a jump (an alert, `Home`,
 * the minimap, `Shift` with an arrow): what it brings into view is drawn at once, as it is now, and
 * with a change of level or a turn the whole view. An arrow held or a drag moves it less.
 */
export const ISO_JUMP_TILES = 3;

/**
 * What beginning a layer's build for a held view counts for in a frame's ISO_LAYER_BUILD_OPS_PER_FRAME
 * (its set-up costs about as much as drawing this many ops): those builds are not counted against
 * ISO_LAYER_REDRAWS_PER_FRAME, since their canvases are drawn over the frames after.
 */
export const ISO_LAYER_BEGIN_OPS = 60;

/** The ops of the layers built for a held view the canvas backend draws into their canvases in one frame. */
export const ISO_LAYER_DRAW_OPS_PER_FRAME = 1600;

/**
 * The time, ms, the canvas backend aims to spend drawing a held view's layers in one frame on the
 * game's clock: it draws as many ops (within ISO_LAYER_DRAW_OPS_PER_FRAME) as the frames before
 * drew in that time, at least ISO_LAYER_DRAW_OPS_MIN. A frame that builds none of the view's layers
 * has ISO_HELD_BUILD_MS more.
 */
export const ISO_HELD_DRAW_MS = 4;
export const ISO_LAYER_DRAW_OPS_MIN = 60;

/**
 * While its view is settled, a paced renderer builds ahead the layers of the views a level up and a
 * level down that no layer of their places stands in for: at most this many ms a frame on the game's
 * clock (a step at least); and the canvas backend draws them
 * into its keeping, as many ops as the frames before drew in ISO_AHEAD_DRAW_MS, in a frame with
 * nothing else to draw of layers, while they fit within ISO_AHEAD_CANVAS_SHARE of ISO_LAYER_CANVAS_BYTES.
 */
export const ISO_AHEAD_BUILD_MS = 1;
export const ISO_AHEAD_DRAW_MS = 1;
export const ISO_AHEAD_CANVAS_SHARE = 0.75;

/** What a tinted frame made while drawing a held view's layers counts for in a frame's `ISO_LAYER_DRAW_OPS_PER_FRAME`: about as long as that many ops. */
export const ISO_TINT_MADE_OPS = 5;

/**
 * Once a held view's layers are drawn, the canvas backend makes ready what the frame that shows it
 * draws: this many tinted frames of its moving pictures a frame; for the list handed the last time,
 * its creatures' layered pictures (as many a frame as any frame makes); then its base and a frame of
 * it ahead, ISO_READY_STEPS_PER_FRAME steps a frame (a layer of the base, or a picture or mark of the
 * frame) and, on the game's clock, as many as the frames before did in ISO_READY_DRAW_MS, at least
 * ISO_READY_STEPS_MIN and at most ISO_READY_STEPS_MAX (T-1051: so no frame after a turn is long, the
 * turn showing a few frames later).
 */
export const ISO_READY_TINTS_PER_FRAME = 48;
export const ISO_READY_STEPS_PER_FRAME = 32;
export const ISO_READY_DRAW_MS = 4;
export const ISO_READY_STEPS_MIN = 4;
export const ISO_READY_STEPS_MAX = 400;

/**
 * The bytes (width × height × 4) of the static layers' canvases the canvas backend keeps at most,
 * least recently used out: with the atlas's pages and the composer's canvases, within the
 * presentation's 100 MB.
 */
export const ISO_LAYER_CANVAS_BYTES = 60 * 1024 * 1024;
/** What ISO_LAYER_CANVAS_BYTES is multiplied by while the light passes and the view is drawn in both (dusk, dawn, a change of the weather). */
export const ISO_PASSING_CANVAS_SHARE = 2;

// Graphical mode: creatures

/** The time a creature's picture takes to slide from its last tile to its tile, ms. */
export const ISO_STEP_TWEEN_MS = 150;

/** 23 › Creatures: the time a creature's picture takes to drop one level when it falls, ms; `levels` levels take `√levels` times it, falling faster as it goes (*unmeasured*). */
export const ISO_FALL_MS = 250;

/** 23 › Creatures: how much of a creature swimming in deep water shows above the surface, px from the top of its head: a dwarf's head and shoulders (*unmeasured*). */
export const ISO_SWIM_SHOWN_PX = 8;

/** 23 › Creatures: the opacity of the ripple ring round a creature standing in a liquid. */
export const ISO_RIPPLE_ALPHA = 0.7;

/** 23 › Creatures › Need poses: how near the hearth's middle (tiles, either way) a dwarf warms itself, shelters facing it, or turns its chair to it (*unmeasured*). */
export const ISO_HEARTH_REACH = 3;

/** 23 › Creatures › Need poses: how far (tiles, either way, on its level) a talking dwarf looks for the dwarf it turns to: 10's reach of a talk. */
export const ISO_TALK_REACH = 2;

/** 23 › Creatures › The twirl: the chance, ‰, that a resting dwarf twirls in a game hour (*unmeasured*: about once in eight hours at rest). */
export const ISO_TWIRL_PERMILLE = 125;

/** 23 › Creatures › The twirl: the same for a content dwarf (15's mood tier `content` or `ecstatic`), and for one talking (a little dance; *unmeasured*). */
export const ISO_TWIRL_HAPPY_PERMILLE = 250;

/** 23 › Creatures › The twirl: the frame steps (`ISO_FRAME_MS` each) one twirl takes: a facing a step, twice round. */
export const ISO_TWIRL_STEPS = 8;

/** 23 › Creatures › The twirl: the ticks after its twirl's tick within which a dwarf that comes to rest still twirls. */
export const ISO_TWIRL_WINDOW_TICKS = 10;

/** The share of a dwarf's, a hostile's or a tame animal's picture that things in front of it must hide before its silhouette is drawn over them. */
export const ISO_SILHOUETTE_MIN_HIDDEN = 0.25;

/** The opacity of a silhouette's inside; its outline is drawn whole. */
export const ISO_SILHOUETTE_FILL_ALPHA = 0.35;
/** How far a dead dwarf's colours (skin, hair, clothes, gear) are drawn toward grey, so the dead are told from the fallen alive. */
export const ISO_CORPSE_PALLOR = 0.5;

/**
 * T-1182, 23 › Creatures: the opacity of each of the two dark diamonds of a creature's ground
 * shadow (`fx:shadow`), the inner one over the outer, so a standing figure is set off from the
 * goods round it (*unmeasured*).
 */
export const ISO_CREATURE_SHADOW_ALPHA = 0.22;

/**
 * T-1182, 23 › Items: the goods on a stockpile's tile are drawn at this share of their colour, a
 * step darker than goods elsewhere, so the dwarves among them stand out (*unmeasured*).
 */
export const ISO_STOCKPILE_GOODS_SHADE = 0.66;

/**
 * 23 › Items: an item drawn in its floor's own colour (a stone dug from that rock) off a stockpile
 * is drawn at this multiple of it, so it stands up from the floor as a lit lump (*unmeasured*).
 */
export const ISO_OWN_FLOOR_ITEM_LIFT = 1.3;

/**
 * The opacity of the ward's shell over a warded creature (`fx:ward/shell`), on the two frames of
 * its shimmer; Reduced motion holds the first.
 */
/** 23 › Creatures: the least zoom at which the Thane wears its crown; smaller, a crown is a speck (*unmeasured*). */
export const ISO_CROWN_MIN_ZOOM = 2;
export const ISO_WARD_SHELL_ALPHA: readonly [number, number] = [0.55, 0.8];

// The great beasts, the nests and the vermin

/** 23 § After step 9: how many levels over the level in view a great beast still marks the tile under it (*unmeasured*). */
export const GREAT_BEAST_ABOVE_LEVELS = 5;
/** 23 › Creatures: the ring under a great beast, px (another creature's is 22 × 12). */
export const ISO_GREAT_RING: readonly [number, number] = [40, 22];
/** 23 › Creatures: how far over its tree's foot a nest is drawn, px. */
export const ISO_NEST_UP_PX = 20;
/** 23 › Creatures: how far under its floor's own place a dam's heap of logs is drawn, px, so that it stands a little over the banks. */
export const ISO_DAM_DOWN_PX = 4;
/** The relative luminance from which an ore's colour takes a black sign on it, and not a white one. */
export const ORE_SIGN_PALE = 0.25;
/** How far over its floor's middle the mark of noticed ore is drawn, so that a tunnel's near wall does not hide it. */
export const ISO_ORE_SIGN_UP_PX = 6;
/** 23 › Creatures: the hidden beast's eyes shut for `EYES_BLINK_MS` every `EYES_BLINK_PERIOD_MS`; on the glyph map for one frame of its clock. */
export const EYES_BLINK_PERIOD_MS = 4000;
export const EYES_BLINK_MS = 200;
/** 23 › Creatures: where vermin stand on a tile with goods or with another creature on it, px off its middle, by id. */
export const ISO_VERMIN_AT: readonly (readonly [number, number])[] = [[-9, 7], [9, 7], [0, 10]];

// Graphical mode: fluids and weather

/** Water's opacity by band of the water ramp (levels 1–2, 3–4, 5–6, 7): the floor shows through the shallows; deep water's starts at the third band's. */
export const ISO_WATER_ALPHA: readonly number[] = [0.55, 0.8, 0.85, 0.9];

/**
 * How far a magma surface's crust field is raised or sunk at each corner of its tiles (T-1287): by a
 * hashed bit of the corner, ± this, blended across the tile, so each copy of the surface's square
 * grows or thins its crust apart from the others and the sea does not read as wallpaper.
 */
export const ISO_MAGMA_SWELL = 0.4;

/** The share of magma surface frames that carry a bubble of the hottest melt (T-1287). */
export const ISO_MAGMA_BUBBLE_SHARE = 0.3;

/**
 * Deep water (from `FLUID_DEEP_LEVEL`, where a creature drowns, to 7) on the graphical map is one
 * colour, `water_3` blended toward `water_7` this far at `FLUID_DEEP_LEVEL` and at level 7 (linearly
 * between), so a river sloshing between 6 and 7 does not flip between two bands; its opacity runs
 * from the 5–6 band's to the 7's the same way.
 */
export const ISO_DEEP_WATER_MIX: readonly [number, number] = [0.4, 0.56];

/** How much slower than a sprite frame the veils drift (their frames last this many `ISO_FRAME_MS`). */
export const ISO_VEIL_SLOW = 4;

/** A veil's opacity: neighbouring veils overlap, so each is drawn thin. */
export const ISO_VEIL_ALPHA = 0.7;

/** The graphical map's steady lights are whole numbers of parts of a lighting step this fine (a day's gloom is two). */
export const ISO_LIGHT_PARTS = 4;

/** The game hours dusk and dawn take on the graphical map, and the share of them after sunset (dawn, its mirror: before sunrise). */
export const ISO_TWILIGHT_HOURS = 3;
export const ISO_TWILIGHT_AFTER = 1 / 3;

/** The game hours before dusk or dawn begins in which the view is built ahead in the light it goes to. */
export const ISO_TWILIGHT_AHEAD_HOURS = 4;

/** The least time, ms, the graphical map takes from one light to another: a change of the weather's light takes it, dusk at a high speed no less. */
export const ISO_LIGHT_SHIFT_MS = 1500;

/**
 * How long, ms of the presentation's clock, a light waits for the view to be made ready in it: past
 * ISO_LIGHT_EASE_MS as much of a frame is spent on it as on a held view, and past ISO_LIGHT_WAIT_MS it
 * is shown whatever is not ready (T-1835).
 */
export const ISO_LIGHT_EASE_MS = 1500;
export const ISO_LIGHT_WAIT_MS = 3000;

/** Lighting steps the outdoors is darkened by day, by 06's weather state (a gloomy day); none for the rest. */
export const ISO_GLOOM_STEPS: Readonly<Record<string, number>> = Object.freeze({ overcast: 0.5, rain: 0.5, storm: 1 });

/** A fire's light on the graphical map, by source: how strong at the source (0 … 1) and how far it reaches, in tiles. */
export const ISO_FIRE_LIGHT: Readonly<Record<'hearth' | 'workshop' | 'candle' | 'burning' | 'embers' | 'glow' | 'grove' | 'pyre' | 'harvest', { readonly strength: number; readonly reach: number }>> = Object.freeze({
  hearth: { strength: 1, reach: 4.5 },
  workshop: { strength: 0.85, reach: 3.5 },
  candle: { strength: 0.6, reach: 2.5 },
  burning: { strength: 1, reach: 3.5 },
  embers: { strength: 0.9, reach: 3 },
  glow: { strength: 0.6, reach: 2.5 },
  grove: { strength: 0.9, reach: 4.5 },
  pyre: { strength: 1, reach: 10 },
  harvest: { strength: 1, reach: 8 },
});

/** A tile's fire light is kept in parts this fine: each part a key of the tinted frames. */
export const ISO_FIRE_LIGHT_PARTS = 8;

/** A wall's or shut door's share of the fire light of the floor before it. */
export const ISO_FIRE_LIGHT_WALL = 0.5;

/** The fire light's colour, and how far toward it a fully lit picture goes (a screen blend). */
export const ISO_FIRE_LIGHT_COLOR = 0xffa854;
export const ISO_FIRE_LIGHT_ADD = 0.42;

/** A fully lit picture's red, green and blue times these: the green and blue held back, so even white art warms. */
export const ISO_FIRE_LIGHT_HOLD: readonly [number, number, number] = [1, 0.94, 0.8];

/** How much of the outdoors' night (and gloom) a fully lit tile is spared. */
export const ISO_FIRE_LIGHT_NIGHT_LIFT = 0.85;

/** Outdoors by day a fire's warmth is this share of its light. */
export const ISO_FIRE_LIGHT_DAY = 0.4;

/**
 * A cut top is lit as the outdoors when the open sky lies over it within this many levels, through
 * blocks: the cut of a hill this tall or less darkens with the land round it at night.
 */
export const ISO_CUT_SKY_LEVELS = 2;

/** One outdoor ground tile in this many carries a raindrop at a time, in rain. */
export const ISO_RAIN_ONE_IN = 6;

/** One outdoor ground tile in this many carries a raindrop at a time, in a storm. */
export const ISO_STORM_RAIN_ONE_IN = 3;

/** One outdoor ground tile in this many carries a snowflake at a time. */
export const ISO_SNOW_ONE_IN = 5;

/** The size of the fog's banks: its noise field's cell, in tiles. */
export const ISO_FOG_BANK_TILES = 8;

/** A fog puff's opacity, where the banks are thinnest and thickest (neighbouring puffs overlap, so each is thin). */
export const ISO_FOG_ALPHA: readonly [number, number] = [0.03, 0.3];

/** The black mere's mist at its thinnest and thickest: over its water on the evening of the warning and on the mist night, and a puff of it over the bank on the night. */
export const ISO_MERE_WISP_ALPHA: readonly [number, number] = [-0.15, 0.32];
export const ISO_MERE_MIST_ALPHA: readonly [number, number] = [0.15, 0.55];
export const ISO_MERE_BANK_ALPHA: readonly [number, number] = [0.06, 0.32];

/** The black mere's water, at any level: next to opaque, but a see-through picture as other water is (23 › Draw order). */
export const ISO_MERE_ALPHA = 0.97;
/** The still light on the black mere's water. */
export const ISO_MERE_GLINT_ALPHA = 0.35;

/** How far the fog's banks drift each veil frame (`ISO_FRAME_MS × ISO_VEIL_SLOW`), tiles. */
export const ISO_FOG_DRIFT = 0.125;

/** A raindrop's life in sprite frames. */
export const ISO_RAIN_CYCLE = 8;

/** The frames of a raindrop's life spent falling; it splashes for the rest. */
export const ISO_RAIN_FALLING = 5;

/** How far a raindrop falls, world px at zoom 1. */
export const ISO_RAIN_FALL_PX = 36;

/** A snowflake's life in sprite frames. */
export const ISO_SNOW_CYCLE = 16;

/** How far a snowflake drifts down, world px at zoom 1. */
export const ISO_SNOW_FALL_PX = 40;

/**
 * The snow's coming and going on the graphical map spread over this many ticks after 06 changes a
 * chunk, in this many stages: a tile takes its new snow at its stage's tick, picked by its place.
 */
export const ISO_SNOW_STAGGER_TICKS = 45;
export const ISO_SNOW_STAGGER_STAGES = 3;

/** A storm slot's length in sprite frames: the stroke's four. */
export const ISO_STORM_SLOT = 4;

/** One storm slot in this many strikes now and then. */
export const ISO_STORM_ONE_IN = 12;

/** One outdoor ground tile in this many takes a striking slot's stroke. */
export const ISO_STRIKE_ONE_IN = 256;

/** The stroke's frame on which the outdoors flashes. */
export const ISO_FLASH_FRAME = 1;

/**
 * The flash's gain: on the stroke's frame the drawn outdoor picture is added over itself at this
 * opacity, each channel times `1 + ISO_FLASH_GAIN`, clamped.
 */
export const ISO_FLASH_GAIN = 0.8;

// Graphical mode: effects

/** The days a blood stain stays on a tile of the graphical map that does not change. */
export const ISO_STAIN_DAYS = 3;

/** The days the heap of a piece of furniture smashed in a sulk stays on its tile of the graphical map. */
export const ISO_WRECK_DAYS = 3;

/** The hours after a sulk (but a day off, marked while it lasts) that its sulker's cloud is drawn and Look names it. */
export const SULK_SHOWN_HOURS = 12;
