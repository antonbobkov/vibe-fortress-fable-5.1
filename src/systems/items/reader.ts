/**
 * `readers.of('13')`: `02-systems/13-items-and-storage.md` § Interfaces › Reader. Records and
 * arrays returned are fresh copies; entity references are ids.
 */

import { C, type Container, type Item } from '@core/components';
import type { EntityReader } from '@core/readers';
import type { EntityId, MovementClass, TileIndex } from '@core/types';
import type { ItemCore } from './api';
import type { ArtifactRecord } from './artifact-list';
import type { ArtifactParts, ItemArtEffect } from './artifacts';
import type { ItemTypeRow } from './facts';
import { artifactEffects } from './item-effects';
import type { ReturnOrder } from './grave-returns';
import type { ItemFilter, ItemSearch, SearchOptions } from './search';
import type { ContainerNeeded, Slot, StockpileStore } from './stockpiles';
import type { Stockpile } from '@core/components';

export interface StockCountView {
  readonly total: number;
  readonly available: number;
  readonly byQuality: readonly number[];
}

/**
 * 13 § Rot: where a perishable item stands. `toRot` and `toGone` are the ticks until it reaches the
 * rotting stage (100% of its rot days) and is gone (150%) at the speed it rots at now; 0 once
 * there; null while it does not rot where it lies (frozen, held on a rack, dry in a bag).
 */
export interface RotOutlook {
  readonly stage: number;
  readonly toRot: number | null;
  readonly toGone: number | null;
}

