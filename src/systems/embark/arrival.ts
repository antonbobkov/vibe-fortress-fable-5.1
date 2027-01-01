/**
 * Arrival: `02-systems/02-embark-and-loadout.md` § Arrival.
 *
 * Steps 2-8 onto a generated map: the wagon site (step 2; cleared trees become logs on the
 * ground), the wagon building (step 3, placed by 14 through {@link ArrivalOptions.placeWagon}),
 * every purchased item inside the wagon's container and the animals, `Tame` with no pasture,
 * beside it (step 4), the dwarves adjacent to it (step 5), the Thane (step 6), the calendar
 * (step 7), `Embarked` (step 8); and the trait spawn list of the local map (stage 10 of 03: the
 * battlefield's items, the sunken halls' furniture and vault treasure). T-M2-08; D-076.
 */

import { OLDER_THAN_THE_HALL } from '@core/artifacts';
import { START_HOUR, TICKS_PER_HOUR, TICKS_PER_YEAR } from '@core/constants';
import { FluidType, isSolidBottomed, TileFlag, TileKind, type Map3D } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { World } from '@core/world';
import type { EntityId, TileIndex } from '@core/types';
import type { DwarfRecord } from '@systems/dwarves/rules/make-dwarf';
import { dwarfComponents } from '@systems/dwarves/rules/components';
import { LIKES_STREAM } from '@systems/dwarves/rules/likes';
import { equipStartingClothes } from '@systems/dwarves/clothing';
import { ADULT_AGE_YEARS } from '@systems/dwarves/constants';
import { ARRIVAL_MAGMA_CLEARANCE, ARRIVAL_SEARCH_RADIUS, WAGON_LOGS } from './constants';
import { TREE_LOGS_MAX, TREE_LOGS_MIN } from '@systems/terrain/constants';
import type { SpawnEntry } from '@systems/terrain/generate/common';
import type { RuinBuilding, RuinWreck } from '@systems/worldgen';
import { C, ItemFlag, type Tame } from '@core/components';
import { runeMaxMilli } from '@systems/magic/rune';
import type { LocalMapSpec } from './spec';
import type { SupplyLine } from './party';
import { thaneIndex } from './party';
import { giveFoundingTrades } from './trades';
import { spawnTestingItems, type TestingItemLine } from './testing';

/** `02` § Arrival step 5: "Needs start at 20 (mildly hungry, thirsty, rested)". */
export const ARRIVAL_NEEDS = 20;

/** The wagon's footprint side (`02` § Concepts: "a 3×3 building"). */
export const WAGON_SIZE = 3;

export interface WagonSite {
  /** Centre tile of the 3×3 patch. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Tiles whose trees had to be cleared; each owes its logs. */
  readonly cleared: readonly TileIndex[];
  /** The tree species (the tile's material before clearing) of each cleared tile, in the same order. */
  readonly clearedSpecies?: readonly number[];
}

/** The centre column of the local map, where the wagon search starts (`02` § Arrival step 2, T-1191). */
export function mapCentre(map: Map3D): { x: number; y: number } {
  return { x: Math.floor(map.w / 2), y: Math.floor(map.h / 2) };
}

function patchState(map: Map3D, cx: number, cy: number): { z: number; clear: boolean; treeTiles: TileIndex[]; tiles: TileIndex[] } | null {
  const z = map.columnSurfaceZ(cx, cy);
  if (z < 0) return null;
  const trees: TileIndex[] = [];
  const tiles: TileIndex[] = [];
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const x = cx + dx;
      const y = cy + dy;
      if (map.columnSurfaceZ(x, y) !== z) return null;
      const i = map.index(x, y, z);
      if (map.fluidLevelAt(i) > 0) return null;
      const kind = map.kindAt(i);
      if (kind === TileKind.Tree) trees.push(i);
      else if (kind !== TileKind.Floor) return null;
      tiles.push(i);
    }
  }
  return { z, clear: trees.length === 0, treeTiles: trees, tiles };
}

