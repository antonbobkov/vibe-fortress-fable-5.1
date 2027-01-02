/**
 * `SceneLayers`: what each tile shows, decided once for both display modes
 * (`01-architecture/graphical-mode.md` § `SceneLayers`, `02-systems/23-rendering.md` § Compositor).
 *
 * `beginFrame` builds the per-frame indexes (projectiles, worn light, heard tunnels, packed charges,
 * squad stations and patrols, claimed jobs and movers); the per-tile queries answer from them and
 * from the readers. Every rule of *what* lives here: the creature ranks, ties and the one-a-second
 * cycling, the stealth rule, the top item and the corpse rule, a building's footprint offset, role
 * and state, a crop's stage and readiness, a designation's work state, the overlays switched on, the
 * night and fog steps. The compositor turns a record into a glyph and two colours; the iso renderer
 * into sprites. Nothing here reads a palette or a glyph.
 */

import { carriesName } from '@core/species-flags';
import { effectValue } from '@core/effects';
import { C, type Item } from '@core/components';
import { CHUNK_SIZE } from '@core/constants';
import { surfaceTileHash } from '@core/flowers';
import { Designation, FLUID_FROZEN_BIT, FLUID_LEVEL_MASK, FLUID_TYPE_BIT, TileFlag, TileKind } from '@core/map3d';
import { liesAsleep } from '@core/movement';
import type { GameEvent } from '@core/events';
import type { MapReader, ReaderSet } from '@core/readers';
import { remainsBy } from '@core/remains';
import type { Registry } from '@core/registry';
import type { EntityId, MovementClass, TileIndex } from '@core/types';
import type { AnimalsReader } from '@systems/animals';
import type { BuildingsReader } from '@systems/buildings';
import type { CombatReader } from '@systems/combat';
import type { DefenseReader } from '@systems/defense';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import { wearsLight } from '@systems/magic/enchant';
import { FORAGE_LOOK_TICKS } from '@systems/animals/constants';
import type { PlantsReader } from '@systems/plants';
import type { TerrainReader } from '@systems/terrain';
import { BARROW_MOUND_REACH } from '@systems/terrain/constants';
import type { ThreatsReader } from '@systems/threats';
import { greatSpecies } from '@systems/threats/hidden-eyes';
import { type DressReader, type DressThing, dressOf } from './dress';
import { MonsterMarks } from './monsters';
import { MERE_PEAT_RING } from '@systems/terrain/constants';
import { ISO_HEARTH_REACH, ISO_TALK_REACH } from '../constants';
import {
  CreatureRank,
  DEFAULT_OVERLAYS,
  OVERLAY_CHUNKS,
  OVERLAY_CONNECTIVITY,
  OVERLAY_DESIGNATIONS,
  OVERLAY_FLUID_LEVELS,
  OVERLAY_JOBS,
  OVERLAY_LIGHT,
  OVERLAY_PATHS,
  OVERLAY_SQUAD_STATIONS,
  OVERLAY_STOCKPILE_USAGE,
  OVERLAY_TEMPERATURE,
  OVERLAY_ZONES,
  SceneTerrainFlag,
  type SceneBuilding,
  type SceneBuildingRole,
  type SceneBuildingState,
  type SceneCreature,
  type SceneIdea,
  type SceneCrop,
  type SceneFluid,
  type SceneItem,
  type SceneMist,
  type SceneLighting,
  type SceneLadder,
  type SceneNeed,
  type SceneOverlay,
  type SceneProjectile,
  type SceneRamp,
  type SceneRefuse,
  type SceneStateKey,
  type SceneTerrain,
  type SceneSeat,
  type SceneView,
  type SceneWork,
  type SceneWorkTool,
} from './types';

/** A record the caller fills and reuses ({@link SceneLayers.terrainInto}). */
export type Mutable<T> = { -readonly [K in keyof T]: T[K] };

const FLAG_OUTDOOR = SceneTerrainFlag.Outdoor;
const FLAG_GRASS = SceneTerrainFlag.Grass;
const FLAG_DRY = SceneTerrainFlag.Dry;
const FLAG_MOSS = SceneTerrainFlag.Moss;
// The hot path's bits as module constants (read once, not through the enum objects per tile).
const TF_GRASS = TileFlag.Grass;
const TF_MUD = TileFlag.Mud;
const TF_SNOW = TileFlag.Snow;
const TF_ASH = TileFlag.Ash;
const TF_LIT = TileFlag.Lit;
const TF_WEB = TileFlag.Web;
const TF_CONSTRUCTED = TileFlag.Constructed;
const TF_ENGRAVED = TileFlag.Engraved;
const TF_SMOOTHED = TileFlag.Smoothed;
const SF_MUD = SceneTerrainFlag.Mud;
const SF_SNOW = SceneTerrainFlag.Snow;
const SF_ASH = SceneTerrainFlag.Ash;
const SF_LIT = SceneTerrainFlag.Lit;
const SF_WEB = SceneTerrainFlag.Web;
const SF_PAVED = SceneTerrainFlag.Paved;
const SF_GLASS = SceneTerrainFlag.Glass;
const TK_FLOOR = TileKind.Floor;
const TK_TREE = TileKind.Tree;
const TK_SAPLING = TileKind.Sapling;
const TK_SHRUB = TileKind.Shrub;
const TK_RAMP = TileKind.Ramp;
const TK_BOULDER = TileKind.Boulder;
const TK_MOUND = TileKind.Wall;
/** The tile flags that set a terrain flag of their own. */
const TERRAIN_BITS = TileFlag.Mud | TileFlag.Snow | TileFlag.Ash | TileFlag.Lit | TileFlag.Web;

/** The movement class the connectivity overlay labels with: the dwarves' own (D-199). */
export const CONNECTIVITY_CLASS: MovementClass = 'walker';

interface BuildingRowLike {
  readonly id: string;
  readonly category: string;
  readonly pattern?: string;
  readonly tags: readonly string[];
  readonly magmaVariantOf?: string;
}

interface JobTypeRowLike {
  readonly id: string;
  readonly skill: string | null;
  readonly workTile: string;
}

/**
 * 23 § Creatures › Work poses: the verb and tool of a job kind's work by its skill, for the kinds
 * that need no pick or axe and are not done at a workshop. A kind whose skill is not here has none.
 */
const WORK_POSES: Readonly<Record<string, { verb: SceneWork['verb']; tool: SceneWorkTool | null }>> = Object.freeze({
  building: { verb: 'tap', tool: 'hammer' },
  mechanics: { verb: 'tap', tool: 'hammer' },
  masonry: { verb: 'tap', tool: 'chisel' },
  engraving: { verb: 'tap', tool: 'chisel' },
  farming: { verb: 'tend', tool: null },
  herbalism: { verb: 'tend', tool: null },
  animal_care: { verb: 'tend', tool: null },
  medicine: { verb: 'tend', tool: null },
  fishing: { verb: 'tend', tool: 'rod' },
});

/** A job done at a workshop (its kind's work tile `workshop`): bent over the bench, bare-handed. */
const WORKSHOP_POSE = Object.freeze({ verb: 'craft', tool: null } as const);

interface ItemRowLike {
  readonly id: string;
  readonly category: string;
  /** `light`, `medium` or `heavy`: which of several carried things is drawn (the largest). */
  readonly weight?: string;
  readonly tags?: readonly string[];
}

/** What wins over the other things on a tile (step 5): a corpse, and a stranger's remains (14 § Burial, Remains). */
function isBody(row: ItemRowLike | undefined, item: Pick<Item, 'name'>): boolean {
  return row?.category === 'refuse/corpse' || remainsBy(row?.tags, item);
}

/** An items row's weight class as a rank: the largest carried thing is drawn. */
const WEIGHT_RANK: Readonly<Record<string, number>> = { light: 1, medium: 2, heavy: 3 };

interface FluidsLike {
  isMisty(i: TileIndex): boolean;
  isActive?(i: TileIndex): boolean;
  activeTiles?(): readonly TileIndex[];
  mistyTiles?(): readonly TileIndex[];
}

interface MaterialsLike {
  isBurning(i: TileIndex): boolean;
  burningTiles?(): readonly TileIndex[];
  temperatureAt(i: TileIndex): number;
  /** `05` § Smoke. */
  isSmoky?(i: TileIndex): boolean;
  smokyTiles?(): readonly TileIndex[];
}

/** One item as step 5 ranks it. */
export interface ItemCandidate {
  readonly id: EntityId;
  readonly corpse: boolean;
  readonly value: number;
}

/** "the top item (highest value; bodies win over other items …)", ties by the lowest id. */
export function topItem(items: readonly ItemCandidate[]): ItemCandidate | null {
  let best: ItemCandidate | null = null;
  for (const it of items) {
    if (best === null) {
      best = it;
      continue;
    }
    if (it.corpse !== best.corpse) {
      if (it.corpse) best = it;
      continue;
    }
    if (it.value > best.value || (it.value === best.value && it.id < best.id)) best = it;
  }
  return best;
}

/** The tile a job points at: its own, its anchor, or its target entity's position. */
export function jobTargetTile(readers: ReaderSet, job: { target: { kind: string; ref: number }; data: Record<string, unknown> }): TileIndex | null {
  if (job.target.kind === 'tile') return job.target.ref;
  const anchor = job.data['anchorTile'];
  if (typeof anchor === 'number') return anchor;
  const p = readers.entities.get(job.target.ref as EntityId, C.Position);
  return p === undefined ? null : readers.map.index(p.x, p.y, p.z);
}

const NO_CREATURES: readonly SceneCreature[] = Object.freeze([]);
const NO_OVERLAYS: readonly SceneOverlay[] = Object.freeze([]);
const NO_RANKED: readonly { id: EntityId; rank: CreatureRank }[] = Object.freeze([]);
/** 14 § The pyre, 10 § The harvest evening: the fires that burn out of doors: pyres alight, then the harvest's. */
function outdoorFires(readers: ReaderSet): readonly EntityId[] {
  const buildings = readers.of<BuildingsReader>('14');
  return [...buildings.pyresBurning(), ...buildings.byType('harvest_fire')];
}

/** 14 § The pyre: how many tiles from its middle a pyre on fire keeps the night off the glyph map. */
const PYRE_GLOW = 6;
/** Step 9's records, by `night * 2 + fog`: shared, so the hot path allocates none. */
const LIGHTING: readonly SceneLighting[] = [0, 1, 2].flatMap((night) => [0, 1].map((fog) => Object.freeze({ night, fog })));

