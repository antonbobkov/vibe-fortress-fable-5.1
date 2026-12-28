/**
 * 03 Terrain & mining tuning constants: every row of `02-systems/03-terrain-and-mining.md`
 * § Tuning constants, verbatim, plus the numbers `algorithms/local-map-generation.md` fixes for the
 * generator (named after the W4 text they come from).
 *
 * `Fixed` values are thousandths (`simulation-core.md` § Fixed-point math).
 */

import { TICKS_PER_DAY } from '@core/constants';
import type { Fixed } from '@core/fixed';

/** Chance a dug stone tile drops a stone item. */
export const MINING_STONE_DROP_PERMILLE = 300;
/** Chance a dug soil tile tagged `soil_drop` (clay, sand, peat) drops a `soil_load` (*unmeasured*). */
export const SOIL_DROP_PERMILLE = 500;
/** Base time to dig one wall tile of hardness 100. */
export const DIG_BASE_TICKS = 60;
export const CHANNEL_BASE_TICKS = 80;
/** `03` § Digging as a job: the most tiles a channeller's step-off counts on a neighbour's walk before it leads on (T-1096; *unmeasured*). */
export const STEP_OFF_LOOK = 200;
export const SMOOTH_BASE_TICKS = 120;
export const ENGRAVE_BASE_TICKS = 300;
/** § Engravings: every so many-th engraving shows a small thing of any hall. */
export const CARVING_SMALL_EVERY = 4;
/** § Engravings: how often one moment of the hall is carved, and the engravings of a hall for each time more. */
export const CARVING_MOMENT_TIMES = 3;
export const CARVING_MORE_PER = 150;
/** § Engravings: the tiles about a carving in which its moment is not carved again. */
export const CARVING_NEAR = 6;
export const CHOP_BASE_TICKS = 90;
export const GATHER_BASE_TICKS = 40;
/** Per skill level; level 20 works at 100/(100+160) of base time. */
export const SKILL_TIME_BONUS_PERCENT = 8;
/** `CAVERN_OPEN_FRACTION` 0.25–0.55 "by deepness; see stage 6": the two ends, as `Fixed`. */
export const CAVERN_OPEN_FRACTION_MIN: Fixed = 250;
export const CAVERN_OPEN_FRACTION_MAX: Fixed = 550;
/** Tiles daylight reaches horizontally into openings. */
export const LIGHT_SPREAD = 2;
export const BATTLEFIELD_ITEM_COUNT = 30;
/** `old_battlefield`: the chance per mille that one old channel lies among the arms (*unmeasured*). */
export const BATTLEFIELD_CHANNEL_PERMILLE = 333;
/** Deepsilver items in a sunken hall vault. */
export const VAULT_TREASURE = 3;
/** `starfall`: the crater's radius, drawn uniformly (*unmeasured*). */
export const CRATER_RADIUS_MIN = 3;
export const CRATER_RADIUS_MAX = 5;
/** `starfall`: least distance of the crater's centre from the arrival edge (*unmeasured*). */
export const CRATER_EDGE_DISTANCE = 20;
/** `starfall`: chance per mille that a crater floor tile grows wild wyrmtongue (*unmeasured*). */
export const CRATER_WYRMTONGUE_PERMILLE = 150;
/** Stage 2b, a wetland's marsh: pools per mille of its dry columns (*unmeasured*). */
export const MARSH_POOL_PERMILLE = 100;
/** Stage 2b: a marsh pool's water level, shallow enough to wade (*unmeasured*). */
export const MARSH_POOL_LEVEL = 3;
/** Stage 2b: least distance of a marsh pool from every edge (*unmeasured*). */
export const MARSH_EDGE_MARGIN = 3;
/** Stage 9a: floors within this many tiles of a marsh pool are mud (*unmeasured*). */
export const MARSH_WET_RADIUS = 2;
/** Stage 9a: floors within this many tiles of a marsh pool are bare mud, with no grass (*unmeasured*). */
export const MARSH_BANK_RADIUS = 1;
/** Stage 2c, the sea of a coast: the sea's mean width in from an edge that faces the ocean, in columns (*unmeasured*). */
export const SEA_BAND = 12;
/** Stage 2c: the most the sea's width wanders either way of `SEA_BAND` along the coast (*unmeasured*). */
export const SEA_BAND_JITTER = 3;
/** Stage 2c: the period of the coastline's wander, in columns (*unmeasured*). */
export const SEA_BAND_PERIOD = 16;
/** Stage 2c: dry columns within this of the sea are the sandy shore (*unmeasured*). */
export const SEA_BEACH = 3;
/** Stage 2c: columns inland per level the coast may climb from the water (*unmeasured*). */
export const SEA_COAST_RUN = 2;
/** Stage 2c: the deepest sea, in levels below the water surface (*unmeasured*). */
export const SEA_DEPTH = 3;
/** Stage 2c: columns out from the shore per level the sea's bed falls (*unmeasured*). */
export const SEA_SHELF = 2;
/** Stage 9b, the boneyards: skeletons a desert, badlands, wetland or tundra map lays (*unmeasured*). */
export const BONEYARD_MIN = 1;
export const BONEYARD_MAX = 3;
/** Stage 9b: tiles in a skeleton's spine (*unmeasured*). */
export const BONEYARD_SPINE_MIN = 8;
export const BONEYARD_SPINE_MAX = 14;
/** Stage 9b: least distance of a spine's start from every edge and from the wagon search band (*unmeasured*). */
export const BONEYARD_EDGE_MARGIN = 12;
/** Stage 9b: starts tried per skeleton (*unmeasured*). */
export const BONEYARD_TRIES = 20;
/** Stage 9b: least distance of a spine's start from water, trees and the other skeletons (*unmeasured*). */
export const BONEYARD_CLEARANCE = 3;
/** Stage 9b: the deepest water a `wetland` rib stands in (*unmeasured*). */
export const BONEYARD_RIB_WATER_MAX = 3;
/** Stage 9b: the arrival band a skeleton keeps out of, tiles in from the arrival edge (the wagon search band until T-1191). */
export const BONEYARD_WAGON_BAND = 20;
/** By species. */
export const TREE_LOGS_MIN = 1;
export const TREE_LOGS_MAX = 4;