/** Magma within `ARRIVAL_MAGMA_CLEARANCE` columns of a patch's centre, on its level or the two below (a volcano's open pipe). */
function magmaNear(map: Map3D, cx: number, cy: number, z: number): boolean {
  const r = ARRIVAL_MAGMA_CLEARANCE;
  for (let y = Math.max(0, cy - r); y <= Math.min(map.h - 1, cy + r); y += 1) {
    for (let x = Math.max(0, cx - r); x <= Math.min(map.w - 1, cx + r); x += 1) {
      for (let k = z - 2; k <= z; k += 1) {
        if (k < 0) continue;
        const i = map.index(x, y, k);
        if (map.fluidLevelAt(i) > 0 && map.fluidTypeAt(i) === FluidType.Magma) return true;
      }
    }
  }
  return false;
}

/**
 * Whether a surface tile is joined on foot to the map's border (`02` § Arrival step 2): a
 * predicate over tiles, built by {@link onFootFromBorder}; a map with no labels has none.
 */
export type OnFoot = (i: TileIndex) => boolean;

/**
 * 22's walker labels of the surface tiles on the map's border, as an {@link OnFoot}: a tile is
 * joined when its label is one of them, so the wagon is where visitors from any edge can walk to.
 */
export function onFootFromBorder(map: Map3D, labelOf: (i: TileIndex) => number): OnFoot {
  const labels = new Set<number>();
  const add = (x: number, y: number): void => {
    const z = map.columnSurfaceZ(x, y);
    if (z < 0) return;
    const l = labelOf(map.index(x, y, z));
    if (l > 0) labels.add(l);
  };
  for (let x = 0; x < map.w; x += 1) {
    add(x, 0);
    add(x, map.h - 1);
  }
  for (let y = 1; y < map.h - 1; y += 1) {
    add(0, y);
    add(map.w - 1, y);
  }
  return (i) => {
    const l = labelOf(i);
    return l > 0 && labels.has(l);
  };
}

/**
 * Step 2 (T-1191): "the 3×3 patch of walkable surface tiles with no trees nearest to the centre
 * of the local map, within `ARRIVAL_SEARCH_RADIUS` tiles of it; if none, the nearest patch with
 * trees, which are cleared". A patch is nine `Floor` (or `Tree`) tiles on one surface level with no
 * fluid, no magma within `ARRIVAL_MAGMA_CLEARANCE` columns of its centre, and, when `onFoot` is
 * given, a tile joined on foot to the map's border. Nearest is by squared distance of the centre,
 * ties by `(y, x)`. With no patch joined to the border the search runs again without that rule,
 * then without the magma rule, so a site is always found where a patch exists. Returns `null`
 * when no patch exists at all.
 */
export function findWagonSite(map: Map3D, onFoot?: OnFoot): WagonSite | null {
  return findSite(map, onFoot, true) ?? (onFoot === undefined ? null : findSite(map, undefined, true)) ?? findSite(map, undefined, false);
}

function findSite(map: Map3D, onFoot: OnFoot | undefined, avoidMagma: boolean): WagonSite | null {
  const mid = mapCentre(map);
  const reach = ARRIVAL_SEARCH_RADIUS * ARRIVAL_SEARCH_RADIUS;
  let best: { x: number; y: number; z: number; d: number } | null = null;
  let nearest: { x: number; y: number; z: number; d: number; trees: TileIndex[] } | null = null;
  for (let cy = 1; cy < map.h - 1; cy += 1) {
    for (let cx = 1; cx < map.w - 1; cx += 1) {
      const d = (cx - mid.x) * (cx - mid.x) + (cy - mid.y) * (cy - mid.y);
      // Nothing beyond the best clear patch, or beyond the nearest patch once no clear one is in reach.
      if (best !== null && d >= best.d) continue;
      if (nearest !== null && d >= nearest.d && d > reach) continue;
      const state = patchState(map, cx, cy);
      if (state === null) continue;
      if (onFoot !== undefined && !state.tiles.some((i) => map.kindAt(i) !== TileKind.Tree && onFoot(i))) continue;
      if (avoidMagma && magmaNear(map, cx, cy, state.z)) continue;
      if (state.clear && d <= reach) best = { x: cx, y: cy, z: state.z, d };
      if (nearest === null || d < nearest.d) nearest = { x: cx, y: cy, z: state.z, d, trees: state.treeTiles };
    }
  }
  if (best !== null) return { x: best.x, y: best.y, z: best.z, cleared: [] };
  if (nearest === null) return null;
  const species = nearest.trees.map((i) => map.materialAt(i));
  for (const i of nearest.trees) {
    // A felled tree leaves floor (grass on soil), as `chop` does; `arrive` drops its logs.
    map.setKind(i, TileKind.Floor, map.materialAt(map.below(i)));
    map.setFlag(i, TileFlag.Grass, true);
  }
  return { x: nearest.x, y: nearest.y, z: nearest.z, cleared: nearest.trees, clearedSpecies: species };
}

