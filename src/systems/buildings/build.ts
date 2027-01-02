/**
 * Buildings: `02-systems/14-buildings-and-rooms.md` § Placement, § Constructions, § Value, and the
 * command-catalog rows `PlaceBuilding`, `CancelBuilding`, `DeconstructBuilding`,
 * `SetBuildingPriority`; job types `build` and `deconstruct` of `03-content/jobs.md`.
 *
 * ```
 * PlaceBuilding { type, origin, orientation, materialChoice, priority }:
 *   1. footprint (w × h, rotated for rotatable types), every tile discovered, the type's `on` rule,
 *      no other building
 *   2. materials: the inputs; `materialChoice` narrows the filter
 *   3. magma safety: within 1 of magma every material must be magma-safe (05; T-M3-04, D-098)
 *   4. entity `planned` + a `build` job (labor by category, skill `building`, inputs,
 *      `workTile: adjacent`, or `at` for floors and stairs the builder stands on)
 *   5. BuildingPlaced; a planned building is passable
 * build completion: consume inputs, state `built`, constructions through the terrain API
 *   (`setKind`, `constructed`), BuildingCompleted; a wall waits for creatures and item clearance
 * ```
 *
 * T-M2-06: furniture links its item (`Building.itemId`) instead of consuming it and returns it on
 * deconstruction; doors and hatches (`SetDoorMode`, `SetHatchMode`, passability per faction and
 * class, `no_pets`, `locked`, `lock_on_alert`); the special buildings' state (well, depot, coffin,
 * cage occupant, the wagon's container). D-074.
 */

import { isBodiless } from '@core/species-flags';
import { C, ItemFlag, type Building } from '@core/components';
import { OK, reject, type Command, type CommandResult } from '@core/commands';
import { FLUID_MAX_LEVEL, PRIORITY_DEFAULT, PRIORITY_MAX, PRIORITY_MIN, TICKS_PER_YEAR } from '@core/constants';
import { Designation, FluidType, TileFlag, TileKind, isSolidBottomed, type Map3D } from '@core/map3d';
import { MAGMA_C } from '@systems/fluids/constants';
import { MAGMA_POWER_LEVEL } from '@systems/workshops/constants';
import type { EntityStore } from '@core/entities';
import type { GameEvent } from '@core/events';
import type { Registry } from '@core/registry';
import type { RngStream } from '@core/rng';
import type { MoverOptions } from '@core/pathfinding';
import type { ConstructionFloors, CoreServices, JobProducer, TickContext } from '@core/system';
import { BODY_SLOTS, type EntityId, type Idx, type MovementClass, type TileIndex } from '@core/types';
import { isSenseless } from '@systems/combat/factions';
import { killCreature } from '@systems/health/tick';
import { corridorAxis, corridorEnds, fallbackInwardSign, hatchCrossed, hatchEnds, hearthDoorstep, searchGateGrounds, searchGateSides, type GateGrounds, type GateSide, type GateSides } from './gate-sides';
import { keptDressings, type HospitalZones } from '@systems/health/supplies';
import { type ItemFilter, type ItemsReader, leaveByName, leftByName } from '@systems/items';
import { CLEAR_PLANT_TICKS } from '@systems/plants/constants';
import { nextNumber, numberUnnumbered } from './numbers';
import { foesAbout, foesAtDoor, type FoesAtDoor } from './door-foes';
import { tilesWithWayHome } from './way-home';
import { CONSTRUCTION_KIND, constructionFlags, fellsTrees, isClearablePlant, onRuleHolds, onRuleOf, standsAt, supported, treeRefuses, type OnRule } from './constructions';
import { BRIDGE_MAX, BUILD_BASE_TICKS, BUILD_WAIT_TICKS, BRIDGE_CRUSH_DAMAGE, DOOR_MODES, GATE_SEARCH_LIMIT, HATCH_MODES, HEARTH_MOVE_MIN, LINK_WORK_TICKS, MADE_UP_REST_PERCENT, STONE_WORKSHOP_TICKS_PERCENT, WAGON_CAPACITY, WELL_DEPTH } from './constants';
import { ALERT_FOE_STEPS, ALERT_LOCK_GRACE_TICKS, ALERT_OUTSIDE_CLEAR_TICKS } from '@systems/defense/constants';

export interface BuildingRow {
  readonly id: string;
  readonly name: string;
  readonly category: 'construction' | 'furniture' | 'workshop' | 'mechanism' | 'trap' | 'special';
  readonly footprint: { readonly w: number; readonly h: number; readonly rotatable: boolean; readonly variable?: { readonly max: number } };
  readonly on: string;
  readonly inputs: readonly { readonly match: string; readonly count: number | 'tiles'; readonly material?: unknown }[];
  readonly labor: string;
  /** Absent for a "—" in the content table: `BUILD_BASE_TICKS` (14 § Tuning constants). */
  readonly buildTicks?: number;
  readonly tags: readonly string[];
  readonly roomValue: number | string;
  readonly passable: boolean | 'rules';
  readonly blocksFluid: boolean | 'rules';
  readonly value: number;
  readonly impassableTiles?: readonly number[];
  /** 14 § Beds: the percent a `sleep` building rests at. */
  readonly rest?: number;
  /**
   * 14 § Building wants: the items a built one holds; `per: 'chair'` wants `count` for each chair
   * beside the building, up to `max` chairs (14 § Mugs at the table).
   */
  readonly wants?: readonly BuildingWant[];
}

/** One want of a building row (`buildings-and-furniture.md` `wants`). */
export interface BuildingWant {
  readonly match: string;
  readonly count: number;
  readonly per?: 'chair';
  readonly max?: number;
}

/** One of a building's wants with what it holds of it (`buildings.wants(id)`). */
export interface WantView {
  readonly match: string;
  readonly count: number;
  /** The held items that answer it. */
  readonly held: number;
  /** The items on their way to it (13's haul jobs to the building). */
  readonly coming: number;
}

/**
 * 14 § Placement: furniture links its item. A furniture row whose input is counted (the pallets: "2
 * `cloth` or `wool_raw`") is laid from its materials instead: they are consumed and return when it is
 * taken apart, as a construction's are (14 § Beds).
 */
export function linksItem(row: BuildingRow): boolean {
  return row.category === 'furniture' && (row.inputs[0]?.count ?? 1) === 1;
}

interface ItemRow {
  readonly id: string;
  readonly category?: string;
  readonly tags?: readonly string[];
}

/** What the build producer reads of 11's sink: a job by key, and its cancel (12 § Cloth kept for dressings). */
interface BuildSink {
  byKey(key: string): { readonly workerId: EntityId; readonly data: Readonly<Record<string, unknown>>; readonly inputs: readonly { readonly filter: ItemFilter; readonly count: number; readonly reserved: readonly EntityId[]; readonly delivered: readonly EntityId[] }[] } | undefined;
  cancelKey(key: string, reason: string): void;
}

/** 12 § Cloth kept for dressings: the category of cloth, and of the bandages that are dressings beside it. */
const CLOTH_CATEGORY = 'textile/cloth';
const BANDAGE_CATEGORY = 'medical/bandage';

/** 14 § Beds: what a bed is made up with (`Slept.bedding`). */
export type Bedding = 'none' | 'soft' | 'feather';

interface MaterialRow {
  readonly id: string;
  readonly class: string;
  readonly value: number;
  readonly meltsAtC: number;
}

/** Magma (level ≥ 1) on a tile. */
function magmaAt(map: Map3D, i: TileIndex): boolean {
  return map.fluidLevelAt(i) > 0 && map.fluidTypeAt(i) === FluidType.Magma;
}

/** "By material" labor: wood → carpentry, stone → masonry, metal → smithing (`buildings-and-furniture.md`). */
const LABOR_BY_CLASS: Readonly<Record<string, string>> = Object.freeze({ wood: 'carpentry', stone: 'masonry', metal: 'smithing' });

/** The build tool's ghost at an origin: what `PlaceBuilding` would do there. */
export interface BuildGhost {
  readonly tiles: TileIndex[];
  readonly bad: TileIndex[];
  /** The saplings and shrubs the builder will clear (14 § Placement). */
  readonly clears: TileIndex[];
  /** The grown trees the placement marks for felling, which fall before the build (14 § Placement). */
  readonly fells: TileIndex[];
  readonly reason: string | null;
  /** The failing rule; `chop_first` when a grown tree stands on a failing tile. */
  readonly rule: OnRule | 'chop_first';
  /** A bridge's: the edge it hinges on, and the tiles along it, one of which must be floor. Absent for any other type. */
  readonly hinge?: { readonly side: 'w' | 'n' | 'e' | 's'; readonly tiles: readonly TileIndex[] };
}

export interface BuildHost {
  readonly map: Map3D;
  readonly entities: EntityStore;
  readonly registry: Registry;
  readonly services: CoreServices;
  emit(event: GameEvent): void;
  /** Creatures standing on a tile. */
  creaturesAt(i: TileIndex): readonly EntityId[];
  /** Loose items with their own ground position. */
  itemsAt(i: TileIndex): readonly EntityId[];
  walkable(i: TileIndex): boolean;
  /** 07: whether a shrub is `mature`, so uprooting it leaves what `gather` would. */
  shrubReady(i: TileIndex): boolean;
  /** Whether a fortress creature is alive (the hearth cannot be deconstructed while dwarves live). */
  dwarvesAlive(): boolean;
  /** 11's job id for a key, or 0. */
  jobIdByKey(key: string): number;
  /** The jobs that link a building with another (§ Special buildings, `LinkMechanism`), at either end; `material`, a mechanism already used up at the target. */
  linkJobs?(id: EntityId): readonly { readonly id: number; readonly material?: number }[];
  /** The fortress alert (`FortressState.alert`); a `lock_on_alert` door locks under `hearth` and opens at `calm`. */
  alert(): string;
  tick(): number;
  /** 04's `waterBelow(i, maxDepth)` (-1 for none), or null without a fluid system (T-M3-05, D-094). */
  waterBelow?(i: TileIndex, maxDepth: number): number | null;
  /** The walker region (connectivity label) of a tile, 0 when nobody can stand there. */
  regionOf?(i: TileIndex): number;
  /** 22's `pathing.searchEdges('walker')` with no mover (the labels' graph): the steps from a tile, for one search. */
  searchSteps?(): (i: TileIndex, fn: (to: TileIndex) => void) => void;
  /** 12's `knowsWorkshop`: a workshop type the fortress may place (12 § Studies); every type without 12. */
  knowsWorkshop?(workshopType: string): boolean;
}

/**
 * 14 § Placement, Workshops of stone: a workshop with `log` among its inputs, unless it is tagged
 * `logs_only` (the carpenter's), may be placed with `materialChoice: 'blocks'`.
 */
export function mayBeOfBlocks(row: BuildingRow): boolean {
  return row.category === 'workshop' && !row.tags.includes('logs_only') && row.inputs.some((input) => input.match === 'log');
}

/** 14 § Special buildings: a lamp is a placed statue of glowstone. */
/** 14 § Mechanisms and links: the tags of the buildings a lever or a plate links to. */
export const LINK_TARGET_TAGS: readonly string[] = Object.freeze(['door', 'hatch', 'floodgate', 'bridge', 'trap:spike', 'trap:blast', 'cage']);

export const LAMP_BUILDING = 'statue';
export const LAMP_MATERIAL = 'glowstone';

/** Whether a building of this type and material is a lamp (14 § Special buildings). */
export function isLamp(typeId: string, materialId: string | undefined): boolean {
  return typeId === LAMP_BUILDING && materialId === LAMP_MATERIAL;
}

/** The inputs a building is built from: of blocks, each input of `n` `log` is `2n` `stone_block`. */
export function inputsOf(row: BuildingRow, ofBlocks: boolean): BuildingRow['inputs'] {
  if (!ofBlocks) return row.inputs;
  return row.inputs.map((input) => input.match === 'log' && typeof input.count === 'number' ? { match: 'stone_block', count: 2 * input.count } : input);
}

/** A building's `buildTicks` (`BUILD_BASE_TICKS` when its row sets none): of blocks, × `STONE_WORKSHOP_TICKS_PERCENT` / 100. */
export function buildTicksOf(row: BuildingRow, ofBlocks: boolean): number {
  const ticks = row.buildTicks ?? BUILD_BASE_TICKS;
  return ofBlocks ? Math.floor(ticks * STONE_WORKSHOP_TICKS_PERCENT / 100) : ticks;
}

/** Whether a placed building was placed of blocks in place of logs (`settings.ofBlocks`). */
export function isOfBlocks(b: Building): boolean {
  return b.settings['ofBlocks'] === true;
}

export function buildKey(id: EntityId): string {
  return `build:${id}`;
}

export function deconstructKey(id: EntityId): string {
  return `deconstruct:${id}`;
}

function linkKey(source: EntityId, target: EntityId, stage: 'target' | 'source'): string {
  return `link_mechanism:${source}:${target}:${stage}`;
}

const DOOR_ARM = (): string | undefined => (globalThis as { DOOR_ARM?: string }).DOOR_ARM;

export class BuildingStore {
  readonly host: BuildHost;
  private readonly rows: (BuildingRow | undefined)[] = [];
  private readonly rowIndex = new Map<string, number>();
  private readonly materials: (MaterialRow | undefined)[] = [];
  private readonly itemTypes: (ItemRow | undefined)[] = [];
  private readonly itemIndex = new Map<string, number>();
  /** Buildings waiting for a build or deconstruct job, ascending. */
  readonly pending: EntityId[] = [];
  hearthId: EntityId = 0;
  /** 14 § Carry the hearth: the new hearth planned while the old one burns, until the embers are laid in it (0: none), and when the fire last moved. */
  nextHearthId: EntityId = 0;
  hearthMovedAt: number | null = null;
  /** `BuildingsState.depots`: built trade depots, ascending. */
  readonly depots: EntityId[] = [];
  /** `BuildingsState.coffins`: built coffins, ascending. */
  readonly coffins: EntityId[] = [];
  /** Lamp coverage and the crop-light bit that was present before the first lamp. */
  readonly lampLight = new Map<TileIndex, { count: number; baseLit: boolean }>();
  /**
   * 14 § Placement: the built floor construction (`floor`, `paved_floor`) under another building
   * standing on its tile, by tile; the tile's `buildingAt` is the building on top. Derived: rebuilt
   * at a load from the buildings whose tiles another holds ({@link rebuildCovered}).
   */
  readonly covered = new Map<TileIndex, EntityId>();

  /**
   * 14 § Placement: the built floor construction on `t` that a building of `row` may stand on, or 0.
   * Any building but a construction may: a chair on a paved floor, a bed on a floor built over a pit.
   */
  private coverableAt(t: TileIndex, row: BuildingRow): EntityId {
    if (row.category === 'construction') return 0;
    const id = this.map.buildingAtTile(t);
    const b = id === 0 ? undefined : this.get(id);
    if (b === undefined || b.state !== 'built') return 0;
    const under = this.row(b.type);
    return under.category === 'construction' && CONSTRUCTION_KIND[under.id] === TileKind.Floor ? id : 0;
  }

  /** At a load: the built constructions whose tile another building holds are under it. */
  rebuildCovered(): void {
    this.covered.clear();
    for (const id of this.all()) {
      const b = this.get(id);
      if (b === undefined || b.state !== 'built' || this.row(b.type).category !== 'construction') continue;
      for (const t of b.footprint) {
        const top = this.map.buildingAtTile(t);
        if (top !== 0 && top !== id) this.covered.set(t, id);
      }
    }
  }

  /** 03 can recompute sunlight for a whole level after terrain changes; keep installed lamps lit. */
  refreshLampLight(): void {
    for (const tile of Array.from(this.lampLight.keys()).sort((a, b) => a - b)) {
      if (!this.map.hasFlag(tile, TileFlag.Lit)) this.host.services.terrain.setFlag(tile, TileFlag.Lit, true);
    }
  }
  /** A material index of class `soil`: the `outdoor_soil_floor` placement rule (14 § Beehives). */
  private readonly soilMaterial = (material: number): boolean => this.materials[material]?.class === 'soil';

  /** Told the footprint of every building that completes or goes (rooms recompute, T-M2-07). */
  onFootprintChanged: (tiles: readonly TileIndex[]) => void = () => {};
  /** 14 § Burial, A name on a slab: the slabs of a material (0: any) a builder leaves lying for one that names a dwarf not yet at rest. */
  slabsToLeave: (material: number) => readonly EntityId[] = () => [];

  constructor(host: BuildHost) {
    this.host = host;
    const table = host.registry.table<BuildingRow>('buildings');
    for (let t = 1; t <= table.size; t += 1) {
      const row = table.byIndex(t) as BuildingRow;
      this.rows[t] = row;
      this.rowIndex.set(row.id, t);
    }
    const mats = host.registry.table<MaterialRow>('materials');
    for (let m = 1; m <= mats.size; m += 1) this.materials[m] = mats.byIndex(m);
    const items = host.registry.table<ItemRow>('items');
    for (let t = 1; t <= items.size; t += 1) {
      const row = items.byIndex(t) as ItemRow;
      this.itemTypes[t] = row;
      this.itemIndex.set(row.id, t);
    }
  }

  private get map(): Map3D {
    return this.host.map;
  }

  row(type: number): BuildingRow {
    const r = this.rows[type];
    if (r === undefined) throw new RangeError(`buildings: unknown building type ${type}`);
    return r;
  }

  /** Every row, in registry order. */
  rowsList(): BuildingRow[] {
    return this.rows.filter((r): r is BuildingRow => r !== undefined);
  }

  typeOf(id: string | number): number {
    if (typeof id === 'number') return this.rows[id] === undefined ? 0 : id;
    return this.rowIndex.get(id) ?? 0;
  }

  get(id: EntityId): Building | undefined {
    return this.host.entities.get(id, C.Building);
  }

  typeIdOf(id: EntityId): string {
    const b = this.get(id);
    return b === undefined ? '' : (this.rows[b.type]?.id ?? '');
  }

  all(): EntityId[] {
    return this.host.entities.with(C.Building);
  }

  /** 14 § Names and numbers: the number a new building of the type takes (asked before its slot is taken). */
  nextNumber(type: number): number {
    return nextNumber(this.all().map((id) => this.get(id) as Building).filter((b) => b.type === type).map((b) => b.number));
  }

  /** An older save's buildings carry no number: they take the ones they showed, by slot (14 § Names and numbers). */
  numberOlder(): void {
    numberUnnumbered(this.all(), (id) => (this.get(id) as Building).type, (id) => this.get(id)?.number,
      (id, number) => this.host.entities.add(id, C.Building, { ...(this.get(id) as Building), number }));
  }

  /** The buildings of each tag asked for, ascending; kept while no `Building` is written. Derived, never saved. */
  private tagged: { readonly revision: number; readonly byTag: Map<string, readonly EntityId[]> } | null = null;

  /**
   * T-1435: the buildings of every type, in `all()` order (every state); rebuilt in one pass when a
   * `Building` is written, created or destroyed. Derived, never saved.
   */
  private typed: { readonly revision: number; readonly byType: Map<string, EntityId[]> } | null = null;
  /** The planned buildings that name their piece or its material, kept as {@link typed} is ({@link unreadyInputs}). Derived, never saved. */
  private named: { readonly revision: number; readonly sites: readonly Building[] } | null = null;

  /** The buildings of a type (its content id), every state, ascending (a fresh array). */
  byType(typeId: string): EntityId[] {
    const revision = this.host.entities.revision(C.Building);
    if (this.typed === null || this.typed.revision !== revision) {
      const byType = new Map<string, EntityId[]>();
      for (const id of this.all()) {
        const key = this.typeIdOf(id);
        const list = byType.get(key);
        if (list === undefined) byType.set(key, [id]);
        else list.push(id);
      }
      this.typed = { revision, byType };
    }
    return this.typed.byType.get(typeId)?.slice() ?? [];
  }

