/**
 * The scene records: what a tile shows, decided once for both display modes
 * (`01-architecture/graphical-mode.md` § `SceneLayers`). The compositor flattens a record into a
 * glyph and two colours; the iso renderer draws it as sprites. A record says *what* is there and
 * in which state, never how it looks: no glyph, no colour.
 */

import type { Designation, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { DesignationWork } from '@systems/terrain';

/** `ui-keymap-and-screens.md` § Overlays: the ids of the toggles (the overlay menu reads them). */
export const OVERLAY_DESIGNATIONS = 'designations';
export const OVERLAY_ZONES = 'zones';
/** `stockpile usage` (off by default). */
export const OVERLAY_STOCKPILE_USAGE = 'stockpile_usage';
/** The "priority digits" sub-toggle of `designations`. */
export const OVERLAY_PRIORITY_DIGITS = 'priority_digits';
export const OVERLAY_SQUAD_STATIONS = 'squad_stations';
/** `light`: tiles in comfort light (23 § Compositor step 8). */
export const OVERLAY_LIGHT = 'light';
/** The overlays 04 and 05 register (`fluid levels`, `temperature`). */
export const OVERLAY_FLUID_LEVELS = 'fluid_levels';
export const OVERLAY_TEMPERATURE = 'temperature';
/** 23 § Compositor step 8: `jobs`, and the debug overlays `connectivity`, `paths`, `chunks`. */
export const OVERLAY_JOBS = 'jobs';
export const OVERLAY_CONNECTIVITY = 'connectivity';
export const OVERLAY_PATHS = 'paths';
export const OVERLAY_CHUNKS = 'chunks';

/** `ui-keymap-and-screens.md` § Overlays: the ones on by default. */
export const DEFAULT_OVERLAYS: readonly string[] = [OVERLAY_DESIGNATIONS, OVERLAY_ZONES];

/**
 * 23 § Compositor step 6: "topmost by priority: dwarves > hostiles > tame > wild > vermin".
 * Lower is shown first.
 */
export enum CreatureRank {
  Dwarf = 0,
  Hostile = 1,
  Tame = 2,
  Wild = 3,
  Vermin = 4,
  /** 10 § The lingering: the dead who have not left give way to all the living. */
  Lingerer = 5,
}

/** The `ViewState` fields the scene reads; 23's `ViewState` is one. */
export interface SceneView {
  readonly overlays?: readonly string[];
  readonly selectedZone?: number;
  /** The presentation clock in `FLUID_ANIM_MS` periods (23 § Animation). Omitted is 0. */
  readonly animFrame?: number;
  readonly reducedMotion?: boolean;
}

/** How a tile was worked: 23 § Compositor step 2 (constructed beats engraved beats smoothed). */
export type SceneFinish = 'rough' | 'smoothed' | 'engraved' | 'constructed';

/** The bits of {@link SceneTerrain.flags}. */
export const SceneTerrainFlag = Object.freeze({
  /** Grass under the sky. */
  Grass: 1 << 0,
  /** Grass under a roof: cave moss. */
  Moss: 1 << 1,
  Mud: 1 << 2,
  Snow: 1 << 3,
  Ash: 1 << 4,
  /** A constructed floor. */
  Paved: 1 << 5,
  /** A constructed tile of glass. */
  Glass: 1 << 6,
  Lit: 1 << 7,
  Web: 1 << 8,
  Outdoor: 1 << 9,
  /** The outdoor grass is dry this season (07's `grassIsDry`). */
  Dry: 1 << 10,
  /** A boulder set as a barrow's stone (03 § Barrows). */
  BarrowStone: 1 << 11,
});

/** The high side of a ramp: the first cardinal neighbour on its level that is a wall (n, e, s, w). */
export type SceneRamp = 'n' | 'e' | 's' | 'w';

export interface SceneTerrain {
  readonly kind: TileKind;
  /** The material's registry index (0: none). */
  readonly material: number;
  readonly finish: SceneFinish;
  /** {@link SceneTerrainFlag} bits. */
  readonly flags: number;
  /** A tree's, sapling's or shrub's plant species id; null for any other tile. */
  readonly plant: string | null;
  readonly ramp: SceneRamp | null;
  /** The per-tile hash of 23 § Compositor step 2's surface variety (`core/flowers`'s `surfaceTileHash`). */
  readonly variant: number;
}

/** A crop on a farm tile (07): its species, its stage 0 … 3 and whether it is ready to harvest. */
export interface SceneCrop {
  readonly species: string;
  readonly stage: number;
  readonly ready: boolean;
}

export interface SceneFluid {
  /** Null when the tile holds no fluid (only mist, smoke or fire). */
  readonly kind: 'water' | 'magma' | null;
  readonly level: number;
  /** 04's `isActive`: the fluid moved recently (it shimmers). */
  readonly active: boolean;
  /** Frozen water: ice, which step 2 draws as terrain. */
  readonly frozen: boolean;
  /** Water of the black mere (03 § The black mere), drawn black; absent for any other fluid. */
  readonly black?: true;
  readonly mist: boolean;
  /** 05 § Smoke. */
  readonly smoke: boolean;
  readonly burning: boolean;
}

/** What a building is, for the state it shows; checked in this order. */
export type SceneBuildingRole = 'pattern' | 'door' | 'lever' | 'plate' | 'bridge' | 'trap' | 'hearth' | 'well' | 'floodgate' | 'cage' | 'plain';

export type SceneBuildingStage = 'planned' | 'constructing' | 'built' | 'wreck';

/** Door or floodgate open or closed, bridge raised or lowered, lever on or off, trap armed, sprung or jammed; a coffin holding its dead or a memorial slab bearing a name occupied; a pyre laid, burning or burnt out. */
export type SceneBuildingState = 'open' | 'closed' | 'raised' | 'lowered' | 'on' | 'off' | 'armed' | 'sprung' | 'jammed' | 'occupied' | 'laid' | 'burning' | 'burnt';

export interface SceneBuilding {
  readonly entity: EntityId;
  readonly typeId: string;
  /** The tile's offset in the footprint as it stands (after the orientation): from its west and north edges. */
  readonly dx: number;
  readonly dy: number;
  /** Quarter turns clockwise. */
  readonly orientation: number;
  readonly stage: SceneBuildingStage;
  readonly role: SceneBuildingRole;
  readonly state: SceneBuildingState | null;
  /** A door locked (an alert-locked door). */
  readonly locked: boolean;
  /** A ruin's armed old trap that no one owns: it springs on the fortress's dwarves too (19 § Trap targeting). */
  readonly danger: boolean;
  readonly material: number;
  /** A magma variant of a workshop. */
  readonly magma: boolean;
  /** The creature a cage building holds, or null. */
  readonly occupant: EntityId | null;
  /** Built of an artifact (13 § Artifacts): a named statue, table or chair. */
  readonly art?: true;
}

/** The refuse an item is, which wins over its own row's look. */
export type SceneRefuse = 'corpse' | 'part' | 'skeleton' | 'rotten' | 'bog_body';

/** 18 § Mist nights, over a tile of the black mere or its bank: `wisps` over its water on the evening of the warning, `haze` over both on the night. */
export type SceneMist = 'wisps' | 'haze';

export interface SceneItem {
  /** The top item (23 step 5: corpses first, then the highest value, ties to the lowest id); null when only a charge lies here. */
  readonly entity: EntityId | null;
  /** The top item's items row (registry index; -1 with no item). */
  readonly type: number;
  readonly typeId: string | null;
  readonly material: number;
  /** The top item's units (a stack of bolts, a pile of coins). */
  readonly units: number;
  /** Items on the tile. */
  readonly count: number;
  readonly more: boolean;
  readonly refuse: SceneRefuse | null;
  /** The top item lies in a container. */
  readonly inContainer: boolean;
  /** The top item is an artifact, and in no container: it is drawn in gold and marked (23 § Compositor, An artifact's mark). Absent: no. */
  readonly art?: true;
  /** An artifact lies under the top item (a captain's body): the tile is marked, the top item keeps its colour. Absent: no. */
  readonly artUnder?: true;
  /** The items row id of a charge packed and waiting on this face (03 § Blasting), or null. */
  readonly charge: string | null;
}

/** A dwarf's state colour key (23 § Palette › State colors), in precedence order. */
export type SceneStateKey = 'wounded' | 'asleep' | 'soldier' | 'child' | 'need' | 'normal';

/** What the map tells of an inspired dwarf (10 § Inspiration). */
export type SceneIdea = 'asks' | 'makes';

export interface SceneCreature {
  readonly entity: EntityId;
  /** The species' registry index and id. */
  readonly species: number;
  readonly speciesId: string;
  /** It carries a name and its species has a `namedGlyph` for one that does (absent otherwise). */
  readonly named?: true;
  readonly rank: CreatureRank;
  /** A fortress dwarf's state colour key; null for every other creature. */
  readonly state: SceneStateKey | null;
  readonly hostile: boolean;
  /** In a cage (absent otherwise). */
  readonly caged?: true;
  /** A wild beast of a species 08 calls dangerous, whatever it is doing: glyph mode draws it in a hostile's red. */
  readonly threat?: true;
  readonly unconscious: boolean;
  /** One of the great beasts (18 § Great beasts), the species of the `greatBeasts` table: larger than its tile in graphics, white on red in glyphs. */
  readonly great?: true;
  /** A great beast that is let be: sitting by the gate, or at its meal (absent otherwise, and once it is struck). */
  readonly meal?: 'sits' | 'eats';
  /** Vermin (08 § Vermin) on a tile with goods: it takes turns with them in glyphs, and stands off their middle in graphics; `eats` just after it has fed. */
  readonly amongGoods?: 'sits' | 'eats';
  /** Asleep where it sleeps: a dwarf on its way to bed is not (its state colour is `asleep` from the start). */
  readonly asleep: boolean;
  /** Under a `ward` effect (25 § Effects). */
  readonly ward: boolean;
  /** The attack flash shows (the first attack of an attacker and defender pair). */
  readonly flash: boolean;
  /** Wears a `light` piece (25 § Enchantments in combat). */
  readonly glow: boolean;
  /** The artifact it bears, wears or carries (its weapon's, with several): it wears the mark. Absent: none. */
  readonly art?: EntityId;
  /** 10 § Inspiration: `asks`, awake with an idea that waits for the player's answer; `makes`, at the bench on one. Absent: neither. */
  readonly idea?: SceneIdea;
  /** The thing it carries and the graphical map draws in its hands (a haul, a body, a fallen dwarf on the way to its bed, a raider's loot), or null. */
  readonly carrying: EntityId | null;
  /** 14 § Carry the hearth: it carries a pan of embers from the old hearth to the new one (absent otherwise). */
  readonly embers?: true;
  /** A fallen dwarf in the arms of a carrier (17's `carry_patient`): the graphical map draws it there, not on the floor (absent otherwise). */
  readonly held?: true;
}

/**
 * How a dwarf at its work moves (23 § Graphical mode › Creatures): `swing` a pick or an axe, `tap`
 * with a hammer or a mallet and chisel, `craft` at a bench, `tend` stooped at the ground.
 */
export type SceneWorkVerb = 'swing' | 'tap' | 'craft' | 'tend';

/** The tool a dwarf's work shows in its hands: the job's pick or axe, or one the work's verb brings. */
export type SceneWorkTool = 'pick' | 'axe' | 'hammer' | 'chisel' | 'rod';

/**
 * A fortress dwarf at its work (23 § Graphical mode › Creatures): working a job of 11 (its `working`
 * state) whose kind has a verb, at its stand.
 */
export interface SceneWork {
  readonly verb: SceneWorkVerb;
  /** What it works with; null for bare hands. */
  readonly tool: SceneWorkTool | null;
  /** The tile it works and faces: the face it digs, the tree it fells, the wall it smooths, the workshop, the water it fishes. */
  readonly target: TileIndex;
  /** A swing's tool item in its hands: its held tool, or the weapon it holds when that is the tool; 0 for any other verb. */
  readonly item: EntityId;
}

/**
 * A fortress dwarf seated (23 § Graphical mode › Creatures): standing still on a built seat (a
 * building tagged `sit`).
 */
export interface SceneSeat {
  /** At a meal or a drink: on 10's errand for hunger or thirst, at its errand's tile. */
  readonly eating: boolean;
  /** Its meal is a drink (10's thirst errand): a mug in its hand, not a bite of bread. */
  readonly drink: boolean;
  /** A built table (tagged `eat_at`) beside the seat that it faces, or null. */
  readonly table: TileIndex | null;
  /** With no table, the hearth's middle when the seat is within `ISO_HEARTH_REACH` of it (a hearth hall's chair), which it turns to; else null. */
  readonly fire: TileIndex | null;
}

/** A dwarf's pose at its needs and its leisure (23 § Graphical mode › Creatures › Need poses). */
export type SceneNeedPose = 'drink' | 'eat' | 'warm' | 'huddle' | 'chat';

/**
 * A fortress dwarf standing at its needs (23 § Graphical mode › Creatures › Need poses): drinking or
 * eating at its errand's tile, warming itself at the hearth, sheltering from danger, talking.
 */
export interface SceneNeed {
  readonly pose: SceneNeedPose;
  /** The tile it turns to (the hearth's middle, the dwarf it talks to, the water it drinks), or null to keep its facing. */
  readonly face: TileIndex | null;
  /**
   * A huddler's glance (T-1186): the world direction (one of the four, `[dx, dy]`) toward the nearest
   * hostile the map shows, from the hearth's middle; absent with none shown, and for the other poses.
   */
  readonly glance?: readonly [number, number];
}

export interface SceneProjectile {
  readonly entity: EntityId;
  /** The direction of its last ray segment, each -1, 0 or 1. */
  readonly dx: number;
  readonly dy: number;
}

/** The step 8 overlays on a tile, the ones switched on, in the compositor's fixed order; a heard tunnel last. */
export type SceneOverlay =
  | { readonly kind: 'designation'; readonly designation: Designation; readonly work: DesignationWork | null; readonly priority: number }
  | { readonly kind: 'zone'; readonly zone: EntityId; readonly type: string; readonly selected: boolean }
  | { readonly kind: 'squad'; readonly role: 'station' | 'patrol' }
  | { readonly kind: 'usage'; readonly zone: EntityId; readonly fullness: number; readonly band: 'good' | 'half' | 'full' }
  | { readonly kind: 'light' }
  | { readonly kind: 'fluid_level'; readonly level: number }
  | { readonly kind: 'temperature'; readonly celsius: number }
  | { readonly kind: 'job'; readonly role: 'target' | 'path' }
  | { readonly kind: 'connectivity'; readonly label: number }
  | { readonly kind: 'path' }
  | { readonly kind: 'chunk_edge' }
  | { readonly kind: 'fire_line' }
  | { readonly kind: 'tunnel'; readonly dug: boolean }
  /** 18 § Siege breakers, ladders: a scaling ladder raised against this wall (`up`), or lying at its foot pushed down. */
  | { readonly kind: 'ladder'; readonly up: boolean };

/** 18 § Siege breakers, ladders: a ladder the scene shows, raised against `wall` from `foot`, or lying at `foot`. */
export interface SceneLadder {
  readonly foot: TileIndex;
  readonly wall: TileIndex;
  readonly up: boolean;
}

/** Step 9: the dimming steps of a tile, night (two under a storm) and fog, outdoors only. */
export interface SceneLighting {
  readonly night: number;
  readonly fog: number;
}