const REFUSE: Readonly<Record<string, SceneRefuse>> = Object.freeze({
  'refuse/corpse': 'corpse',
  'refuse/part': 'part',
  'refuse/skeleton': 'skeleton',
  'refuse/rotten': 'rotten',
  'refuse/bog_body': 'bog_body',
});

/** The black mere on a map: see `SceneLayers.mere`. */
interface MereColumns {
  readonly map: MapReader;
  readonly centre: TileIndex;
  readonly z: number;
  readonly columns: Uint8Array;
}

/** The levels over the mere's water whose tiles show its mist. */
const MERE_MIST_ABOVE = 2;

const TRAP_STATE: Readonly<Record<string, SceneBuildingState>> = Object.freeze({ armed: 'armed', spent: 'sprung', jammed: 'jammed' });

export class SceneLayers {
  private readonly buildingRows = new Map<string, BuildingRowLike>();
  private readonly patternIds = new Set<string>();
  private readonly itemRows: (ItemRowLike | undefined)[] = [];
  private readonly speciesIds: string[] = [];
  /** The species whose named ones have a glyph of their own (`creatures.md`, the `named` column). */
  private readonly namedSpecies = new Set<number>();
  /** The great beasts' species, and those that live on what the hall leaves about (`vermin`). */
  private readonly great: ReadonlySet<number>;
  private readonly verminSpecies = new Set<number>();
  /** Where a great beast is above, two eyes shine and a nest sits, this frame. */
  private monsterMarks: MonsterMarks | null = null;
  /** 03 § Discovery, ore signs: the marked tiles, each with the material of the ore noticed there. */
  private readonly oreSigns = new Map<TileIndex, number>();
  private readonly plantByMaterial = new Map<number, string>();
  private readonly dwarfSpecies: number;
  private readonly registry: Registry;

  private frameReaders: ReaderSet | null = null;
  /** What a tale's place is dressed with; null for the hall's map. */
  private dress: DressReader | null = null;
  private overlayIds: readonly string[] = DEFAULT_OVERLAYS;
  private on = { designations: true, zones: true, stations: false, usage: false, light: false, fluidLevels: false, temperature: false, jobs: false, connectivity: false, paths: false, chunks: false };
  private selected = 0;
  private frame = 0;
  private reduced = false;
  private fluids: FluidsLike | null = null;
  /** The frame's readers of 03, 07, 13 and 14, read once a frame for the per-tile queries. */
  private terrainReader: TerrainReader | null = null;
  private plants: PlantsReader | null = null;
  private itemsReader: ItemsReader | null = null;
  private buildings: BuildingsReader | null = null;
  private materials: MaterialsLike | null = null;
  /** {@link movingFluidTiles}, worked out once a frame (undefined: not yet). */
  private fluidSet: ReadonlySet<TileIndex> | null | undefined = undefined;
  private weatherState: string | null = null;
  private isDay = true;
  private grassDry = false;
  private biomeId: string | null = null;

  private readonly projectiles = new Map<TileIndex, EntityId>();
  /** A glowing wearer's 3×3 this frame: 2 on the wearer's own tile and 1 around it. */
  private readonly glowTiles = new Map<TileIndex, number>();
  private readonly glowing = new Set<EntityId>();
  /** 14 § Carry the hearth: who carries the pan of embers this frame, or 0. */
  private embersCarrier: EntityId = 0;
  /** The tile the pan of embers is on this frame, or -1. */
  embersAt: TileIndex = -1;
  /** Who has an artifact on it, and which. */
  private readonly artBearers = new Map<EntityId, EntityId>();
  /** Who has an idea that waits for an answer, and who is at the bench on one. */
  private readonly ideas = new Map<EntityId, SceneIdea>();
  /** 18 § Siege breakers (T-824): heard tunnels' tiles, 2 dug and 1 still to dig. */
  private readonly tunnels = new Map<TileIndex, number>();
  /** 18 § Siege breakers, ladders: the ladders raised or lying this frame, and their overlays by tile. */
  private ladderList: SceneLadder[] = [];
  private readonly ladderTiles = new Map<TileIndex, boolean>();
  /** 19 § Hearth alert retreat: the tiles hostile shooters can shoot into, and the reader's list they were read from. */
  private readonly fireTiles = new Set<TileIndex>();
  private fireFrom: readonly TileIndex[] | null = null;
  /** 03 § Blasting (T-837): the packed charges, by face tile, as the items row id packed there. */
  private readonly charges = new Map<TileIndex, string>();
  /** 03 § Barrows: the tiles their stones were set on. */
  private readonly barrowStones = new Set<TileIndex>();
  /** 03 § Barrows: the soil of the mounds nobody has opened, on the ground's level. */
  private readonly mounds = new Set<TileIndex>();
  /** 03 § The black mere: its middle, its level, and each column its water (1) or its bank (2); null on a map without one. */
  private mere: MereColumns | null = null;
  /** The tiles a burning pyre lights this night, or null. */
  private pyreLit: Set<TileIndex> | null = null;
  /** 18 § Mist nights: what lies on the mere this frame. */
  private mereMist: SceneMist | null = null;
  private readonly stations = new Set<TileIndex>();
  private readonly patrols = new Set<TileIndex>();
  /** Target tiles of claimed jobs, and the tiles of their workers' paths (`jobs`). */
  private readonly targets = new Set<TileIndex>();
  private readonly jobPaths = new Set<TileIndex>();
  /** Every live mover's remaining route (`paths`). */
  private readonly paths = new Set<TileIndex>();
  /** Each stockpile's fullness and each zone's type this frame, filled as they are asked. */
  private readonly usage = new Map<EntityId, number>();
  private readonly zoneTypes = new Map<EntityId, string>();
  /** Each job kind's work pose (by its `jobTypes` index), worked out when first asked. */
  private readonly workPoses = new Map<number, { verb: SceneWork['verb']; tool: SceneWorkTool | null } | null>();
  /** The buildings a worker holds a job at this frame; built when first asked. */
  private workingIds: Set<EntityId> | null = null;
  /** The built hearth's middle this frame (null: none); undefined until first asked. */
  private hearthMiddle: TileIndex | null | undefined = undefined;
  /** The shown hostiles' tiles this frame, for a huddler's glance (T-1186); null until first asked. */
  private dangerTiles: { id: EntityId; x: number; y: number; z: number }[] | null = null;
  /** The glance from the hearth's middle this frame (null: none); undefined until first asked. */
  private hearthGlance: readonly [number, number] | null | undefined = undefined;

  private readonly attackedPairs = new Set<string>();
  private readonly flashUntil = new Map<EntityId, number>();
  /** 25 § Player-facing behavior: a firebloom's 3×3, by its centre tile, shown until this frame. */
  private readonly bloomUntil = new Map<TileIndex, number>();
  /** 25 § Player-facing behavior: a raised body's tile, shown until this frame. */
  private readonly raiseUntil = new Map<TileIndex, number>();

  constructor(registry: Registry) {
    this.registry = registry;
    const buildings = registry.table<BuildingRowLike>('buildings');
    for (const id of buildings.ids()) this.buildingRows.set(id, buildings.byId(id) as BuildingRowLike);
    for (const id of registry.table<{ id: string }>('patterns').ids()) this.patternIds.add(id);
    const items = registry.table<ItemRowLike>('items');
    for (const id of items.ids()) this.itemRows[items.index(id)] = items.byId(id) as ItemRowLike;
    const species = registry.table<{ id: string; namedGlyph?: string; flags?: { vermin?: boolean } }>('creatures');
    for (const id of species.ids()) {
      this.speciesIds[species.index(id)] = id;
      if (species.byId(id)?.namedGlyph !== undefined) this.namedSpecies.add(species.index(id));
      if (species.byId(id)?.flags?.vermin === true) this.verminSpecies.add(species.index(id));
    }
    this.great = greatSpecies(registry);
    this.dwarfSpecies = species.has('dwarf') ? species.index('dwarf') : -1;
    const materials = registry.table<{ id: string }>('materials');
    for (const id of registry.table<{ id: string }>('plants').ids()) {
      if (materials.has(id)) this.plantByMaterial.set(materials.index(id), id);
    }
  }

  // ---------- the frame ----------

  /** Read the frame's readers and view once and build the per-frame indexes. */
  beginFrame(readers: ReaderSet, view: SceneView): void {
    this.frameReaders = readers;
    this.dress = dressOf(readers);
    const ids = view.overlays ?? DEFAULT_OVERLAYS;
    this.overlayIds = ids;
    this.on = {
      designations: ids.includes(OVERLAY_DESIGNATIONS),
      zones: ids.includes(OVERLAY_ZONES),
      stations: ids.includes(OVERLAY_SQUAD_STATIONS),
      usage: ids.includes(OVERLAY_STOCKPILE_USAGE),
      light: ids.includes(OVERLAY_LIGHT),
      fluidLevels: ids.includes(OVERLAY_FLUID_LEVELS),
      temperature: ids.includes(OVERLAY_TEMPERATURE),
      jobs: ids.includes(OVERLAY_JOBS),
      connectivity: ids.includes(OVERLAY_CONNECTIVITY),
      paths: ids.includes(OVERLAY_PATHS),
      chunks: ids.includes(OVERLAY_CHUNKS),
    };
    this.selected = view.selectedZone ?? 0;
    this.frame = view.animFrame ?? 0;
    this.reduced = view.reducedMotion === true;
    this.fluids = readers.has('04') ? readers.of<FluidsLike>('04') : null;
    this.terrainReader = readers.has('03') ? readers.of<TerrainReader>('03') : null;
    this.plants = readers.has('07') ? readers.of<PlantsReader>('07') : null;
    this.itemsReader = readers.has('13') ? readers.of<ItemsReader>('13') : null;
    this.buildings = readers.has('14') ? readers.of<BuildingsReader>('14') : null;
    this.materials = readers.has('05') ? readers.of<MaterialsLike>('05') : null;
    this.weatherState = readers.has('06') ? readers.of<{ state(): string }>('06').state() : null;
    this.isDay = readers.calendar.isDaylight;
    this.grassDry = readers.has('07') && readers.of<PlantsReader>('07').grassIsDry();
    this.biomeId = readers.has('03') ? (readers.of<TerrainReader>('03').spec()?.biome ?? null) : null;
    this.usage.clear();
    this.zoneTypes.clear();
    this.workingIds = null;
    this.hearthMiddle = undefined;
    this.dangerTiles = null;
    this.hearthGlance = undefined;
    this.indexPyres(readers);
    this.fluidSet = undefined;
    this.indexProjectiles(readers);
    this.indexGlow(readers);
    this.indexArtifacts(readers);
    this.indexIdeas(readers);
    this.indexTunnels(readers);
    this.indexLadders(readers);
    this.indexFire(readers);
    this.indexCharges(readers);
    this.indexBarrows(readers);
    this.indexMere(readers);
    this.indexOreSigns(readers);
    this.indexSquads(readers);
    this.indexJobs(readers);
    this.monsterMarks = new MonsterMarks(readers, this.registry);
  }