  /** The buildings whose type has the tag, ascending (a fresh array). */
  byTag(tag: string): EntityId[] {
    const revision = this.host.entities.revision(C.Building);
    if (this.tagged === null || this.tagged.revision !== revision) this.tagged = { revision, byTag: new Map() };
    let ids = this.tagged.byTag.get(tag);
    if (ids === undefined) {
      ids = this.all().filter((id) => this.row((this.get(id) as Building).type).tags.includes(tag));
      this.tagged.byTag.set(tag, ids);
    }
    return ids.slice();
  }

  // ---------- building wants and beds (14 § Building wants, § Beds) ----------

  /** The living items a building holds, in its order. One that was taken off it, in a save from before the list was kept (`moves_a_mug`), is not `installed`. */
  heldOf(b: Building): EntityId[] {
    return (b.held ?? []).filter((it) => ((this.host.entities.get(it, C.Item)?.flags ?? 0) & ItemFlag.Installed) !== 0);
  }

  /** Whether an item answers a want's match. */
  answers(itemId: EntityId, match: string): boolean {
    const type = this.host.entities.get(itemId, C.Item)?.type;
    return type !== undefined && this.typesOf(match).includes(type);
  }

  /**
   * `buildings.wants(id)`: each want of a built building with the held items that answer it and those
   * `coming` names on their way (13's hauls to the building, counted by the caller); [] for none.
   */
  wants(id: EntityId, coming: (match: string) => number = () => 0): WantView[] {
    const b = this.get(id);
    if (b === undefined || b.state !== 'built') return [];
    const row = this.row(b.type);
    // A drying rack's wants are its setting's rows (14 § The drying rack): `racks.wants`, not a view; a pyre's are `pyres.wants`.
    if (row.wants?.some((w) => w.match === 'drying') === true || row.tags.includes('pyre')) return [];
    const held = this.heldOf(b);
    const used = new Set<EntityId>();
    return (row.wants ?? []).map((want) => {
      const count = this.wantCount(b, want);
      // A want per chair counts units: a stack of mugs is that many mugs (14 § Mugs at the table).
      const size = (it: EntityId): number => (want.per === undefined ? 1 : (this.host.entities.get(it, C.Item)?.count ?? 1));
      let n = 0;
      for (const it of held) {
        if (n >= count || used.has(it) || !this.answers(it, want.match)) continue;
        used.add(it);
        n += size(it);
      }
      return { match: want.match, count, held: n, coming: coming(want.match) };
    });
  }

  /** A want's count for a built building: per chair beside it, up to its `max`, or its row's count. */
  wantCount(b: Building, want: BuildingWant): number {
    if (want.per !== 'chair') return want.count;
    return Math.min(want.max ?? Number.POSITIVE_INFINITY, this.chairsBeside(b).length) * want.count;
  }

  /** 14 § Mugs at the table: the built chairs (`sit`) beside a building, ascending id. */
  chairsBeside(b: Building): EntityId[] {
    return this.beside(b, (row) => row.tags.includes('sit'));
  }

  /**
   * `buildings.seatHasMug(chairId)` (14 § Mugs at the table): a table beside the chair holds a mug for
   * it. Each table counts its chairs in id order, up to its want's `max`; the chair has its mug at a
   * table whose held mugs (in units) number more than the chair's place in that order.
   */
  seatHasMug(chairId: EntityId): boolean {
    const chair = this.get(chairId);
    if (chair === undefined || chair.state !== 'built') return false;
    for (const tableId of this.beside(chair, (row) => row.wants?.some((w) => w.per === 'chair') === true)) {
      const table = this.get(tableId) as Building;
      const want = this.row(table.type).wants?.find((w) => w.per === 'chair');
      if (want === undefined) continue;
      const place = this.chairsBeside(table).indexOf(chairId);
      if (place < 0 || place >= (want.max ?? Number.POSITIVE_INFINITY)) continue;
      const mugs = this.heldOf(table).filter((it) => this.answers(it, want.match))
        .reduce((n, it) => n + (this.host.entities.get(it, C.Item)?.count ?? 1), 0);
      if (mugs > place * want.count) return true;
    }
    return false;
  }