export interface ItemsReader {
  /** § Artifacts, The list: a record for each the fortress has seen, in that order (copies). */
  artifacts(): ArtifactRecord[];
  /** The same records as they stand, not copied: for the map, which asks every frame, and only reads. */
  artifactList(): readonly Readonly<ArtifactRecord>[];
  /** The items of the artifacts on the map, in the list's order: what a rule that looks for borne ones walks. */
  artifactItems(): EntityId[];
  /** An artifact's traits and quirk in words, its trait points and its strength; null for any other item. */
  artifactParts(itemId: EntityId): ArtifactParts | null;
  /** What the item's stone and its art come to for one effect kind: the larger, 0 for neither (25 § Enchantments in combat). */
  effect(itemId: EntityId, kind: string): number;
  /** Every effect of an artifact with its settings, its quirk's last; empty for any other item. */
  artifactEffects(itemId: EntityId): readonly ItemArtEffect[];
  /** The `Item` record (a copy). */
  get(id: EntityId): Item | undefined;
  /** `value(item)` in marks. */
  value(id: EntityId): number;
  /** Rot stage 0 … 3 (rot arrives with T-M4-15; 0 until then). */
  rotStage(id: EntityId): number;
  /** A perishable item's rot stage and the ticks it has left ({@link RotOutlook}); null for one that never rots. */
  rotOutlook(id: EntityId): RotOutlook | null;
  /** Miasma on a tile (T-M4-15; false until then). */
  isMiasma(i: TileIndex): boolean;
  /** Any unburied dwarf remains older than 15's UNBURIED_DAYS. */
  unburiedDead(tick: number): boolean;
  /** 13 § Corpses: the tile a body that can be raised lies on (25 § Summons, The risen); -1 for any other item, and for one that is carried or put away. */
  raisableAt(itemId: EntityId): TileIndex;
  /** The bodies that can be raised and lie on the ground, ascending. */
  raisableBodies(): EntityId[];
  /** How many of them lie under the sky: what a warning and the Threats panel count. */
  bodiesInTheOpen(): number;
  /** § Putting a grave good back: a good that lies in the chamber of the open barrow it is from. */
  inGrave(itemId: EntityId): boolean;
  /** § Putting a grave good back: a good of an open barrow that lies free outside its chamber (`ReturnGraveGood`). */
  returnable(itemId: EntityId): boolean;
  /** § Putting a grave good back: how far the order to put it back has come, or null with none. */
  returnOrdered(itemId: EntityId): ReturnOrder | null;
  /** The items lying on a tile, ascending. */
  at(i: TileIndex): EntityId[];
  /** A container's contents, ascending. */
  inContainer(id: EntityId): EntityId[];
  /** Directly carried stock instances, in entity-table order (T-M8-01). */
  carriedItems(id: EntityId): EntityId[];
  /** Highest-valued unattended, unforbidden item per tile, descending value then entity slot.
   * With from/radius, only the same-z Chebyshev square is visited (T-M8-02). */
  bestUnattendedItems(from?: TileIndex, radius?: number): EntityId[];
  /** The container an item is in, or 0. */
  containerOf(id: EntityId): EntityId;
  /** The items holding a creature (occupied cages, whoever holds them), in entity order. */
  occupiedCages(): EntityId[];
  /** The items of these types (registry indices), in entity order; kept by type as the items change. */
  ofTypes(types: readonly number[]): EntityId[];
  /** The tile an item is on, directly or through its container or carrier; -1 when nowhere. */
  tileOf(id: EntityId): TileIndex;
  /** Units of a type in the fortress (`typeId` is an item id or registry index). */
  count(typeId: string | number): number;
  /** `module-interfaces.md`'s `readers.items.countOf(typeId)`: the same as {@link count}. */
  countOf(typeId: string | number): number;
  /** Units not forbidden, not reserved, not owned or carried. */
  available(typeId: string | number): number;
  /** The stock count of a type (units). */
  stock(typeId: string | number): StockCountView;
  /** The types with a non-zero count, ascending registry index. */
  stockedTypes(): number[];
  /** Fortress wealth: items plus buildings (13 § Value). */
  wealth(): number;
  /**
   * 13 § Portable value: the items wealth counts, less installed furniture, each at its portable
   * value with `cap` marks a unit of weight; food and drink apart. A scan of every item.
   */
  portableWealth(cap: number): { goods: number; food: number };
  /** The item type row. */
  def(typeId: string | number): ItemTypeRow | undefined;
  /** The category path of a type (`food/meat/raw`). */
  categoryOf(typeId: string | number): string;
  /** Room left in a container (units for barrels and bags, items for bins and chests). */
  room(containerId: EntityId): number;
  /** The `Container` record (a copy). */
  containerRecord(id: EntityId): Container | undefined;
  /**
   * `items.findItem(filter, fromTile, movementClass, { reservable: true })`: the nearest matching
   * item reachable from `from`, or 0. Cost: an expanding radius search, then the stock index.
   */
  findItem(filter: ItemFilter, from: TileIndex, movementClass?: MovementClass, opts?: SearchOptions): EntityId;
  /** `items.findItems(filter, count, fromTile, movementClass)`: up to `count` items, nearest first. */
  findItems(filter: ItemFilter, count: number, from: TileIndex, movementClass?: MovementClass, opts?: SearchOptions): EntityId[];
  /** Whether a reservable search under the filter, allowed only the tiles of `area` that `allowed` takes, finds `needed` items (or units) from `from` (T-1796). */
  foundWithin(filter: ItemFilter, needed: number, units: boolean, from: TileIndex, area: ReadonlySet<TileIndex>, allowed?: (tile: TileIndex) => boolean): boolean;
  /** `items.countAvailable(filter)`: available units (the stock counts' rule, under any filter). */
  countAvailable(filter: ItemFilter): number;
  /** `items.availableByMaterial(filter)`: `countAvailable`'s units by material index, in no order; only the materials with some. */
  availableByMaterial(filter: ItemFilter): ReadonlyMap<number, number>;
  /**
   * `items.countReachable(filter, from)`: the units a reservable search from the tile could find, all of them (T-1790).
   * It asks each item of the filter's types: for a scan each hour or a panel, not for each tick.
   */
  countReachable(filter: ItemFilter, from: TileIndex): number;
  /** Units of matching items whatever their flags. */
  countMatching(filter: ItemFilter): number;
  /** `items.takesNamed(filter)`: some item with a name of its own matches (12 passes over it). */
  takesNamed(filter: ItemFilter): boolean;
  /** No fewer units than a reservable search under the filter could find (kept counts, no item read); Infinity when unknown. */
  reservableUnits(filter: ItemFilter): number;
  /** The stockpile a tile belongs to, or 0. */
  stockpileAt(i: TileIndex): EntityId;
  /** The `Stockpile` record of a stockpile zone (a copy). */
  stockpile(id: EntityId): Stockpile | undefined;
  /** `accepts(stockpile, item)` of 13 § Stockpiles. */
  stockpileAccepts(stockpileId: EntityId, itemId: EntityId): boolean;
  /** Empty tiles no haul job holds. */
  freeSlots(stockpileId: EntityId): number;
  /** `findSlot(sp, it)`: a slot, a wanted container to haul in first, or null (refused or full). */
  findSlot(stockpileId: EntityId, itemId: EntityId): Slot | ContainerNeeded | null;
  /** The category path an item files under (a drink by its material's group). */
  itemCategory(id: EntityId): string;
  /** `items.wantsHaulingCount()`: the size of the "wants hauling" set. */
  wantsHaulingCount(): number;
  /** The items of that set that lie where no dwarf can walk, so that no job is made for them (T-1790). */
  beyondReachCount(): number;
  /** The one of them nearest a tile as the crow flies, or 0. */
  beyondReachNearest(to: TileIndex): EntityId;
  /** Whether something lies about for want of room on this stockpile: it has no home, and the stockpile takes it (13 § The "wants hauling" set). Presentation only. */
  waitsForRoom(stockpileId: EntityId): boolean;
  /** The things that lie about since every stockpile that takes them is full (`haulState` 'full'), and their top categories, the most first; counted once an hour (T-1864). Presentation only. */
  wantRoom(): RoomWanted;
  /** Where an item stands with hauling ({@link HaulState}, T-681). */
  haulState(id: EntityId): HaulState;
  /**
   * The presentation's render-dirty signal: the chunks (`Map3D.chunkOf`: `(z * chunksPerCol + cy) *
   * chunksPerRow + cx`) where a loose item was placed, lifted, contained, taken out, created, destroyed, merged, split or
   * rotted after `generation`, and the generation now. Presentation only.
   */
  renderChangesSince(generation: number): { generation: number; chunks: number[] };
}