  /** The same view on other readers, at frame 0 (a caller that asks about one tile with readers of its own). */
  rebind(readers: ReaderSet): void {
    this.beginFrame(readers, { overlays: this.overlayIds, selectedZone: this.selected, animFrame: 0, reducedMotion: this.reduced });
  }

  get readers(): ReaderSet | null {
    return this.frameReaders;
  }

  /** Another world is played: the last frame's is let go. In graphics mode the glyph map's next frame may be far off (a save's picture). */
  forget(): void {
    this.frameReaders = null;
    this.dress = null;
    this.fluids = null;
    this.terrainReader = null;
    this.plants = null;
    this.itemsReader = null;
    this.buildings = null;
    this.materials = null;
    this.monsterMarks = null;
  }

  /** The frame's marks of the great beasts and the nests, or null before the first frame. */
  get monsters(): MonsterMarks | null {
    return this.monsterMarks;
  }

  /** 03 § Discovery, ore signs: the material of the ore a miner noticed at a tile dug out, 0 for none. */
  oreSign(i: TileIndex): number {
    const material = this.oreSigns.get(i) ?? 0;
    if (material === 0) return 0;
    const kind = this.frameReaders?.map.kindAt(i);
    return kind === TileKind.Floor || kind === TileKind.Ramp || kind === TileKind.StairsUp || kind === TileKind.StairsDown || kind === TileKind.StairsUpDown ? material : 0;
  }

  /** The marked tiles of the ore signs. */
  oreSignTiles(): Iterable<TileIndex> {
    return this.oreSigns.keys();
  }

  /** The presentation clock of the frame (23 § Animation). */
  get animFrame(): number {
    return this.frame;
  }

  get reducedMotion(): boolean {
    return this.reduced;
  }

  /** Whether the map is a tale's place, dressed for it (`dress.ts`). */
  get dressed(): boolean {
    return this.dress !== null;
  }

  /** What a tale's place has on a tile beyond its map, the lights first. */
  dressAt(i: TileIndex): readonly DressThing[] {
    return this.dress === null ? [] : [...(this.dress.moving().get(i) ?? []), ...this.dress.at(i)];
  }

  /** 06's weather state this frame, or null without 06. */
  get weather(): string | null {
    return this.weatherState;
  }

  get daylight(): boolean {
    return this.isDay;
  }

  /** The biome of the map in view (step 2's surface variety), or null. */
  get biome(): string | null {
    return this.biomeId;
  }

  /** An overlay toggle is on this frame. */
  overlayOn(id: string): boolean {
    return this.overlayIds.includes(id);
  }

  /** Presentation events: one flash for the first attack of an attacker/defender pair; a firebloom and a raising for one frame. */
  onEvents(events: readonly GameEvent[], animFrame: number): void {
    for (const [centre, until] of this.bloomUntil) if (until <= animFrame) this.bloomUntil.delete(centre);
    for (const [tile, until] of this.raiseUntil) if (until <= animFrame) this.raiseUntil.delete(tile);
    for (const event of events) {
      if (event.type === 'SpellBloomed' && typeof event['tile'] === 'number') this.bloomUntil.set(event['tile'] as TileIndex, animFrame + 1);
      if (event.type === 'Raised' && typeof event['tile'] === 'number') this.raiseUntil.set(event['tile'] as TileIndex, animFrame + 1);
      if (event.type !== 'AttackResolved') continue;
      if (typeof event.attackerId !== 'number' || typeof event.defenderId !== 'number') continue;
      const pair = `${event.attackerId}:${event.defenderId}`;
      if (this.attackedPairs.has(pair)) continue;
      this.attackedPairs.add(pair);
      this.flashUntil.set(event.defenderId, animFrame + 2);
    }
  }

  // ---------- step 1 and 2 ----------

  discovered(i: TileIndex): boolean {
    const readers = this.frameReaders;
    return readers !== null && (readers.map.flagsAt(i) & TileFlag.Discovered) !== 0;
  }

  terrain(i: TileIndex): SceneTerrain {
    const readers = this.frameReaders;
    if (readers === null) throw new Error('SceneLayers.terrain before beginFrame');
    return this.terrainAt(readers.map, i);
  }

  /** {@link terrain} on a given map (the compositor's `terrainCell` takes one). */
  terrainAt(map: MapReader, i: TileIndex): SceneTerrain {
    return this.terrainInto(map, i, { kind: TileKind.Open, material: 0, finish: 'rough', flags: 0, plant: null, ramp: null, variant: 0 });
  }

  /**
   * {@link terrainAt} written into a record the caller owns and reuses: the glyph map asks it for
   * every tile it composes, so its hot path allocates none. The record is valid until the next call.
   * Without `variant` the record's `variant` is left at 0: a caller that draws only some tiles varied
   * asks {@link variant} for those.
   */
  terrainInto(map: MapReader, i: TileIndex, out: Mutable<SceneTerrain>, variant = true): SceneTerrain {
    const raw = map.flagsAt(i);
    const kind = map.kindAt(i);
    const material = map.materialAt(i);
    const outdoor = map.isOutdoor(i);
    let flags = outdoor ? FLAG_OUTDOOR : 0;
    if ((raw & TF_GRASS) !== 0) flags |= outdoor ? (this.grassDry ? FLAG_GRASS | FLAG_DRY : FLAG_GRASS) : FLAG_MOSS;
    if ((raw & TERRAIN_BITS) !== 0) {
      if ((raw & TF_MUD) !== 0) flags |= SF_MUD;
      if ((raw & TF_SNOW) !== 0) flags |= SF_SNOW;
      if ((raw & TF_ASH) !== 0) flags |= SF_ASH;
      if ((raw & TF_LIT) !== 0) flags |= SF_LIT;
      if ((raw & TF_WEB) !== 0) flags |= SF_WEB;
    }
    if ((raw & TF_CONSTRUCTED) !== 0) {
      if (kind === TK_FLOOR) flags |= SF_PAVED;
      if (map.isGlass(i)) flags |= SF_GLASS;
    }
    if (kind === TK_BOULDER && this.barrowStones.size > 0 && this.barrowStones.has(i)) flags |= SceneTerrainFlag.BarrowStone;
    out.kind = kind;
    out.material = material;
    out.finish = (raw & TF_CONSTRUCTED) !== 0 ? 'constructed'
      : (raw & TF_ENGRAVED) !== 0 ? 'engraved'
        : (raw & TF_SMOOTHED) !== 0 ? 'smoothed' : 'rough';
    out.flags = flags;
    out.plant = kind === TK_TREE || kind === TK_SAPLING || kind === TK_SHRUB ? (this.plantByMaterial.get(material) ?? null) : null;
    out.ramp = kind === TK_RAMP ? rampSide(map, i) : null;
    out.variant = variant ? this.variant(map, i) : 0;
    return out;
  }

  /**
   * 23 § Compositor, step 2: whether a tile is the soil of a barrow's mound nobody has opened, which
   * both modes draw as the ground on top of it, a level up, though its inner tiles are undiscovered:
   * a barrow is known from the first tick, and only its chamber is not.
   */
  mound(i: TileIndex): boolean {
    if (this.dress?.hill(i) === true) return true;
    if (this.mounds.size === 0 || !this.mounds.has(i)) return false;
    const map = this.frameReaders?.map;
    return map !== undefined && map.kindAt(i) === TK_MOUND && (map.flagsAt(i) & (TF_CONSTRUCTED | TF_SMOOTHED)) === 0;
  }

  /** The per-tile variant hash of step 2's surface variety (`SceneTerrain.variant`). */
  variant(map: MapReader, i: TileIndex): number {
    const x = i % map.w;
    const row = (i - x) / map.w;
    const y = row % map.h;
    return surfaceTileHash(x, y, (row - y) / map.h);
  }

  /** 07: the crop on a farm tile, its stage and readiness (`plants.cropReady`), or null. */
  crop(i: TileIndex): SceneCrop | null {
    const plants = this.plants;
    if (plants === null) return null;
    const id = plants.cropAt(i);
    if (id === 0) return null;
    const info = plants.cropInfo(id);
    if (info === undefined) return null;
    return { species: info.species, stage: info.stage, ready: plants.cropReady(i) };
  }

  // ---------- step 3 ----------

  /**
   * The tiles whose fluid may move this frame (an active tile, mist, smoke, fire): every tile
   * `fluid` answers active, misty, smoky or burning for is among them. Null (any tile) when the
   * readers do not list them.
   */
  movingFluidTiles(): ReadonlySet<TileIndex> | null {
    if (this.fluidSet !== undefined) return this.fluidSet;
    const fluids = this.fluids;
    const materials = this.materials;
    if (fluids?.activeTiles === undefined || fluids.mistyTiles === undefined || materials?.burningTiles === undefined || materials.smokyTiles === undefined) {
      this.fluidSet = null;
      return null;
    }
    const out = new Set<TileIndex>(fluids.activeTiles());
    for (const i of fluids.mistyTiles()) out.add(i);
    for (const i of materials.smokyTiles()) out.add(i);
    for (const i of materials.burningTiles()) out.add(i);
    this.fluidSet = out;
    return out;
  }

  /** Water or magma, mist, smoke and fire on a tile; null when there is none of them. */
  fluid(i: TileIndex): SceneFluid | null {
    const readers = this.frameReaders;
    if (readers === null) return null;
    const f = readers.map.fluidAt(i);
    const level = f & FLUID_LEVEL_MASK;
    const mist = this.fluids?.isMisty(i) === true;
    const smoke = this.materials?.isSmoky?.(i) === true;
    const burning = this.materials?.isBurning(i) === true || (readers.map.flagsAt(i) & TileFlag.Burning) !== 0;
    if (level === 0 && !mist && !smoke && !burning) return null;
    return {
      kind: level === 0 ? null : (f & FLUID_TYPE_BIT) !== 0 ? 'magma' : 'water',
      level,
      active: level > 0 && this.fluids?.isActive?.(i) === true,
      frozen: (f & FLUID_FROZEN_BIT) !== 0,
      mist,
      smoke,
      burning,
      ...(this.mere !== null && (f & FLUID_TYPE_BIT) === 0 && this.mereWater(this.mere, i) ? { black: true as const } : {}),
    };
  }