/**
 * Walkable tiles around the wagon, ring by ring outward, each ring in `(y, x)` order; with
 * `joined`, only tiles joined on foot to the wagon (T-1191: never across a cliff or a river).
 */
export function tilesAroundWagon(map: Map3D, site: WagonSite, want: number, joined?: (i: TileIndex) => boolean): TileIndex[] {
  const out: TileIndex[] = [];
  const half = Math.floor(WAGON_SIZE / 2);
  for (let ring = half + 1; out.length < want && ring < Math.max(map.w, map.h); ring += 1) {
    for (let y = site.y - ring; y <= site.y + ring; y += 1) {
      for (let x = site.x - ring; x <= site.x + ring; x += 1) {
        if (Math.max(Math.abs(x - site.x), Math.abs(y - site.y)) !== ring) continue;
        if (x < 0 || y < 0 || x >= map.w || y >= map.h) continue;
        const z = map.columnSurfaceZ(x, y);
        if (z < 0) continue;
        const i = map.index(x, y, z);
        if (!isSolidBottomed(map.kindAt(i)) || map.fluidLevelAt(i) > 0) continue;
        if (joined !== undefined && !joined(i)) continue;
        out.push(i);
        if (out.length === want) return out;
      }
    }
  }
  return out;
}

/**
 * Creates one dwarf entity at a tile (`02` § Arrival step 5: "Spawn the dwarves adjacent to the
 * wagon with all labors enabled").
 */
export type DwarfSpawner = (dwarf: DwarfRecord, at: TileIndex, title: 'none' | 'thane') => EntityId;

interface SpeciesRow {
  readonly id: string;
}

/**
 * The dwarf spawner of the arrival: `ctx.spawn.creature` (`module-interfaces.md` § The spawn API,
 * T-M1-11) with 10's components built from the record by `dwarfComponents`, the sleep hour drawn
 * from 10's stream (D-057). It replaces the stand-in of D-044.
 */
export function spawnApiDwarfSpawner(world: World): DwarfSpawner {
  const registry: Registry = world.registry;
  const species = registry.table<SpeciesRow>('creatures');
  if (species.byId('dwarf') === undefined) throw new RangeError('content has no dwarf species');
  const dwarf = species.index('dwarf');
  return (record, at, title) =>
    world.services.spawn.creature(dwarf, at, 'fortress', {
      name: record.name,
      sex: record.sex,
      ageTicks: record.ageYears * TICKS_PER_YEAR,
      child: record.ageYears < ADULT_AGE_YEARS,
      dwarf: dwarfComponents(record, registry, world.rngFor('10'), title, world.rngFor(LIKES_STREAM)),
    });
}

/** A ruin's piece of furniture for 14 to place (`02` § Ruins, T-690): its item type and material by index. */
export interface RuinPiece {
  readonly type: string;
  readonly tile: TileIndex;
  readonly orientation: number;
  readonly item: number;
  readonly material: number;
  readonly quality: number;
}

/** `02` § Ruins (T-690): each standing piece of a ruin, in the record's order, by 14's placement; the ids built. */
export function placeRuinFurniture(world: World, pieces: readonly RuinBuilding[], place: ArrivalOptions['placeRuin']): EntityId[] {
  if (place === undefined || pieces.length === 0) return [];
  const items = world.registry.table('items');
  const materials = world.registry.table('materials');
  const placed: EntityId[] = [];
  for (const piece of pieces) {
    if (!items.has(piece.item) || !materials.has(piece.material)) continue;
    const id = place({ type: piece.type, tile: piece.tile, orientation: piece.orientation, item: items.index(piece.item), material: materials.index(piece.material), quality: piece.quality });
    if (id !== 0) placed.push(id);
  }
  return placed;
}