/**
 * Where an item stands with hauling (13 § The "wants hauling" set): `job` (a haul or dump job holds it), `container`
 * (in the set, waiting for a wanted container), `wants` (in the set, its job to come), `no_stockpile` (no home: no
 * stockpile accepts it), `full` (no home: those that accept it have no room), `beyond` (in the set, and no dwarf can walk
 * to it), `none` (it wants no hauling).
 */
export type RoomWanted = { readonly n: number; readonly kinds: readonly string[]; /** How many of them go into bins, where no stockpile that takes them has a bin or wants one. */ readonly binless: number };
export type HaulState = 'job' | 'container' | 'wants' | 'no_stockpile' | 'full' | 'beyond' | 'none';

export function makeReader(
  core: ItemCore,
  entities: EntityReader,
  search: ItemSearch,
  store: StockpileStore,
  wantsCount: () => number = () => 0,
  isMiasma: (i: TileIndex) => boolean = () => false,
  unburiedDead: (tick: number) => boolean = () => false,
  rotOutlook: (id: EntityId) => RotOutlook | null = () => null,
  haulState: (id: EntityId) => HaulState = () => 'none',
  hauls: { beyond(): number; beyondNearest(to: TileIndex): EntityId; waitsForRoom(stockpileId: EntityId): boolean; wantRoom(): RoomWanted } = { beyond: () => 0, beyondNearest: () => 0, waitsForRoom: () => false, wantRoom: () => ({ n: 0, kinds: [], binless: 0 }) },
  bodies: Pick<ItemsReader, 'raisableAt' | 'raisableBodies' | 'bodiesInTheOpen'> = { raisableAt: () => -1, raisableBodies: () => [], bodiesInTheOpen: () => 0 },
  returns: Pick<ItemsReader, 'inGrave' | 'returnable' | 'returnOrdered'> = { inGrave: () => false, returnable: () => false, returnOrdered: () => null },
): ItemsReader {
  const facts = core.host.facts;
  const typeOf = (typeId: string | number): number => (typeof typeId === 'number' ? typeId : facts.typeIndex(typeId));
  return {
    get: (id) => {
      const it = core.get(id);
      return it === undefined ? undefined : { ...it };
    },
    value: (id) => core.value(id),
    artifacts: () => core.artifacts.serialize(),
    artifactList: () => core.artifacts.records,
    artifactItems: () => core.artifacts.onMap(),
    artifactParts: (id) => {
      const art = core.get(id)?.art;
      return art === undefined ? null : facts.artifacts.parts(art);
    },
    effect: (id, kind) => core.effect(id, kind),
    artifactEffects: (id) => artifactEffects(core.host.entities, facts.registry, id),
    rotStage: (id) => core.get(id)?.rotStage ?? 0,
    rotOutlook,
    isMiasma,
    unburiedDead,
    ...bodies,
    ...returns,
    at: (i) => entities.at(i).filter((id) => core.isItem(id)),
    inContainer: (id) => (core.container(id)?.contents ?? []).slice(),
    carriedItems: (id) => core.carriedItems(id),
    bestUnattendedItems: (from, radius) => core.bestUnattendedItems(from, radius),
    containerOf: (id) => core.get(id)?.containerId ?? 0,
    occupiedCages: () => core.occupiedItems(),
    ofTypes: (types) => core.idsOfTypes(types),
    tileOf: (id) => core.tileOf(id),
    count: (typeId) => core.counts.total(typeOf(typeId)),
    countOf: (typeId) => core.counts.total(typeOf(typeId)),
    available: (typeId) => core.counts.available(typeOf(typeId)),
    stock: (typeId) => {
      const t = typeOf(typeId);
      return { total: core.counts.total(t), available: core.counts.available(t), byQuality: core.counts.byQuality(t) };
    },
    stockedTypes: () => core.counts.types(),
    wealth: () => core.wealth + core.buildingWealth,
    portableWealth: (cap) => core.portableWealth(cap),
    def: (typeId) => facts.types[typeOf(typeId)],
    categoryOf: (typeId) => facts.types[typeOf(typeId)]?.category ?? '',
    room: (id) => core.room(id),
    containerRecord: (id) => {
      const c = core.container(id);
      return c === undefined ? undefined : { ...c, contents: c.contents.slice() };
    },
    findItem: (filter, from, cls, opts) => search.findItem(filter, from, cls, opts),
    findItems: (filter, count, from, cls, opts) => search.findItems(filter, count, from, cls, opts),
    foundWithin: (filter, needed, units, from, area, allowed) => search.foundWithin(filter, needed, units, from, area, 'walker', { reservable: true, ...(allowed === undefined ? {} : { allowedTile: allowed }) }),
    countAvailable: (filter) => search.countAvailable(filter),
    availableByMaterial: (filter) => search.availableByMaterial(filter),
    countReachable: (filter, from) => search.countReachable(filter, from),
    countMatching: (filter) => search.countAll(filter),
    takesNamed: (filter) => search.takesNamed(filter),
    reservableUnits: (filter) => search.reservableUnits(filter),
    stockpileAt: (i) => store.stockpileAt(i),
    stockpile: (id) => {
      const sp = store.stockpile(id);
      if (sp === undefined) return undefined;
      const f = sp.filter;
      return {
        ...sp,
        filter: { ...f, categories: f.categories.slice(), materialClasses: f.materialClasses === 'any' ? 'any' : f.materialClasses.slice(),
          ...(f.materialTags !== undefined ? { materialTags: f.materialTags.slice() } : {}) },
        containersWanted: { ...sp.containersWanted },
        linkedSources: sp.linkedSources.slice(),
      };
    },
    stockpileAccepts: (sp, id) => store.accepts(sp, id),
    freeSlots: (sp) => store.freeSlots(sp),
    findSlot: (sp, id) => store.findSlot(sp, id),
    wantsHaulingCount: () => wantsCount(),
    beyondReachCount: () => hauls.beyond(),
    beyondReachNearest: (to) => hauls.beyondNearest(to),
    waitsForRoom: (id) => hauls.waitsForRoom(id),
    wantRoom: () => hauls.wantRoom(),
    haulState,
    renderChangesSince: (generation) => core.renderChangesSince(generation),
    itemCategory: (id) => {
      const it = core.get(id);
      return it === undefined ? '' : store.categoryOf(it);
    },
  };
}

/** Whether an entity has an `Item` (for callers holding only the entity reader). */
export function isItemEntity(entities: EntityReader, id: EntityId): boolean {
  return entities.has(id, C.Item);
}