  // ---------- step 4 ----------

  building(i: TileIndex): SceneBuilding | null {
    return this.frameReaders === null ? null : this.buildingIn(this.frameReaders, i);
  }

  /**
   * Step 4 on given readers: the building on a tile, or null. A built construction is terrain (step 2
   * draws it), so it has no building record.
   */
  buildingIn(readers: ReaderSet, i: TileIndex): SceneBuilding | null {
    const id = readers.map.buildingAt(i);
    if (id === 0 || !readers.has('14')) return null;
    const reader = readers.of<BuildingsReader>('14');
    const b = reader.get(id);
    if (b === undefined) return null;
    const row = this.buildingRows.get(b.typeId);
    if (row === undefined) return null;
    if (b.state === 'built' && row.category === 'construction') return null;
    const role = this.roleOf(row);
    let state: SceneBuildingState | null = null;
    let locked = false;
    let danger = false;
    if (role === 'door') {
      state = reader.doorOpen(id) ? 'open' : 'closed';
      locked = reader.mechanismState(id) === 'locked';
    } else if (role === 'lever') {
      state = b.toggled ? 'on' : 'off';
    } else if (role === 'bridge') {
      state = b.toggled ? 'raised' : 'lowered';
    } else if (role === 'floodgate') {
      state = b.toggled ? 'open' : 'closed';
    } else if (role === 'trap' && readers.has('19')) {
      const defense = readers.of<DefenseReader>('19');
      const status = defense.trapState(id);
      state = status === null ? null : (TRAP_STATE[status] ?? null);
      danger = defense.trapMode(id) === 'anyone' && status === 'armed';
    } else if (b.state === 'built' && row.tags.includes('coffin')) {
      // 14 § Burial: a coffin holds its dead from the burial on.
      if (((b.settings['occupantId'] as number | undefined) ?? 0) !== 0) state = 'occupied';
    } else if (b.state === 'built' && row.tags.includes('memorial')) {
      // 15 § Grief: a slab made for a dead dwarf bears the name once placed.
      if ((readers.entities.get(b.itemId, C.Item)?.memorialDwarfId ?? 0) !== 0) state = 'occupied';
    }
    if (b.state === 'built' && row.tags.includes('pyre')) {
      // 14 § The pyre: what lies on it, or its fire.
      const look = reader.pyre(id)?.look ?? 'empty';
      if (look !== 'empty') state = look;
    }
    const occupant = role === 'cage' ? reader.cageOccupant(id) : 0;
    const map = readers.map;
    let x0 = Infinity;
    let y0 = Infinity;
    for (const t of b.footprint) {
      x0 = Math.min(x0, t % map.w);
      y0 = Math.min(y0, Math.floor(t / map.w) % map.h);
    }
    return {
      entity: id,
      typeId: b.typeId,
      dx: i % map.w - x0,
      dy: Math.floor(i / map.w) % map.h - y0,
      orientation: b.orientation,
      stage: b.state === 'ruined' ? 'wreck' : b.state,
      role,
      state,
      locked,
      danger,
      material: b.material,
      magma: row.magmaVariantOf !== undefined || row.tags.includes('magma'),
      occupant: occupant === 0 ? null : occupant,
      ...(b.state === 'built' && b.itemId !== 0 && readers.entities.get(b.itemId, C.Item)?.art !== undefined ? { art: true as const } : {}),
    };
  }

  /** What a building is for the state it shows: a pattern first, then by its tags and category. */
  private roleOf(row: BuildingRowLike): SceneBuildingRole {
    if (row.pattern !== undefined && this.patternIds.has(row.pattern)) return 'pattern';
    if (row.tags.includes('door')) return 'door';
    if (row.tags.includes('lever')) return 'lever';
    if (row.tags.includes('plate')) return 'plate';
    if (row.tags.includes('bridge')) return 'bridge';
    if (row.category === 'trap') return 'trap';
    if (row.tags.includes('hearth')) return 'hearth';
    if (row.tags.includes('well')) return 'well';
    if (row.tags.includes('floodgate')) return 'floodgate';
    if (row.tags.includes('cage')) return 'cage';
    return 'plain';
  }

  /**
   * A worker holds a job at the building now. A query of its own, not a field of the building record,
   * so the glyph map, which does not draw it, never pays for the pass over the claimed jobs.
   */
  working(building: EntityId): boolean {
    const readers = this.frameReaders;
    return readers !== null && this.workingSet(readers).has(building);
  }

  private workingSet(readers: ReaderSet): Set<EntityId> {
    if (this.workingIds !== null) return this.workingIds;
    const set = new Set<EntityId>();
    if (readers.has('10') && readers.has('11')) {
      const board = readers.of<JobsReader>('11');
      for (const dwarf of readers.of<DwarvesReader>('10').list()) {
        const job = board.forWorker(dwarf);
        if (job !== undefined && job.target.kind === 'building') set.add(job.target.ref as EntityId);
      }
    }
    this.workingIds = set;
    return set;
  }

  // ---------- step 5 ----------

  items(i: TileIndex): SceneItem | null {
    // What lies in a nest is the nest's to show.
    if ((this.monsterMarks?.nest(i) ?? null) !== null) return null;
    return this.frameReaders === null ? null : this.itemsIn(this.frameReaders, i);
  }

  /** The charge packed on a tile's face, as `items(i)?.charge` gives it, without the tile's items. */
  charge(i: TileIndex): string | null {
    return this.frameReaders === null ? null : (this.charges.get(i) ?? null);
  }

  /** Step 5 on given readers: the top item and the count on a tile, and a packed charge on its face. */
  itemsIn(readers: ReaderSet, i: TileIndex): SceneItem | null {
    const charge = readers === this.frameReaders ? (this.charges.get(i) ?? null) : null;
    // `topItem`'s rule, kept inline: no candidate list, no copy of a record, and an item's value
    // asked only when another of the same kind competes with it (most tiles hold one item).
    let top: EntityId | null = null;
    let topCorpse = false;
    let topValue = Number.NaN;
    let it: Item | undefined;
    let count = 0;
    let art = false;
    if (readers.has('13')) {
      const reader = readers.of<ItemsReader>('13');
      const entities = readers.entities;
      for (const id of entities.at(i)) {
        const item = entities.get(id, C.Item);
        if (item === undefined) continue;
        count += 1;
        if (item.art !== undefined && item.containerId === 0) art = true;
        const corpse = isBody(this.itemRows[item.type], item);
        // A body not yet stripped has an artifact on it, a fallen captain's or bearer's.
        if (corpse && !art) art = entities.get(id, C.Corpse)?.wornItems.some((worn) => entities.get(worn, C.Item)?.art !== undefined && entities.get(worn, C.Item)?.carriedBy === id) === true;
        if (top === null) {
          top = id;
          topCorpse = corpse;
          it = item;
          continue;
        }
        if (corpse !== topCorpse) {
          if (corpse) {
            top = id;
            topCorpse = true;
            topValue = Number.NaN;
            it = item;
          }
          continue;
        }
        if (Number.isNaN(topValue)) topValue = reader.value(top);
        const value = reader.value(id);
        if (value > topValue || (value === topValue && id < top)) {
          top = id;
          topValue = value;
          it = item;
        }
      }
    }
    if (it === undefined || top === null) {
      return charge === null ? null : { entity: null, type: -1, typeId: null, material: 0, units: 0, count: 0, more: false, refuse: null, inContainer: false, charge };
    }
    const row = this.itemRows[it.type];
    return {
      entity: top,
      type: it.type,
      typeId: row?.id ?? null,
      material: it.material,
      units: it.count,
      count,
      more: count > 1,
      refuse: REFUSE[row?.category ?? ''] ?? null,
      inContainer: it.containerId !== 0,
      ...(!art ? {} : it.art !== undefined && it.containerId === 0 ? { art: true as const } : { artUnder: true as const }),
      charge,
    };
  }

  /**
   * The thing drawn behind a tile's top item in graphics (23 § Graphical mode › Items): the next by
   * step 5's order among the tile's other items, where a container and what it holds are one thing;
   * null when the tile holds no other thing. Asked only when a tile with `more` is drawn.
   */
  behind(i: TileIndex): SceneItem | null {
    const readers = this.frameReaders;
    if (readers === null || !readers.has('13')) return null;
    const top = this.itemsIn(readers, i);
    if (top === null || top.entity === null || !top.more) return null;
    const entities = readers.entities;
    const reader = readers.of<ItemsReader>('13');
    const topContainer = entities.get(top.entity, C.Item)?.containerId ?? 0;
    const topThing = topContainer !== 0 ? topContainer : top.entity;
    let best: EntityId | null = null;
    let bestCorpse = false;
    let bestValue = Number.NaN;
    let it: Item | undefined;
    for (const id of entities.at(i)) {
      const item = entities.get(id, C.Item);
      if (item === undefined || id === topThing || (item.containerId !== 0 && item.containerId === topThing)) continue;
      const corpse = isBody(this.itemRows[item.type], item);
      if (best === null) {
        best = id;
        bestCorpse = corpse;
        it = item;
        continue;
      }
      if (corpse !== bestCorpse) {
        if (corpse) {
          best = id;
          bestCorpse = true;
          bestValue = Number.NaN;
          it = item;
        }
        continue;
      }
      if (Number.isNaN(bestValue)) bestValue = reader.value(best);
      const value = reader.value(id);
      if (value > bestValue || (value === bestValue && id < best)) {
        best = id;
        bestValue = value;
        it = item;
      }
    }
    if (best === null || it === undefined) return null;
    const row = this.itemRows[it.type];
    return {
      entity: best,
      type: it.type,
      typeId: row?.id ?? null,
      material: it.material,
      units: it.count,
      count: top.count,
      more: false,
      refuse: REFUSE[row?.category ?? ''] ?? null,
      inContainer: it.containerId !== 0,
      charge: null,
    };
  }

  // ---------- step 6 ----------

  /** How a creature ranks: fortress dwarves, hostiles (`hostile*`, `deep`), tame, wild, vermin. */
  rankOf(readers: ReaderSet, id: EntityId): CreatureRank {
    const c = readers.entities.get(id, C.Creature);
    if (c === undefined) return CreatureRank.Vermin;
    if (c.species === this.dwarfSpecies && c.faction === 'fortress') return CreatureRank.Dwarf;
    if (c.faction.startsWith('hostile') || c.faction === 'deep') return CreatureRank.Hostile;
    if (this.verminSpecies.has(c.species) && !readers.entities.has(id, C.Tame)) return CreatureRank.Vermin;
    if (readers.entities.has(id, C.Tame)) return CreatureRank.Tame;
    if (readers.entities.has(id, C.Wild) || c.faction === 'wild') return CreatureRank.Wild;
    if (readers.entities.has(id, C.Lingering)) return CreatureRank.Lingerer;
    return c.faction === 'fortress' ? CreatureRank.Tame : CreatureRank.Wild;
  }