/** A ruin's wreck for 14 to place (`02` § Ruins, T-692): its material and inputs by index, a unit each. */
export interface RuinWreckPiece {
  readonly type: string;
  readonly tile: TileIndex;
  readonly orientation: number;
  readonly material: number;
  /** One entry for each unit it holds, in the record's order. */
  readonly inputs: readonly { readonly type: string; readonly material: number }[];
  /** A drawbridge's size (T-695); absent: the type's own. */
  readonly width?: number;
  readonly height?: number;
  /** A trap still armed (T-695): the items it is loaded with, weathered; absent: a wreck. */
  readonly loaded?: readonly { readonly type: string; readonly material: number; readonly quality: number }[];
}

/** `02` § Ruins (T-692): each wreck of a ruin, in the record's order, by 14's placement; the ids placed. */
export function placeRuinWrecks(world: World, wrecks: readonly RuinWreck[], place: ArrivalOptions['placeWreck']): EntityId[] {
  if (place === undefined || wrecks.length === 0) return [];
  const items = world.registry.table('items');
  const materials = world.registry.table('materials');
  const placed: EntityId[] = [];
  for (const wreck of wrecks) {
    if (!materials.has(wreck.material)) continue;
    const inputs: { type: string; material: number }[] = [];
    for (const line of wreck.inputs) {
      if (!items.has(line.type) || !materials.has(line.material)) continue;
      for (let k = 0; k < line.count; k += 1) inputs.push({ type: line.type, material: materials.index(line.material) });
    }
    // T-695: a drawbridge's size, and an armed trap's loaded items.
    const loaded = (wreck.loaded ?? []).filter((u) => items.has(u.type) && materials.has(u.material))
      .map((u) => ({ type: u.type, material: materials.index(u.material), quality: u.quality }));
    const id = place({
      type: wreck.type, tile: wreck.tile, orientation: wreck.orientation, material: materials.index(wreck.material), inputs,
      ...(wreck.width === undefined ? {} : { width: wreck.width }), ...(wreck.height === undefined ? {} : { height: wreck.height }),
      ...(loaded.length === 0 ? {} : { loaded }),
    });
    if (id !== 0) placed.push(id);
  }
  return placed;
}

export interface ArrivalOptions {
  readonly fortressName: string;
  readonly supplies?: readonly SupplyLine[];
  readonly spawnDwarf?: DwarfSpawner;
  /**
   * 14's wagon placement (step 3): builds the wagon around its centre with the logs it yields and
   * returns its id. Without it (a world without 14) the supplies land on the wagon's centre tile.
   */
  readonly placeWagon?: (centre: TileIndex, logs: { type: string; material: number; count: number }) => EntityId;
  /** The local map's trait spawn list (`LocalMapResult.spawns`); its items are spawned. */
  readonly spawns?: readonly SpawnEntry[];
  /** The site's ruin's standing furniture (`LocalMapResult.ruinFurniture`, `02` § Ruins, T-690); absent: none. */
  readonly ruinFurniture?: readonly RuinBuilding[];
  /**
   * 14's placement of a ruin's piece of furniture, built at once with its item where it still
   * stands; returns its id or 0. Without it (a world without 14) the furniture is gone.
   */
  readonly placeRuin?: (piece: RuinPiece) => EntityId;
  /** The site's ruin's wrecks (`LocalMapResult.ruinWrecks`, `02` § Ruins, T-692); absent: none. */
  readonly ruinWrecks?: readonly RuinWreck[];
  /**
   * 14's placement of a ruin's wreck, `ruined`, where its tiles still stand; returns its id or 0.
   * Without it (a world without 14) the wrecks are gone.
   */
  readonly placeWreck?: (wreck: RuinWreckPiece) => EntityId;
  /** A testing embark's free item lines (`02` § Testing mode), spawned into the wagon after the supplies. */
  readonly items?: readonly TestingItemLine[];
  /** A testing embark: the fortress is marked `testing` (`02` § Testing mode). */
  readonly testing?: boolean;
  /**
   * A test fixture's own wagon site in place of step 2's (T-1191: a fixture whose plan was drawn
   * around the wagon at the arrival edge keeps it there); `null` falls back to step 2.
   */
  readonly site?: (map: Map3D) => WagonSite | null;
}