// ---------- generator numbers of `algorithms/local-map-generation.md` and `03` stage text ----------

/** `fungal_depths`: "cavern open fraction +0.15". */
export const FUNGAL_DEPTHS_OPEN_BONUS: Fixed = 150;
/** `deep_well`: "cavern 1 open fraction 0.7". */
export const DEEP_WELL_OPEN_FRACTION: Fixed = 700;
/** After stage 6: the chance a cavern-one or cavern-two floor under the ceiling holds a bat roost (`fungal_depths` doubles it; *unmeasured*). */
export const ROOST_PERMILLE = 1;
/** Cavern floors: "if st.chance(600): material = cave_loam". */
export const CAVE_LOAM_PERMILLE = 600;
/** § Discovery: the tiles of its own ground that a walk must hold for a cavern to lie open to it; fewer are a nook, from which nothing comes. */
export const CAVERN_GROUND_LEAST = 20;
/** § Discovery, the far shore: the tiles of ground another piece of a cavern must have to be worth a word, and the most tiles of water and rock between. */
export const FAR_SHORE_LEAST = 60;
export const FAR_SHORE_MOST = 6;
/** Steps of the far shore's own ground, from where the way comes to it, within which the first dwarf there gives a word (§ Discovery, The far shore). */
export const FAR_SHORE_LANDING = 8;
/** Days between one word on a far shore and the next. */
export const FAR_SHORE_REST_DAYS = 3;
/** § Discovery, ore signs: how far a miner without skill notices iron or copper, in tiles any way; the levels of mining that add a tile; the most. */
export const ORE_SIGN_REACH = 8;
export const ORE_SIGN_REACH_LEVELS = 2;
export const ORE_SIGN_REACH_MOST = 14;
/** § Discovery, ore signs: from this level of mining a miner notices every ore and gem but deepsilver, and tells the tiles at once. */
export const ORE_SIGN_EVERY_LEVEL = 10;
/** § Discovery, ore signs: a vein this near is told of with its tiles, whoever digs. */
export const ORE_SIGN_NEAR = 3;
/** § Discovery, ore signs: a vein of fewer tiles leaves none. */
export const ORE_SIGN_VEIN_TILES = 5;
/** § Discovery, ore signs: ticks from one word to the first word on another vein. */
export const ORE_SIGN_REST = 6 * TICKS_PER_DAY;
/** The same, to the first word on an ore that is neither iron nor copper, or on a gem. */
export const ORE_SIGN_REST_OTHER = 12 * TICKS_PER_DAY;
/** Cavern lakes: the share of a band's floor (percent, lowest `noise3(..., [10], [100])`) that may be sunk into lake; `deep_well` cavern 1: 60. */
export const CAVERN_LAKE_PERCENT = 18;
export const DEEP_WELL_LAKE_PERCENT = 60;
/** Cavern magma pools (tiers 2 and 3): "st.chance(2)" per floor tile, radius 2–4. */
export const MAGMA_POOL_PERMILLE = 2;
export const MAGMA_POOL_RADIUS_MIN = 2;
export const MAGMA_POOL_RADIUS_MAX = 4;
/** Veins: "random-walk `length` steps … painting a 1–2 tile radius". */
export const VEIN_PAINT_RADIUS_MIN = 1;
export const VEIN_PAINT_RADIUS_MAX = 2;
/** Gems: "Clusters of radius 1–2" (`minerals-and-metals.md` § Gems). */
export const GEM_RADIUS_MIN = 1;
export const GEM_RADIUS_MAX = 2;
/** "randomWallTile … if none after 50 tries: continue". */
export const MINERAL_START_TRIES = 50;
/** Deepsilver: "within 2 of … magma"; veins "length 6, radius 1". */
export const DEEPSILVER_MAGMA_DISTANCE = 2;
export const DEEPSILVER_VEIN_LENGTH = 6;
export const DEEPSILVER_VEIN_RADIUS = 1;
/** `ironheart`: "`hematite` 12, `magnetite` 6 regardless of wealth" (counts per map). */
export const IRONHEART_HEMATITE = 12;
export const IRONHEART_MAGNETITE = 6;
/** `gemsprings`: "half within 6 levels of the surface". */
export const GEMSPRINGS_NEAR_SURFACE_LEVELS = 6;
/** Volcano: "at least 20 tiles from the arrival edge"; "the surface around it for radius 6 is obsidian". */
export const VOLCANO_EDGE_DISTANCE = 20;
export const VOLCANO_OBSIDIAN_RADIUS = 6;
/** `glasslands`: "pipe radius 3". */
export const GLASSLANDS_PIPE_RADIUS = 3;
/** `glasslands`: "two more shallow magma pools at cavern one depth". */
export const GLASSLANDS_POOLS = 2;
/** `glasslands` (07 hook): "`treeDensity` 0.01". */
export const GLASSLANDS_TREE_DENSITY: Fixed = 10;
/** "Trees are not placed within 2 tiles of the river bed except willows." */
export const RIVER_TREE_CLEARANCE = 2;
/** Cavern flora: "fungus trees with density 0.12 by cavern weights; cavern shrubs 0.08". */
export const CAVE_TREE_DENSITY: Fixed = 120;
export const CAVE_SHRUB_DENSITY: Fixed = 80;
/** `old_battlefield`: "plus 40 `bone_pile` and 6 `skull`" in "a band 15–40 tiles from the arrival edge". */
export const BATTLEFIELD_BONE_PILES = 40;
export const BATTLEFIELD_SKULLS = 6;
export const BATTLEFIELD_BAND_MIN = 15;
export const BATTLEFIELD_BAND_MAX = 40;
/** `sunken_halls`: "12 common furniture items". */
export const HALL_FURNITURE_COUNT = 12;
/** `gemsprings`: "three 2×2 warm springs on the surface". */
export const WARM_SPRING_COUNT = 3;
/** `wyrm_roost`: "a 9×9 chamber in cavern 3". */
export const WYRM_CHAMBER_SIZE = 9;
/** A river's spring: "a point drawn by the stream at least 16 tiles from every edge". */
export const SPRING_EDGE_MARGIN = 16;
/** Stage 2: tiles of a river's path between its drinking steps. */
export const DRINK_STEP_SPACING = 12;
/** Stage 1 ridges: "one octave of period 40 … where the field lies within a fifth of its middle". */
export const RIDGE_PERIOD = 40;
/** Closeness to the field's middle (`Fixed`) above which a ridge rises. */
export const RIDGE_THRESHOLD = 800;
/** Stage 1 outcrops: "radius 1–2 (3 from relief 2)", centres at least 3 tiles from the edge; 3 more per relief level. */
export const OUTCROP_RADIUS_MIN = 1;
export const OUTCROP_RADIUS_MAX = 2;
export const OUTCROP_EDGE_MARGIN = 3;
export const OUTCROPS_PER_RELIEF = 3;
/** Stage 1 crags: "radius 2–4, peak 2–4 levels plus the relief"; 2 more per relief level. */
export const CRAG_RADIUS_MIN = 2;
export const CRAG_RADIUS_MAX = 4;
export const CRAG_HEIGHT_MIN = 2;
export const CRAG_HEIGHT_MAX = 4;
export const CRAGS_PER_RELIEF = 2;
/** Scree: "the ring of 2 columns outside a crag", where a boulder is `SCREE_BOULDER_PERMILLE` likely. */
export const SCREE_RING = 2;
export const SCREE_BOULDER_PERMILLE = 250;
/** Stage 9 boulders: "three times as likely on bare rock". */
export const ROCK_BOULDER_FACTOR = 3;
/** Stage 9 snow: the patch field's two octaves (periods 14 and 5). */
export const SNOW_PERIODS: readonly number[] = [14, 5];