  /**
   * A dwarf's state colour key, in precedence order: wounded or unconscious, asleep, on duty, child,
   * need, normal (23 § Compositor step 6).
   */
  stateKey(readers: ReaderSet, id: EntityId): SceneStateKey {
    const body = readers.entities.get(id, C.Body);
    if (body !== undefined && (!body.conscious || body.parts.some((part) => part.wounds.length > 0))) return 'wounded';
    if (readers.entities.get(id, C.Brain)?.activity === 'sleep') return 'asleep';
    if (readers.has('16') && readers.of<CombatReader>('16').onDuty(id)) return 'soldier';
    if (readers.has('10') && readers.of<{ isChild(id: EntityId): boolean }>('10').isChild(id)) return 'child';
    if (readers.entities.get(id, C.Brain)?.behavior === 'need') return 'need';
    return 'normal';
  }

  /** What a great beast is doing (18's `behaviorState`), or null for any other creature. */
  private beastState(readers: ReaderSet, id: EntityId): string | null {
    if (this.great.size === 0 || !this.great.has(readers.entities.get(id, C.Creature)?.species ?? -1)) return null;
    return readers.entities.get(id, C.Hostile)?.behaviorState ?? null;
  }

  /** The creatures a tile may show, stealthed hostiles that are not spotted aside, in rank order (ties to one with an artifact, then to the lowest id). */
  private ranked(readers: ReaderSet, i: TileIndex): readonly { id: EntityId; rank: CreatureRank }[] {
    let here: { id: EntityId; rank: CreatureRank }[] | null = null;
    for (const id of readers.entities.at(i)) {
      if (!readers.entities.has(id, C.Creature)) continue;
      const hostile = readers.entities.get(id, C.Hostile);
      if (hostile?.stealthed === true && hostile.spotted !== true) continue;
      (here ??= []).push({ id, rank: this.rankOf(readers, id) });
    }
    if (here === null) return NO_RANKED;
    if (here.length > 1) {
      // Of one rank whoever has an artifact on it stands first: a captain before his archers (13 § Artifacts).
      const plain = (id: EntityId): number => (this.artBearers.has(id) ? 0 : 1);
      here.sort((a, b) => a.rank - b.rank || plain(a.id) - plain(b.id) || a.id - b.id);
    }
    return here;
  }

  /** The topmost creature of a tile by rank, or null. */
  topCreature(i: TileIndex): EntityId | null {
    const readers = this.frameReaders;
    if (readers === null) return null;
    return this.ranked(readers, i)[0]?.id ?? null;
  }

  /** The creatures of a tile in step 6's rank order (ties to one with an artifact, then to the lowest id), stealthed hostiles that are not spotted aside. */
  creatures(i: TileIndex): readonly SceneCreature[] {
    const readers = this.frameReaders;
    if (readers === null) return NO_CREATURES;
    const here = this.ranked(readers, i);
    if (here.length === 0) return NO_CREATURES;
    return here.map((at) => this.creatureRecord(readers, at));
  }

  /**
   * Which of `count` creatures on a tile is shown this second (step 6): the topmost, or with several
   * and motion on, each in turn from the topmost on the 1000 ms clock; frame 0 shows the topmost.
   */
  cycle(count: number): number {
    // The app's clock is `Date.now() / FLUID_ANIM_MS`, past 2^31: halve it without `>>`, which wraps negative.
    const turn = Math.floor(this.frame / 2);
    return turn <= 0 || this.reduced || count < 2 ? 0 : turn % count;
  }

  private creatureRecord(readers: ReaderSet, at: { id: EntityId; rank: CreatureRank }): SceneCreature {
    const { id, rank } = at;
    const entities = readers.entities;
    const c = entities.get(id, C.Creature);
    const species = c?.species ?? -1;
    const carried = this.carriedOf(readers, id, rank);
    const art = this.artBearers.size === 0 ? undefined : this.artBearers.get(id);
    const unconscious = entities.get(id, C.Body)?.conscious === false;
    const asleep = this.sleeping(readers, id);
    const idea = this.ideas.size === 0 || asleep || unconscious ? undefined : this.ideas.get(id);
    const beast = this.beastState(readers, id);
    const meal = beast === 'eat' ? 'eats' : beast === 'sit' ? 'sits' : undefined;
    const p = rank === CreatureRank.Vermin ? entities.get(id, C.Position) : undefined;
    const goods = p !== undefined && this.itemsIn(readers, readers.map.index(p.x, p.y, p.z)) !== null;
    return {
      entity: id,
      species,
      speciesId: this.speciesIds[species] ?? '',
      ...(c !== undefined && this.namedSpecies.has(species) && carriesName(c.name, this.speciesIds[species] ?? '') ? { named: true as const } : {}),
      rank,
      state: rank === CreatureRank.Dwarf ? this.stateKey(readers, id) : null,
      hostile: rank === CreatureRank.Hostile,
      ...((c?.cagedIn ?? 0) === 0 ? {} : { caged: true as const }),
      ...(rank === CreatureRank.Wild && readers.has('08') && readers.of<AnimalsReader>('08').isDangerous(species) ? { threat: true as const } : {}),
      ...(this.great.has(species) ? { great: true as const } : {}),
      ...(meal === undefined ? {} : { meal }),
      ...(goods ? { amongGoods: (entities.get(id, C.Wild)?.forageAt ?? 0) > readers.calendar.tick + FORAGE_LOOK_TICKS ? 'eats' as const : 'sits' as const } : {}),
      unconscious,
      asleep,
      ward: effectValue(entities, id, 'ward', readers.calendar.tick) > 0,
      flash: (this.flashUntil.get(id) ?? -1) > this.frame,
      glow: this.glowing.has(id),
      ...(art === undefined ? {} : { art }),
      ...(idea === undefined ? {} : { idea }),
      carrying: carried === 0 ? null : carried,
      ...(this.embersCarrier === id ? { embers: true as const } : {}),
      ...(rank === CreatureRank.Dwarf && this.isHeld(readers, id) ? { held: true as const } : {}),
    };
  }

  /**
   * The work a fortress dwarf is at (23 § Graphical mode › Creatures), or null: a job of 11 in its
   * `working` state whose kind has a verb ({@link workPoseOf}), the tile it works, and for a swing
   * the tool in its hands (its held tool, else its weapon). Asked by the graphical map of the dwarves
   * it draws.
   */
  work(id: EntityId): SceneWork | null {
    const readers = this.frameReaders;
    if (readers === null || !readers.has('11')) return null;
    const entities = readers.entities;
    const worker = entities.get(id, C.Worker);
    if (worker === undefined || worker.jobId === 0) return null;
    const job = readers.of<JobsReader>('11').forWorker(id);
    if (job === undefined || job.state !== 'working') return null;
    const pose = this.workPoseOf(job.type, job.tool);
    if (pose === null) return null;
    let target = jobTargetTile(readers, job);
    if (target === null) return null;
    if (pose.verb === 'swing') {
      const held = worker.toolId !== 0 && entities.get(worker.toolId, C.Item)?.carriedBy === id ? worker.toolId : 0;
      const item = held !== 0 ? held : (entities.get(id, C.Equipment)?.weapon ?? 0);
      return { verb: 'swing', tool: pose.tool, target, item };
    }
    // A fisher faces the water beside its stand; one at a workshop, the workshop's middle.
    if (pose.tool === 'rod') target = this.waterBeside(readers, target) ?? target;
    else if (pose.verb === 'craft' && job.target.kind === 'building') target = this.middleOf(readers, job.target.ref as EntityId) ?? target;
    return { verb: pose.verb, tool: pose.tool, target, item: 0 };
  }

  /** The verb and tool of a job kind's work (23 § Creatures › Work poses), by its row's tool, work tile and skill; cached by kind. */
  private workPoseOf(type: number, tool: string | null): { verb: SceneWork['verb']; tool: SceneWorkTool | null } | null {
    if (tool === 'pick' || tool === 'axe') return { verb: 'swing', tool };
    let pose = this.workPoses.get(type);
    if (pose === undefined) {
      const row = this.registry.table<JobTypeRowLike>('jobTypes').byIndex(type);
      pose = row === undefined ? null : row.workTile === 'workshop' ? WORKSHOP_POSE : (WORK_POSES[row.skill ?? ''] ?? null);
      this.workPoses.set(type, pose);
    }
    return pose;
  }

  /** The middle tile of a building's footprint (its first tile's level), or null for none. */
  private middleOf(readers: ReaderSet, id: EntityId): TileIndex | null {
    const b = readers.entities.get(id, C.Building);
    if (b === undefined || b.footprint.length === 0) return null;
    const map = readers.map;
    let sx = 0;
    let sy = 0;
    for (const t of b.footprint) {
      const p = map.unpack(t);
      sx += p.x;
      sy += p.y;
    }
    const z = map.unpack(b.footprint[0] as TileIndex).z;
    return map.index(Math.round(sx / b.footprint.length), Math.round(sy / b.footprint.length), z);
  }