export interface ArrivalResult {
  readonly wagon: WagonSite;
  readonly dwarves: readonly EntityId[];
  readonly thane: EntityId;
  /** Purchased supplies, spawned into the wagon. */
  readonly supplies: readonly SupplyLine[];
  /** Tiles whose cleared trees left their logs on the ground. */
  readonly logDrops: readonly TileIndex[];
  /** The wagon building, or 0 without 14. */
  readonly wagonId: EntityId;
  /** The embark animals, in spawn order. */
  readonly animals: readonly EntityId[];
}

/**
 * The container item a catalog entry comes in (`embark-catalog.md`: "barrel of ale", "10 flour (in
 * a bag)"), made of the material the catalog sells that container in: the "empty barrel" is pine,
 * the "linen bag" flax cloth (D-076).
 */
export const SUPPLY_CONTAINER_MATERIAL: Readonly<Record<string, string>> = Object.freeze({ barrel: 'pine', bag: 'flax_cloth' });

/** The wagon is wooden; taking it apart yields `WAGON_LOGS` logs of this wood (D-076). */
export const WAGON_WOOD = 'pine';

interface CatalogRow {
  readonly id: string;
  readonly item?: string;
  readonly material?: string;
  readonly count?: number;
  readonly container?: string;
  readonly species?: string;
  readonly sex?: 0 | 1;
  readonly trained?: 'war' | 'hunting';
}

interface PlantRow {
  readonly id: string;
  readonly logs?: readonly number[];
  readonly yieldMaterial?: string;
}

/** A new tame animal's `Tame` (`08` § State): no pasture, fed, untrained unless bought trained. */
export function arrivalTame(trained: 'none' | 'war' | 'hunting'): Tame {
  return {
    pastureId: 0,
    condition: 0,
    trained,
    assignedTo: 0,
    pregnantUntil: 0,
    lastProductTick: {},
    juvenileUntil: 0,
    slaughter: false,
    petOf: 0,
    noBreed: false,
  };
}

/**
 * The animals a supply list buys, in list order: species, sex and training. An entry's explicit
 * sex wins; a unit of several animals ("3 chickens and a rooster") is females then one male;
 * single animals of one line alternate female, male ("pairs breed"). D-076.
 */
export function supplyAnimals(registry: Registry, supplies: readonly SupplyLine[]): { species: string; sex: 0 | 1; trained: 'none' | 'war' | 'hunting' }[] {
  const table = registry.table<CatalogRow>('embarkCatalog');
  const out: { species: string; sex: 0 | 1; trained: 'none' | 'war' | 'hunting' }[] = [];
  for (const line of supplies) {
    const row = table.byId(line.entry);
    if (row?.species === undefined) continue;
    const per = row.count ?? 1;
    for (let u = 0; u < line.count; u += 1) {
      for (let k = 0; k < per; k += 1) {
        const sex: 0 | 1 = row.sex !== undefined ? row.sex : per > 1 ? (k === per - 1 ? 0 : 1) : u % 2 === 0 ? 1 : 0;
        out.push({ species: row.species, sex, trained: row.trained ?? 'none' });
      }
    }
  }
  return out;
}

/** Step 4: every purchased item, into the wagon's container (or onto `tile` without a wagon). */
export function spawnSupplies(world: World, supplies: readonly SupplyLine[], wagonId: EntityId, tile: TileIndex): EntityId[] {
  const registry = world.registry;
  const table = registry.table<CatalogRow>('embarkCatalog');
  const items = registry.table('items');
  const materials = registry.table('materials');
  const spawn = world.services.spawn;
  const into = (at: EntityId): TileIndex | { containerId: EntityId } => (at === 0 ? tile : { containerId: at });
  const made: EntityId[] = [];
  for (const line of supplies) {
    const row = table.byId(line.entry);
    if (row === undefined) throw new RangeError(`arrival: unknown catalog entry ${line.entry}`);
    if (row.item === undefined || row.material === undefined) continue;
    const type = items.index(row.item);
    const material = materials.index(row.material);
    for (let u = 0; u < line.count; u += 1) {
      let holder = wagonId;
      if (row.container !== undefined) {
        const cMat = SUPPLY_CONTAINER_MATERIAL[row.container];
        if (cMat === undefined) throw new RangeError(`arrival: no material for a ${row.container}`);
        const c = spawn.item(items.index(row.container), materials.index(cMat), into(wagonId), 1);
        made.push(c);
        holder = c;
      }
      made.push(spawn.item(type, material, holder === 0 ? tile : { containerId: holder }, row.count ?? 1));
    }
  }
  return made;
}