/** `03` stage 10 conversions: columns from a water column within which a `near_water` tile lies. */
export const CONVERT_WATER_RADIUS = 2;
/** `03` stage 10 conversions: the deepest water a `shallow` tile stands in. */
export const CONVERT_SHALLOW_MAX = 2;

/** `03` § Ice harvesting: days before a cut tile of frozen water can be designated again (*unmeasured*). */
export const ICE_RECUT_DAYS = 3;
/** `03` § Ice harvesting: the work of cutting one ice block, skill-scaled as digging (*unmeasured*). */
export const ICE_HARVEST_TICKS = 80;
/** `03` § Setting a fire: the work of lighting a tile with a firebrand (*unmeasured*). */
export const IGNITE_TICKS = 30;

/** `03` § Blasting: a miner's work packing one keg into a charge, at skill 0: half a day. */
export const BLAST_PACK_TICKS = 600;
/** `03` § Blasting: the packing of a great charge (`BLAST_GREAT_KEGS` kegs or more): a day. */
export const BLAST_GREAT_PACK_TICKS = 1200;
/** `03` § Blasting: the fuse, an hour from its lighting to the blast. */
export const FUSE_TICKS = 50;
/** `03` § Blasting: one keg clears a cube `BLAST_ONE_WIDTH` square and `BLAST_ONE_HEIGHT` high. */
export const BLAST_ONE_WIDTH = 3;
export const BLAST_ONE_HEIGHT = 3;
/** `03` § Blasting: a great charge, from this many kegs. */
export const BLAST_GREAT_KEGS = 2;
export const BLAST_GREAT_WIDTH = 5;
export const BLAST_GREAT_HEIGHT = 3;
/** `03` § Blasting: the cap, from this many kegs; a charge holds no more. */
export const BLAST_CAP_KEGS = 4;
export const BLAST_CAP_WIDTH = 7;
export const BLAST_CAP_HEIGHT = 5;
/** `03` § Blasting: a creature within this many tiles of the cube is knocked down; the fuse zone is the cube and this ring. */
export const BLAST_KNOCK_RADIUS = 2;
/** `03` § Blasting: the blunt wound a blast gives every part of a creature inside, in percent of the part's hit points. */
export const BLAST_WOUND_PERCENT = 70;
/** `03` § Blasting, the misfire: the wound to every part of a creature in a misfire's slab, less than a charge's (a part-packed keg). */
export const MISFIRE_WOUND_PERCENT = 35;
/** `03` § Blasting: the light wound of a creature knocked down, in percent of one part's hit points. */
export const BLAST_KNOCK_PERCENT = 15;
/** `03` § Blasting: how long a creature knocked down stays down. */
export const BLAST_KNOCK_TICKS = 50;
/** `03` § Blasting: a dwarf within this many tiles of a blast thinks `blast_beside_me`; one farther, `heard_a_blast`. */
export const BLAST_NEAR_RADIUS = 12;
/** `03` § Blasting: sleeping cavern creatures within this many tiles of a blast wake. */
export const BLAST_WAKE_RADIUS = 30;
/** `03` § Blasting, the yield: a blasted stone tile drops a stone this often, half of `MINING_STONE_DROP_PERMILLE`. */
export const BLAST_STONE_DROP_PERMILLE = 150;
/** `03` § Blasting, the yield: a blasted soil tile tagged `soil_drop` drops a load this often, half of `SOIL_DROP_PERMILLE`. */
export const BLAST_SOIL_DROP_PERMILLE = 250;
/** `03` § Blasting, the yield: a blasted gem shatters this often. */
export const BLAST_GEM_SHATTER_PERMILLE = 500;
/** `03` § Blasting, the misfire: 1 in 8 at mining skill 0. */
export const MISFIRE_PERMILLE_UNSKILLED = 125;
/** `03` § Blasting, the misfire: 1 in 40 at mining skill `MISFIRE_SKILL_CAP` and above. */
export const MISFIRE_PERMILLE_SKILLED = 25;
export const MISFIRE_SKILL_CAP = 10;
/** `03` § Blasting, the misfire: it comes between these points of the packing (per mille). */
export const MISFIRE_EARLIEST_PERMILLE = 200;
export const MISFIRE_LATEST_PERMILLE = 800;
/** `03` § Blasting, the misfire: from this point of the packing it clears a 3×3×1 slab, before it the face tile. */
export const MISFIRE_SLAB_PERMILLE = 500;
/** `03` § Blasting, the hazards: powder, a keg or a charge on a tile this hot or hotter goes off (beside a magma pool, not two tiles from it). */
export const POWDER_IGNITE_C = 100;
/** `03` § Blasting, the hazards: powder this near a fire (a burning tile or a fire's building, Chebyshev, its level and the next) goes off. */
export const POWDER_FIRE_RADIUS = 2;
/** `03` § Blasting, the hazards: powder carried through water this deep or deeper is wet (past a wade). */
export const POWDER_WET_CARRY_LEVEL = 4;
/** `03` § Blasting, the hazards: the wet powder a drowned keg leaves (what filled it). */
export const KEG_WET_POWDER = 5;