  /**
   * The first tile of water (not ice) beside `i`, on its level, else on the levels below it down to
   * the fishing's reach (a bank over a channel), west to east and north to south; null for none.
   */
  private waterBeside(readers: ReaderSet, i: TileIndex): TileIndex | null {
    const map = readers.map;
    const { x, y, z } = map.unpack(i);
    for (let dz = 0; dz <= 2; dz += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if ((dx === 0 && dy === 0) || !map.inBounds(x + dx, y + dy, z - dz)) continue;
          const n = map.index(x + dx, y + dy, z - dz);
          const f = map.fluidAt(n);
          if ((f & FLUID_LEVEL_MASK) > 0 && (f & (FLUID_TYPE_BIT | FLUID_FROZEN_BIT)) === 0) return n;
        }
      }
    }
    return null;
  }

  /**
   * A fortress dwarf seated (23 § Graphical mode › Creatures), or null: standing with no path to walk
   * on a built building tagged `sit`, not at work; at a meal when on 10's errand for hunger or thirst
   * at its errand's tile (a drink on the thirst errand); facing the first built table (tagged
   * `eat_at`) beside it, west to east and north to south, and with none, the hearth's middle when
   * that is within `ISO_HEARTH_REACH` on its level.
   */
  seat(id: EntityId): SceneSeat | null {
    const readers = this.frameReaders;
    if (readers === null || !readers.has('14')) return null;
    const entities = readers.entities;
    if ((entities.get(id, C.Motion)?.pathId ?? 0) !== 0) return null;
    const p = entities.get(id, C.Position);
    if (p === undefined) return null;
    const map = readers.map;
    const at = map.index(p.x, p.y, p.z);
    if (!this.builtWithTag(readers, at, 'sit')) return null;
    const brain = entities.get(id, C.Brain);
    const eating = brain !== undefined && brain.behavior === 'need' && (brain.activity === 'hunger' || brain.activity === 'thirst') && brain.targetTile === at;
    const drink = eating && brain.activity === 'thirst';
    let table: TileIndex | null = null;
    for (let dy = -1; dy <= 1 && table === null; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if ((dx === 0 && dy === 0) || !map.inBounds(p.x + dx, p.y + dy, p.z)) continue;
        const n = map.index(p.x + dx, p.y + dy, p.z);
        if (this.builtWithTag(readers, n, 'eat_at')) {
          table = n;
          break;
        }
      }
    }
    return { eating, drink, table, fire: table === null ? this.hearthNear(readers, at) : null };
  }

  /**
   * A fortress dwarf standing at its needs (23 § Graphical mode › Creatures › Need poses), or null:
   * with no path to walk, on 10's `need` errand at its errand's tile, drinking (`thirst`, facing the
   * water beside it, if any), eating (`hunger`), warming itself (`comfort` within `ISO_HEARTH_REACH`
   * of the hearth's middle, facing it) or talking (`social`, facing the dwarf it talks to); or
   * sheltering (`retreat`), facing the hearth's middle when within reach of it, with the side of the
   * danger it glances at ({@link glanceFrom}). Asked by the graphical map of the dwarves it draws,
   * after {@link work} and {@link seat}.
   */
  need(id: EntityId): SceneNeed | null {
    const readers = this.frameReaders;
    if (readers === null) return null;
    const entities = readers.entities;
    const brain = entities.get(id, C.Brain);
    if (brain === undefined || (brain.behavior !== 'need' && brain.behavior !== 'retreat')) return null;
    if ((entities.get(id, C.Motion)?.pathId ?? 0) !== 0) return null;
    const p = entities.get(id, C.Position);
    if (p === undefined) return null;
    const at = readers.map.index(p.x, p.y, p.z);
    if (brain.behavior === 'retreat') {
      const face = this.hearthNear(readers, at);
      const glance = this.glanceFrom(readers, at);
      return glance === null ? { pose: 'huddle', face } : { pose: 'huddle', face, glance };
    }
    if (brain.targetTile !== at) return null;
    switch (brain.activity) {
      case 'thirst': return { pose: 'drink', face: this.waterBeside(readers, at) };
      case 'hunger': return { pose: 'eat', face: null };
      case 'comfort': case 'wake': case 'feast': case 'names': case 'embers': case 'embers_walk': {
        const fire = this.hearthNear(readers, at);
        return fire === null ? null : { pose: 'warm', face: fire };
      }
      case 'pyre': return { pose: 'warm', face: this.fireNear(readers, at) };
      // 10 § The harvest evening: round its fire, or the hearth.
      case 'harvest': return { pose: 'warm', face: this.fireNear(readers, at) ?? this.hearthNear(readers, at) };
      case 'social': return { pose: 'chat', face: this.talkPartner(readers, id, at) };
      default: return null;
    }
  }

  /**
   * T-1186: the side a sheltering dwarf glances at, one of the four world directions, or null: toward
   * the nearest hostile the map shows (a creature of a hostile or `deep` faction, conscious, a
   * stealthed one only once spotted), on any level, from the built hearth's middle, so every huddler
   * of a frame glances the same way (worked out once a frame); with no hearth built, from the dwarf's
   * own tile. Nearest by straight distance, ties to the lowest id; the side is along the axis it lies
   * farther along (x on a tie); none when it is straight over or under.
   */
  private glanceFrom(readers: ReaderSet, at: TileIndex): readonly [number, number] | null {
    if (this.hearthMiddle === undefined) this.hearthNear(readers, at);
    const mid = this.hearthMiddle ?? null;
    if (mid !== null && this.hearthGlance !== undefined) return this.hearthGlance;
    const danger = this.dangerOf(readers);
    const from = readers.map.unpack(mid ?? at);
    let best: (typeof danger)[number] | null = null;
    let bestD = Infinity;
    for (const d of danger) {
      const dist = (d.x - from.x) ** 2 + (d.y - from.y) ** 2 + (d.z - from.z) ** 2;
      if (dist < bestD || (dist === bestD && best !== null && d.id < best.id)) {
        best = d;
        bestD = dist;
      }
    }
    let glance: readonly [number, number] | null = null;
    if (best !== null) {
      const dx = best.x - from.x;
      const dy = best.y - from.y;
      if (dx !== 0 || dy !== 0) glance = Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
    }
    if (mid !== null) this.hearthGlance = glance;
    return glance;
  }

  /** The hostiles the map shows this frame, with their tiles (for {@link glanceFrom}). */
  private dangerOf(readers: ReaderSet): readonly { id: EntityId; x: number; y: number; z: number }[] {
    if (this.dangerTiles !== null) return this.dangerTiles;
    const found: { id: EntityId; x: number; y: number; z: number }[] = [];
    const entities = readers.entities;
    for (const id of entities.with(C.Creature)) {
      if (this.rankOf(readers, id) !== CreatureRank.Hostile) continue;
      const hostile = entities.get(id, C.Hostile);
      if (hostile?.stealthed === true && hostile.spotted !== true) continue;
      if (entities.get(id, C.Body)?.conscious === false) continue;
      const p = entities.get(id, C.Position);
      if (p !== undefined) found.push({ id, x: p.x, y: p.y, z: p.z });
    }
    this.dangerTiles = found;
    return found;
  }

  /** The middle of the pyre on fire nearest to `at` (14 § The pyre), or null. */
  private fireNear(readers: ReaderSet, at: TileIndex): TileIndex | null {
    if (!readers.has('14')) return null;
    const map = readers.map;
    const a = map.unpack(at);
    const far = (t: TileIndex): number => { const m = map.unpack(t); return Math.max(Math.abs(m.x - a.x), Math.abs(m.y - a.y)); };
    return outdoorFires(readers).map((id) => this.middleOf(readers, id)).filter((t): t is TileIndex => t !== null).sort((x, y) => far(x) - far(y))[0] ?? null;
  }

  /** The built hearth's middle when it is on `at`'s level within `ISO_HEARTH_REACH` of it, else null. */
  private hearthNear(readers: ReaderSet, at: TileIndex): TileIndex | null {
    if (this.hearthMiddle === undefined) {
      const hearth = readers.has('14') ? readers.of<BuildingsReader>('14').hearth() : 0;
      const b = hearth === 0 ? undefined : readers.of<BuildingsReader>('14').get(hearth);
      this.hearthMiddle = b === undefined || b.state !== 'built' ? null : this.middleOf(readers, hearth);
    }
    const mid = this.hearthMiddle;
    if (mid === null) return null;
    const map = readers.map;
    const h = map.unpack(mid);
    const a = map.unpack(at);
    return h.z === a.z && Math.max(Math.abs(h.x - a.x), Math.abs(h.y - a.y)) <= ISO_HEARTH_REACH ? mid : null;
  }

  /**
   * The tile of the dwarf a talker turns to: of the other fortress dwarves within `ISO_TALK_REACH`
   * on its level, one also talking (10's `social` errand) first, then the nearest, then the lowest
   * id; null for none.
   */
  private talkPartner(readers: ReaderSet, id: EntityId, at: TileIndex): TileIndex | null {
    const map = readers.map;
    const entities = readers.entities;
    const { x, y, z } = map.unpack(at);
    let best: TileIndex | null = null;
    let bestRank = Infinity;
    let bestId = 0;
    for (let dy = -ISO_TALK_REACH; dy <= ISO_TALK_REACH; dy += 1) {
      for (let dx = -ISO_TALK_REACH; dx <= ISO_TALK_REACH; dx += 1) {
        if ((dx === 0 && dy === 0) || !map.inBounds(x + dx, y + dy, z)) continue;
        const n = map.index(x + dx, y + dy, z);
        for (const other of entities.at(n)) {
          if (other === id || !entities.has(other, C.Needs)) continue;
          const b = entities.get(other, C.Brain);
          if (b === undefined) continue;
          const talking = b.behavior === 'need' && b.activity === 'social';
          const rank = Math.max(Math.abs(dx), Math.abs(dy)) + (talking ? 0 : ISO_TALK_REACH + 1);
          if (rank < bestRank || (rank === bestRank && other < bestId)) {
            best = n;
            bestRank = rank;
            bestId = other;
          }
        }
      }
    }
    return best;
  }

  /** Whether a built building with this tag stands on a tile. */
  private builtWithTag(readers: ReaderSet, i: TileIndex, tag: string): boolean {
    const id = readers.map.buildingAt(i);
    if (id === 0) return false;
    const b = readers.of<BuildingsReader>('14').get(id);
    return b !== undefined && b.state === 'built' && this.buildingRows.get(b.typeId)?.tags.includes(tag) === true;
  }

  /**
   * Asleep where it sleeps (23 § Graphical mode › Creatures; 10 § Sleeping, core's `liesAsleep`): on
   * 10's sleep errand, on the tile it sleeps on, with no path to walk. On its way to bed it is awake and walks.
   */
  private sleeping(readers: ReaderSet, id: EntityId): boolean {
    return liesAsleep(readers.entities, readers.map, id) || this.beastState(readers, id) === 'asleep';
  }

  /**
   * What a creature carries (13's carrier), or 0: a worker's haul (a dwarf's goods, a body to its
   * coffin, a fallen dwarf to its bed); a raider's loot, the largest of its party's that it holds (ties to the first taken).
   * Its worn and held gear is not carried: it is drawn as gear.
   */
  private carriedOf(readers: ReaderSet, id: EntityId, rank: CreatureRank): EntityId {
    const entities = readers.entities;
    const worker = entities.get(id, C.Worker);
    const hauled = worker?.carrying ?? 0;
    if (hauled === 0 && rank === CreatureRank.Dwarf && (worker?.jobId ?? 0) !== 0 && readers.has('11')) return readers.of<Partial<JobsReader>>('11').carriedBy?.(id) ?? 0;
    if (hauled !== 0 || rank !== CreatureRank.Hostile) return hauled;
    const partyId = entities.get(id, C.Hostile)?.partyId ?? 0;
    const loot = partyId === 0 ? undefined : entities.get(partyId, C.Party)?.loot;
    if (loot === undefined) return 0;
    let best: EntityId = 0;
    let bestRank = 0;
    for (const itemId of loot) {
      const item = entities.get(itemId, C.Item);
      if (item === undefined || item.carriedBy !== id) continue;
      const r = WEIGHT_RANK[this.itemRows[item.type]?.weight ?? ''] ?? 0;
      if (best === 0 || r > bestRank) {
        best = itemId;
        bestRank = r;
      }
    }
    return best;
  }

  /** Whether a carrier has the dwarf in its arms (17's `carry_patient`). */
  private isHeld(readers: ReaderSet, id: EntityId): boolean {
    return readers.entities.get(id, C.Body)?.conscious === false && readers.has('11') && (readers.of<Partial<JobsReader>>('11').carrierOf?.(id) ?? 0) !== 0;
  }

  /** A worn light's 3×3 on its level: 2 under the wearer, 1 around it, 0 elsewhere. */
  glow(i: TileIndex): number {
    return this.glowTiles.size === 0 ? 0 : (this.glowTiles.get(i) ?? 0);
  }

  // ---------- step 7 ----------

  /** The projectile on a tile (the lowest id) and the direction of its last ray segment. */
  projectile(i: TileIndex): SceneProjectile | null {
    const readers = this.frameReaders;
    if (readers === null) return null;
    const id = this.projectiles.get(i);
    if (id === undefined) return null;
    const projectile = readers.entities.get(id, C.Projectile);
    if (projectile === undefined) return null;
    const previous = projectile.progress <= 1 ? projectile.from : (projectile.line[Math.floor(projectile.progress) - 2] ?? projectile.from);
    const a = readers.map.unpack(previous);
    const b = readers.map.unpack(i);
    return { entity: id, dx: Math.sign(b.x - a.x), dy: Math.sign(b.y - a.y) };
  }

  // ---------- step 8 ----------

  /**
   * The overlays on a tile, the ones switched on, in step 8's fixed order: designations, zones, squad
   * stations, stockpile usage, light, fluid levels, temperature, jobs, connectivity, paths, chunks;
   * then the line of fire and a heard tunnel, which are not toggles. An undiscovered tile has only the overlays the player
   * placed (designations, zones, usage) and the debug ones that do not read the tile.
   */
  overlays(i: TileIndex): readonly SceneOverlay[] {
    const readers = this.frameReaders;
    if (readers === null) return NO_OVERLAYS;
    const map = readers.map;
    const discovered = (map.flagsAt(i) & TileFlag.Discovered) !== 0;
    const on = this.on;
    let out: SceneOverlay[] | null = null;
    if (on.designations) {
      const designation = map.designationAt(i);
      if (designation !== Designation.None) {
        const work = this.terrainReader === null ? null : this.terrainReader.designationWork(i);
        (out ??= []).push({ kind: 'designation', designation, work, priority: map.designationPriorityAt(i) });
      }
    }
    const buildings = this.buildings;
    const zone = buildings !== null && (on.zones || on.usage) ? buildings.zoneAt(i) : 0;
    if (on.zones && zone !== 0) (out ??= []).push({ kind: 'zone', zone, type: this.zoneType(buildings as BuildingsReader, zone), selected: zone === this.selected });
    if (discovered && on.stations) {
      if (this.stations.has(i)) (out ??= []).push({ kind: 'squad', role: 'station' });
      else if (this.patrols.has(i)) (out ??= []).push({ kind: 'squad', role: 'patrol' });
    }
    if (on.usage && zone !== 0 && this.itemsReader !== null && this.zoneType(buildings as BuildingsReader, zone) === 'stockpile') {
      const fullness = this.fullness(buildings as BuildingsReader, this.itemsReader, zone);
      (out ??= []).push({ kind: 'usage', zone, fullness, band: fullness >= 1 ? 'full' : fullness >= 0.5 ? 'half' : 'good' });
    }
    if (discovered && on.light && buildings !== null && buildings.comfortLightAt(i)) (out ??= []).push({ kind: 'light' });
    if (discovered && on.fluidLevels) {
      const f = map.fluidAt(i);
      const level = f & FLUID_LEVEL_MASK;
      if (level > 0 && (f & FLUID_FROZEN_BIT) === 0) (out ??= []).push({ kind: 'fluid_level', level });
    }
    if (discovered && on.temperature && this.materials !== null) (out ??= []).push({ kind: 'temperature', celsius: this.materials.temperatureAt(i) });
    if (discovered && on.jobs) {
      if (this.targets.has(i)) (out ??= []).push({ kind: 'job', role: 'target' });
      else if (this.jobPaths.has(i)) (out ??= []).push({ kind: 'job', role: 'path' });
    }
    if (on.connectivity && readers.has('pathing')) {
      const label = readers.pathing.labelOf(i, CONNECTIVITY_CLASS);
      if (label !== 0) (out ??= []).push({ kind: 'connectivity', label });
    }
    if (on.paths && this.paths.has(i)) (out ??= []).push({ kind: 'path' });
    if (on.chunks && (i % map.w % CHUNK_SIZE === 0 || Math.floor(i / map.w) % map.h % CHUNK_SIZE === 0)) (out ??= []).push({ kind: 'chunk_edge' });
    if (discovered && this.fireTiles.size > 0 && this.fireTiles.has(i)) (out ??= []).push({ kind: 'fire_line' });
    const tunnel = this.tunnels.size === 0 ? undefined : this.tunnels.get(i);
    if (tunnel !== undefined) (out ??= []).push({ kind: 'tunnel', dug: tunnel === 2 });
    const ladder = this.ladderTiles.size === 0 ? undefined : this.ladderTiles.get(i);
    if (discovered && ladder !== undefined) (out ??= []).push({ kind: 'ladder', up: ladder });
    return out ?? NO_OVERLAYS;
  }

  private zoneType(buildings: BuildingsReader, zone: EntityId): string {
    let type = this.zoneTypes.get(zone);
    if (type === undefined) {
      type = buildings.zone(zone)?.type ?? '';
      this.zoneTypes.set(zone, type);
    }
    return type;
  }

  /** A stockpile's fullness, `(tiles − freeSlots) / tiles` (23 § Compositor step 8, `stockpile usage`). */
  private fullness(buildings: BuildingsReader, items: ItemsReader, zone: EntityId): number {
    const known = this.usage.get(zone);
    if (known !== undefined) return known;
    const tiles = buildings.zone(zone)?.tiles.length ?? 0;
    const free = items.freeSlots(zone);
    const f = tiles === 0 ? 0 : (tiles - free) / tiles;
    this.usage.set(zone, f);
    return f;
  }

  // ---------- step 9 and the bloom ----------

  /** 14 § The pyre: the tiles round each that burns that its light keeps the night off, by night only; null for none. */
  private indexPyres(readers: ReaderSet): void {
    this.pyreLit = null;
    if (this.isDay || !readers.has('14')) return;
    for (const id of outdoorFires(readers)) {
      const mid = this.middleOf(readers, id);
      if (mid === null) continue;
      const { x, y, z } = readers.map.unpack(mid);
      const lit = (this.pyreLit ??= new Set<TileIndex>());
      for (let dy = -PYRE_GLOW; dy <= PYRE_GLOW; dy += 1) for (let dx = -PYRE_GLOW; dx <= PYRE_GLOW; dx += 1) {
        if (dx * dx + dy * dy <= (PYRE_GLOW + 0.5) ** 2 && readers.map.inBounds(x + dx, y + dy, z)) lit.add(readers.map.index(x + dx, y + dy, z));
      }
    }
  }

  /** Step 9: outdoor tiles at night dim one step (two under a storm), but not by a pyre on fire; fog dims the surface one more. */
  lighting(i: TileIndex): SceneLighting {
    const readers = this.frameReaders;
    if (readers === null || !readers.map.isOutdoor(i)) return LIGHTING[0] as SceneLighting;
    const night = this.isDay || this.pyreLit?.has(i) === true ? 0 : this.weatherState === 'storm' ? 2 : 1;
    const fog = this.weatherState === 'fog' ? 1 : 0;
    return LIGHTING[night * 2 + fog] as SceneLighting;
  }

  /** A firebloom's 3×3 on its level, for the frame it blooms in (25 § Player-facing behavior). */
  bloom(i: TileIndex): boolean {
    const readers = this.frameReaders;
    if (this.bloomUntil.size === 0 || readers === null) return false;
    const map = readers.map;
    const x = i % map.w;
    const y = Math.floor(i / map.w) % map.h;
    const z = Math.floor(i / (map.w * map.h));
    for (const [centre, until] of this.bloomUntil) {
      if (until <= this.frame) continue;
      const c = map.unpack(centre);
      if (c.z === z && Math.max(Math.abs(c.x - x), Math.abs(c.y - y)) <= 1) return true;
    }
    return false;
  }

  /** A body raised here this frame (25 § Player-facing behavior). */
  raising(i: TileIndex): boolean {
    return this.raiseUntil.size > 0 && (this.raiseUntil.get(i) ?? 0) > this.frame;
  }

  // ---------- the per-frame indexes ----------

  private indexProjectiles(readers: ReaderSet): void {
    this.projectiles.clear();
    for (const id of readers.entities.with(C.Projectile)) {
      const pos = readers.entities.get(id, C.Position);
      if (pos === undefined || !readers.map.inBounds(pos.x, pos.y, pos.z)) continue;
      const tile = readers.map.index(pos.x, pos.y, pos.z);
      const previous = this.projectiles.get(tile);
      if (previous === undefined || id < previous) this.projectiles.set(tile, id);
    }
  }

  /** The tiles lit by creatures that wear a light piece (25 § Enchantments in combat), the hidden ones aside. */
  private indexGlow(readers: ReaderSet): void {
    this.glowTiles.clear();
    this.glowing.clear();
    const entities = readers.entities;
    const map = readers.map;
    // 14 § Carry the hearth: the pan of embers lights its carrier's way (the graphical map by its fire light).
    this.embersCarrier = readers.has('10') ? readers.of<Partial<DwarvesReader>>('10').embers?.()?.carrierId ?? 0 : 0;
    const bearer = this.embersCarrier === 0 ? undefined : entities.get(this.embersCarrier, C.Position);
    this.embersAt = bearer === undefined ? -1 : map.index(bearer.x, bearer.y, bearer.z);
    for (const id of entities.with(C.Equipment)) {
      if (!entities.has(id, C.Creature) || !wearsLight(entities, this.registry, id)) continue;
      const hostile = entities.get(id, C.Hostile);
      if (hostile?.stealthed === true && hostile.spotted !== true) continue;
      const pos = entities.get(id, C.Position);
      if (pos === undefined) continue;
      this.glowing.add(id);
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        if (!map.inBounds(pos.x + dx, pos.y + dy, pos.z)) continue;
        const tile = map.index(pos.x + dx, pos.y + dy, pos.z);
        const strength = dx === 0 && dy === 0 ? 2 : 1;
        if ((this.glowTiles.get(tile) ?? 0) < strength) this.glowTiles.set(tile, strength);
      }
    }
  }

  /** Who has an artifact on it (13 § Artifacts), read off the list, so a map without one asks nothing of its creatures. */
  private indexArtifacts(readers: ReaderSet): void {
    this.artBearers.clear();
    const list = this.itemsReader?.artifactList?.() ?? [];
    for (const { itemId } of list) {
      const by = itemId === 0 ? 0 : (readers.entities.get(itemId, C.Item)?.carriedBy ?? 0);
      if (by !== 0 && (!this.artBearers.has(by) || readers.entities.get(by, C.Equipment)?.weapon === itemId)) this.artBearers.set(by, itemId);
    }
  }

  /** Who asks for an answer about an idea, and who works at one now (10 § Inspiration); of the two, asking wins. */
  private indexIdeas(readers: ReaderSet): void {
    this.ideas.clear();
    if (!readers.has('10')) return;
    for (const { id, dwarfId, state } of readers.of<Partial<DwarvesReader>>('10').inspired?.() ?? []) {
      if (state === 'offered') this.ideas.set(dwarfId, 'asks');
      else if (state === 'working' && !this.ideas.has(dwarfId) && readers.has('11')) {
        const job = readers.of<JobsReader>('11').forWorker(dwarfId);
        if (job?.state === 'working' && job.data['inspirationId'] === id) this.ideas.set(dwarfId, 'makes');
      }
    }
  }

  /**
   * 18 § Siege breakers, digging heard (T-824): every heard tunnel's tiles, 2 for those dug and 1
   * for the rest of its planned way, to its mouth in the fortress.
   */
  private indexTunnels(readers: ReaderSet): void {
    this.tunnels.clear();
    if (!readers.has('18')) return;
    const threats = readers.of<ThreatsReader>('18');
    for (const id of threats.activeParties()) {
      for (const plan of Object.values(threats.party(id)?.breach ?? {})) {
        if (plan.route === undefined || plan.heard !== true) continue;
        const step = plan.step ?? 1;
        for (let k = 1; k < plan.route.length; k += 1) {
          const t = plan.route[k] as TileIndex;
          this.tunnels.set(t, Math.max(this.tunnels.get(t) ?? 0, k < step ? 2 : 1));
        }
      }
    }
  }

  /**
   * 18 § Siege breakers, ladders: every party's ladders raised (marked on their wall) or pushed down
   * and lying (marked on their foot); a carried, broken or dropped one is not shown.
   */
  private indexLadders(readers: ReaderSet): void {
    this.ladderTiles.clear();
    if (this.ladderList.length > 0) this.ladderList = [];
    if (!readers.has('18')) return;
    const threats = readers.of<ThreatsReader>('18');
    for (const id of threats.activeParties()) {
      for (const plan of Object.values(threats.party(id)?.breach ?? {})) {
        if (plan.ladder !== 'up' && plan.ladder !== 'down') continue;
        const foot = plan.stands[0];
        if (foot === undefined || plan.tile < 0) continue;
        const up = plan.ladder === 'up';
        this.ladderList.push({ foot, wall: plan.tile, up });
        this.ladderTiles.set(up ? plan.tile : foot, up);
      }
    }
  }

  /** 18 § Siege breakers, ladders: the ladders this frame shows (the graphical map draws them standing or lying). */
  ladders(): readonly SceneLadder[] {
    return this.ladderList;
  }

  /** 19 § Hearth alert retreat: the tiles in a hostile shooter's line of fire, read again only when 19's list is another. */
  private indexFire(readers: ReaderSet): void {
    const list = readers.has('19') ? readers.of<DefenseReader>('19').fireLine?.() ?? null : null;
    if (list === this.fireFrom) return;
    this.fireFrom = list;
    this.fireTiles.clear();
    for (const t of list ?? []) this.fireTiles.add(t);
  }

  /** 03 § Blasting: the charges packed and waiting, each by its face. */
  private indexCharges(readers: ReaderSet): void {
    this.charges.clear();
    if (!readers.has('03')) return;
    for (const charge of readers.of<TerrainReader>('03').charges()) this.charges.set(charge.tile, charge.item);
  }

  /** 03 § Barrows: the stones, which stand where generation set them for good, and the mounds still shut: the 5×5 a level under each stone. */
  private indexBarrows(readers: ReaderSet): void {
    this.barrowStones.clear();
    this.mounds.clear();
    if (!readers.has('03')) return;
    for (const barrow of readers.of<TerrainReader>('03').barrows?.() ?? []) {
      this.barrowStones.add(barrow.stone);
      if (barrow.opened) continue;
      const { w, h } = readers.map;
      const middle = barrow.stone - w * h;
      for (let dy = -BARROW_MOUND_REACH; dy <= BARROW_MOUND_REACH; dy += 1) {
        for (let dx = -BARROW_MOUND_REACH; dx <= BARROW_MOUND_REACH; dx += 1) this.mounds.add(middle + dy * w + dx);
      }
    }
  }

  /** 03 § The black mere, which lies where generation left it, and 18's mist on it. */
  private indexOreSigns(readers: ReaderSet): void {
    this.oreSigns.clear();
    if (!readers.has('03')) return;
    for (const s of readers.of<Partial<TerrainReader>>('03').oreSigns?.() ?? []) this.oreSigns.set(s.tile, s.material);
  }

  private indexMere(readers: ReaderSet): void {
    const record = readers.has('03') ? readers.of<TerrainReader>('03').mere?.() ?? null : null;
    if (record === null) {
      this.mere = null;
      this.mereMist = null;
      return;
    }
    const { map } = readers;
    if (this.mere === null || this.mere.map !== map || this.mere.centre !== record.centre) {
      const columns = new Uint8Array(map.w * map.h);
      const spots = record.tiles.map((t) => map.unpack(t));
      for (const { x, y } of spots) {
        for (let v = Math.max(0, y - MERE_PEAT_RING); v <= Math.min(map.h - 1, y + MERE_PEAT_RING); v += 1) {
          for (let u = Math.max(0, x - MERE_PEAT_RING); u <= Math.min(map.w - 1, x + MERE_PEAT_RING); u += 1) {
            if (Math.hypot(u - x, v - y) <= MERE_PEAT_RING) columns[v * map.w + u] = 2;
          }
        }
      }
      for (const { x, y } of spots) columns[y * map.w + x] = 1;
      this.mere = { map, centre: record.centre, z: map.unpack(record.centre).z, columns };
    }
    const state = readers.has('18') ? readers.of<ThreatsReader>('18').mist?.()?.state : undefined;
    this.mereMist = state === 'gathering' ? 'wisps' : state === 'night' ? 'haze' : null;
  }

  /** Whether a tile is of the mere's water: its surface or the level under it. */
  private mereWater(mere: MereColumns, i: TileIndex): boolean {
    const area = mere.map.w * mere.map.h;
    const z = Math.floor(i / area);
    return (z === mere.z || z === mere.z - 1) && mere.columns[i % area] === 1;
  }

  /** The mist over an outdoor tile of the mere or its bank, from the level under its water to {@link MERE_MIST_ABOVE} above it, or null. */
  mist(i: TileIndex): SceneMist | null {
    const mere = this.mere;
    if (mere === null || this.mereMist === null) return null;
    const area = mere.map.w * mere.map.h;
    const z = Math.floor(i / area);
    if (z < mere.z - 1 || z > mere.z + MERE_MIST_ABOVE) return null;
    const column = mere.columns[i % area];
    if (column === 0 || (column === 2 && this.mereMist === 'wisps') || !mere.map.isOutdoor(i)) return null;
    return this.mereMist;
  }

  /** Whether mist lies anywhere on the mere this frame. */
  get misty(): boolean {
    return this.mereMist !== null;
  }

  private indexSquads(readers: ReaderSet): void {
    this.stations.clear();
    this.patrols.clear();
    if (!this.on.stations || !readers.has('16')) return;
    for (const squad of readers.of<CombatReader>('16').squads()) {
      if (squad.station !== null) this.stations.add(squad.station);
      for (const tile of squad.patrol ?? []) this.patrols.add(tile);
    }
  }

  /**
   * `jobs` and `paths`, once a frame: each worker's claimed job gives its target tile and its route
   * (a claimed job always has a worker); every mover gives its remaining route.
   */
  private indexJobs(readers: ReaderSet): void {
    this.targets.clear();
    this.jobPaths.clear();
    this.paths.clear();
    if (this.on.jobs && readers.has('10') && readers.has('11')) {
      const board = readers.of<JobsReader>('11');
      for (const id of readers.of<DwarvesReader>('10').list()) {
        const job = board.forWorker(id);
        if (job === undefined) continue;
        const target = jobTargetTile(readers, job);
        if (target !== null) this.targets.add(target);
        for (const tile of routeOf(readers, id)) this.jobPaths.add(tile);
      }
    }
    if (this.on.paths) {
      for (const id of readers.entities.with(C.Motion)) {
        for (const tile of routeOf(readers, id)) this.paths.add(tile);
      }
    }
  }
}

/** The tiles left of a mover's path, from its current step on. */
function routeOf(readers: ReaderSet, id: EntityId): readonly TileIndex[] {
  const motion = readers.entities.get(id, C.Motion);
  if (motion === undefined || motion.pathId === 0) return [];
  if (!readers.has('pathing')) return [];
  const result = readers.pathing.pathResult(motion.pathId);
  if (result.state !== 'ready') return [];
  return motion.stepIndex <= 0 ? result.path : result.path.slice(motion.stepIndex);
}

/** The high side of a ramp: the first of its north, east, south and west neighbours that is a wall. */
function rampSide(map: MapReader, i: TileIndex): SceneRamp | null {
  const { x, y, z } = map.unpack(i);
  const sides: readonly [SceneRamp, number, number][] = [['n', 0, -1], ['e', 1, 0], ['s', 0, 1], ['w', -1, 0]];
  for (const [side, dx, dy] of sides) {
    if (map.inBounds(x + dx, y + dy, z) && map.kindAt(map.index(x + dx, y + dy, z)) === TileKind.Wall) return side;
  }
  return null;
}