/** The logs a cleared tree leaves: the species' `logs` range (clamped as 03's `chop`), drawn from 02's stream. */
function treeLogs(world: World, speciesMaterial: number): { material: number; count: number } | null {
  const plants = world.registry.table<PlantRow>('plants');
  const materials = world.registry.table('materials');
  const row = plants.byId(materials.idOf(speciesMaterial));
  if (row === undefined) return null;
  const lo = Math.max(TREE_LOGS_MIN, row.logs?.[0] ?? TREE_LOGS_MIN);
  const hi = Math.min(TREE_LOGS_MAX, Math.max(lo, row.logs?.[1] ?? lo));
  const wood = row.yieldMaterial ?? row.id;
  if (!materials.has(wood)) return null;
  return { material: materials.index(wood), count: world.rngFor('02').int(lo, hi) };
}

/** The item entries of a local map's trait spawn list (creatures belong to 08 and 18). */
export function spawnTraitItems(world: World, spawns: readonly SpawnEntry[]): EntityId[] {
  const items = world.registry.table('items');
  const materials = world.registry.table('materials');
  const out: EntityId[] = [];
  for (const s of spawns) {
    if (s.kind !== 'item' || s.material === undefined) continue;
    if (!items.has(s.type) || !materials.has(s.material)) throw new RangeError(`arrival: trait spawn ${s.type} of ${s.material}`);
    if (s.relic !== undefined && world.services.items?.layArtifact !== undefined) {
      // Older than this hall: the first dwarf to take it up finds it (`ArtifactGained`).
      out.push(world.services.items.layArtifact(s.relic.design, s.quality ?? 1, s.tile, { road: s.relic.road, from: s.relic.from, fromTick: OLDER_THAN_THE_HALL }));
      continue;
    }
    const id = world.services.spawn.item(items.index(s.type), materials.index(s.material), s.tile, s.count ?? 1, s.quality ?? 1);
    const item = s.stone === undefined ? undefined : world.entities.get(id, C.Item);
    if (item !== undefined && s.stone !== undefined) {
      if (!materials.has(s.stone)) throw new RangeError(`arrival: trait spawn stone ${s.stone}`);
      world.entities.add(id, C.Item, { ...item, stone: materials.index(s.stone) });
    }
    if (s.name !== undefined) world.services.items?.setName?.(id, s.name);
    // 03 § Sealed vaults' rule: arms in a shut chamber would else be handed out from afar by a squad's look at kit.
    if (s.foreign === true) world.services.items?.setFlag(id, ItemFlag.Foreign, true);
    out.push(id);
  }
  return out;
}

/**
 * Steps 2-8 of `02` § Arrival onto a world whose local map is already generated (step 1).
 * The Thane is chosen by Charm before spawning, so the title is written once.
 */