/** `03` § Sealed vaults: a vault's chamber is this many tiles across each way, drawn for its width and its length. */
export const VAULT_SIZE_MIN = 5;
export const VAULT_SIZE_MAX = 7;
/** `03` § Sealed vaults: the chamber's levels (its floor and the open level above it). */
export const VAULT_HEIGHT = 2;
/** `03` § Sealed vaults: the least distance, every way, from the shell to anything but natural dry rock (a cavern, magma, water, another vault). */
export const VAULT_CLEARANCE = 3;
/** `03` § Sealed vaults: where no place is `VAULT_CLEARANCE` clear, the clearance falls a tile at a time to this. */
export const VAULT_CLEARANCE_MIN = 1;
/** `03` § Sealed vaults: the least distance of the shell from the map's edge. */
export const VAULT_EDGE_MARGIN = 8;
/** `03` § Sealed vaults: the chance a vault is drawn among the places within `VAULT_NEAR_SEA` levels of the Sea of Fire. */
export const VAULT_NEAR_SEA_PERMILLE = 333;
export const VAULT_NEAR_SEA = 6;
/** `03` § Sealed vaults, the treasure vault: deepsilver bars, or deepsilver items, and the old folk's goods. */
export const VAULT_BARS_MIN = 4;
export const VAULT_BARS_MAX = 8;
export const VAULT_ITEMS_MIN = 2;
export const VAULT_ITEMS_MAX = 3;
/** `03` § Sealed vaults: the quality of a treasure vault's deepsilver items (ordinary: a breastplate is worth more than the bars). */
export const VAULT_ITEMS_QUALITY = 1;
export const VAULT_GEMS_MIN = 6;
export const VAULT_GEMS_MAX = 10;
export const VAULT_GOLD_MIN = 4;
export const VAULT_GOLD_MAX = 8;
/** `03` § Sealed vaults: the quality of the old folk's goods (fine). */
export const VAULT_GOODS_QUALITY = 2;
/** `03` § Sealed vaults, the carving: the engraving skill a dwarf needs to read it. */
export const VAULT_CARVING_SKILL = 3;
/** `03` § Sealed vaults, the king's tomb: the chance its relic is a weapon of deepsilver (else a crown of gold). */
export const VAULT_RELIC_WEAPON_PERMILLE = 500;
/** `03` § Sealed vaults, the king's tomb: its relic's quality (masterwork) and its coffin's (superior). */
export const VAULT_RELIC_QUALITY = 5;
export const VAULT_COFFIN_QUALITY = 3;
/** `03` § Sealed vaults, the Hollow vault: the deepsilver bars it holds beyond a treasure vault's. */
export const VAULT_HOLLOW_BARS_MIN = 6;
export const VAULT_HOLLOW_BARS_MAX = 10;
/** `03` § Sealed vaults, the drowned vault: the level of the water in its chamber when it opens. */
export const VAULT_WATER_LEVEL = 7;
/** `03` § Blasting, the burst rune: its line, this many tiles from the face on its level. */
export const BURST_RUNE_LENGTH = 5;
/** `03` § Blasting, the burst rune: a miner's setting of a rune in the face at skill 0, a quarter of a day (*unmeasured*). */
export const BURST_RUNE_SET_TICKS = 300;
/** `03` § Blasting, the burst rune: the materials its line clears and stops in, one tile in (wardstone, when the map has it). */
export const RUNE_STOP_MATERIALS: readonly string[] = ['wardstone'];
/** `03` § Blasting, blasting oil: the kegs one cask counts, in a charge, a chain and a jolt. */
export const OIL_KEGS = 2;
/** `03` § Barrows: how many barrows a `barrow_downs` map lays (*unmeasured*). */
export const BARROWS_MIN = 3;
export const BARROWS_MAX = 5;
/** `03` § Barrows: least distance of a barrow's centre from every map edge, from another barrow's centre, and from the map's middle, where the wagon comes to stand (*unmeasured*). */
export const BARROW_EDGE = 12;
export const BARROW_APART = 14;
export const BARROW_MIDDLE = 16;
/** `03` § Barrows: a mound's half-width (5×5) and its chamber's (3×3). */
export const BARROW_MOUND_REACH = 2;
export const BARROW_CHAMBER_REACH = 1;
/** `03` § Barrows: a grave good's quality is drawn between these (fine, superior). */
export const BARROW_QUALITY_MIN = 2;
export const BARROW_QUALITY_MAX = 3;
/** `03` § The black mere: its radius, drawn uniformly (*unmeasured*). */
export const MERE_RADIUS_MIN = 5;
export const MERE_RADIUS_MAX = 8;
/** `03` § The black mere: dry tiles between its disc and every map edge and other water, and the least they fall to where no place is so clear (*unmeasured*). */
export const MERE_CLEARANCE = 8;
export const MERE_CLEARANCE_MIN = 2;
/** `03` § The black mere: least distance of its centre from the map's middle, where the wagon comes to stand (*unmeasured*). */
export const MERE_MIDDLE = 20;
/** `03` § The black mere: soil columns within this many tiles of the disc are its bank of bare peat. */
export const MERE_PEAT_RING = 3;
/** `03` § The black mere: how many bog bodies it holds (*unmeasured*). */
export const MERE_BODIES_MIN = 4;
export const MERE_BODIES_MAX = 6;
/** `03` § The black mere: a find's quality (fine). */
export const MERE_FIND_QUALITY = 2;
/** `03`: A vault whose floor is at or under this holds an artifact of a budget of 4, not 3. */
export const ARTIFACT_VAULT_MID_Z = 10;
/** `03`: A vault whose floor is at or under this holds one of 5. */
export const ARTIFACT_VAULT_DEEP_Z = 8;
/** `03`: The budget of the king's tomb's relic. */
export const ARTIFACT_RELIC_BUDGET = 6;
/** `03` § The lanternwood grove: the most trees it has, and the fewest that make one (*unmeasured*). */
export const GROVE_TREES = 12;
export const GROVE_TREES_MIN = 3;
/** `03` § The lanternwood grove: how far from its middle its trees stand, and how far from the breach it is where it can be. */
export const GROVE_REACH = 5;
export const GROVE_FAR = 18;
/** `03` § The lanternwood grove: a dwarf this near a standing tree of it, on its level or one beside, has seen it; and how often it moves the same dwarf, in days. */
export const GROVE_SEEN = 8;
export const GROVE_AGAIN_DAYS = 28;
/** `03` § The view over a cavern: open tiles of the five by five about a tile that make it a cavern's air; and how far a tree is seen from there. */
export const VIEW_OPEN = 8;
export const VIEW_SIGHT = 24;
/** `03` § Discovery, the word at the brink: a cavern's own floor has this many open neighbours of eight, and something growing or wet within so many tiles. */
export const BRINK_OPEN = 5;
export const BRINK_WILD = 3;
/** `03` § Discovery, hearsay: a vein of fewer tiles is not worth a mark. */
export const HEARSAY_VEIN_TILES = 6;
/** The same: the tiles past which more of a vein make a mark no better. */
export const HEARSAY_VEIN_ENOUGH = 24;
/** Tiles from the hearth at which a vein is worth half of one beside it. */
export const HEARSAY_FAR = 24;

/** `03` § Discovery: tiles of its band from which a further hall of a cavern has a line of its own. */
export const CAVERN_HALL_TILES = 160;
/** `03` § Discovery, one more hole: a dig that joins the hall to a breached cavern is told where no way led there within so many steps. */
export const CAVERN_HOLE_STEPS = 12;