  /** The built buildings whose row passes `test` on a tile 8-adjacent to a building's footprint on its level, ascending id. */
  private beside(b: Building, test: (row: BuildingRow) => boolean): EntityId[] {
    const map = this.map;
    const own = new Set(b.footprint);
    const out = new Set<EntityId>();
    for (const t of b.footprint) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          const n = map.offset(t, dx, dy, 0);
          if (n < 0 || own.has(n)) continue;
          const other = map.buildingAtTile(n);
          const v = other === 0 ? undefined : this.get(other);
          if (v !== undefined && v.state === 'built' && test(this.row(v.type))) out.add(other);
        }
      }
    }
    return Array.from(out).sort((x, y) => x - y);
  }

  /** A bed holding an item of its first want (its bedding) is made up (14 § Beds). */
  madeUp(id: EntityId): boolean {
    const b = this.get(id);
    if (b === undefined || b.state !== 'built') return false;
    const first = this.row(b.type).wants?.[0];
    return first !== undefined && this.heldOf(b).some((it) => this.answers(it, first.match));
  }

  /**
   * `buildings.restPercent(id)`: the percent a `sleep` building rests at, its row's `rest`, or
   * `MADE_UP_REST_PERCENT` when it is made up; 0 for anything else.
   */
  restPercent(id: EntityId): number {
    const b = this.get(id);
    if (b === undefined || b.state !== 'built') return 0;
    const row = this.row(b.type);
    if (!row.tags.includes('sleep')) return 0;
    return this.madeUp(id) ? MADE_UP_REST_PERCENT : (row.rest ?? 100);
  }

  /**
   * `buildings.bedding(id)` (`Slept.bedding`): `soft` for a bed holding every item it wants,
   * `feather` when every one of them is stuffed with feathers, else `none` (bedding with no pillow
   * rests as a made-up bed and gives no thought).
   */
  bedding(id: EntityId): Bedding {
    const wants = this.wants(id);
    if (wants.length === 0 || wants.some((w) => w.held < w.count)) return 'none';
    const b = this.get(id) as Building;
    const feather = this.heldOf(b).every((it) => {
      const stuffing = this.host.entities.get(it, C.Item)?.stuffing;
      return stuffing !== undefined && this.materials[stuffing]?.id === 'feather';
    });
    return feather ? 'feather' : 'soft';
  }

  /** Where a pyre lays down what it held (14 § The pyre); undefined for any other building. */
  landingBeside: ((b: Building) => TileIndex | undefined) | undefined;

  /** Where a building that stands lays down what it held: on its tile, or beside it when nobody can stand there to fetch it. */
  landing(b: Building): TileIndex {
    const own = this.landingBeside?.(b);
    if (own !== undefined) return own;
    const anchor = this.anchorOf(b);
    const beside = this.blocksMovementAt(anchor, 'walker', undefined) ? this.stepOffTile(b, anchor) : -1;
    return beside >= 0 ? beside : anchor;
  }

  /** `ReleaseHeld { buildingId }`: every held item drops where the building lays things down, unflagged. */
  releaseHeld(cmd: Command): CommandResult {
    const id = cmd['buildingId'];
    const b = typeof id === 'number' ? this.get(id) : undefined;
    if (b === undefined) return reject('not_found');
    if (b.state !== 'built' || this.heldOf(b).length === 0) return reject('precondition_failed');
    const anchor = this.landing(b);
    for (const it of this.heldOf(b)) this.host.services.items?.uninstall?.(it, anchor);
    const next = { ...this.write(id as EntityId, { held: [] }) };
    // A drying rack's days go with its items (14 § The drying rack), and a stand's burning candle's.
    if (next.dryDays !== undefined || next.burnDays !== undefined) {
      delete next.dryDays;
      delete next.burnDays;
      this.host.entities.add(id as EntityId, C.Building, next);
    }
    this.onFootprintChanged(b.footprint);
    return OK;
  }

  /** Rewrites a building record with the patch (every change of a building goes through here). */
  write(id: EntityId, patch: Partial<Building>): Building {
    const b = { ...(this.get(id) as Building), ...patch };
    this.host.entities.add(id, C.Building, b);
    return b;
  }

  // ---------- footprints and inputs ----------

  /** The footprint of a type at an origin (its north-west tile), rotated for rotatable types. */
  footprint(row: BuildingRow, origin: TileIndex, orientation: number, width = row.footprint.w, height = row.footprint.h): TileIndex[] | null {
    const map = this.map;
    const turned = row.footprint.rotatable && orientation % 2 === 1;
    const w = turned ? height : width;
    const h = turned ? width : height;
    const out: TileIndex[] = [];
    for (let dy = 0; dy < h; dy += 1) {
      for (let dx = 0; dx < w; dx += 1) {
        const t = map.offset(origin, dx, dy, 0);
        if (t < 0) return null;
        out.push(t);
      }
    }
    return out.sort((a, b) => a - b);
  }

  /** The chosen hinge edge must rest on floor; the other bridge tiles may span open space. */
  private bridgeHinge(tiles: readonly TileIndex[], orientation: number): boolean {
    const map = this.map;
    return this.hingeTiles(tiles, orientation).some((tile) => map.kindAt(tile) === TileKind.Floor || isClearablePlant(map.kindAt(tile)));
  }

  /** The tiles along a bridge's hinge edge: its west, north, east or south one, by its orientation. */
  private hingeTiles(tiles: readonly TileIndex[], orientation: number): TileIndex[] {
    const map = this.map;
    const coord = (tile: TileIndex): number => orientation % 2 === 0 ? map.xOf(tile) : map.yOf(tile);
    const edge = orientation === 0 || orientation === 1 ? Math.min(...tiles.map(coord)) : Math.max(...tiles.map(coord));
    return tiles.filter((tile) => coord(tile) === edge);
  }

  /** The tile a building's jobs anchor to: the centre of its footprint. */
  anchorOf(b: Building): TileIndex {
    const map = this.map;
    const xs = b.footprint.map((t) => map.xOf(t));
    const ys = b.footprint.map((t) => map.yOf(t));
    const x = Math.floor((Math.min(...xs) + Math.max(...xs)) / 2);
    const y = Math.floor((Math.min(...ys) + Math.max(...ys)) / 2);
    return map.index(x, y, map.zOf(b.origin));
  }

  /** An input's `match` ("block|log|bar|raw_stone"): every item type an alternative names by id or tag (D-012). */
  typesOf(match: string): number[] {
    const out = new Set<number>();
    for (const alt of match.split('|').map((a) => a.trim())) {
      const direct = this.itemIndex.get(alt);
      if (direct !== undefined) {
        out.add(direct);
        continue;
      }
      for (let t = 1; t < this.itemTypes.length; t += 1) if (this.itemTypes[t]?.tags?.includes(alt) === true) out.add(t);
    }
    return Array.from(out).sort((a, b) => a - b);
  }

  /** 14 § Cages: whether a Cage may be planned with this cage item: a full one of the fortress, free to be taken or on its way to a stockpile. */
  private mayPlaceCage(id: EntityId): boolean {
    const item = this.host.entities.get(id, C.Item);
    if (item === undefined || (item.occupantId ?? 0) === 0) return false;
    const kept = ItemFlag.Forbidden | ItemFlag.Owned | ItemFlag.AtDepot | ItemFlag.Merchant | ItemFlag.Installed | ItemFlag.Foreign;
    return (item.flags & kept) === 0 && !this.pledgedCages().includes(id);
  }

  /** 14 § Placement 2: whether furniture may be planned with this very item: a free one of the fortress, of the type its input asks for, that no other planned piece names. */
  private mayPlacePiece(id: EntityId, row: BuildingRow): boolean {
    const item = this.host.entities.get(id, C.Item);
    if (item === undefined || !linksItem(row) || !this.typesOf(inputsOf(row, false)[0]?.match ?? '').includes(item.type)) return false;
    const kept = ItemFlag.Forbidden | ItemFlag.Owned | ItemFlag.AtDepot | ItemFlag.Merchant | ItemFlag.Installed | ItemFlag.Foreign;
    return (item.flags & kept) === 0 && !this.host.entities.with(C.Building).some((b) => {
      const other = this.host.entities.get(b as EntityId, C.Building);
      return other !== undefined && other.settings['pieceId'] === id && (other.state === 'planned' || other.state === 'constructing');
    });
  }

  /** The very item a planned building is to be built of: a Cage's, or a piece of furniture's while it is there; 0 for any. */
  private chosenItem(b: Building): EntityId {
    const piece = (b.settings['pieceId'] as EntityId | undefined) ?? 0;
    const item = piece !== 0 && this.host.entities.alive(piece) ? this.host.entities.get(piece, C.Item) : undefined;
    // A plain piece is a preference: one forbidden or sent to the depot since gives way to any other. An artifact was asked for by name.
    const gone = item === undefined || (item.art === undefined && (item.flags & (ItemFlag.Forbidden | ItemFlag.Owned | ItemFlag.AtDepot | ItemFlag.Merchant)) !== 0);
    return gone ? (b.settings['cageId'] as EntityId | undefined) ?? 0 : piece;
  }

  /** The cage items that planned Cages were ordered with (`PlaceBuilding { cageId }`). */
  pledgedCages(): EntityId[] {
    const out: EntityId[] = [];
    for (const id of this.host.entities.with(C.Building)) {
      const b = this.host.entities.get(id, C.Building);
      const cage = b === undefined || (b.state !== 'planned' && b.state !== 'constructing') ? undefined : b.settings['cageId'];
      if (typeof cage === 'number') out.push(cage);
    }
    return out;
  }

  /** § Placement 2: what the planned builds that wait for a tree to be felled, and have no job yet, name: a piece or a material. */
  unreadyInputs(): readonly { readonly filter: ItemFilter; readonly count: number }[] {
    const revision = this.host.entities.revision(C.Building);
    if (this.named?.revision !== revision) {
      const sites: Building[] = [];
      for (const id of this.host.entities.with(C.Building)) {
        const b = this.host.entities.get(id, C.Building);
        if (b?.state === 'planned' && (typeof b.settings['pieceId'] === 'number' || ((b.settings['materialChoice'] as number | undefined) ?? 0) > 0)) sites.push(b);
      }
      this.named = { revision, sites };
    }
    return this.named.sites.filter((b) => this.treesStanding(b) > 0).flatMap((b) =>
      this.inputsFor(this.row(b.type), b.footprint.length, (b.settings['materialChoice'] as number | undefined) ?? 0, isOfBlocks(b), this.chosenItem(b)) as unknown as { filter: ItemFilter; count: number }[]);
  }

  private inputsFor(row: BuildingRow, tiles: number, material: number, ofBlocks = false, chosen = 0): { filter: Record<string, unknown>; count: number }[] {
    return inputsOf(row, ofBlocks).map((input) => ({
      filter: { types: this.typesOf(input.match),
        ...(input.match === 'barrel' ? { emptyContainer: 'barrel' } : {}),
        // A cage is placed with the creature that is in it: an empty one could never be filled. Every other part is an empty cage.
        ...(row.tags.includes('cage') ? { occupied: true, ...(chosen !== 0 ? { itemId: chosen } : {}) } : { unoccupied: true, ...(chosen !== 0 ? { itemId: chosen } : {}) }),
        ...(material !== 0 && input.match !== 'anvil' ? { materialId: material } : {}),
        ...(row.id === 'magma_forge' && input.match === 'anvil'
          ? { materialIds: ['iron', 'steel'].map((id) => this.host.registry.table('materials').index(id)) } : {}) },
      count: input.count === 'tiles' ? tiles : input.count,
    }));
  }

  /** 12 § Scarce materials, Only by name, for a build of any material: narrows `inputs` in place; true when it narrowed one. */
  private leaveByName(ctx: TickContext, inputs: { filter: Record<string, unknown>; count: number }[]): boolean {
    if (!ctx.readers.has('13')) return false;
    const items = ctx.readers.of<ItemsReader>('13');
    let narrowed = false;
    for (const input of inputs) {
      const filter = leaveByName(this.host.registry, items, input.filter);
      if (filter === input.filter) continue;
      input.filter = filter as Record<string, unknown>;
      narrowed = true;
    }
    return narrowed;
  }

  /**
   * The same for builds ordered before the deepsilver came, asked each tick while the hall holds some, before the board looks for what
   * waits: one of any material that nobody has begun to supply is asked for anew, without it.
   */
  private leaveByNameLate(ctx: TickContext, sink: BuildSink | undefined): void {
    if (sink === undefined || !ctx.readers.has('13')) return;
    const { registry } = this.host;
    const types = ['bar', 'stone_block'].flatMap((id) => (registry.table('items').has(id) ? [registry.table('items').index(id)] : []));
    if (leftByName(registry, ctx.readers.of<ItemsReader>('13'), { types }).length === 0) return;
    for (const id of this.host.entities.with(C.Building)) {
      const b = this.get(id);
      if (b === undefined || (b.state !== 'planned' && b.state !== 'constructing') || ((b.settings['materialChoice'] as number | undefined) ?? 0) !== 0) continue;
      const made = sink.byKey(buildKey(id));
      if (made === undefined || made.workerId !== 0 || made.inputs.some((input) => input.reserved.length > 0 || input.delivered.length > 0)) continue;
      if (!this.leaveByName(ctx, made.inputs.map((input) => ({ filter: { ...input.filter }, count: input.count })))) continue;
      sink.cancelKey(buildKey(id), 'by_name');
      this.addPending(id);
    }
  }

  /**
   * 12 § Cloth kept for dressings, for a build (14 § Placement 2): an input that may be cloth takes
   * none while the dressings to be had after its count (cloth and bandages, available) would be fewer
   * than the fortress keeps; its other alternatives only (the pallet's raw wool), or none, when the
   * build waits. Narrows `inputs` in place; true when it narrowed one.
   */
  private keepCloth(ctx: TickContext, b: Building, inputs: { filter: Record<string, unknown>; count: number }[]): boolean {
    if (b.settings['takesKept'] === true) return false;
    const cloth = this.clothTypes();
    const takes = inputs.filter((input) => (input.filter['types'] as readonly number[] | undefined)?.some((t) => cloth.includes(t)) === true);
    if (takes.length === 0 || !ctx.readers.has('13')) return false;
    const kept = keptDressings(ctx.readers.has('14') ? ctx.readers.of<HospitalZones>('14') : null);
    if (kept <= 0) return false;
    const items = ctx.readers.of<ItemsReader>('13');
    const had = items.countAvailable({ category: CLOTH_CATEGORY }) + items.countAvailable({ category: BANDAGE_CATEGORY });
    let narrowed = false;
    for (const input of takes) {
      if (had - input.count >= kept) continue;
      input.filter['types'] = (input.filter['types'] as readonly number[]).filter((t) => !cloth.includes(t));
      narrowed = true;
    }
    return narrowed;
  }

  private clothTypes(): number[] {
    const cloth: number[] = [];
    for (let t = 1; t < this.itemTypes.length; t += 1) if (this.itemTypes[t]?.category === CLOTH_CATEGORY) cloth.push(t);
    return cloth;
  }

  /** `UseKeptCloth { buildingId, on }` (12 § Cloth kept for dressings, Let go): this one build may take the cloth kept for wounds, or leaves it again. */
  useKeptCloth(cmd: Command): CommandResult {
    const id = cmd['buildingId'];
    const b = typeof id === 'number' ? this.get(id) : undefined;
    if (b === undefined) return reject('not_found');
    if (typeof cmd['on'] !== 'boolean') return reject('bad_setting');
    const cloth = this.clothTypes();
    if (b.state !== 'planned' || !inputsOf(this.row(b.type), isOfBlocks(b)).some((input) => this.typesOf(input.match).some((t) => cloth.includes(t)))) return reject('precondition_failed');
    const settings = { ...b.settings };
    delete settings['takesKept'];
    this.write(id as EntityId, { settings: cmd['on'] ? { ...settings, takesKept: true } : settings });
    // The next tick makes its job anew with the inputs it may take now, unless a dwarf is at it already.
    this.addPending(id as EntityId);
    return OK;
  }

  /** `labor` for the build job: the row's, "by material" from the chosen material's class, else `construction`. */
  laborFor(row: BuildingRow, material: number): string {
    // The wagon has no build labor ("placed at embark only"); taking it apart is "everything else".
    if (row.labor === 'none') return 'construction';
    if (row.labor !== 'by_material') return row.labor;
    return LABOR_BY_CLASS[this.materials[material]?.class ?? ''] ?? 'construction';
  }

  /** 14 § Value: `materialValue + type.valueBonus`. */
  valueOf(b: Building): number {
    const row = this.row(b.type);
    return (this.materials[b.material]?.value ?? 0) + row.value * (row.tags.includes('bridge') ? b.footprint.length : 1);
  }

  /** 14 § Value: what a building adds to the fortress's wealth: its value while it stands, a cold hearth's too (§ Carry the hearth), else 0. */
  wealthOf(b: Building): number {
    return b.state === 'built' || (b.state === 'ruined' && b.settings['cold'] !== undefined) ? this.valueOf(b) : 0;
  }

  /**
   * 14 § Placement step 3: "if any footprint tile is within 1 of magma or is over a channel to magma
   * (a `magma_*` workshop), every material must be magma-safe (05)". Within 1 is the 26 tiles around
   * a footprint tile and the tile itself; a building placed there with no material chosen is refused,
   * since its materials cannot be known to be safe (D-098).
   */
  magmaSafe(tiles: readonly TileIndex[], material: number): boolean {
    const map = this.map;
    const exposed = tiles.some((t) => magmaAt(map, t) || map.neighbors26(t).some((n) => magmaAt(map, n)));
    if (!exposed) return true;
    return material !== 0 && (this.materials[material]?.meltsAtC ?? 0) > MAGMA_C;
  }

  /** `12` § Workshops: a magma variant needs level 4 or more directly below one footprint tile. */
  magmaPoweredAt(tiles: readonly TileIndex[]): boolean {
    return tiles.some((t) => {
      const below = this.map.below(t);
      return below >= 0 && this.map.fluidTypeAt(below) === FluidType.Magma &&
        this.map.fluidLevelAt(below) >= MAGMA_POWER_LEVEL;
    });
  }

  /** Tiles named by `MagmaContact`, waiting for 14's tick (D-098). */
  readonly magmaPending: TileIndex[] = [];

  /**
   * 03 § Blasting: a blast destroys every building on its tiles, planned or built (furniture, doors,
   * workshops, traps; a construction is terrain, gone with its tile). What it linked and held is not
   * given back: a metal item falls to the floor, any other is destroyed.
   */
  blasted(tiles: readonly TileIndex[]): void {
    const ids = new Set<EntityId>();
    for (const t of tiles) {
      if (!this.map.validIndex(t)) continue;
      const id = this.map.buildingAtTile(t);
      if (id !== 0) ids.add(id);
    }
    const items = this.host.services.items;
    for (const id of [...ids].sort((a, b) => a - b)) {
      const b = this.get(id);
      if (b === undefined || this.row(b.type).category === 'construction') continue;
      const kept = [b.itemId, ...this.heldOf(b)].filter((it) => it !== 0);
      const anchor = this.anchorOf(b);
      this.remove(id);
      for (const it of kept) {
        const item = this.host.entities.get(it, C.Item);
        if (item === undefined) continue;
        if (this.materials[item.material]?.class !== 'metal') items?.destroy(it, 'blasted');
        else items?.dropAt(it, this.landingOf(anchor));
      }
    }
  }

  /**
   * 18 § Siege breakers, Wrecking: raiders broke or burned a building. Its furniture item is lost with it, unless it is
   * of metal or an artifact, which lies where it stood; what the building held lies on its tile.
   */
  wreck(id: EntityId): void {
    const b = this.get(id);
    if (b === undefined || b.state !== 'built') return;
    const { itemId } = b;
    this.remove(id);
    const item = itemId === 0 ? undefined : this.host.entities.get(itemId, C.Item);
    if (item !== undefined && item.art === undefined && this.materials[item.material]?.class !== 'metal') this.host.services.items?.destroy(itemId, 'wrecked');
  }

  /** Where a thing dropped on a tile comes to rest: the tile, or the first solid-bottomed tile below it. */
  private landingOf(tile: TileIndex): TileIndex {
    let cur = tile;
    while (this.map.validIndex(cur) && this.map.kindAt(cur) === TileKind.Open) {
      const below = this.map.below(cur);
      if (below < 0) break;
      cur = below;
    }
    return cur;
  }

  magmaTouched(tile: TileIndex): void {
    if (!this.magmaPending.includes(tile)) this.magmaPending.push(tile);
  }

  /**
   * 05 § Melting: "14 … destroys non-magma-safe buildings on contact". A building (not a
   * construction, which is terrain and burns by 05's fire) on a tile magma touched, whose material
   * melts at or below `MAGMA_C`, is removed; its linked item melts with it.
   */
  destroyMagmaTouched(): void {
    if (this.magmaPending.length === 0) return;
    const tiles = this.magmaPending.slice().sort((a, b) => a - b);
    this.magmaPending.length = 0;
    for (const t of tiles) {
      if (!magmaAt(this.map, t)) continue;
      const id = this.map.buildingAtTile(t);
      const b = id === 0 ? undefined : this.get(id);
      if (b === undefined || this.row(b.type).category === 'construction') continue;
      if ((this.materials[b.material]?.meltsAtC ?? 0) > MAGMA_C) continue;
      const item = b.itemId;
      this.remove(id);
      if (item !== 0 && this.host.entities.alive(item)) this.host.services.items?.destroy(item, 'melted');
    }
  }

  // ---------- commands ----------

  /**
   * 14 § Constructions: whether a tile holds a planned floor that will hold an open tile beside it:
   * a floor not yet built, or one of `extra` (the tiles a drag places before this one).
   */
  private plannedFloor(extra?: ReadonlySet<TileIndex>): (tile: TileIndex) => boolean {
    return (tile) => {
      if (extra?.has(tile) === true) return true;
      const id = this.map.buildingAtTile(tile);
      const b = id === 0 ? undefined : this.get(id);
      return b !== undefined && b.state !== 'built' && onRuleOf(this.row(b.type).id) === 'floor_or_open_spanned';
    };
  }

  /**
   * 14 § Constructions: a wall or floor over open space that nothing holds yet (the middle of a
   * planned span) is not started: its build job is made once one of its six neighbours holds it.
   */
  private awaitsSupport(b: Building, row: BuildingRow): boolean {
    if (row.category !== 'construction') return false;
    const rule = onRuleOf(row.id);
    if (rule !== 'floor_or_open_spanned' && rule !== 'floor_or_open_supported') return false;
    return b.footprint.some((t) => this.map.kindAt(t) === TileKind.Open && !supported(this.map, t));
  }

  /** A building the fortress may place: anything but a workshop it has not worked out (12 § Studies). */
  private knows(row: BuildingRow): boolean {
    return row.category !== 'workshop' || this.host.knowsWorkshop?.(row.id) !== false;
  }

  /**
   * The build tool's ghost (`fortress-screen.md` § Build tool: "green ok, red blocked" with the
   * reason): the footprint at an origin, the tiles that fail, and the first reason `PlaceBuilding`
   * would give, or null when it would be accepted. `planned` are tiles to count as planned floors
   * (a drag's tiles placed before this one). `material` is the material `PlaceBuilding` would get
   * (0: none chosen), for § Placement step 3's magma-safe check; absent, that check is left out.
   */
  ghost(typeId: string, origin: TileIndex, orientation: number, width?: number, height?: number, planned?: ReadonlySet<TileIndex>, material?: number): BuildGhost {
    const map = this.map;
    const held = this.plannedFloor(planned);
    const type = this.typeOf(typeId);
    const rule = onRuleOf(typeId);
    if (type === 0 || !map.validIndex(origin)) return { tiles: [], bad: [], clears: [], fells: [], reason: 'not_found', rule };
    const row = this.row(type);
    if (row.tags.includes('bridge') && (width !== undefined || height !== undefined) &&
      (!Number.isInteger(width) || !Number.isInteger(height) || (width ?? 0) < 1 || (height ?? 0) < 1 || (width ?? 0) > BRIDGE_MAX || (height ?? 0) > BRIDGE_MAX)) {
      return { tiles: [], bad: [], clears: [], fells: [], reason: 'out_of_range', rule };
    }
    const tiles = this.footprint(row, origin, orientation, width, height);
    if (tiles === null) return { tiles: [], bad: [], clears: [], fells: [], reason: 'out_of_bounds', rule };
    // 12 § Studies: a workshop the fortress has not worked out is refused wherever it stands.
    if (!this.knows(row)) return { tiles, bad: [], clears: [], fells: [], reason: 'not_known', rule };
    const trees = fellsTrees(row.category);
    const bad: TileIndex[] = [];
    let reason: string | null = null;
    const note = (r: string): void => {
      if (reason === null) reason = r;
    };
    for (const t of tiles) {
      if (!map.hasFlag(t, TileFlag.Discovered)) {
        bad.push(t);
        note('not_discovered');
      } else if (map.buildingAtTile(t) !== 0 && this.coverableAt(t, row) === 0) {
        bad.push(t);
        note('footprint_blocked');
      } else if (!onRuleHolds(map, rule, t, this.soilMaterial, held, trees)) {
        bad.push(t);
        note('bad_placement');
      }
    }
    if (reason === null && row.tags.includes('bridge') && !this.bridgeHinge(tiles, orientation)) reason = 'bad_placement';
    if (reason === null && row.tags.includes('hearth')) reason = this.hearthRefusal(origin);
    if (reason === null && row.tags.includes('magma') && !this.magmaPoweredAt(tiles)) reason = 'bad_placement';
    if (reason === null && material !== undefined && !this.magmaSafe(tiles, material)) reason = 'not_magma_safe';
    const clears = tiles.filter((t) => isClearablePlant(map.kindAt(t)));
    const fells = trees ? tiles.filter((t) => map.kindAt(t) === TileKind.Tree) : [];
    const hinge = row.tags.includes('bridge') ? { hinge: { side: (['w', 'n', 'e', 's'] as const)[orientation] ?? 'w', tiles: this.hingeTiles(tiles, orientation) } } : {};
    return { tiles, bad, clears, fells, reason, rule: !trees && bad.some((t) => treeRefuses(map, rule, t)) ? 'chop_first' : rule, ...hinge };
  }

  /** `PlaceBuilding { buildingType, origin, orientation, materialChoice, priority }`; the new id through `placed`. */
  place(cmd: Command, placed?: (id: EntityId) => void, hasRecipes?: (workshopType: string) => boolean): CommandResult {
    const map = this.map;
    const typeRaw = cmd['buildingType'];
    const type = this.typeOf(typeof typeRaw === 'string' || typeof typeRaw === 'number' ? typeRaw : '');
    if (type === 0) return reject('not_found');
    const row = this.row(type);
    // A workshop that no recipe names makes nothing, so it is not built (12: reserved workshops).
    if (row.category === 'workshop' && hasRecipes !== undefined && !hasRecipes(row.id)) return reject('precondition_failed');
    // 12 § Studies: nor is a workshop the fortress has not worked out.
    if (!this.knows(row)) return reject('not_known');
    const origin = cmd['origin'];
    if (typeof origin !== 'number' || !map.validIndex(origin)) return reject('out_of_bounds');
    const orientation = typeof cmd['orientation'] === 'number' ? cmd['orientation'] : 0;
    if (!Number.isInteger(orientation) || orientation < 0 || orientation > 3) return reject('out_of_range');
    const priority = cmd['priority'] === undefined ? PRIORITY_DEFAULT : cmd['priority'];
    if (typeof priority !== 'number' || !Number.isInteger(priority) || priority < PRIORITY_MIN || priority > PRIORITY_MAX) {
      return reject('out_of_range');
    }
    let material = 0;
    let ofBlocks = false;
    const choice = cmd['materialChoice'];
    if (choice === 'blocks') {
      // 14 § Placement, Workshops of stone; for any other type 'blocks' names no material.
      if (!mayBeOfBlocks(row)) return reject('not_found');
      ofBlocks = true;
    } else if (typeof choice === 'string' && choice !== '') {
      const mats = this.host.registry.table('materials');
      if (!mats.has(choice)) return reject('not_found');
      material = mats.index(choice);
    } else if (typeof choice === 'number' && choice !== 0) {
      if (this.materials[choice] === undefined) return reject('not_found');
      material = choice;
    }
    // 14 § Cages: the very cage it is built of, by who sits in it; not one another Cage is planned with.
    const cageId = cmd['cageId'] ?? 0;
    if (cageId !== 0 && (typeof cageId !== 'number' || !row.tags.includes('cage') || !this.mayPlaceCage(cageId))) return reject('not_found');
    // § Placement 2: the very piece, an artifact by its name.
    const pieceId = cmd['pieceId'] ?? 0;
    if (pieceId !== 0) {
      if (typeof pieceId !== 'number' || !this.mayPlacePiece(pieceId, row)) return reject('not_found');
      material = this.host.entities.get(pieceId, C.Item)?.material ?? material;
    }
    if (row.footprint.variable === undefined && (cmd['width'] !== undefined || cmd['height'] !== undefined)) return reject('fixed_footprint');
    const width = cmd['width'] ?? row.footprint.w;
    const height = cmd['height'] ?? row.footprint.h;
    if (row.tags.includes('bridge') && (!Number.isInteger(width) || !Number.isInteger(height) ||
      (width as number) < 1 || (height as number) < 1 || (width as number) > BRIDGE_MAX || (height as number) > BRIDGE_MAX)) return reject('out_of_range');
    const tiles = this.footprint(row, origin, orientation, width as number, height as number);
    if (tiles === null) return reject('out_of_bounds');
    for (const t of tiles) if (!map.hasFlag(t, TileFlag.Discovered)) return reject('not_discovered');
    for (const t of tiles) if (map.buildingAtTile(t) !== 0 && this.coverableAt(t, row) === 0) return reject('footprint_blocked');
    const rule = onRuleOf(row.id);
    const held = this.plannedFloor();
    const trees = fellsTrees(row.category);
    for (const t of tiles) if (!onRuleHolds(map, rule, t, this.soilMaterial, held, trees)) return reject('bad_placement');
    if (row.tags.includes('bridge') && !this.bridgeHinge(tiles, orientation)) return reject('bad_placement');
    if (row.tags.includes('magma') && !this.magmaPoweredAt(tiles)) return reject('bad_placement');
    if (!this.magmaSafe(tiles, material)) return reject('not_magma_safe');
    const second = row.tags.includes('hearth') ? this.hearthRefusal(origin) : null;
    if (second !== null) return reject(second);

    const number = this.nextNumber(type);
    const id = this.host.entities.create('building');
    this.host.entities.add(id, C.Building, {
      type: type as Idx<'BuildingDef'>,
      number,
      material: material as Idx<'MaterialDef'>,
      state: 'planned',
      origin,
      footprint: tiles,
      orientation: orientation as Building['orientation'],
      itemId: 0,
      mode: row.tags.includes('door') || row.tags.includes('hatch') ? 'open' : '',
      linkedIds: [],
      ownerId: 0,
      settings: { priority, materialChoice: material, inputs: [], ...(ofBlocks ? { ofBlocks: true } : {}), ...(cageId !== 0 ? { cageId } : {}), ...(pieceId !== 0 ? { pieceId } : {}), ...(row.tags.includes('bridge') ? { openTiles: tiles.filter((t) => map.kindAt(t) === TileKind.Open) } : {}) },
      toggled: false,
    });
    for (const t of tiles) {
      const under = this.coverableAt(t, row);
      if (under !== 0) this.covered.set(t, under);
      map.setBuildingAt(t, id);
    }
    if (trees) this.markFelling(id, tiles, priority);
    if (row.tags.includes('hearth')) {
      if (this.hearthId === 0) this.hearthId = id;
      else this.nextHearthId = id;
    }
    this.addPending(id);
    placed?.(id);
    this.host.emit({ type: 'BuildingPlaced', id, buildingType: row.id, tiles: tiles.slice() });
    return OK;
  }

  /**
   * 14 § Carry the hearth: why no hearth may be placed now (`origin` -1: anywhere), or null. The first is placed
   * freely; with one burning, a second is where the fire goes next: one at a time, once a year, under a roof, and
   * not in the room the fire is in.
   */
  hearthRefusal(origin: TileIndex = -1): 'hearth_exists' | 'hearth_moved_lately' | 'hearth_same_room' | 'hearth_needs_roof' | null {
    const hearth = this.hearthId === 0 ? undefined : this.get(this.hearthId);
    if (hearth === undefined) return null;
    if (hearth.state !== 'built' || this.nextHearthId !== 0) return 'hearth_exists';
    if (this.hearthMovedAt !== null && this.host.tick() - this.hearthMovedAt < TICKS_PER_YEAR) return 'hearth_moved_lately';
    if (origin < 0) return null;
    const map = this.map;
    if (map.zOf(origin) === map.zOf(hearth.origin) &&
      Math.max(Math.abs(map.xOf(origin) - map.xOf(hearth.origin)), Math.abs(map.yOf(origin) - map.yOf(hearth.origin))) < HEARTH_MOVE_MIN) return 'hearth_same_room';
    return map.hasFlag(origin, TileFlag.Outdoor) ? 'hearth_needs_roof' : null;
  }

  /** 14 § Carry the hearth: the new hearth, built and cold, that waits for the embers; 0 for none. */
  coldHearth(): EntityId {
    return this.nextHearthId !== 0 && this.get(this.nextHearthId)?.state === 'ruined' ? this.nextHearthId : 0;
  }

  /** 14 § Carry the hearth (`HearthMoved`): the fire burns in the new hearth, and the old one is cold stone. */
  hearthMoved(id: EntityId): void {
    const old = this.get(this.hearthId);
    if (id === 0 || id !== this.coldHearth()) return;
    if (old !== undefined) {
      this.write(this.hearthId, { state: 'ruined', settings: { ...old.settings, cold: 'left' } });
      this.standingChanged(this.hearthId);
      this.host.emit({ type: 'BuildingStateChanged', id: this.hearthId, state: 'cold' });
    }
    this.hearthMovedAt = this.host.tick();
    this.lightNext();
  }

  /** The new hearth is the fortress's hearth from now on; one that stands cold is lit. */
  private lightNext(): void {
    const id = this.nextHearthId;
    this.nextHearthId = 0;
    this.hearthId = id;
    const b = id === 0 ? undefined : this.get(id);
    if (b === undefined || b.state !== 'ruined') return;
    const { cold: _cold, ...settings } = b.settings;
    this.write(id, { state: 'built', settings });
    this.standingChanged(id);
    this.host.emit({ type: 'BuildingStateChanged', id, state: 'lit' });
  }

  /**
   * A building that stands has gone from `ruined` to `built` or back, and only a built one shuts its tiles: the rooms
   * and the paths (22 § Connectivity labels) are read anew, and nobody and nothing is shut in (T-1820).
   */
  private standingChanged(id: EntityId): void {
    const b = this.get(id) as Building;
    this.onFootprintChanged(b.footprint);
    for (const t of b.footprint) this.map.markChunkDirty(t, true, true);
    if (b.state !== 'built') return;
    this.stepOffBlockedTiles(b);
    for (const [item, to] of this.sealedItemMoves(b, []) ?? []) this.host.services.items?.dropAt(item, to);
  }

  /**
   * 14 § Placement step 1: each grown tree on the footprint is marked for felling (`chop`) at the
   * build's priority, unless the tile already has a designation. The tiles marked here are kept
   * (`settings.felling`), so that cancelling the building takes back only these marks.
   */
  private markFelling(id: EntityId, tiles: readonly TileIndex[], priority: number): void {
    const felling: TileIndex[] = [];
    for (const t of tiles) {
      if (this.map.kindAt(t) !== TileKind.Tree || this.map.designationAt(t) !== Designation.None) continue;
      this.host.services.terrain.setDesignation(t, Designation.Chop, priority);
      felling.push(t);
    }
    if (felling.length === 0) return;
    const b = this.get(id) as Building;
    this.write(id, { settings: { ...b.settings, felling } });
  }

  /** A building not yet built takes back the `chop` marks its placement made on trees still standing. */
  private unmarkFelling(b: Building): void {
    if (b.state === 'built' || b.state === 'ruined') return;
    for (const t of (b.settings['felling'] as TileIndex[] | undefined) ?? []) {
      if (this.map.kindAt(t) === TileKind.Tree && this.map.designationAt(t) === Designation.Chop) this.host.services.terrain.clearDesignation?.(t);
    }
  }

  /** 14 § Placement step 4: the build job is not offered while a grown tree stands on the footprint. */
  treesStanding(b: Building): number {
    return b.footprint.filter((t) => this.map.kindAt(t) === TileKind.Tree).length;
  }

  /** `CancelBuilding { buildingId }`: "planned or constructing". */
  cancel(cmd: Command): CommandResult {
    const id = cmd['buildingId'];
    const b = typeof id === 'number' ? this.get(id) : undefined;
    if (b === undefined) return reject('not_found');
    // A wreck (14 § Wrecks) was never planned: it is taken apart, not cancelled.
    if (b.state === 'built' || b.state === 'ruined') return reject('not_cancellable');
    this.remove(id as EntityId);
    return OK;
  }

  /**
   * `DeconstructBuilding { buildingId }`: "built or a wreck; not the hearth while dwarves live" (a
   * hearth's wreck is not the fortress's hearth, 14 § Wrecks). A construction gets 03's `remove`
   * designation; any other building a `deconstruct` job.
   */
  deconstruct(cmd: Command): CommandResult {
    const id = cmd['buildingId'];
    const b = typeof id === 'number' ? this.get(id) : undefined;
    if (b === undefined) return reject('not_found');
    if (b.state !== 'built' && b.state !== 'ruined') return reject('precondition_failed');
    const row = this.row(b.type);
    if (row.tags.includes('hearth') && b.state === 'built' && this.host.dwarvesAlive()) return reject('hearth_is_home');
    // 18 § Great beasts, By night: the troll under its heap is out of it at dusk.
    const under = (b.settings['under'] as EntityId | undefined) ?? 0;
    if (under !== 0 && this.host.entities.alive(under) && !this.host.entities.has(under, C.Position)) return reject('under_it');
    const priority = (b.settings['priority'] as number | undefined) ?? PRIORITY_DEFAULT;
    if (row.category === 'construction') {
      for (const t of b.footprint) this.host.services.terrain.setDesignation(t, Designation.Remove, priority);
      return OK;
    }
    this.write(id as EntityId, { settings: { ...b.settings, deconstruct: true } });
    this.addPending(id as EntityId);
    return OK;
  }

  /** `SetBuildingPriority { buildingId, priority }`: "planned". */
  setPriority(cmd: Command): CommandResult {
    const id = cmd['buildingId'];
    const b = typeof id === 'number' ? this.get(id) : undefined;
    if (b === undefined) return reject('not_found');
    if (b.state !== 'planned') return reject('precondition_failed');
    const p = cmd['priority'];
    if (typeof p !== 'number' || !Number.isInteger(p) || p < PRIORITY_MIN || p > PRIORITY_MAX) return reject('out_of_range');
    this.write(id as EntityId, { settings: { ...b.settings, priority: p } });
    const jobs = this.host.services.jobs;
    const job = this.jobIdOf(buildKey(id as EntityId));
    if (job !== 0) jobs.setPriority?.(job, p);
    return OK;
  }

  private jobIdOf(key: string): number {
    return this.host.jobIdByKey(key);
  }

  private addPending(id: EntityId): void {
    if (!this.pending.includes(id)) {
      this.pending.push(id);
      this.pending.sort((a, b) => a - b);
    }
  }

  /** Take a building away: its tiles, its jobs, `BuildingRemoved { id, buildingType, value }`. */
  remove(id: EntityId): void {
    const b = this.get(id);
    if (b === undefined) return;
    const row = this.row(b.type);
    const jobs = this.host.services.jobs;
    for (const key of [buildKey(id), deconstructKey(id)]) {
      const job = this.jobIdOf(key);
      if (job !== 0) jobs.cancel(job, 'target_invalid');
    }
    // A link half made goes with either end of it, and the mechanism already fitted lies there again.
    for (const { id: job, material } of this.host.linkJobs?.(id) ?? []) {
      jobs.cancel(job, 'target_invalid');
      const mechanism = this.itemIndex.get('mechanism');
      if (material !== undefined && mechanism !== undefined) this.host.services.spawn.item(mechanism, material, this.anchorOf(b), 1);
    }
    for (const t of b.footprint) {
      // 14 § Placement: a floor construction under the building holds its tile again.
      const under = this.covered.get(t);
      if (under === id) this.covered.delete(t);
      if (this.map.buildingAtTile(t) !== id) continue;
      this.covered.delete(t);
      this.map.setBuildingAt(t, under !== undefined && under !== id && this.get(under)?.state === 'built' ? under : 0);
    }
    // 04: a floodgate, a raised bridge or a locked hatch taken down lets what it kept back go on.
    if (b.state === 'built' && row.tags.some((t) => t === 'blocks_fluid' || t === 'hatch')) this.host.services.terrain.openedWay?.(b.footprint);
    this.unmarkFelling(b);
    const value = this.wealthOf(b);
    // A linked furniture item returns to the ground (14 § Placement); a building's own container
    // (the wagon) leaves its contents where it stood.
    const anchor = this.anchorOf(b);
    const mechanism = this.itemIndex.get('mechanism');
    for (const peerId of b.linkedIds) {
      const peer = this.get(peerId);
      if (peer === undefined) continue;
      const ownMaterials = (b.settings['linkMaterials'] as [EntityId, number][] | undefined) ?? [];
      const peerMaterials = (peer.settings['linkMaterials'] as [EntityId, number][] | undefined) ?? [];
      const material = ownMaterials.find(([target]) => target === peerId)?.[1] ??
        peerMaterials.find(([target]) => target === id)?.[1];
      if (material !== undefined && mechanism !== undefined) this.host.services.spawn.item(mechanism, material, anchor, 1);
      this.write(peerId, { linkedIds: peer.linkedIds.filter((linked) => linked !== id),
        settings: { ...peer.settings, linkMaterials: peerMaterials.filter(([target]) => target !== id) } });
    }
    if (b.itemId !== 0) this.host.services.items?.uninstall?.(b.itemId, anchor);
    // 14 § Building wants: what the building held drops on its tile, unflagged.
    for (const it of this.heldOf(b)) this.host.services.items?.uninstall?.(it, anchor);
    if (b.state === 'built' && row.tags.includes('bridge')) {
      for (const tile of (b.settings['openTiles'] as TileIndex[] | undefined) ?? []) {
        if (this.map.kindAt(tile) === TileKind.Floor) this.host.services.terrain.setKind(tile, TileKind.Open, 0);
      }
    }
    const held = this.host.entities.get(id, C.Container);
    if (held !== undefined) for (const it of held.contents.slice()) this.host.services.items?.dropAt(it, anchor);
    this.noteSpecial(id, row, false);
    if (b.state === 'built') this.onFootprintChanged(b.footprint);
    const at = this.pending.indexOf(id);
    if (at >= 0) this.pending.splice(at, 1);
    if (this.nextHearthId === id) this.nextHearthId = 0;
    // The old hearth gone before its embers were fetched: the new one is lit as a first one is.
    const orphan = this.hearthId === id;
    if (orphan) this.hearthId = 0;
    this.host.entities.destroy(id);
    if (orphan) {
      const next = this.coldHearth();
      this.lightNext();
      if (next !== 0) this.host.emit({ type: 'HearthLit', id: next });
    }
    this.host.emit({ type: 'BuildingRemoved', id, buildingType: row.id, value });
  }

  // ---------- the job producer ----------

  /** The `buildings` producer: a job for every planned building and every pending deconstruction. */
  producer(): JobProducer {
    return {
      id: 'buildings',
      produce: (ctx: TickContext, sink) => this.produce(ctx, sink as BuildSink | undefined),
      onComplete: (job, ctx) => this.onComplete(job as JobLike, ctx),
      canComplete: (job) => this.canComplete(job as JobLike),
      workCentiTicks: (job) => {
        const t = (job as JobLike).data['buildTicks'];
        if (typeof t !== 'number') return undefined;
        const clear = (job as JobLike).data['clearTicks'];
        return (t + (typeof clear === 'number' ? clear : 0)) * 100;
      },
      onWorkTick: (job, done, required) => this.onWorkTick(job as JobLike, done, required),
      extraStandTiles: (job) => this.extraStandTiles(job as JobLike),
      finishingStands: (job, stands) => this.finishingStands(job as JobLike, stands),
      waitsOff: (_job, tile) => this.toBeShut(tile),
      completeWait: (job) => (this.creatureInWay(job as JobLike) ? { ticks: BUILD_WAIT_TICKS, reason: 'in_the_way' } : undefined),
      blockHolds: (job) => this.creatureInWay(job as JobLike),
      onJobEvent: (event) => {
        if (event.type === 'JobClaimed' && event['jobType'] === 'build') {
          const id = event['target'] as EntityId;
          const b = this.get(id);
          if (b !== undefined && b.state === 'planned') this.write(id, { state: 'constructing' });
        } else if (event.type === 'JobCancelled') {
          // A take-apart job the player cancels takes its building's mark with it (11 § Cancellation).
          const doomed = event['reason'] === 'player' && event['jobType'] === 'deconstruct' ? this.get(event['target'] as EntityId) : undefined;
          if (doomed !== undefined) {
            const { deconstruct: _mark, ...settings } = doomed.settings;
            this.write(event['target'] as EntityId, { settings });
          }
          // A cancelled job whose building still stands is made again.
          for (const id of this.all()) {
            const b = this.get(id) as Building;
            if (b.state === 'planned' || b.state === 'constructing' || b.settings['deconstruct'] === true) this.addPending(id);
          }
        }
      },
    };
  }

  /**
   * 14 § Constructions: a down or up/down stair built on an open tile over a stair is also built
   * from the stair under it, its builder reaching up, so a stairwell whose upper levels a blast
   * opened, with no floor left beside them, is built again from below, level by level.
   */
  private extraStandTiles(job: JobLike): readonly TileIndex[] {
    const id = job.data['building'];
    const b = typeof id === 'number' ? this.get(id) : undefined;
    if (b === undefined || job.key !== buildKey(id as EntityId) || onRuleOf(this.row(b.type).id) !== 'floor_over_open' || this.map.kindAt(b.origin) !== TileKind.Open) return [];
    const below = this.map.below(b.origin);
    if (below < 0) return [];
    const k = this.map.kindAt(below);
    return k === TileKind.StairsUp || k === TileKind.StairsDown || k === TileKind.StairsUpDown ? [below] : [];
  }

  /**
   * 14 § Placement: a build that shuts its tiles (a wall, a coffin, a statue) is finished from a side that keeps
   * the way home, to the hearth or, with none, the wagon. Where the stands beside the anchor are all on the
   * wrong side (a wide building), the tiles round the footprint on the right one. Undefined when any stand will do.
   */
  private finishingStands(job: JobLike, stands: readonly TileIndex[]): readonly TileIndex[] | undefined {
    const id = job.data['building'];
    const b = typeof id === 'number' ? this.get(id) : undefined;
    const { searchSteps, regionOf } = this.host;
    if (b === undefined || stands.length === 0 || searchSteps === undefined || regionOf === undefined || job.key !== buildKey(id as EntityId)) return undefined;
    const row = this.row(b.type);
    const shut = new Set(b.footprint.filter((tile) => this.sealsTile(b, row, tile)));
    if (shut.size === 0) return undefined;
    // A builder on a tile that closes steps off it as it is done, and is judged by where that puts it.
    const ends = new Map<TileIndex, TileIndex>();
    for (const t of stands) {
      const end = shut.has(t) ? this.stepOffTile(b, t) : t;
      if (end >= 0) ends.set(t, end);
    }
    const region = regionOf(stands[0] as TileIndex);
    const round = new Set(ends.values());
    for (const t of shut) for (const n of this.map.neighbors8(t)) if (!shut.has(n) && this.host.walkable(n) && regionOf(n) === region) round.add(n);
    const tiles = [...round].sort((x, y) => x - y);
    const home = this.get(this.hearthId) ?? this.get(this.byType('wagon')[0] ?? 0);
    const doorstep = (home?.footprint ?? []).flatMap((t) => hearthDoorstep(this.map, t, (i) => this.host.walkable(i)));
    const kept = tilesWithWayHome(this.map, tiles, shut, new Set(doorstep), searchSteps());
    if (kept === null) return undefined;
    const good = stands.filter((t) => kept.has(ends.get(t) ?? -1));
    return good.length > 0 ? good : [...kept];
  }

  private produce(ctx: TickContext, sink?: BuildSink): void {
    this.leaveByNameLate(ctx, sink);
    if (this.pending.length === 0) return;
    const jobs = ctx.jobs;
    const waiting: EntityId[] = [];
    for (const id of this.pending.splice(0)) {
      const b = this.get(id);
      if (b === undefined) continue;
      const row = this.row(b.type);
      const priority = (b.settings['priority'] as number | undefined) ?? PRIORITY_DEFAULT;
      const anchor = this.anchorOf(b);
      const material = (b.settings['materialChoice'] as number | undefined) ?? 0;
      if (b.state === 'planned' || b.state === 'constructing') {
        const made = sink?.byKey(buildKey(id));
        if (made !== undefined || jobs.exists(buildKey(id))) {
          // 12 § Cloth kept for dressings: a build that kept off the cloth takes it again once it is spare,
          // while nothing is reserved for it; until then it is looked at each tick.
          if (row.tags.includes('memorial')) {
            // 14 § Burial, A name on a slab: which slabs a builder leaves lying is looked at each tick until one is taken.
            const idle = made !== undefined && made.workerId === 0 && made.inputs.every((input) => input.reserved.length === 0 && input.delivered.length === 0);
            const leaves = (made?.data['leaves'] as readonly EntityId[] | undefined) ?? [];
            if (idle && leaves.join() !== this.slabsToLeave(material).join()) sink?.cancelKey(buildKey(id), 'slab_changed');
            else waiting.push(id);
          } else if (made?.data['clothKept'] === true) {
            const idle = made.workerId === 0 && made.inputs.every((input) => input.reserved.length === 0 && input.delivered.length === 0);
            if (idle && !this.keepCloth(ctx, b, this.inputsFor(row, b.footprint.length, material, isOfBlocks(b)))) sink?.cancelKey(buildKey(id), 'cloth_spare');
            else waiting.push(id);
          } else if (made?.data['takesKept'] === true) {
            // 12 § Cloth kept for dressings, Let go: a build that is to leave the kept cloth again.
            const idle = made.workerId === 0 && made.inputs.every((input) => input.reserved.length === 0 && input.delivered.length === 0);
            if (idle && b.settings['takesKept'] !== true) sink?.cancelKey(buildKey(id), 'kept_cloth');
            else waiting.push(id);
          } else if (made?.data['piece'] === true) {
            // § Placement 2: the piece it was to be built of is no longer to be had: any other does.
            const idle = made.workerId === 0 && made.inputs.every((input) => input.reserved.length === 0 && input.delivered.length === 0);
            if (idle && this.chosenItem(b) === 0) sink?.cancelKey(buildKey(id), 'piece_gone');
            else waiting.push(id);
          }
          continue;
        }
        if (this.awaitsSupport(b, row) || this.treesStanding(b) > 0) { waiting.push(id); continue; }
        const inputs = this.inputsFor(row, b.footprint.length, material, isOfBlocks(b), this.chosenItem(b));
        // 14 § Cages: a Cage of any creature leaves those that others are planned with.
        if (row.tags.includes('cage') && b.settings['cageId'] === undefined) {
          const pledged = this.pledgedCages();
          if (pledged.length > 0) for (const input of inputs) input.filter['excludeIds'] = pledged;
        }
        const clothKept = this.keepCloth(ctx, b, inputs);
        this.leaveByName(ctx, inputs);
        const leaves = row.tags.includes('memorial') ? this.slabsToLeave(material) : [];
        for (const input of leaves.length > 0 ? inputs : []) input.filter['excludeIds'] = leaves;
        const piece = typeof b.settings['pieceId'] === 'number' && this.chosenItem(b) !== 0;
        if (clothKept || b.settings['takesKept'] === true || piece || row.tags.includes('memorial')) waiting.push(id);
        const plants = b.footprint.filter((t) => isClearablePlant(this.map.kindAt(t))).length;
        jobs.create(buildKey(id), {
          type: 'build',
          target: { kind: 'building', ref: id },
          workTile: standsAt(row.id, this.map, b.origin) ? 'at' : 'adjacent',
          priority,
          inputs,
          data: {
            building: id,
            anchorTile: anchor,
            labor: this.laborFor(row, material),
            // 14 § Beds: a pallet is laid by any hauler with no skill (no speed from `building`, no xp).
            ...(row.labor === 'hauling' ? { skill: '' } : {}),
            buildTicks: buildTicksOf(row, isOfBlocks(b)) * (row.tags.includes('bridge') ? b.footprint.length : 1),
            inputUnits: inputs.some((i) => i.count > 1),
            ...(plants > 0 ? { clearTicks: plants * CLEAR_PLANT_TICKS } : {}),
            ...(clothKept ? { clothKept: true } : {}),
            ...(b.settings['takesKept'] === true ? { takesKept: true } : {}),
            ...(piece ? { piece: true } : {}),
            ...(leaves.length > 0 ? { leaves } : {}),
          },
        });
      } else if (b.settings['deconstruct'] === true) {
        if (jobs.exists(deconstructKey(id))) continue;
        jobs.create(deconstructKey(id), {
          type: 'deconstruct',
          target: { kind: 'building', ref: id },
          workTile: 'adjacent',
          priority,
          data: { building: id, anchorTile: anchor, labor: this.laborFor(row, b.material), ...(row.labor === 'hauling' ? { skill: '' } : {}), buildTicks: Math.floor(buildTicksOf(row, isOfBlocks(b)) * (row.tags.includes('bridge') ? b.footprint.length : 1) / 2) },
        });
      }
    }
    // A span's unheld floors, and a site whose trees still stand, wait in the list and are looked at again each tick.
    for (const id of waiting) this.addPending(id);
  }

  /**
   * 14 § Placement: a footprint tile a walker cannot stand on once the building is built (a wall or
   * fortification's tile; a piece of furniture, a hearth or a rack that is not passable; a workshop's
   * impassable tiles). A door, a hatch, a floodgate and a bridge block only by their state, so not here.
   */
  private sealsTile(b: Building, row: BuildingRow, tile: TileIndex): boolean {
    if (row.category === 'construction') {
      const kind = CONSTRUCTION_KIND[row.id];
      return kind === TileKind.Wall || kind === TileKind.Fortification;
    }
    if (row.tags.some((tag) => tag === 'door' || tag === 'hatch' || tag === 'floodgate' || tag === 'bridge')) return false;
    if (row.passable === false) return true;
    return row.impassableTiles !== undefined && row.impassableTiles.includes(b.footprint.indexOf(tile));
  }

  /**
   * Plan clearance before consuming inputs: a building may not shut in the loose ground items left on a
   * tile it makes impassable (T-216 walls; T-910 every building). `keep` is a furniture item to link.
   */
  private sealedItemMoves(b: Building, delivered: readonly EntityId[], take?: ReadonlyMap<EntityId, number>, keep: EntityId = 0): readonly [EntityId, TileIndex][] | null {
    const row = this.row(b.type);
    const sealed = b.footprint.filter((tile) => this.sealsTile(b, row, tile));
    if (sealed.length === 0) return [];
    const consumed = new Map<EntityId, number>();
    for (const id of delivered) consumed.set(id, (consumed.get(id) ?? 0) + (take?.get(id) ?? 1));
    const moves: [EntityId, TileIndex][] = [];
    for (const tile of sealed) {
      const remaining = this.host.itemsAt(tile).filter((id) => id !== keep &&
        (this.host.entities.get(id, C.Item)?.count ?? 0) > (consumed.get(id) ?? 0));
      if (remaining.length === 0) continue;
      const beside = (tiles: readonly TileIndex[]): TileIndex | undefined => tiles.flatMap((t) => this.map.neighbors8(t)).filter((at) =>
        !sealed.includes(at) && isSolidBottomed(this.map.kindAt(at)) && this.host.walkable(at))
        .sort((a, other) => a - other)[0];
      // The middle of a wide building has no tile of its own beside it: what lies there goes beside the building.
      const destination = beside([tile]) ?? beside(sealed);
      if (destination === undefined) return null;
      for (const id of remaining) moves.push([id, destination]);
    }
    return moves;
  }

  private buildInputs(job: JobLike): { delivered: EntityId[]; take: Map<EntityId, number> } {
    const delivered: EntityId[] = [];
    const take = new Map<EntityId, number>();
    for (const input of job.inputs) {
      let remaining = input.count;
      for (const it of input.delivered) {
        delivered.push(it);
        if (remaining > 0) {
          const stackCount = this.host.entities.get(it, C.Item)?.count ?? 1;
          const units = Math.min(remaining, stackCount);
          take.set(it, units);
          remaining -= units;
        }
      }
    }
    return { delivered, take };
  }

  /** 14 § Placement step 4: the first of a build's work uproots the plants on its footprint. */
  private onWorkTick(job: JobLike, done: number, required: number): void {
    const id = job.data['building'];
    const clear = job.data['clearTicks'];
    const build = job.data['buildTicks'];
    if (typeof id !== 'number' || typeof clear !== 'number' || typeof build !== 'number') return;
    if (done * (clear + build) < required * clear) return;
    const b = this.get(id);
    if (b !== undefined) this.clearPlants(b);
  }

  private clearPlants(b: Building): void {
    for (const t of b.footprint) {
      if (isClearablePlant(this.map.kindAt(t))) this.host.services.terrain.clearPlant?.(t, this.host.shrubReady(t));
    }
  }

  /**
   * Whether a wall or a fortification is still to stand on this tile. Two builders side by side in a line of walls,
   * each on the tile of the other's, once waited for one another until one of them went to bed.
   */
  private toBeShut(tile: TileIndex): boolean {
    const b = this.get(this.map.buildingAtTile(tile));
    if (b === undefined || b.state === 'built') return false;
    const row = this.row(b.type);
    return row.category === 'construction' && this.sealsTile(b, row, tile);
  }

  /**
   * A wall or a fortification, which a walker cannot stand on, waits for creatures (T-835: one finished
   * under a dwarf left it standing in it); every building waits for space to clear the leftover items
   * on the tiles it makes impassable (T-216, T-910).
   */
  private canComplete(job: JobLike): boolean {
    const id = job.data['building'];
    if (typeof id !== 'number' || !job.key.startsWith('build:')) return true;
    const b = this.get(id);
    if (b === undefined) return true;
    if (this.creatureInWay(job)) return false;
    const { delivered, take } = this.buildInputs(job);
    return this.sealedItemMoves(b, delivered, take) !== null;
  }

  /** Whether a creature stands where a wall or a fortification is to be: one of a caravan at the depot stays for days. */
  private creatureInWay(job: JobLike): boolean {
    const id = job.data['building'];
    const b = typeof id === 'number' && job.key.startsWith('build:') ? this.get(id) : undefined;
    if (b === undefined) return false;
    const kind = CONSTRUCTION_KIND[this.row(b.type).id];
    return (kind === TileKind.Wall || kind === TileKind.Fortification) && b.footprint.some((t) => this.host.creaturesAt(t).length !== 0);
  }

  private onComplete(job: JobLike, _ctx: TickContext): void {
    if (job.key.startsWith('link_mechanism:')) {
      const sourceId = job.data['sourceId'];
      const targetId = job.data['targetId'];
      if (typeof sourceId !== 'number' || typeof targetId !== 'number') return;
      const source = this.get(sourceId);
      const target = this.get(targetId);
      if (source?.state !== 'built' || target?.state !== 'built') return;
      if (job.data['stage'] === 'target') {
        const item = job.inputs[0]?.delivered[0];
        if (item === undefined) return;
        const material = this.host.entities.get(item, C.Item)?.material;
        if (material === undefined) return;
        _ctx.world.services.items?.consume(item, 1);
        _ctx.jobs.create(linkKey(sourceId, targetId, 'source'), {
          type: 'link_mechanism', target: { kind: 'building', ref: sourceId }, workTile: 'adjacent',
          data: { sourceId, targetId, stage: 'source', material, anchorTile: this.anchorOf(source), labor: 'mechanics', buildTicks: LINK_WORK_TICKS },
        });
      } else if (job.data['stage'] === 'source') {
        const material = job.data['material'];
        const materials = (source.settings['linkMaterials'] as [EntityId, number][] | undefined) ?? [];
        const nextMaterials: [EntityId, number][] = typeof material === 'number' ? [...materials, [targetId, material]] : materials;
        this.write(sourceId, { linkedIds: [...source.linkedIds, targetId].sort((a, b) => a - b),
          settings: { ...source.settings, linkMaterials: nextMaterials.sort((a, b) => a[0] - b[0]) } });
        this.write(targetId, { linkedIds: [...target.linkedIds, sourceId].sort((a, b) => a - b) });
      }
      return;
    }
    const id = job.data['building'];
    if (typeof id !== 'number' || this.get(id) === undefined) return;
    if (job.key.startsWith('build:')) {
      const { delivered, take } = this.buildInputs(job);
      this.complete(id, delivered, 0, 0, take);
    } else if (job.key.startsWith('deconstruct:')) {
      this.dismantle(id);
    }
  }

  /**
   * Build completion: consume the inputs (one unit of each delivered stack, or units from `take`;
   * D-073, Decision F-01c, D-154; a trap's load is installed, not consumed), `built`, the tile change of a construction,
   * `BuildingCompleted { id, buildingType, value }`. A piece of furniture *links* its item instead
   * (`Building.itemId`, 14 § Placement): the item leaves the map as `Installed` and gives the
   * building its material (D-074). With no delivered inputs (`TestWorld.build`), `linked` names the
   * furniture item to link (else one is made), and `material` and the first alternative of each
   * input stand in for the rest.
   */
  complete(id: EntityId, delivered: readonly EntityId[], material: number, linked: EntityId = 0, take?: ReadonlyMap<EntityId, number>): void {
    const b = this.get(id) as Building;
    const row = this.row(b.type);
    this.clearPlants(b);
    const moves = this.sealedItemMoves(b, delivered, take, delivered.length === 0 ? linked : 0);
    if (moves === null) return;
    const items = this.host.services.items;
    const used: { type: string; material: number }[] = [];
    const furniture = linksItem(row);
    const trap = row.tags.some((tag) => tag.startsWith('trap:'));
    const trapLoaded: EntityId[] = [];
    let itemId: EntityId = 0;
    for (let index = 0; index < delivered.length; index += 1) {
      const it = delivered[index] as EntityId;
      const rec = this.host.entities.get(it, C.Item);
      if (rec === undefined) continue;
      if (furniture && itemId === 0) {
        itemId = it;
        continue;
      }
      const units = take?.get(it) ?? 1;
      if (units <= 0) continue;
      if (trap && index > 0) {
        const payload = rec.count > units ? (items?.split(it, units) ?? it) : it;
        // 14 § Placement: a trap's load is installed, not consumed; 19 returns it on `BuildingRemoved`.
        items?.install?.(payload);
        trapLoaded.push(payload);
        continue;
      }
      for (let u = 0; u < units; u += 1) {
        used.push({ type: this.itemTypes[rec.type]?.id ?? '', material: rec.material });
      }
      items?.consume(it, units);
    }
    if (delivered.length === 0) {
      inputsOf(row, isOfBlocks(b)).forEach((input, k) => {
        const t = this.typesOf(input.match)[0];
        const n = input.count === 'tiles' ? b.footprint.length : input.count;
        if (furniture && k === 0) {
          itemId = linked !== 0 ? linked : t === undefined ? 0 : this.host.services.spawn.item(t, material, this.anchorOf(b), 1);
          return;
        }
        if (trap && k > 0 && t !== undefined) {
          for (let j = 0; j < n; j += 1) {
            const payload = this.host.services.spawn.item(t, material, this.anchorOf(b), 1);
            items?.install?.(payload);
            trapLoaded.push(payload);
          }
          return;
        }
        for (let j = 0; j < n && t !== undefined; j += 1) used.push({ type: this.itemTypes[t]?.id ?? '', material });
      });
    }
    for (const [item, destination] of moves) items?.dropAt(item, destination);
    const linkedRec = itemId === 0 ? undefined : this.host.entities.get(itemId, C.Item);
    if (linkedRec === undefined) itemId = 0;
    if (itemId !== 0) items?.install?.(itemId);
    const mat = linkedRec?.material ?? used[0]?.material ?? (material !== 0 ? material : b.material);
    // 14 § Carry the hearth: a new hearth stands cold till the embers of the old one are laid in it.
    const cold = id === this.nextHearthId;
    // 14 § Constructions: the floor it stands on over a room, given back when it goes (03 § Tile transitions, `remove`).
    const floor = CONSTRUCTION_KIND[row.id] === undefined ? -1 : this.floorOverRoom(b.origin);
    this.write(id, { state: cold ? 'ruined' : 'built', itemId, material: mat as Idx<'MaterialDef'>, settings: { ...b.settings, inputs: used, ...(floor >= 0 ? { floor } : {}), ...(cold ? { cold: 'waits' } : {}), ...(trap ? { trapLoaded } : {}), ...(row.tags.includes('cage') ? { occupantId: linkedRec?.occupantId ?? 0 } : {}) } });
    const kind = CONSTRUCTION_KIND[row.id];
    if (kind !== undefined) {
      const terrain = this.host.services.terrain;
      const flags = constructionFlags(row.id);
      for (const t of b.footprint) {
        terrain.setKind(t, kind, mat);
        if ((flags.clear & TileFlag.Grass) !== 0) terrain.setFlag(t, TileFlag.Grass, false);
        if ((flags.clear & TileFlag.Mud) !== 0) terrain.setFlag(t, TileFlag.Mud, false);
        // Setting `constructed` runs 03's support check (`03` § Support and collapse).
        terrain.setFlag(t, TileFlag.Constructed, true);
      }
    } else {
      if (row.tags.includes('bridge')) {
        for (const tile of (b.settings['openTiles'] as TileIndex[] | undefined) ?? []) {
          this.host.services.terrain.setKind(tile, TileKind.Floor, mat);
        }
      }
      for (const t of b.footprint) this.map.markChunkDirty(t, true, true);
    }
    const built = this.get(id);
    if (built === undefined) return;
    this.noteSpecial(id, row, true);
    this.onFootprintChanged(built.footprint);
    this.stepOffBlockedTiles(built);
    this.host.emit({ type: 'BuildingCompleted', id, buildingType: row.id, value: this.valueOf(built) });
    if (row.tags.includes('hearth') && !cold) this.host.emit({ type: 'HearthLit', id });
  }

  /**
   * 14 § Placement: a creature standing on a tile that the finished building makes impassable (a
   * forge's corner, where its builder may have worked) steps to the nearest passable tile beside the
   * footprint, ties by tile index, in the same tick.
   */
  private stepOffBlockedTiles(b: Building): void {
    const movement = this.host.services.movement;
    if (movement === null || movement === undefined) return;
    for (const tile of b.footprint) {
      if (!this.blocksMovementAt(tile, 'walker', undefined)) continue;
      const standing = this.host.creaturesAt(tile).slice();
      if (standing.length === 0) continue;
      const best = this.stepOffTile(b, tile);
      if (best < 0) continue;
      for (const creature of standing) movement.teleport(creature, best);
    }
  }

  /** The passable tile beside the footprint nearest to `tile`, ties by tile index; -1 for none. */
  private stepOffTile(b: Building, tile: TileIndex): TileIndex {
    const footprint = new Set(b.footprint);
    let best = -1;
    let bestD = Number.POSITIVE_INFINITY;
    for (const t of b.footprint) {
      for (const n of this.map.neighbors8(t)) {
        if (footprint.has(n) || !this.host.walkable(n)) continue;
        const d = Math.max(Math.abs(this.map.xOf(n) - this.map.xOf(tile)), Math.abs(this.map.yOf(n) - this.map.yOf(tile)));
        if (d < bestD || (d === bestD && n < best)) {
          best = n;
          bestD = d;
        }
      }
    }
    return best;
  }

  /**
   * `deconstruct` completion: "returns the material item(s)" at the anchor, and the building goes
   * (a linked furniture item returns through {@link remove}). The wagon yields `WAGON_LOGS` logs
   * (`02` § Arrival step 3) and leaves its contents on the ground.
   */
  private dismantle(id: EntityId): void {
    const b = this.get(id) as Building;
    const at = this.anchorOf(b);
    const all = (b.settings['inputs'] as { type: string; material: number }[] | undefined) ?? [];
    // 14 § Placement: a trap consumed only its mechanism, its first unit; its load returns through
    // 19's `BuildingRemoved`. A trap built in an older save kept its load here too: not returned twice.
    const inputs = this.row(b.type).tags.some((tag) => tag.startsWith('trap:')) ? all.slice(0, 1) : all;
    const spawn = this.host.services.spawn;
    for (const u of inputs) {
      const t = this.itemIndex.get(u.type);
      if (t !== undefined) spawn.item(t, u.material, at, 1);
    }
    const yields = b.settings['yields'] as { type: string; material: number; count: number } | undefined;
    if (yields !== undefined) {
      const t = this.itemIndex.get(yields.type);
      if (t !== undefined) spawn.item(t, yields.material, at, yields.count);
    }
    this.remove(id);
  }

  // ---------- special buildings ----------

  /** The depots and coffins lists of `BuildingsState` follow the built buildings. */
  private noteSpecial(id: EntityId, row: BuildingRow, built: boolean): void {
    const b = this.get(id);
    if (b?.state === 'built' && isLamp(row.id, this.materials[b.material]?.id)) {
      const centre = this.anchorOf(b);
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        const tile = this.map.offset(centre, dx, dy, 0);
        if (tile < 0) continue;
        const existing = this.lampLight.get(tile);
        if (built) {
          this.lampLight.set(tile, { count: (existing?.count ?? 0) + 1,
            baseLit: existing?.baseLit ?? this.map.hasFlag(tile, TileFlag.Lit) });
          this.host.services.terrain.setFlag(tile, TileFlag.Lit, true);
        } else if (existing !== undefined) {
          if (existing.count > 1) this.lampLight.set(tile, { ...existing, count: existing.count - 1 });
          else {
            this.lampLight.delete(tile);
            this.host.services.terrain.setFlag(tile, TileFlag.Lit, existing.baseLit);
          }
        }
      }
    }
    const lists: [string, EntityId[]][] = [
      ['depot', this.depots],
      ['coffin', this.coffins],
    ];
    for (const [tag, list] of lists) {
      if (!row.tags.includes(tag)) continue;
      const at = list.indexOf(id);
      if (built && at < 0) {
        list.push(id);
        list.sort((a, c) => a - c);
      } else if (!built && at >= 0) {
        list.splice(at, 1);
      }
    }
  }

  /**
   * `02` § Arrival step 3: "Place the wagon building (function tag `container`, capacity unlimited,
   * deconstructable, yields `WAGON_LOGS` logs)". Built at once around its centre, with its own
   * container (D-074); returns its id.
   */
  placeWagon(centre: TileIndex, logs: { type: string; material: number; count: number }): EntityId {
    const type = this.typeOf('wagon');
    const row = this.row(type);
    const map = this.map;
    const origin = map.offset(centre, -1, -1, 0);
    const tiles = origin < 0 ? null : this.footprint(row, origin, 0);
    if (tiles === null) throw new RangeError('buildings: the wagon does not fit around its centre');
    const number = this.nextNumber(type);
    const id = this.host.entities.create('building');
    this.host.entities.add(id, C.Building, {
      type: type as Idx<'BuildingDef'>,
      number,
      material: logs.material as Idx<'MaterialDef'>,
      state: 'built',
      origin,
      footprint: tiles,
      orientation: 0,
      itemId: 0,
      mode: '',
      linkedIds: [],
      ownerId: 0,
      settings: { priority: PRIORITY_DEFAULT, materialChoice: 0, inputs: [], yields: { ...logs } },
      toggled: false,
    });
    this.host.entities.add(id, C.Container, { contents: [], capacity: WAGON_CAPACITY, classId: 'wagon' });
    for (const t of tiles) map.setBuildingAt(t, id);
    for (const t of tiles) map.markChunkDirty(t, true, true);
    this.host.emit({ type: 'BuildingPlaced', id, buildingType: row.id, tiles: tiles.slice() });
    this.host.emit({ type: 'BuildingCompleted', id, buildingType: row.id, value: this.valueOf(this.get(id) as Building) });
    return id;
  }

  private materialNamed(id: string): number {
    const at = this.materials.findIndex((m) => m?.id === id);
    return at < 0 ? 0 : at;
  }

  /**
   * 18 § Great beasts, By night: what a troll leaves, the heap it sleeps under or itself in stone, built at once of
   * granite on `tile` or the nearest free floor beside it. Taken apart it gives `inputs` back; with no such floor they
   * lie on `tile` instead. A heap with somebody `under` it is not taken apart until they are out.
   */
  placeLeft(buildingType: string, tile: TileIndex, inputs: readonly string[], under: EntityId): EntityId {
    const type = this.typeOf(buildingType);
    const { map } = this;
    const material = this.materialNamed('granite');
    const things = inputs.map((id) => ({ type: id, material: id === 'raw_stone' ? material : (this.materialNamed(id) || material) }));
    const at = map.validIndex(tile) ? [tile, ...map.neighbors26(tile).filter((n) => map.zOf(n) === map.zOf(tile))].find((t) => map.kindAt(t) === TileKind.Floor && map.buildingAtTile(t) === 0) : undefined;
    if (type === 0 || at === undefined) {
      for (const u of things) this.host.services.spawn.item(this.itemIndex.get(u.type) ?? 0, u.material, tile, 1);
      return 0;
    }
    const number = this.nextNumber(type);
    const id = this.host.entities.create('building');
    this.host.entities.add(id, C.Building, {
      type: type as Idx<'BuildingDef'>,
      number,
      material: material as Idx<'MaterialDef'>,
      state: 'built',
      origin: at,
      footprint: [at],
      orientation: 0,
      itemId: 0,
      mode: '',
      linkedIds: [],
      ownerId: 0,
      settings: { priority: PRIORITY_DEFAULT, materialChoice: material, inputs: things, ...(under === 0 ? {} : { under }) },
      toggled: false,
    });
    map.setBuildingAt(at, id);
    map.markChunkDirty(at, true, true);
    this.host.emit({ type: 'BuildingPlaced', id, buildingType, tiles: [at] });
    this.onFootprintChanged([at]);
    // Nobody and nothing is shut in it: a dwarf may have stood hand to hand with the troll as the sun came up.
    const left = this.get(id) as Building;
    this.stepOffBlockedTiles(left);
    for (const [item, to] of this.sealedItemMoves(left, []) ?? []) this.host.services.items?.dropAt(item, to);
    this.host.emit({ type: 'BuildingCompleted', id, buildingType, value: this.valueOf(left) });
    return id;
  }

  /**
   * `02` § Ruins (T-690): a ruin's standing piece of furniture, built at once at arrival with its
   * linked item made anew (its type, material and weathered quality), where its footprint holds no
   * building and every tile passes its placement rule (a door's walls, a hatch's stairs, a bed's
   * floor) with nothing growing there; returns its id, or 0 where it no longer stands.
   */
  placeRuin(piece: { type: string; tile: TileIndex; orientation: number; item: number; material: number; quality: number }): EntityId {
    const type = this.typeOf(piece.type);
    if (type === 0 || !this.map.validIndex(piece.tile)) return 0;
    const row = this.row(type);
    if (!linksItem(row) || !Number.isInteger(piece.orientation) || piece.orientation < 0 || piece.orientation > 3) return 0;
    const tiles = this.footprint(row, piece.tile, piece.orientation);
    if (tiles === null) return 0;
    const rule = onRuleOf(row.id);
    for (const t of tiles) {
      if (this.map.buildingAtTile(t) !== 0 || isClearablePlant(this.map.kindAt(t)) || !onRuleHolds(this.map, rule, t, this.soilMaterial)) return 0;
    }
    const number = this.nextNumber(type);
    const id = this.host.entities.create('building');
    this.host.entities.add(id, C.Building, {
      type: type as Idx<'BuildingDef'>,
      number,
      material: piece.material as Idx<'MaterialDef'>,
      state: 'planned',
      origin: piece.tile,
      footprint: tiles,
      orientation: piece.orientation as Building['orientation'],
      itemId: 0,
      mode: row.tags.includes('door') || row.tags.includes('hatch') ? 'open' : '',
      linkedIds: [],
      ownerId: 0,
      settings: { priority: PRIORITY_DEFAULT, materialChoice: piece.material, inputs: [] },
      toggled: false,
    });
    for (const t of tiles) this.map.setBuildingAt(t, id);
    this.host.emit({ type: 'BuildingPlaced', id, buildingType: row.id, tiles: tiles.slice() });
    const linked = this.host.services.spawn.item(piece.item, piece.material, piece.tile, 1, piece.quality);
    this.complete(id, [], piece.material, linked);
    return id;
  }

  /**
   * `02` § Ruins (T-692), 14 § Wrecks: a ruin's workshop, hearth, depot or well, placed at arrival as
   * a wreck (`ruined`) holding the units it kept, where its footprint is in the map, holds no building
   * and no sapling or shrub, and every tile passes its placement rule; returns its id, or 0 where it
   * no longer stands. It is not built: no `BuildingCompleted`, no value, not the fortress's hearth.
   * T-695: its mechanisms and traps the same way (a drawbridge at its recorded size), and a trap with
   * `loaded` items stands armed instead ({@link placeArmedTrap}).
   */
  placeWreck(wreck: {
    type: string; tile: TileIndex; orientation: number; material: number; inputs: readonly { type: string; material: number }[];
    width?: number; height?: number; loaded?: readonly { type: string; material: number; quality: number }[];
  }): EntityId {
    const type = this.typeOf(wreck.type);
    if (type === 0 || !this.map.validIndex(wreck.tile) || this.materials[wreck.material] === undefined) return 0;
    const row = this.row(type);
    if (!Number.isInteger(wreck.orientation) || wreck.orientation < 0 || wreck.orientation > 3) return 0;
    const width = row.footprint.variable === undefined ? row.footprint.w : wreck.width ?? row.footprint.w;
    const height = row.footprint.variable === undefined ? row.footprint.h : wreck.height ?? row.footprint.h;
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > BRIDGE_MAX || height > BRIDGE_MAX) return 0;
    const tiles = this.footprint(row, wreck.tile, wreck.orientation, width, height);
    if (tiles === null) return 0;
    const rule = onRuleOf(row.id);
    for (const t of tiles) {
      if (this.map.buildingAtTile(t) !== 0 || isClearablePlant(this.map.kindAt(t)) || !onRuleHolds(this.map, rule, t, this.soilMaterial)) return 0;
    }
    if (wreck.loaded !== undefined && wreck.loaded.length > 0 && row.tags.some((tag) => tag.startsWith('trap:'))) {
      return this.placeArmedTrap(type, row, tiles, wreck.material, wreck.loaded);
    }
    const number = this.nextNumber(type);
    const id = this.host.entities.create('building');
    this.host.entities.add(id, C.Building, {
      type: type as Idx<'BuildingDef'>,
      number,
      material: wreck.material as Idx<'MaterialDef'>,
      state: 'ruined',
      origin: wreck.tile,
      footprint: tiles,
      orientation: wreck.orientation as Building['orientation'],
      itemId: 0,
      mode: '',
      linkedIds: [],
      ownerId: 0,
      settings: { priority: PRIORITY_DEFAULT, materialChoice: wreck.material, inputs: wreck.inputs.filter((u) => this.itemIndex.has(u.type)).map((u) => ({ type: u.type, material: u.material })) },
      toggled: false,
    });
    for (const t of tiles) this.map.setBuildingAt(t, id);
    for (const t of tiles) this.map.markChunkDirty(t, true, false);
    this.host.emit({ type: 'BuildingPlaced', id, buildingType: row.id, tiles: tiles.slice() });
    return id;
  }

  /**
   * `02` § Ruins (T-695), 14 § Wrecks: a ruin's trap still armed, built at once with its loaded items
   * made anew (their type, material and weathered quality) and installed, and one unit of its first
   * input (its mechanism) as what it was built of. Its mode is `anyone`: no faction owns it, and 19
   * springs it on every creature until the fortress sets its mode or takes it apart. It emits
   * `BuildingPlaced` and `BuildingCompleted`, so 19 registers it armed.
   */
  private placeArmedTrap(type: number, row: BuildingRow, tiles: TileIndex[], material: number, loaded: readonly { type: string; material: number; quality: number }[]): EntityId {
    const origin = tiles[0] as TileIndex;
    const first = this.typesOf(row.inputs[0]?.match ?? '')[0];
    const number = this.nextNumber(type);
    const id = this.host.entities.create('building');
    const trapLoaded: EntityId[] = [];
    for (const unit of loaded) {
      const t = this.itemIndex.get(unit.type);
      if (t === undefined || this.materials[unit.material] === undefined) continue;
      const item = this.host.services.spawn.item(t, unit.material, origin, 1, unit.quality);
      this.host.services.items?.install?.(item);
      trapLoaded.push(item);
    }
    this.host.entities.add(id, C.Building, {
      type: type as Idx<'BuildingDef'>,
      number,
      material: material as Idx<'MaterialDef'>,
      state: 'built',
      origin,
      footprint: tiles,
      orientation: 0,
      itemId: 0,
      mode: 'anyone',
      linkedIds: [],
      ownerId: 0,
      settings: { priority: PRIORITY_DEFAULT, materialChoice: material, inputs: first === undefined ? [] : [{ type: this.itemTypes[first]?.id ?? '', material }], trapLoaded },
      toggled: false,
    });
    for (const t of tiles) this.map.setBuildingAt(t, id);
    for (const t of tiles) this.map.markChunkDirty(t, true, true);
    this.host.emit({ type: 'BuildingPlaced', id, buildingType: row.id, tiles: tiles.slice() });
    this.onFootprintChanged(tiles);
    this.host.emit({ type: 'BuildingCompleted', id, buildingType: row.id, value: this.valueOf(this.get(id) as Building) });
    return id;
  }

  /**
   * The tile a building-held container's contents lie on, or -1: the wagon's centre for the wagon,
   * and the tile of the built furniture for its linked item (a hospital's chest).
   */
  holderTile(id: EntityId): TileIndex {
    const b = this.get(id);
    if (b !== undefined) return this.anchorOf(b);
    // The built furniture's tile by its linked item (the first in entity order), kept while no `Building` is written.
    const revision = this.host.entities.revision(C.Building);
    if (this.linkedTiles === null || this.linkedTiles.revision !== revision) {
      const byItem = new Map<EntityId, TileIndex>();
      for (const other of this.host.entities.with(C.Building)) {
        const furniture = this.get(other) as Building;
        if (furniture.state === 'built' && !byItem.has(furniture.itemId)) byItem.set(furniture.itemId, furniture.origin);
      }
      this.linkedTiles = { revision, byItem };
    }
    return this.linkedTiles.byItem.get(id) ?? -1;
  }

  /** `holderTile`'s furniture by linked item. Derived, never saved. */
  private linkedTiles: { readonly revision: number; readonly byItem: Map<EntityId, TileIndex> } | null = null;

  /** `SetDoorMode { buildingId, mode }` / `SetHatchMode { buildingId, mode }`: "building has the tag". */
  setMode(cmd: Command, tag: 'door' | 'hatch'): CommandResult {
    const id = cmd['buildingId'];
    const b = typeof id === 'number' ? this.get(id) : undefined;
    if (b === undefined) return reject('not_found');
    if (!this.row(b.type).tags.includes(tag)) return reject('no_tag');
    const mode = cmd['mode'];
    const modes: readonly string[] = tag === 'door' ? DOOR_MODES : HATCH_MODES;
    if (typeof mode !== 'string' || !modes.includes(mode)) return reject('bad_setting');
    if (mode === b.mode) return OK;
    const isHearth = this.host.alert() === 'hearth';
    // 19 § Hearth alert retreat: a door that stood `locked`, set to lock on the alert under a `hearth`
    // alert, keeps its lock as the alert's (to `calm`); one whose lock still waits on its doorway takes
    // the alert's when the doorway is clear. It has no grace to wait: nobody was let through it.
    const keepsLock = isHearth && b.mode === 'locked';
    // A mode set anew owes nothing to a foe who was at the door (§ Hearth alert retreat, A foe at the door).
    const { gaveUp: _gaveUp, carryIn: _carryIn, ...was } = b.settings;
    const settings = mode === 'lock_on_alert' && keepsLock
      ? { ...was, alertAt: null, outsideClearSince: null, alertLocked: tag === 'hatch' || b.settings['lockHeld'] === true, lockHeld: false }
      : mode === 'lock_on_alert'
      ? {
          ...was,
          alertAt: isHearth ? this.host.tick() : null,
          outsideClearSince: isHearth && this.outsideDoor(b, false).length === 0 ? this.host.tick() : null,
          alertLocked: false,
          lockHeld: false,
        }
      : { ...was, alertAt: null, outsideClearSince: null, alertLocked: false, lockHeld: tag === 'door' && mode === 'locked' && !this.occupied(b) };
    this.write(id as EntityId, { mode, settings });
    // "locking a door dirties its chunk" (22 § Connectivity).
    for (const t of b.footprint) this.map.markChunkDirty(t, true, true);
    this.host.emit({ type: 'BuildingStateChanged', id, state: mode });
    return OK;
  }

  /** A link is worked at the target, then the source, consuming one mechanism. The targets are {@link LINK_TARGET_TAGS}. */
  link(cmd: Command, ctx: TickContext): CommandResult {
    const sourceId = cmd['sourceId'];
    const targetId = cmd['targetId'];
    if (typeof sourceId !== 'number' || typeof targetId !== 'number') return reject('not_found');
    const source = this.get(sourceId);
    const target = this.get(targetId);
    if (source === undefined || target === undefined) return reject('not_found');
    const sourceTags = this.row(source.type).tags;
    const targetTags = this.row(target.type).tags;
    if (sourceId === targetId || source.state !== 'built' || target.state !== 'built' ||
      !sourceTags.some((tag) => tag === 'lever' || tag === 'plate') ||
      !targetTags.some((tag) => LINK_TARGET_TAGS.includes(tag))) return reject('not_linkable');
    if (source.linkedIds.includes(targetId) || ctx.jobs.exists(linkKey(sourceId, targetId, 'target')) ||
      ctx.jobs.exists(linkKey(sourceId, targetId, 'source'))) return reject('assigned');
    ctx.jobs.create(linkKey(sourceId, targetId, 'target'), {
      type: 'link_mechanism', target: { kind: 'building', ref: targetId }, workTile: 'adjacent',
      inputs: [{ filter: { types: this.typesOf('mechanism') }, count: 1 }],
      data: { sourceId, targetId, stage: 'target', anchorTile: this.anchorOf(target), labor: 'mechanics', buildTicks: LINK_WORK_TICKS },
    });
    return OK;
  }

  unlink(cmd: Command, ctx: TickContext): CommandResult {
    const sourceId = cmd['sourceId'];
    const targetId = cmd['targetId'];
    if (typeof sourceId !== 'number' || typeof targetId !== 'number') return reject('not_found');
    const source = this.get(sourceId);
    const target = this.get(targetId);
    if (source === undefined || target === undefined || !source.linkedIds.includes(targetId)) return reject('not_linkable');
    const materials = (source.settings['linkMaterials'] as [EntityId, number][] | undefined) ?? [];
    const material = materials.find(([id]) => id === targetId)?.[1];
    this.write(sourceId, { linkedIds: source.linkedIds.filter((id) => id !== targetId),
      settings: { ...source.settings, linkMaterials: materials.filter(([id]) => id !== targetId) } });
    this.write(targetId, { linkedIds: target.linkedIds.filter((id) => id !== sourceId) });
    const mechanism = this.itemIndex.get('mechanism');
    if (material !== undefined && mechanism !== undefined) ctx.world.services.spawn.item(mechanism, material, source.origin, 1);
    return OK;
  }

  /** 14 § Mechanisms: plate settings are data on the building; 19 evaluates them. */
  setPlateTrigger(cmd: Command): CommandResult {
    const id = cmd['plateId'];
    const b = typeof id === 'number' ? this.get(id) : undefined;
    if (b === undefined) return reject('not_found');
    if (!this.row(b.type).tags.includes('plate')) return reject('no_tag');
    const trigger = cmd['trigger'];
    if (typeof trigger !== 'object' || trigger === null) return reject('bad_setting');
    const value = trigger as Record<string, unknown>;
    if (value['kind'] === 'creatures') {
      if (typeof value['minSize'] !== 'number' || value['minSize'] < 0 || typeof value['includeFortress'] !== 'boolean') return reject('bad_setting');
    } else if (value['kind'] === 'water' || value['kind'] === 'magma') {
      const level = value['level'];
      if (typeof level !== 'number' || !Number.isInteger(level) || level < 1 || level > FLUID_MAX_LEVEL) return reject('out_of_range');
    } else return reject('bad_setting');
    this.write(id as EntityId, { settings: { ...b.settings, triggerOn: { ...value } } });
    return OK;
  }

  /**
   * 14 § Mechanisms, A pull: the state a pull of a lever sends to what it is linked to. What has a state goes to `on` (raised, locked, open floodgate, extended) unless all
   * of it is there already, then to `off`; a signal still on its way (`coming`) counts as arrived. With
   * nothing but cages, a pull opens those that hold a creature. Null when no state is to be turned.
   */
  leverTurn(source: Building, coming: (id: EntityId) => boolean | undefined): boolean | null {
    const states: boolean[] = [];
    let caged = false;
    for (const id of source.linkedIds) {
      const b = this.get(id);
      if (b === undefined || b.state !== 'built') continue;
      const tags = this.row(b.type).tags;
      if (tags.includes('door') || tags.includes('hatch')) states.push(coming(id) ?? (b.mode === 'locked' || this.doorLocked(b) || this.hatchLocked(b)));
      else if (tags.includes('floodgate') || tags.includes('bridge') || tags.includes('trap:spike')) states.push(coming(id) ?? b.toggled);
      else if (tags.includes('cage')) caged ||= Number(b.settings['occupantId'] ?? 0) !== 0;
    }
    if (states.length > 0) return !states.every((on) => on);
    return caged ? true : null;
  }

  /** Apply a pending trigger after 14's LINK_DELAY_TICKS queue matures. */
  applyMechanism(id: EntityId, on: boolean, ctx: TickContext, rng: RngStream): void {
    const b = this.get(id);
    if (b === undefined || b.state !== 'built') return;
    const tags = this.row(b.type).tags;
    let state = '';
    if (tags.includes('door') || tags.includes('hatch')) {
      this.write(id, {
        mode: on ? 'locked' : 'open',
        ...(tags.includes('door') ? { settings: { ...b.settings, lockHeld: on && !this.occupied(b) } } : {}),
      });
      state = on ? 'locked' : 'open';
    } else if (tags.includes('floodgate')) {
      this.write(id, { toggled: on });
      state = on ? 'open' : 'closed';
    } else if (tags.includes('bridge')) {
      if (b.toggled === on) return;
      this.write(id, { toggled: on });
      state = on ? 'raised' : 'lowered';
      const openTiles = (b.settings['openTiles'] as TileIndex[] | undefined) ?? [];
      for (const tile of openTiles) this.host.services.terrain.setKind(tile, on ? TileKind.Open : TileKind.Floor, on ? 0 : b.material);
      if (on) {
        const footprint = new Set(b.footprint);
        for (const tile of b.footprint) {
          const adjacent = this.map.neighbors8(tile).filter((next) => !footprint.has(next) && ctx.readers.pathing.passable(next, 'walker'));
          let shaftDepth = 0;
          let below = this.map.below(tile);
          while (below >= 0 && this.map.kindAt(below) === TileKind.Open) {
            shaftDepth += 1;
            below = this.map.below(below);
          }
          for (const creature of this.host.creaturesAt(tile)) {
            ctx.emit({ type: 'DamageDealt', defenderId: creature, attackerId: 0,
              part: rng.pick(BODY_SLOTS), damageType: 'blunt', amount: BRIDGE_CRUSH_DAMAGE });
            if (openTiles.includes(tile) && shaftDepth >= 3) this.host.services.movement?.fall(creature, ctx);
            else if (adjacent.length > 0) this.host.services.movement?.teleport(creature, rng.pick(adjacent));
            else if (this.map.kindAt(tile) === TileKind.Open) this.host.services.movement?.fall(creature, ctx);
            else killCreature(ctx, creature, 'bridge_crush');
          }
          for (const item of ctx.readers.entities.at(tile)) {
            if (this.host.entities.get(item, C.Item) !== undefined && adjacent.length > 0) {
              this.host.services.items?.dropAt(item, rng.pick(adjacent));
            }
          }
        }
      }
    } else if (tags.includes('trap:spike')) {
      this.write(id, { toggled: on });
      state = on ? 'extended' : 'retracted';
    } else if (tags.includes('cage') && on) {
      this.releaseCage({ type: 'ReleaseCage', cageBuildingId: id });
      return;
    } else if (tags.includes('trap:blast')) {
      // 19 § Trap kinds: any signal from its lever or plate sets a blast trap off; 19 fires it.
      this.host.emit({ type: 'MechanismToggled', id, newState: 'fired' });
      return;
    } else return;
    for (const tile of b.footprint) this.map.markChunkDirty(tile, true, true);
    this.host.emit({ type: 'BuildingStateChanged', id, state });
    this.host.emit({ type: 'MechanismToggled', id, newState: state });
  }

  releaseCage(cmd: Command): CommandResult {
    const id = cmd['cageBuildingId'];
    const b = typeof id === 'number' ? this.get(id) : undefined;
    if (b === undefined) return reject('not_found');
    if (!this.row(b.type).tags.includes('cage')) return reject('no_tag');
    const occupant = b.settings['occupantId'];
    if (typeof occupant !== 'number' || occupant === 0) return reject('precondition_failed');
    for (const tile of this.map.neighbors(b.origin)) {
      if (this.map.kindAt(tile) === TileKind.Floor && this.host.services.movement?.teleport(occupant, tile)) {
        this.write(id as EntityId, { settings: { ...b.settings, occupantId: 0 } });
        this.host.services.items?.setOccupant?.(b.itemId, 0);
        const creature = this.host.entities.get(occupant, C.Creature);
        if (creature !== undefined) this.host.entities.add(occupant, C.Creature, { ...creature, cagedIn: 0 });
        return OK;
      }
    }
    return reject('precondition_failed');
  }

  /**
   * `AlertChanged`: the `lock_on_alert` doors lock with a `hearth` alert and open only when it returns to `calm`
   * (14 § Doors and hatches, 19 § Hearth alert retreat). A `watchful` alert keeps the locks already taken and takes
   * no new one; a `hearth` alert raised again keeps them too, so raising the alert never opens the gate. The doors
   * the change keeps locked, or opens, are said once (`AlertLocksHeld`, `AlertLocksCleared`).
   */
  onAlertChanged(): void {
    const alert = this.host.alert();
    const isHearth = alert === 'hearth';
    this.alertHandled = alert;
    const held: EntityId[] = [];
    const cleared: EntityId[] = [];
    for (const id of this.all()) {
      const b = this.get(id) as Building;
      if (b.mode !== 'lock_on_alert') continue;
      // One that stands open for somebody brought in is the alert's as much as a locked one.
      const wasLocked = b.settings['alertLocked'] === true || b.settings['carryIn'] === true;
      if (wasLocked && alert === 'watchful') {
        held.push(id);
        this.write(id, { settings: { ...b.settings, alertAt: null, outsideClearSince: null, shutOutNoted: false } });
        continue;
      }
      const keep = wasLocked && isHearth;
      const { gaveUp, carryIn, ...was } = b.settings;
      if (wasLocked && alert === 'calm') cleared.push(id);
      const outside = isHearth && this.outsideDoor(b, false).length > 0;
      this.write(id, {
        settings: {
          ...was,
          ...(keep && gaveUp === true ? { gaveUp } : {}),
          ...(keep && carryIn === true ? { carryIn } : {}),
          alertAt: isHearth ? this.host.tick() : null,
          outsideClearSince: isHearth && !outside ? this.host.tick() : null,
          alertLocked: keep && carryIn !== true,
          shutOutNoted: false,
        },
      });
      const locked = isHearth && carryIn !== true && this.alertLockDue(this.get(id) as Building);
      if (locked && !keep) {
        this.write(id, { settings: { ...(this.get(id) as Building).settings, alertLocked: true } });
      }
      for (const t of b.footprint) this.map.markChunkDirty(t, true, true);
      this.host.emit({ type: 'BuildingStateChanged', id, state: locked ? 'locked' : 'open' });
    }
    const first = held[0] ?? cleared[0];
    if (first === undefined) return;
    const tile = (this.get(first) as Building).origin;
    this.host.emit(held.length > 0 ? { type: 'AlertLocksHeld', id: first, doors: held, tile } : { type: 'AlertLocksCleared', id: first, doors: cleared, tile });
  }

  /**
   * A door locked by hand or by a lever does not close on a creature in its doorway: it locks, and its
   * chunks are dirtied, on the first tick the doorway is clear (14 § Doors and hatches).
   */
  tickLockedDoors(): void {
    for (const id of this.all()) {
      const b = this.get(id) as Building;
      if (b.mode !== 'locked' || b.state !== 'built' || b.settings['lockHeld'] === true || !this.row(b.type).tags.includes('door')) continue;
      if (this.occupied(b)) continue;
      this.write(id, { settings: { ...b.settings, lockHeld: true } });
      for (const tile of b.footprint) this.map.markChunkDirty(tile, true, true);
      this.host.emit({ type: 'BuildingStateChanged', id, state: 'locked' });
    }
  }

  /** A creature stands in the building's doorway. */
  private occupied(b: Building): boolean {
    return b.footprint.some((t) => this.host.creaturesAt(t).length !== 0);
  }

  /**
   * The alert level whose `AlertChanged` 14 has handled (`onAlertChanged`). A new or loaded store takes the alert as it
   * stands (`alertAsHandled`); saved only while an alert waits to be heard (`alertUnheard`), as one raised in a pause
   * and saved there does: loaded, the doors once locked at once on every dwarf outside.
   */
  private alertHandled: string | null = null;

  /** A new or loaded store (the fortress's state is loaded before the systems'): the alert as it stands is handled. */
  alertAsHandled(handled: string = this.host.alert()): void {
    this.alertHandled = handled;
  }

  /** The level last handled, while an `AlertChanged` is still to come; or null. */
  alertUnheard(): string | null {
    return this.alertHandled === this.host.alert() ? null : this.alertHandled;
  }

  /**
   * A hearth door stays open while civilians pass, up to ALERT_LOCK_GRACE_TICKS. A `hearth` alert raised on 14's
   * tick is not looked at before its `AlertChanged` is handled, which starts the grace: the door tick comes before
   * the tick's events, and found every door with no grace yet, as one whose lock waits only on its doorway, and
   * locked it at once on every dwarf outside (one alert in ten, every alert at some script cadences).
   */
  tickAlertDoors(): void {
    this.tickCarryDoors();
    if (this.host.alert() !== 'hearth' || this.alertHandled !== 'hearth') return;
    let locking = false;
    for (const id of this.all()) {
      const b = this.get(id) as Building;
      if (DOOR_ARM() === 'again' && b.mode === 'lock_on_alert' && b.state === 'built' && b.settings['alertLocked'] === true && b.settings['gaveUp'] === true && typeof b.settings['alertAt'] === 'number' &&
        this.host.tick() - b.settings['alertAt'] < ALERT_LOCK_GRACE_TICKS && this.outsideDoor(b, true).some((i) => !isSenseless(this.host.entities, i))) {
        const near = foesAbout(this.host.entities, this.map, b.origin, ALERT_FOE_STEPS);
        if (near === null || this.foesBy(b, near, new Set(), ALERT_FOE_STEPS) === null) {
          const { gaveUp: _gaveUp, ...was } = b.settings;
          this.write(id, { settings: { ...was, alertLocked: false, outsideClearSince: null } });
          for (const tile of b.footprint) this.map.markChunkDirty(tile, true, true);
          this.host.emit({ type: 'BuildingStateChanged', id, state: 'open' });
          locking = true;
        }
        continue;
      }
      if (b.mode !== 'lock_on_alert' || b.state !== 'built' || b.settings['alertLocked'] === true || b.settings['carryIn'] === true) continue;
      const outside = this.outsideDoor(b, false).length > 0;
      const clearSince = outside ? null : (typeof b.settings['outsideClearSince'] === 'number' ? b.settings['outsideClearSince'] : this.host.tick());
      this.write(id, { settings: { ...b.settings, outsideClearSince: clearSince } });
      const updated = this.get(id) as Building;
      const due = this.alertLockDue(updated);
      const foes = due || !outside || DOOR_ARM() === 'base' || DOOR_ARM() === 'carry' ? null : this.foeAtDoor(updated);
      if (due || (foes !== null && (this.isHatch(updated) || !this.occupied(updated)))) {
        const left = foes === null ? [] : this.outsideDoor(updated, true);
        this.write(id, { settings: { ...updated.settings, alertLocked: true, ...(foes === null ? {} : { gaveUp: true }) } });
        for (const tile of b.footprint) this.map.markChunkDirty(tile, true, true);
        this.host.emit({ type: 'BuildingStateChanged', id, state: 'locked' });
        if (foes !== null) this.host.emit({ type: 'AlertDoorGaveUp', id, tile: b.origin, foes: foes.foes, steps: foes.steps, outside: left });
        locking = true;
      }
    }
    // The connectivity labels take a lock into account at the end of its tick: judge the next time.
    if (!locking) this.noteShutOut();
  }

  /** The tiles of the outer side of one of the alert's doors, one step from it: those the search found, else those the rules for a door it does not decide leave. */
  private outerTiles(door: Building): readonly TileIndex[] {
    const gate = this.alertGateSides(door)?.gates.get(door.origin);
    if (gate !== undefined) return gate.outer;
    const ends = this.gateEnds(door);
    if (ends === null) return this.map.neighbors(door.origin).filter((t) => this.map.hasFlag(t, TileFlag.Outdoor));
    const inner = this.fallbackInner(door);
    return inner.length === 0 ? [] : ends.filter((t) => t >= 0 && !inner.includes(t));
  }

  /**
   * 19 § Hearth alert retreat, *A foe at the door*: the foes for whom a door stops waiting, or null. One on his feet has `ALERT_FOE_STEPS`
   * steps or fewer to it, and fewer than every dwarf it waits for who comes on his own feet or in a comrade's arms.
   */
  private foeAtDoor(door: Building): FoesAtDoor | null {
    const { entities, searchSteps } = this.host; const within = DOOR_ARM() === 'five' ? 5 : ALERT_FOE_STEPS;
    const foes = searchSteps === undefined ? null : foesAbout(entities, this.map, door.origin, within);
    if (foes === null) return null;
    const waited = new Set(this.outsideDoor(door, true).filter((id) => !isSenseless(entities, id)).map((id) => {
      const p = entities.get(id, C.Position) as { x: number; y: number; z: number };
      return this.map.index(p.x, p.y, p.z);
    }));
    return this.foesBy(door, foes, waited, within);
  }

  /** One of the alert's doors, built, with its sides as the search found them; undefined when it found none. */
  private alertGate(id: EntityId): { readonly door: Building; readonly gate: GateSide; readonly layers: ReadonlyMap<TileIndex, number> } | undefined {
    const door = this.get(id);
    if (door === undefined || door.state !== 'built' || door.mode !== 'lock_on_alert') return undefined;
    const sides = this.alertGateSides();
    const gate = sides?.gates.get(door.origin);
    return sides === undefined || gate === undefined ? undefined : { door, gate, layers: sides.layers };
  }

  /** {@link BuildingsReader.withinDoor}. */
  withinDoor(id: EntityId, tile: TileIndex): boolean {
    const found = this.alertGate(id);
    const layer = found?.layers.get(tile);
    return found !== undefined && layer !== undefined && layer <= found.gate.layer;
  }

  /** {@link BuildingsReader.innerTile}. */
  innerTile(id: EntityId): TileIndex {
    return this.alertGate(id)?.gate.inner ?? -1;
  }

  /** {@link BuildingsReader.foesNearDoor}. */
  foesNearDoor(id: EntityId, waited: ReadonlySet<TileIndex>, within: number): FoesAtDoor | null {
    const found = this.alertGate(id);
    const foes = found === undefined ? null : foesAbout(this.host.entities, this.map, found.door.origin, within);
    return found === undefined || foes === null ? null : this.foesBy(found.door, foes, waited, within);
  }

  /** {@link BuildingsReader.lockedWay}: from region to region inward, through the nearest locked door whose outer side lies in each. */
  lockedWay(from: TileIndex): EntityId[] {
    const regionOf = this.host.regionOf;
    const hearth = this.get(this.hearthId);
    const sides = this.alertGateSides();
    if (regionOf === undefined || hearth === undefined || sides === undefined) return [];
    const home = new Set(hearthDoorstep(this.map, hearth.origin, (i) => this.host.walkable(i)).map(regionOf));
    home.delete(0);
    const shut = this.all().flatMap((id) => {
      const b = this.get(id) as Building;
      const gate = b.mode === 'lock_on_alert' && b.state === 'built' && b.settings['alertLocked'] === true ? sides.gates.get(b.origin) : undefined;
      return gate === undefined ? [] : [{ id, at: this.map.unpack(b.origin), gate }];
    });
    const out: EntityId[] = [];
    for (let tile = from; !home.has(regionOf(tile));) {
      const region = regionOf(tile);
      const here = this.map.unpack(tile);
      let next: (typeof shut)[number] | undefined;
      let nearest = Infinity;
      for (const s of shut) {
        if (region === 0 || out.includes(s.id) || !s.gate.outer.some((t) => regionOf(t) === region)) continue;
        const far = Math.max(Math.abs(s.at.x - here.x), Math.abs(s.at.y - here.y)) + Math.abs(s.at.z - here.z);
        if (far >= nearest) continue;
        nearest = far;
        next = s;
      }
      if (next === undefined) return [];
      out.push(next.id);
      tile = next.gate.inner;
    }
    return out;
  }

  /**
   * 16 § Squads, brought in: the alert's locked doors a squad's record names stand open for its wounded, and lock again once it
   * names them no more, a door when its doorway is clear.
   */
  private tickCarryDoors(): void {
    let named: Set<EntityId> | null = null;
    for (const squadId of this.host.entities.with(C.Squad)) {
      const doors = this.host.entities.get(squadId, C.Squad)?.carryIn?.doors;
      if (doors !== undefined) named = new Set([...(named ?? []), ...doors]);
    }
    if (named === null && !this.carryDoors) return;
    this.carryDoors = false;
    for (const id of this.all()) {
      const b = this.get(id) as Building;
      if (b.mode !== 'lock_on_alert' || b.state !== 'built') continue;
      const open = b.settings['carryIn'] === true;
      const wanted = named?.has(id) === true;
      if (open) this.carryDoors = true;
      if (open === wanted || (wanted && b.settings['alertLocked'] !== true) || (open && !this.isHatch(b) && this.occupied(b))) continue;
      const { carryIn: _carryIn, ...was } = b.settings;
      this.carryDoors ||= wanted;
      this.write(id, { settings: { ...was, alertLocked: !wanted, ...(wanted ? { carryIn: true } : {}) } });
      for (const tile of b.footprint) this.map.markChunkDirty(tile, true, true);
      this.host.emit({ type: 'BuildingStateChanged', id, state: wanted ? 'open' : 'locked' });
    }
  }

  /** Whether a door may stand open for somebody brought in: looked at once after a load, and while one does. Derived, never saved. */
  private carryDoors = true;

  /** {@link foesAtDoor} for a door as the alert's doors stand in {@link alertGateSides}' last search. */
  private foesBy(door: Building, foes: ReadonlyMap<TileIndex, number>, waited: ReadonlySet<TileIndex>, within: number): FoesAtDoor | null {
    const outer = this.outerTiles(door);
    const memo = this.gateMemo;
    return foesAtDoor(this.isHatch(door) ? -1 : door.origin, outer, memo?.shut ?? new Set(door.footprint), foes, waited,
      (i) => this.host.walkable(i), this.stepsPast(memo?.lids ?? new Set()), within);
  }

  /**
   * 14 § Doors and hatches: the fortress is shut out of its own gate when the alert has locked `lock_on_alert` doors and no
   * living fortress dwarf is in the walker region (connectivity label, the doors as they stand) of the inner side of
   * any of them. Said once per alert, in a line that names the locked doors. It runs on each buildings tick of a hearth
   * alert while a door is locked and unannounced: a pass over the doors and the fortress dwarves.
   */
  private noteShutOut(): void {
    const regionOf = this.host.regionOf;
    if (regionOf === undefined) return;
    const doors = this.all().filter((id) => {
      const b = this.get(id) as Building;
      return b.mode === 'lock_on_alert' && b.state === 'built' && b.settings['alertLocked'] === true;
    });
    const first = doors[0];
    if (first === undefined || doors.some((id) => (this.get(id) as Building).settings['shutOutNoted'] === true)) return;
    const inner = this.innerRegions(doors.map((id) => this.get(id) as Building), regionOf);
    if (inner.size === 0) return;
    const entities = this.host.entities;
    let dwarves = 0;
    for (const id of entities.with(C.Labors)) {
      if (entities.get(id, C.Creature)?.faction !== 'fortress') continue;
      const p = entities.get(id, C.Position);
      if (p === undefined) continue;
      dwarves += 1;
      const label = regionOf(this.map.index(p.x, p.y, p.z));
      // A dwarf in a region with an inner side, or on a tile with no region (a doorway), is not shut out.
      if (label === 0 || inner.has(label)) return;
    }
    if (dwarves === 0) return;
    for (const id of doors) this.write(id, { settings: { ...(this.get(id) as Building).settings, shutOutNoted: true } });
    this.host.emit({ type: 'FortressShutOut', id: first, doors, tile: (this.get(first) as Building).origin });
  }

  /**
   * The walker regions (labels as the locks leave them) of the inner sides of the locked alert doors `doors`, by
   * layers from the hearth's region: a door with exactly one side in a region reached so far has that side for its
   * inner side, and the region of its other side is reached in the next round (an airlock's outer door then has the
   * vestibule's). A door no round decides, with both sides in one region (a way round it) or neither reached, has
   * the inner side of {@link fallbackInner} (T-1473: the hearth's x and y alone took a courtyard gate's hillside for
   * its inside when the hall lay a level down beyond it). The hearth's own region is always among them: play-test 76
   * walled off the stair under a locked hatch, and a hall at its hearth was told to open up to the siege.
   */
  private innerRegions(doors: readonly Building[], regionOf: (i: TileIndex) => number): Set<number> {
    const map = this.map;
    const walkable = (i: TileIndex): boolean => this.host.walkable(i);
    const inner = new Set<number>();
    const undecided: Building[] = [];
    let rest: [Building, readonly number[]][] = [];
    for (const door of doors) {
      const ends = this.gateEnds(door);
      if (ends === null) undecided.push(door);
      else rest.push([door, ends.map((t) => (t >= 0 && walkable(t) ? regionOf(t) : 0))]);
    }
    const hearth = this.get(this.hearthId);
    const home = hearth === undefined ? 0 : (hearthDoorstep(map, hearth.origin, walkable).map(regionOf).find((label) => label !== 0) ?? 0);
    const reached = new Set<number>(home === 0 ? [] : [home]);
    while (rest.length > 0 && reached.size > 0) {
      const later: [Building, readonly number[]][] = [];
      const next: number[] = [];
      for (const entry of rest) {
        const [door, labels] = entry;
        const inside = labels.filter((label) => label !== 0 && reached.has(label));
        if (inside.length === 0) later.push(entry);
        else if (inside.length === labels.length) undecided.push(door);
        else {
          for (const label of inside) inner.add(label);
          next.push(...labels.filter((label) => !inside.includes(label)));
        }
      }
      if (later.length === rest.length) break;
      rest = later;
      for (const label of next) if (label !== 0) reached.add(label);
    }
    for (const [door] of rest) undecided.push(door);
    for (const door of undecided) for (const tile of this.fallbackInner(door)) {
      const label = regionOf(tile);
      if (label !== 0) inner.add(label);
    }
    // Whoever is with the hearth is in the hall, whatever doors the alert has locked elsewhere.
    if (home !== 0) inner.add(home);
    return inner;
  }

  /**
   * The passable tiles of a corridor door's inner side when the regions do not decide it: one step along its passage
   * toward the hearth when the hearth is on the door's level and off its line, else the indoor one when exactly one
   * of the two is indoors; none otherwise (a gate whose two sides are both outdoors, or both indoors, is not judged).
   * A hatch's, by the levels: {@link hatchInward}.
   */
  private fallbackInner(door: Building): TileIndex[] {
    const map = this.map;
    const tile = door.origin;
    if (this.isHatch(door)) {
      const inward = this.hatchInward(door);
      return inward === 0 ? [] : hatchEnds(map, tile, (t) => this.host.walkable(t)).filter((t) => (map.zOf(t) >= map.zOf(tile) ? 1 : -1) === inward);
    }
    const axis = corridorAxis(map, tile);
    if (axis === null) return [];
    const next = corridorEnds(map, tile, axis).filter((t) => t >= 0 && this.host.walkable(t));
    const hearth = this.get(this.hearthId);
    if (hearth !== undefined && map.zOf(hearth.origin) === map.zOf(tile)) {
      const at = axis === 'x' ? map.xOf(tile) : map.yOf(tile);
      const home = axis === 'x' ? map.xOf(hearth.origin) : map.yOf(hearth.origin);
      if (home !== at) return next.filter((t) => ((axis === 'x' ? map.xOf(t) : map.yOf(t)) - at) * (home - at) > 0);
    }
    const indoors = next.filter((t) => !map.hasFlag(t, TileFlag.Outdoor));
    return indoors.length === next.length ? [] : indoors;
  }

  /** Whether the building is a hatch: of the alert's doors, one laid flat. */
  private isHatch(b: Building): boolean {
    return this.row(b.type).tags.includes('hatch');
  }

  /** The tiles on either side of one of the alert's doors: along a door's corridor (null where it stands in none), or over and under a hatch. */
  private gateEnds(b: Building): readonly TileIndex[] | null {
    if (this.isHatch(b)) return hatchEnds(this.map, b.origin, (i) => this.host.walkable(i));
    const axis = corridorAxis(this.map, b.origin);
    return axis === null ? null : corridorEnds(this.map, b.origin, axis);
  }

  /**
   * Which way in is at a hatch whose sides the regions or the search do not decide: 1 up, where the hearth is on its
   * level or over it, -1 down, where it is under it; with no hearth, away from the one side that lies under the open sky; 0 for neither.
   */
  private hatchInward(hatch: Building): -1 | 0 | 1 {
    const map = this.map;
    const hearth = this.get(this.hearthId);
    if (hearth !== undefined) return map.zOf(hearth.origin) >= map.zOf(hatch.origin) ? 1 : -1;
    const over = map.hasFlag(hatch.origin, TileFlag.Outdoor);
    const under = map.hasFlag(map.below(hatch.origin), TileFlag.Outdoor);
    return over === under ? 0 : over ? -1 : 1;
  }

  /**
   * The sides of the alert's doors, `door` among them, from one search over the walker graph from the hearth with
   * those doors counted shut ({@link searchGateSides}); undefined with no hearth or no graph. Kept for the same doors
   * and hearth, for the tick and as long after it as nothing changes where a walker may go (`Map3D.wayWrites`): while the doors
   * of a large hall wait to lock, the same answer is asked for forty times. Derived, never saved, and a game loaded between ticks searches afresh.
   */
  private alertGateSides(door?: Building): GateSides | undefined {
    const hearth = this.get(this.hearthId);
    if (hearth === undefined || this.host.searchSteps === undefined) return undefined;
    const map = this.map;
    // A door shuts its tile, a hatch the step through it.
    const shut = new Set<TileIndex>();
    const lids = new Set<TileIndex>();
    const gates = new Map<TileIndex, Building>();
    const add = (b: Building): void => {
      for (const t of b.footprint) {
        (this.isHatch(b) ? lids : shut).add(t);
        gates.set(t, b);
      }
    };
    if (door !== undefined) add(door);
    for (const id of this.all()) {
      const b = this.get(id) as Building;
      if (b.mode === 'lock_on_alert' && b.state === 'built') add(b);
    }
    const tick = this.host.tick();
    const key = `${hearth.origin}:${[...gates.keys()].sort((a, b) => a - b).join(',')}`;
    const memo = this.gateMemo;
    if (memo !== null && memo.key === key && (memo.tick === tick || memo.writes === map.wayWrites)) {
      memo.tick = tick;
      return memo.sides;
    }
    const doors = new Map<TileIndex, readonly TileIndex[]>();
    for (const [t, b] of gates) {
      const ends = this.gateEnds(b);
      if (ends !== null) doors.set(t, ends);
    }
    const walkable = (i: TileIndex): boolean => this.host.walkable(i);
    const sides = searchGateSides(hearthDoorstep(map, hearth.origin, walkable), doors, shut, walkable, this.stepsPast(lids));
    this.gateMemo = { tick, writes: map.wayWrites, key, sides, shut, lids };
    return sides;
  }

  /** A walker's steps, but for those through the hatches of `lids`, counted shut. */
  private stepsPast(lids: ReadonlySet<TileIndex>): (i: TileIndex, fn: (to: TileIndex) => void) => void {
    const steps = this.host.searchSteps?.() ?? (() => undefined);
    return lids.size === 0 ? steps : (i, fn) => steps(i, (to) => {
      if (!lids.has(hatchCrossed(this.map, i, to))) fn(to);
    });
  }

  /**
   * How many of the alert's doors lie between the hearth and each tile, locked or not: 0 for what the hearth
   * reaches without passing one, one more for each ({@link alertGateSides}). A tile it does not hold lies farther out
   * than all it holds. Null when no `lock_on_alert` door has an inner side, or the search stopped at its limit.
   */
  alertLayers(): ReadonlyMap<TileIndex, number> | null {
    const sides = this.alertGateSides();
    return sides === undefined || sides.gates.size === 0 || sides.layers.size >= GATE_SEARCH_LIMIT ? null : sides.layers;
  }

  /** The tiles of the built hatches that lock with the alert, ascending. */
  alertHatches(): TileIndex[] {
    return this.byTag('hatch').flatMap((id) => {
      const b = this.get(id);
      return b !== undefined && b.state === 'built' && b.mode === 'lock_on_alert' ? [b.origin] : [];
    }).sort((a, b) => a - b);
  }

  /** {@link alertGateSides}' last search: the tick it was last good for, and the map's `wayWrites` as it was made; `grounds` with the tick it was asked in. Derived, never saved. */
  private gateMemo: {
    tick: number; readonly writes: number; readonly key: string; readonly sides: GateSides; readonly shut: ReadonlySet<TileIndex>; readonly lids: ReadonlySet<TileIndex>;
    grounds?: { tick: number; readonly found: GateGrounds | null };
  } | null = null;

  /** What lies beyond each of the doors {@link alertGateSides} has just judged; null for one door alone, or past the search's limit. Kept as they are. */
  private alertGateGrounds(): GateGrounds | null {
    const memo = this.gateMemo;
    if (memo === null || memo.sides.gates.size < 2 || this.host.searchSteps === undefined) return null;
    if (memo.grounds === undefined || (memo.grounds.tick !== memo.tick && memo.writes !== this.map.wayWrites)) {
      memo.grounds = { tick: memo.tick, found: searchGateGrounds(memo.sides.gates, memo.shut, (i) => this.host.walkable(i), this.stepsPast(memo.lids)) };
    }
    memo.grounds.tick = memo.tick;
    return memo.grounds.found;
  }

  /**
   * The fortress dwarves outside the door (19 § Hearth alert retreat), or with `all` false the first of them. A corridor door's outside, with a hearth,
   * is what the hearth does not reach with the alert's doors shut ({@link alertGateSides}; an airlock's inner door
   * counts its vestibule): a dwarf there, on any level, in the walker region of the door's outer side as the labels
   * stand, or in its doorway, holds it, but not one behind another of those doors, as a soldier at his post in the
   * cellar while the cellar's door is still open ({@link searchGateGrounds}). When the search does not decide the door, the side away from the hearth
   * along the corridor when the hearth is on the door's level, else the side of the corridor whose neighbour is
   * `outdoor` ({@link fallbackInwardSign}), every dwarf on the door's level on it; when neither decides, the
   * `outdoor` cardinal neighbours. A tame animal does not hold the gate open (T-683): one shut out stays out.
   * A hatch's sides are what lies over it and under it; where the search does not decide it, every dwarf on the
   * levels of its outer side holds it ({@link hatchInward}).
   */
  private outsideDoor(door: Building, all: boolean): EntityId[] {
    const map = this.map;
    const tile = door.origin;
    const entities = this.host.entities;
    const holds = (id: EntityId): boolean => entities.get(id, C.Creature)?.faction === 'fortress' && !entities.has(id, C.Tame) && !isBodiless(entities, id);
    const those = (ids: readonly EntityId[], outside: (id: EntityId) => boolean): EntityId[] => {
      if (all) return ids.filter(outside);
      const one = ids.find(outside);
      return one === undefined ? [] : [one];
    };
    const hatch = this.isHatch(door);
    const axis = hatch ? null : corridorAxis(map, tile);
    if (hatch || axis !== null) {
      const sides = this.alertGateSides(door);
      const gate = sides?.gates.get(tile);
      if (sides !== undefined && gate !== undefined) {
        const regionOf = this.host.regionOf;
        const outer = regionOf === undefined ? [0] : gate.outer.map(regionOf);
        return those(entities.with(C.Creature, C.Position), (id) => {
          const pos = entities.get(id, C.Position);
          if (pos === undefined || !holds(id)) return false;
          const at = map.index(pos.x, pos.y, pos.z);
          const layer = sides.layers.get(at);
          if (layer !== undefined && layer <= gate.layer) return false;
          // Behind another of the alert's doors: that one is his way home, and he does not hold this one.
          const grounds = this.alertGateGrounds();
          const piece = grounds?.ground.get(at);
          if (piece !== undefined && grounds?.beyond.get(tile)?.has(piece) !== true) return false;
          return at === tile || outer.includes(0) || regionOf === undefined || outer.includes(regionOf(at));
        });
      }
      if (axis === null) {
        const inward = this.hatchInward(door);
        return inward === 0 ? [] : those(entities.with(C.Creature, C.Position), (id) => {
          const pos = entities.get(id, C.Position);
          return pos !== undefined && holds(id) && (pos.z >= map.zOf(tile) ? 1 : -1) !== inward;
        });
      }
      const hearth = this.get(this.hearthId);
      const inward = fallbackInwardSign(map, tile, axis, hearth === undefined ? null : hearth.origin);
      if (inward !== 0) {
        const at = axis === 'x' ? map.xOf(tile) : map.yOf(tile);
        return those(entities.with(C.Creature, C.Position), (id) => {
          const pos = entities.get(id, C.Position);
          if (pos === undefined || !holds(id) || pos.z !== map.zOf(tile)) return false;
          const coord = axis === 'x' ? pos.x : pos.y;
          return (coord - at) * inward <= 0;
        });
      }
    }
    return those(map.neighbors(tile).flatMap((next) => (map.hasFlag(next, TileFlag.Outdoor) ? this.host.creaturesAt(next) : [])), holds);
  }

  /** Whether a well has water within `WELL_DEPTH` below (14: "`working` when water is present"). */
  wellWorking(id: EntityId): boolean {
    const b = this.get(id);
    if (b === undefined || b.state !== 'built' || !this.row(b.type).tags.includes('well')) return false;
    const below = this.host.waterBelow?.(b.origin, WELL_DEPTH) ?? null;
    if (below !== null) return this.map.kindAt(b.origin) === TileKind.Open && below >= 0;
    return onRuleHolds(this.map, 'open_water_below', b.origin);
  }

  // ---------- terrain and passability ----------

  /** The item a construction on a tile was built from (03's `remove` and collapse return it; D-050). */
  constructionItemAt(tile: TileIndex): string | null {
    const inputs = this.constructionAt(tile)?.b.settings['inputs'] as { type: string }[] | undefined;
    return inputs?.[0]?.type ?? null;
  }

  /** The material of a floor nobody built that has no rock under it (a room was dug beneath, and a wall the player built there may go again), or -1. */
  private floorOverRoom(tile: TileIndex): number {
    const { map } = this;
    if (map.kindAt(tile) !== TileKind.Floor || map.hasFlag(tile, TileFlag.Constructed)) return -1;
    const below = map.below(tile);
    return below >= 0 && map.kindAt(below) === TileKind.Wall && !map.hasFlag(below, TileFlag.Constructed) ? -1 : map.materialAt(tile);
  }

  /** The built construction that holds a tile, or undefined. */
  private constructionAt(tile: TileIndex): { id: EntityId; b: Building } | undefined {
    const id = this.covered.get(tile) ?? this.map.buildingAtTile(tile);
    const b = id === 0 ? undefined : this.get(id);
    return b === undefined || b.state !== 'built' || this.row(b.type).category !== 'construction' ? undefined : { id, b };
  }

  /** The floors constructions stand on where no wall is under them (03's `remove`, a break, a fire, a melt and a blast give them back). */
  readonly floors: ConstructionFloors = {
    at: (tile) => (this.constructionAt(tile)?.b.settings['floor'] as number | undefined) ?? -1,
    keep: (tile, material) => {
      const on = this.constructionAt(tile);
      if (on !== undefined) this.write(on.id, { settings: { ...on.b.settings, floor: material } });
    },
  };

  /**
   * A construction whose tile was removed or collapsed is gone (`TilesChanged`). What stood on a built floor over a drop
   * comes down with it as if taken apart (14 § Placement), but for the hearth, which nobody takes apart.
   */
  onTilesChanged(tiles: readonly TileIndex[]): void {
    for (const t of tiles) {
      const top = this.covered.has(t) && this.map.kindAt(t) === TileKind.Open ? this.map.buildingAtTile(t) : 0;
      for (const id of [this.covered.get(t) ?? 0, this.map.buildingAtTile(t)]) {
        const b = id === 0 ? undefined : this.get(id);
        if (b === undefined || b.state !== 'built' || this.row(b.type).category !== 'construction') continue;
        if (!this.map.hasFlag(t, TileFlag.Constructed) || this.map.kindAt(t) !== CONSTRUCTION_KIND[this.row(b.type).id]) this.remove(id);
      }
      const standing = top === 0 ? undefined : this.get(top);
      if (standing !== undefined && !this.row(standing.type).tags.includes('hearth')) this.dismantle(top);
    }
  }

  /** The built building on a tile, or undefined. */
  private builtAt(i: TileIndex): { id: EntityId; b: Building; row: BuildingRow } | undefined {
    const id = this.map.buildingAtTile(i);
    if (id === 0) return undefined;
    const b = this.get(id);
    if (b === undefined || b.state !== 'built') return undefined;
    return { id, b, row: this.row(b.type) };
  }

  /**
   * A door's `locked`, or `lock_on_alert` from a `hearth` alert until `calm` (14 § Doors and hatches), as it
   * stands: the lock that 14 has taken and dirtied the door's chunks for, so that the pathfinder and the
   * connectivity labels see it on the same tick (T-530). Whether a lock is due is {@link alertLockDue}.
   */
  doorLocked(b: Building): boolean {
    if (b.mode === 'locked') return b.settings['lockHeld'] === true;
    // `onAlertChanged` clears `alertLocked`, and dirties the chunks, when the alert returns to `calm`.
    return b.mode === 'lock_on_alert' && b.settings['alertLocked'] === true;
  }

  /** A hatch's lock as it stands: at once by hand or by a lever, on the alert as a door's ({@link doorLocked}). */
  hatchLocked(b: Building): boolean {
    return b.mode === 'locked' || (b.mode === 'lock_on_alert' && b.settings['alertLocked'] === true);
  }

  /**
   * A `lock_on_alert` door under a `hearth` alert should lock now: its outside has been clear for
   * `ALERT_OUTSIDE_CLEAR_TICKS`, or the alert is `ALERT_LOCK_GRACE_TICKS` old, and nobody stands in its
   * doorway. It locks on 14's tick ({@link tickAlertDoors}, {@link onAlertChanged}), which dirties its chunks.
   */
  private alertLockDue(b: Building): boolean {
    if (b.mode !== 'lock_on_alert' || this.host.alert() !== 'hearth') return false;
    if (b.settings['alertLocked'] === true) return true;
    // A door does not close on a creature in its doorway: the alert lock waits until it is clear. Who stands on a hatch stands on its lid.
    if (!this.isHatch(b) && this.occupied(b)) return false;
    const at = b.settings['alertAt'];
    if (typeof at !== 'number') return true;
    const clear = b.settings['outsideClearSince'];
    return this.host.tick() - at >= ALERT_LOCK_GRACE_TICKS || (typeof clear === 'number' && this.host.tick() - clear >= ALERT_OUTSIDE_CLEAR_TICKS);
  }

  /**
   * 22's `blocksMovementAt(i, cls, faction)`: a built building that is not passable blocks every
   * class; a planned one is passable; constructions are the terrain's. A door (22 § Passability)
   * blocks everyone when locked; otherwise `large`, the wild and hostiles without `opensDoors`, and
   * tame animals at a `no_pets` door. With no faction (the connectivity labels) an unlocked door is
   * passable to every class that can use doors. A hatch never blocks horizontal movement; a closed
   * floodgate and a raised bridge block all.
   */
  blocksMovementAt(i: TileIndex, cls: MovementClass, faction: string | undefined, mover?: MoverOptions): boolean {
    const at = this.builtAt(i);
    if (at === undefined) return false;
    const { b, row } = at;
    if (row.category === 'construction') return false;
    if (row.tags.includes('door')) {
      if (this.doorLocked(b)) return true;
      if (cls === 'large') return true;
      if (faction === undefined) return false;
      if (faction === 'wild') return mover?.opensDoors !== true;
      if ((faction.startsWith('hostile') || faction === 'deep') && mover?.opensDoors !== true) return true;
      return b.mode === 'no_pets' && mover?.tame === true;
    }
    if (row.tags.includes('hatch')) return false;
    if (row.tags.includes('floodgate')) return !b.toggled;
    if (row.tags.includes('bridge')) return b.toggled;
    if (row.passable === false) return true;
    const k = b.footprint.indexOf(i);
    return row.impassableTiles !== undefined && row.impassableTiles.includes(k);
  }

  /** 22's `doorAt(i)`: a built door stands on the tile (+`DOOR_COST_PENALTY`). */
  doorAt(i: TileIndex): boolean {
    return this.builtAt(i)?.row.tags.includes('door') === true;
  }

  /** 22's `lockedHatchAt(i)` and 14's `blocksFallAt(i)`: a built hatch that is locked. */
  lockedHatchAt(i: TileIndex): boolean {
    const at = this.builtAt(i);
    return at !== undefined && at.row.tags.includes('hatch') && this.hatchLocked(at.b);
  }

  /**
   * 22's `blocksSightAt(i)`: "closed doors, raised bridges, closed floodgates". A door stands open
   * while a creature is in its doorway and is closed otherwise (the `/` and `+` of
   * `glyphs-and-colors.md`; D-074).
   */
  blocksSightAt(i: TileIndex): boolean {
    const at = this.builtAt(i);
    if (at === undefined) return false;
    if (at.row.tags.includes('door')) return this.doorLocked(at.b) || this.host.creaturesAt(i).length === 0;
    if (at.row.tags.includes('floodgate')) return !at.b.toggled;
    if (at.row.tags.includes('bridge')) return at.b.toggled;
    return false;
  }

  /** 14's `blocksFluidAt(i)`: a `blocks_fluid` building that is shut (closed floodgate, raised bridge). */
  blocksFluidAt(i: TileIndex): boolean {
    const at = this.builtAt(i);
    if (at === undefined || at.row.category === 'construction') return false;
    if (at.row.blocksFluid === true) return true;
    if (at.row.tags.includes('floodgate')) return !at.b.toggled;
    if (at.row.tags.includes('bridge')) return at.b.toggled;
    return false;
  }
}

/** The part of 11's job record the producer reads. */
interface JobLike {
  readonly key: string;
  readonly inputs: readonly { readonly count: number; readonly delivered: readonly EntityId[] }[];
  readonly data: Readonly<Record<string, unknown>>;
}