export function arrive(world: World, spec: LocalMapSpec, party: readonly DwarfRecord[], options: ArrivalOptions): ArrivalResult {
  const map = world.map;
  const registry = world.registry;
  // T-1191: 22's walker labels of the bare map (a world without 22 has none: any patch will do).
  const labelOf = world.readers.has('pathing') ? (i: TileIndex): number => world.readers.pathing.labelOf(i, 'walker') : null;
  const wagon = options.site?.(map) ?? findWagonSite(map, labelOf === null ? undefined : onFootFromBorder(map, labelOf));
  if (wagon === null) throw new Error('arrival: no wagon site on the map');
  const centre = map.index(wagon.x, wagon.y, wagon.z);
  // The party and the animals stand where they can walk to the wagon: the label of a patch tile
  // that was no tree (the labels are the bare map's until the tick ends).
  let wagonLabel = 0;
  for (let dy = -1; dy <= 1 && wagonLabel === 0; dy += 1) {
    for (let dx = -1; dx <= 1 && wagonLabel === 0; dx += 1) {
      const i = map.index(wagon.x + dx, wagon.y + dy, wagon.z);
      if (!wagon.cleared.includes(i)) wagonLabel = labelOf?.(i) ?? 0;
    }
  }
  const joined = labelOf === null || wagonLabel === 0 ? undefined : (i: TileIndex): boolean => labelOf(i) === wagonLabel;
  // Step 7's calendar first, so that everything the arrival makes is made at the arrival's tick.
  const tick = START_HOUR * TICKS_PER_HOUR;
  world.calendar.setTick(tick);

  // Step 2: the cleared trees "become logs on the ground".
  const logType = registry.table('items').index('log');
  wagon.cleared.forEach((i, k) => {
    const logs = treeLogs(world, wagon.clearedSpecies?.[k] ?? 0);
    if (logs !== null && logs.count > 0) world.services.spawn.item(logType, logs.material, i, logs.count);
  });

  // Step 3: the wagon; step 4: the supplies inside it, the animals beside it.
  const supplies = [...(options.supplies ?? [])];
  const wagonId = options.placeWagon?.(centre, { type: 'log', material: registry.table('materials').index(WAGON_WOOD), count: WAGON_LOGS }) ?? 0;
  spawnSupplies(world, supplies, wagonId, centre);
  spawnTestingItems(world, options.items ?? [], wagonId, centre, SUPPLY_CONTAINER_MATERIAL['barrel'] ?? WAGON_WOOD);
  const animalsWanted = supplyAnimals(registry, supplies);
  const tiles = tilesAroundWagon(map, wagon, party.length + animalsWanted.length, joined);
  if (tiles.length < party.length) throw new Error('arrival: not enough walkable tiles around the wagon');
  const species = registry.table('creatures');
  const animals = animalsWanted.map((a, k) => {
    const at = (tiles[party.length + k] ?? tiles[k % Math.max(1, tiles.length)]) as TileIndex;
    const id = world.services.spawn.creature(species.index(a.species), at, 'fortress', { sex: a.sex });
    world.entities.add(id, C.Tame, arrivalTame(a.trained));
    return id;
  });

  // Step 5: the dwarves, on the first tiles around the wagon; step 6: the Thane.
  const thane = thaneIndex(party.map((d) => d.attributes.cha));
  const spawn = options.spawnDwarf ?? spawnApiDwarfSpawner(world);
  const dwarves = party.map((d, k) =>
    spawn({ ...d, needs: ARRIVAL_NEEDS }, tiles[k] as TileIndex, k === thane ? 'thane' : 'none'),
  );
  dwarves.forEach((id, k) => equipStartingClothes(world, id, tiles[k] as TileIndex));
  giveFoundingTrades(world, party, dwarves);
  // A dwarf who arrives with runecraft (a testing embark) holds its rune already, full (25 § Rune of one's own).
  party.forEach((d, k) => {
    const level = d.skills['runecraft'] ?? 0;
    const id = dwarves[k] as EntityId;
    if (level >= 1 && world.entities.alive(id) && !world.entities.has(id, C.Rune)) world.entities.add(id, C.Rune, { current: runeMaxMilli(level) });
  });

  // The local map's trait features: their items lie where generation put them.
  spawnTraitItems(world, options.spawns ?? []);
  // 02 § Ruins (T-690): the ruin's furniture stands again where its tiles still stand, built by 14.
  placeRuinFurniture(world, options.ruinFurniture ?? [], options.placeRuin);
  // T-692: then its workshops, hearth, depots and wells stand as wrecks where their tiles still stand.
  placeRuinWrecks(world, options.ruinWrecks ?? [], options.placeWreck);

  // Step 7: spring (START_SEASON), day 1, START_HOUR, year 1 (the tick was set above).
  world.fortress.name = options.fortressName;
  world.fortress.embarkTick = tick;
  world.fortress.regionId = spec.regionId;
  if (options.testing === true) world.fortress.testing = true;

  // Step 8.
  world.events.emit({ type: 'Embarked', fortressName: options.fortressName, regionId: spec.regionId });

  return {
    wagon,
    dwarves,
    thane: dwarves[thane] as EntityId,
    supplies,
    logDrops: wagon.cleared,
    wagonId,
    animals,
  };
}
