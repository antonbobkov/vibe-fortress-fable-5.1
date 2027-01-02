/**
 * The item API of 13: `02-systems/13-items-and-storage.md` § Concepts (items, stacks, containers),
 * § Placement and pickup, § Forbid, dump, melt, claim, § Stock counts, § Value (wealth), and
 * § Interfaces › Item API. `module-interfaces.md` § The spawn API: `spawn.item` lands here.
 *
 * Every mutation goes through {@link ItemCore.mutate}, which takes the item's old contribution out
 * of the stock counts and the wealth and puts the new one in, so the incremental counts always
 * equal a recount (property `item accounting`).
 */

import { isBodiless } from '@core/species-flags';
import { C, ItemFlag, type Container, type Item, type ItemArt, type ItemEnchant, type Position } from '@core/components';
import { FLUID_MAX_LEVEL } from '@core/path-constants';
import { CHUNK_SIZE } from '@core/constants';
import { TileKind, isSolidBottomed, type Map3D } from '@core/map3d';
import { entityIndex, type EntityStore } from '@core/entities';
import type { GameEvent } from '@core/events';
import type { ArtifactDesign, ArtifactGain, ArtifactLoss, ArtifactSpec, KeptArtifact, LayOptions } from '@core/artifacts';
import type { ItemsApi, SpatialWriter } from '@core/system';
import type { RngStream } from '@core/rng';
import type { EntityId, Idx, Quality, Tick, TileIndex } from '@core/types';
import { AvailableUnits, StockCounts, UNRESERVABLE, isAvailable, type Contribution } from './counts';
import type { ItemFacts } from './facts';
import { ART_BEARERS_KEPT, CONTAINED_MEMO_KEPT, TREASURE_MATERIAL, TREASURE_TILES } from './constants';
import { raiseBody } from './bodies';
import { ArtifactList } from './artifact-list';
import { itemEffect } from './item-effects';
import { artifactValue, isCraftCategory, itemValue, portableValue, storiedValue, weightUnits } from './value';
import { ARTIFACT_RENOWN_CAP } from '@systems/threats/constants';

/** 13 § Value: the stuffing that makes a featherbed (`items.md` § Furniture, `stuffed`). */
const FEATHER_STUFFING = 'feather';
/** `ItemDestroyed.reason`s of a thing that left the map with whoever took it, wherever it was as it went. */
const OFF_THE_MAP: ReadonlySet<string> = new Set(['stolen', 'left_map', 'left_abroad']);

export interface ItemHost {
  readonly map: Map3D;
  readonly entities: EntityStore;
  readonly facts: ItemFacts;
  spatial(): SpatialWriter | null;
  emit(event: GameEvent): void;
  tick(): number;
  /** The tile of a holder that is not an item (the wagon: a building's container; D-074), or -1. */
  holderTile?(id: EntityId): TileIndex;
  /** An item was destroyed: 11 lets it go from every job at once (`jobs.itemDestroyed`), in whatever phase of the tick. */
  destroyed?(id: EntityId): void;
  /** A cage was destroyed where it lay or stood, with a creature in it: the creature is let out on that tile. */
  letOut?(creature: EntityId, tile: TileIndex): void;
  /** A cage left the map with a creature in it: the creature is off the map too, with what it wears. */
  gone?(creature: EntityId): void;
  /** A thing not made yet has the name: a master's idea (10 § Inspiration). */
  thoughtOf?(name: string): boolean;
}

/** What happened to an item, for the listeners that keep derived sets (the wants-hauling set). */
export type ItemChange = 'created' | 'placed' | 'lifted' | 'contained' | 'flags' | 'count' | 'destroyed';

/** {@link ItemCore}'s portable terms by entity slot: not counted, goods, or food and drink. */
const PORTABLE_NONE = 0;
const PORTABLE_GOODS = 1;
const PORTABLE_FOOD = 2;

export type ItemListener = (id: EntityId, change: ItemChange) => void;

/**
 * A container's contents with one more item, ascending: as a push and a sort would leave them, without the sort when
 * they are already ascending (a caravan's hundreds of goods go into one container).
 */
export function withOne(contents: EntityId[], id: EntityId): void {
  let ascending = true;
  for (let k = 1; k < contents.length; k += 1) {
    if ((contents[k - 1] as number) > (contents[k] as number)) { ascending = false; break; }
  }
  if (!ascending) {
    contents.push(id);
    contents.sort((a, b) => a - b);
    return;
  }
  let lo = 0;
  let hi = contents.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((contents[mid] as number) <= id) lo = mid + 1;
    else hi = mid;
  }
  contents.splice(lo, 0, id);
}

export class ItemCore implements ItemsApi {
  readonly host: ItemHost;
  readonly counts = new StockCounts();
  /** T-1433: the available units by type and material, and the empty containers among them (`countAvailable`). */
  readonly availableUnits = new AvailableUnits();
  /** Fortress wealth from items (13 § Value), plus the building values 14 reports. */
  wealth = 0;
  /** Building contributions (`BuildingCompleted` / `BuildingRemoved`, 14 § Value). */
  buildingWealth = 0;
  private readonly listeners: ItemListener[] = [];
  private searchTypes: Map<number, Set<EntityId>> | null = null;
  private readonly indexedItems = new Map<EntityId, { type: number; carrier: EntityId; container: EntityId; location: number; looseTile: number; looseValue: number }>();
  private readonly carriers = new Map<EntityId, Set<EntityId>>();
  private readonly contained = new Map<EntityId, Set<EntityId>>();
  private readonly locations = new Map<number, Set<EntityId>>();
  private readonly typeChunks = new Map<number, Set<number>>();
  private readonly looseItems = new Map<TileIndex, Set<EntityId>>();
  private readonly looseBest = new Map<TileIndex, { id: EntityId; value: number }>();
  private readonly looseDirty = new Set<TileIndex>();
  private readonly looseBands = new Map<number, Set<EntityId>>();
  private readonly looseBandOrder = new Map<number, EntityId[]>();
  private looseOrder: EntityId[] | null = null;
  /**
   * T-1437: `bestUnattendedItems(from, radius)`'s answers by `from × 1024 + radius`, kept while no tile's best
   * loose item changes (cleared with `looseOrder`): a raiding party's members on the same few tiles ask the same
   * square every tick. Derived, never saved.
   */
  private readonly looseSquares = new Map<number, readonly EntityId[]>();
  /**
   * The presentation's render-dirty signal (13 § Interfaces › Reader, `items.renderChangesSince`):
   * a generation counted up by every change to what lies on a tile, and per chunk (`Map3D.chunkOf`)
   * the generation of its last change. Derived and presentation only: never saved, never read by a
   * rule, no random drawn; a world's hash does not see it.
   */
  private renderGen = 0;
  /**
   * § Portable value's terms of every item by entity slot, kept as the stock counts and the wealth
   * are (T-1161: the day's renown read 25,000 items' rows and values): whether portable wealth counts
   * the item and as what, its value, and its carry weight. Derived, never saved; rebuilt after load.
   */
  private portableKind = new Uint8Array(0);
  private portableValues = new Float64Array(0);
  private portableWeights = new Float64Array(0);
  /** Each slot's portable value at `termsCap`, the cap last asked for (written with the terms once asked). */
  private portableTerms = new Float64Array(0);
  private termsCap: number | null = null;
  private renderStamps: Float64Array | null = null;

  /** § Artifacts, The list. */
  readonly artifacts: ArtifactList;

  /** Derived stock instances; rebuilt after load, never part of simulation state. */
  resetSearchIndex(): void {
    this.markRenderAll();
    this.searchTypes = null;
    this.typeChanges += 1;
    this.indexedItems.clear();
    this.carriers.clear();
    this.contained.clear();
    this.locations.clear();
    this.typeChunks.clear();
    this.looseItems.clear();
    this.looseBest.clear();
    this.looseDirty.clear();
    this.looseBands.clear();
    this.looseBandOrder.clear();
    this.looseOrder = null;
    this.looseSquares.clear();
  }

  /** Visits every item of the given types, in no particular order (a sum over them does not depend on it). */
  forEachOfTypes(types: readonly number[], visit: (id: EntityId) => void): void {
    this.ensureSearchIndex();
    for (const type of types) {
      const ids = this.searchTypes?.get(type);
      if (ids !== undefined) for (const id of ids) visit(id);
    }
  }

  idsOfTypes(types: readonly number[]): EntityId[] {
    this.ensureSearchIndex();
    const ids: EntityId[] = [];
    for (const type of types) for (const id of this.searchTypes?.get(type) ?? []) ids.push(id);
    return ids.sort((a, b) => entityIndex(a) - entityIndex(b));
  }

  hasTypes(types: readonly number[]): boolean {
    this.ensureSearchIndex();
    return types.some((type) => (this.searchTypes?.get(type)?.size ?? 0) > 0);
  }

  /** The same spatial rings as item search, narrowed by type before visiting instances. */
  radiusItems(types: readonly number[], from: TileIndex, radius: number): EntityId[] {
    this.ensureSearchIndex();
    const map = this.map;
    const fx = map.xOf(from); const fy = map.yOf(from); const fz = map.zOf(from);
    const out: EntityId[] = [];
    const inRadius = (id: EntityId): boolean => {
      const pos = this.entities.get(id, C.Position);
      return pos !== undefined && map.inBounds(pos.x, pos.y, pos.z)
        && Math.max(Math.abs(fx - pos.x), Math.abs(fy - pos.y), Math.abs(fz - pos.z)) <= radius;
    };
    const stride = this.host.facts.typeCount + 1;
    for (const type of types) for (const chunk of this.typeChunks.get(type) ?? []) {
      const cx = chunk % map.chunksPerRow;
      const cy = Math.floor(chunk / map.chunksPerRow) % map.chunksPerCol;
      const z = Math.floor(chunk / (map.chunksPerRow * map.chunksPerCol));
      if (Math.abs(fz - z) > radius || cx < Math.floor((fx - radius) / CHUNK_SIZE)
        || cx > Math.floor((fx + radius) / CHUNK_SIZE) || cy < Math.floor((fy - radius) / CHUNK_SIZE)
        || cy > Math.floor((fy + radius) / CHUNK_SIZE)) continue;
      for (const id of this.locations.get(chunk * stride + type) ?? []) if (inRadius(id)) out.push(id);
    }
    // Containers move independently of their children; read their live position here.
    for (const [holder, ids] of this.holdersOf(types)) {
      if (!this.isItem(holder) || !inRadius(holder)) continue;
      const contents = this.container(holder)?.contents;
      if (contents !== undefined) for (const id of ids) if (contents.includes(id)) out.push(id);
    }
    return out.sort((a, b) => a - b);
  }

  /**
   * T-1796: the items of these types that lie on a tile of the area, on the ground or in a container on it, in no
   * particular order: read from the chunks the area lies in, not from the whole stock. A carried item may be among them.
   */
  forEachWithin(types: readonly number[], area: ReadonlySet<TileIndex>, visit: (id: EntityId) => boolean): void {
    for (const id of this.lyingWithin(types, area)) if (!visit(id)) return;
  }

  /**
   * {@link forEachWithin}'s items, kept by area and types while no thing comes to lie elsewhere ({@link lieKey}): what the
   * dwarves who shelter in one room look for lies in the same few barrels for all of them, or nowhere.
   */
  private lyingWithin(types: readonly number[], area: ReadonlySet<TileIndex>): readonly EntityId[] {
    this.ensureSearchIndex();
    const key = this.lieKey();
    let kept = this.lying.get(area);
    if (kept === undefined || kept.key !== key) this.lying.set(area, (kept = { key, byTypes: new Map() }));
    const known = kept.byTypes.get(types);
    if (known !== undefined) return known;
    let chunks = this.areaChunks.get(area);
    if (chunks === undefined) {
      chunks = new Set(Array.from(area, (t) => this.map.chunkOf(t)));
      this.areaChunks.set(area, chunks);
    }
    const ids: EntityId[] = [];
    const stride = this.host.facts.typeCount + 1;
    for (const type of types) {
      const has = this.typeChunks.get(type);
      if (has === undefined) continue;
      for (const chunk of chunks) {
        if (!has.has(chunk)) continue;
        for (const id of this.locations.get(chunk * stride + type) ?? []) if (area.has(this.positionTile(id))) ids.push(id);
      }
    }
    for (const [tile, held] of this.holdersPlaced(types)) if (area.has(tile)) for (const id of held) ids.push(id);
    kept.byTypes.set(types, ids);
    return ids;
  }

  private readonly lying = new WeakMap<ReadonlySet<TileIndex>, { readonly key: string; readonly byTypes: Map<readonly number[], readonly EntityId[]> }>();

  /**
   * The tile of each of the {@link holdersOf} these types, with the items in it: containers move independently of their
   * children, and what is in one lies on its tile, read by the first of them. Kept as {@link lyingWithin} is.
   */
  private holdersPlaced(types: readonly number[]): readonly (readonly [TileIndex, readonly EntityId[]])[] {
    const key = this.lieKey();
    const kept = this.placedKept.get(types);
    if (kept?.key === key) return kept.list;
    const list = this.holdersOf(types).map(([, ids]) => [this.tileOf(ids[0] as EntityId), ids] as const);
    this.placedKept.set(types, { key, list });
    return list;
  }

  private readonly placedKept = new WeakMap<readonly number[], { readonly key: string; readonly list: readonly (readonly [TileIndex, readonly EntityId[]])[] }>();

  /**
   * Changes whenever {@link tileOf} or the search index may answer otherwise for some item: one is made, destroyed, moved,
   * put in or taken out, taken up, installed or of another type; whoever or whatever has a `Position` moves; a building is
   * written. Not when an item is reserved, forbidden or counted anew: who reads what lies somewhere asks that of each.
   */
  private lieKey(): string {
    const e = this.entities;
    return `${this.placeNotices}|${this.lieWrites}|${this.typeChanges}|${this.holdChanges}|${e.revision(C.Position)}|${e.revision(C.Building)}`;
  }

  /** Counts the writes of what holds an item (container, carrier, `Installed`), the items indexed under another place, and the entities gone. Derived, never saved. */
  private lieWrites = 0;

  /** The chunks of each area {@link forEachWithin} was asked of: an area's tiles never change. */
  private readonly areaChunks = new WeakMap<ReadonlySet<TileIndex>, ReadonlySet<number>>();

  /**
   * The holders of items of these types with the items of theirs, kept while no item's type or container changes
   * (`typeChanges`, `holdChanges`): a search asks it at each of its rings (T-1595).
   */
  private holdersOf(types: readonly number[]): readonly (readonly [EntityId, readonly EntityId[]])[] {
    const kept = this.holdersKept.get(types);
    if (kept !== undefined && kept.typeChanges === this.typeChanges && kept.holdChanges === this.holdChanges) return kept.list;
    const wanted = new Set(types);
    const list: [EntityId, EntityId[]][] = [];
    for (const [holder, ids] of this.contained) {
      const of = Array.from(ids).filter((id) => wanted.has(this.get(id)?.type ?? 0));
      if (of.length > 0) list.push([holder, of]);
    }
    this.holdersKept.set(types, { typeChanges: this.typeChanges, holdChanges: this.holdChanges, list });
    return list;
  }

  /** Counts each item's container changing in the search index; derived, never saved. */
  private holdChanges = 0;
  private readonly holdersKept = new WeakMap<readonly number[], { readonly typeChanges: number; readonly holdChanges: number; readonly list: readonly (readonly [EntityId, readonly EntityId[]])[] }>();

  carriedItems(carrier: EntityId): EntityId[] {
    this.ensureSearchIndex();
    return Array.from(this.carriers.get(carrier) ?? []).filter((id) => this.get(id)?.carriedBy === carrier)
      .sort((a, b) => entityIndex(a) - entityIndex(b));
  }

  /** Thief ranking: one maximum per eligible tile, descending value then ascending entity slot. */
  bestUnattendedItems(from?: TileIndex, radius?: number): EntityId[] {
    this.ensureSearchIndex();
    for (const tile of this.looseDirty) {
      let best: { id: EntityId; value: number } | undefined;
      for (const id of this.looseItems.get(tile) ?? []) {
        const item = this.get(id);
        if (item === undefined || item.carriedBy !== 0 || item.containerId !== 0
          || (item.flags & ItemFlag.Forbidden) !== 0 || this.positionTile(id) !== tile) continue;
        const value = this.valueOf(item);
        if (best === undefined || value > best.value
          || (value === best.value && entityIndex(id) < entityIndex(best.id))) best = { id, value };
      }
      this.setLooseBest(tile, best);
    }
    this.looseDirty.clear();
    if (from !== undefined && radius !== undefined) {
      if (!this.map.validIndex(from) || radius < 0) return [];
      const key = radius < 1024 ? from * 1024 + radius : -1;
      const kept = key < 0 ? undefined : this.looseSquares.get(key);
      if (kept !== undefined) return kept.slice();
      const x = this.map.xOf(from), y = this.map.yOf(from), z = this.map.zOf(from);
      const candidates: { id: EntityId; value: number }[] = [];
      for (let yy = Math.max(0, Math.ceil(y - radius)); yy <= Math.min(this.map.h - 1, y + radius); yy++) {
        for (let xx = Math.max(0, Math.ceil(x - radius)); xx <= Math.min(this.map.w - 1, x + radius); xx++) {
          const best = this.looseBest.get(this.map.index(xx, yy, z));
          if (best !== undefined) candidates.push(best);
        }
      }
      const ids = candidates.sort((a, b) => b.value - a.value || entityIndex(a.id) - entityIndex(b.id)).map((best) => best.id);
      if (key >= 0) {
        if (this.looseSquares.size >= 4096) this.looseSquares.clear();
        this.looseSquares.set(key, ids.slice());
      }
      return ids;
    }
    if (this.looseOrder === null) {
      this.looseOrder = [];
      for (const value of Array.from(this.looseBands.keys()).sort((a, b) => b - a)) {
        let ids = this.looseBandOrder.get(value);
        if (ids === undefined) {
          ids = Array.from(this.looseBands.get(value) ?? []).sort((a, b) => entityIndex(a) - entityIndex(b));
          this.looseBandOrder.set(value, ids);
        }
        for (const id of ids) this.looseOrder.push(id);
      }
    }
    return this.looseOrder.slice();
  }

  private setLooseBest(tile: TileIndex, best: { id: EntityId; value: number } | undefined): void {
    const old = this.looseBest.get(tile);
    if (old?.id === best?.id && old?.value === best?.value) return;
    if (old !== undefined) {
      const ids = this.looseBands.get(old.value);
      ids?.delete(old.id);
      if (ids?.size === 0) this.looseBands.delete(old.value);
      this.looseBandOrder.delete(old.value);
    }
    if (best === undefined) this.looseBest.delete(tile);
    else {
      this.looseBest.set(tile, best);
      let ids = this.looseBands.get(best.value);
      if (ids === undefined) { ids = new Set(); this.looseBands.set(best.value, ids); }
      ids.add(best.id);
      this.looseBandOrder.delete(best.value);
    }
    this.looseOrder = null;
    this.looseSquares.clear();
  }

  private indexLoose(id: EntityId, before: number, beforeValue: number, after: number, value: number): void {
    if (before !== after) {
      if (before >= 0) {
        const ids = this.looseItems.get(before);
        ids?.delete(id);
        if (ids?.size === 0) this.looseItems.delete(before);
        if (this.looseBest.get(before)?.id === id) {
          this.setLooseBest(before, undefined);
          this.looseDirty.add(before);
        }
      }
      if (after >= 0) {
        let ids = this.looseItems.get(after);
        if (ids === undefined) { ids = new Set(); this.looseItems.set(after, ids); }
        ids.add(id);
      }
    }
    if (after < 0) return;
    const best = this.looseBest.get(after);
    if (best?.id === id && value < beforeValue) this.looseDirty.add(after);
    if (!this.looseDirty.has(after) && (best === undefined || value > best.value
      || (value === best.value && entityIndex(id) < entityIndex(best.id)))) this.setLooseBest(after, { id, value });
  }

  /**
   * The items of these types in a container of the class, in entity order. Kept while no item's type changes and no
   * container changes (`typeChanges`, the `Container` revision): the dwarves that look for a drink in one tick read
   * the list once.
   */
  containedItems(classId: string, types: readonly number[]): readonly EntityId[] {
    this.ensureSearchIndex();
    const key = `${classId}|${types.join(',')}`;
    const containers = this.entities.revision(C.Container);
    const kept = this.containedMemo.get(key);
    if (kept !== undefined && kept.typeChanges === this.typeChanges && kept.containers === containers) return kept.ids;
    const ids: EntityId[] = [];
    for (const type of types) for (const id of this.searchTypes?.get(type) ?? []) {
      const container = this.get(id)?.containerId ?? 0;
      if (container !== 0 && this.container(container)?.classId === classId) ids.push(id);
    }
    ids.sort((a, b) => entityIndex(a) - entityIndex(b));
    if (this.containedMemo.size >= CONTAINED_MEMO_KEPT) this.containedMemo.clear();
    this.containedMemo.set(key, { typeChanges: this.typeChanges, containers, ids });
    return ids;
  }

  /** Counts each item's type changing, an item made or gone in the search index; derived, never saved. */
  private typeChanges = 0;
  private readonly containedMemo = new Map<string, { readonly typeChanges: number; readonly containers: number; readonly ids: readonly EntityId[] }>();

  private ensureSearchIndex(): void {
    if (this.searchTypes === null) {
      this.searchTypes = new Map();
      for (const id of this.entities.with(C.Item)) this.indexItem(id);
    }
  }

  private indexItem(id: EntityId): void {
    if (this.searchTypes === null) return;
    const old = this.indexedItems.get(id);
    const item = this.get(id);
    const update = (index: Map<number, Set<EntityId>>, before: number | undefined, after: number | undefined): void => {
      if (before === after) return;
      if (before !== undefined) {
        const ids = index.get(before);
        ids?.delete(id);
        if (ids?.size === 0) index.delete(before);
      }
      if (after !== undefined && after !== 0) {
        let ids = index.get(after);
        if (ids === undefined) { ids = new Set(); index.set(after, ids); }
        ids.add(id);
      }
    };
    if (old?.type !== item?.type) this.typeChanges += 1;
    if (old?.container !== item?.containerId) this.holdChanges += 1;
    update(this.searchTypes, old?.type, item?.type);
    update(this.carriers, old?.carrier, item?.carriedBy);
    update(this.contained, old?.container, item?.containerId);
    const tile = this.positionTile(id);
    const looseTile = item !== undefined && tile >= 0 && item.carriedBy === 0 && item.containerId === 0
      && (item.flags & ItemFlag.Forbidden) === 0 ? tile : -1;
    const looseValue = looseTile >= 0 && item !== undefined ? this.valueOf(item) : 0;
    this.indexLoose(id, old?.looseTile ?? -1, old?.looseValue ?? 0, looseTile, looseValue);
    const location = item === undefined || tile < 0 ? 0 : this.map.chunkOf(tile) * (this.host.facts.typeCount + 1) + item.type;
    update(this.locations, old?.location, location);
    const stride = this.host.facts.typeCount + 1;
    if (old?.location !== location) {
      this.lieWrites += 1;
      if (old !== undefined && old.location !== 0 && !this.locations.has(old.location)) {
        this.typeChunks.get(old.location % stride)?.delete(Math.floor(old.location / stride));
      }
      if (location !== 0) {
        let chunks = this.typeChunks.get(location % stride);
        if (chunks === undefined) { chunks = new Set(); this.typeChunks.set(location % stride, chunks); }
        chunks.add(Math.floor(location / stride));
      }
    }
    if (item === undefined) this.indexedItems.delete(id);
    else if (old?.type !== item.type || old?.carrier !== item.carriedBy || old?.container !== item.containerId || old?.location !== location
      || old?.looseTile !== looseTile || old?.looseValue !== looseValue) {
      this.indexedItems.set(id, { type: item.type, carrier: item.carriedBy, container: item.containerId, location, looseTile, looseValue });
    }
  }

  constructor(host: ItemHost) {
    this.host = host;
    this.artifacts = new ArtifactList({
      tick: () => host.tick(),
      emit: (event) => host.emit(event),
      keep: (it, art) => this.keepArtifact(it, art),
    });
    // An item destroyed by any path leaves portable wealth with it.
    host.entities.onDestroy((id) => {
      this.setPortable(id, null);
      this.occupied.delete(id);
      this.lieWrites += 1;
    });
  }

  private get map(): Map3D {
    return this.host.map;
  }

  private get entities(): EntityStore {
    return this.host.entities;
  }

  listen(listener: ItemListener): void {
    this.listeners.push(listener);
  }

  /**
   * Counts the notices about a container item (created, placed, lifted, flagged): the stockpiles'
   * containers moved. Derived; hauling reads it to know that a waiting item should be looked at again.
   */
  containerNotices = 0;

  /**
   * Counts the notices that move an item, or make or destroy one (created, placed, lifted, contained, destroyed): where
   * the items lie has not changed while it stands. Derived; the item search keeps what it read of where they lie by it.
   */
  placeNotices = 0;

  private notify(id: EntityId, change: ItemChange): void {
    if (this.entities.has(id, C.Container)) this.containerNotices += 1;
    if (change !== 'flags' && change !== 'count') this.placeNotices += 1;
    this.indexItem(id);
    for (let k = 0; k < this.listeners.length; k += 1) (this.listeners[k] as ItemListener)(id, change);
  }

  // ---------- the render-dirty signal ----------

  /** A tile's loose items changed (placed, lifted, contained, taken out, created, destroyed, merged, split, rotted). */
  private markRender(tile: TileIndex): void {
    if (tile < 0) return;
    this.renderGen += 1;
    this.stamps()[this.map.chunkOf(tile)] = this.renderGen;
  }

  /** Every chunk changed (a load). */
  private markRenderAll(): void {
    this.renderGen += 1;
    this.stamps().fill(this.renderGen);
  }

  /**
   * The generation at which the loose items of the tile's chunk last changed (`renderChangesSince`'s stamps): 13's
   * tiles out of the way keep what they read of a chunk's items while it stands. Derived, never saved.
   */
  looseItemsStamp(tile: TileIndex): number {
    return this.stamps()[this.map.chunkOf(tile)] ?? 0;
  }

  private stamps(): Float64Array {
    this.renderStamps ??= new Float64Array(this.map.chunksPerRow * this.map.chunksPerCol * this.map.d);
    return this.renderStamps;
  }

  /**
   * What is drawn of an item changed: the tile it lies on, or the tile of the item that holds it
   * (a container's fullness, a dead dwarf's worn gear).
   */
  private markDrawn(id: EntityId, it: Item | undefined): void {
    const tile = this.positionTile(id);
    if (tile >= 0) {
      this.markRender(tile);
      return;
    }
    const holder = it === undefined ? 0 : it.containerId !== 0 ? it.containerId : it.carriedBy;
    if (holder !== 0 && this.isItem(holder)) this.markRender(this.positionTile(holder));
  }

  /**
   * `items.renderChangesSince(generation)`: the chunks (`Map3D.chunkOf`: `(z * chunksPerCol + cy) *
   * chunksPerRow + cx`) whose loose items changed after `generation`, and the generation now.
   * Presentation only.
   */
  renderChangesSince(generation: number): { generation: number; chunks: number[] } {
    const chunks: number[] = [];
    if (generation !== this.renderGen) {
      const stamps = this.stamps();
      for (let c = 0; c < stamps.length; c += 1) if ((stamps[c] as number) > generation) chunks.push(c);
    }
    return { generation: this.renderGen, chunks };
  }

  // ---------- reading ----------

  isItem(id: EntityId): boolean {
    return this.entities.has(id, C.Item);
  }

  get(id: EntityId): Item | undefined {
    return this.entities.get(id, C.Item);
  }

  item(id: EntityId): Item {
    const it = this.entities.get(id, C.Item);
    if (it === undefined) throw new RangeError(`items: ${id} is not a living item`);
    return it;
  }

  container(id: EntityId): Container | undefined {
    return this.entities.get(id, C.Container);
  }

  /**
   * The tile an item is on: its own, its container's, or its carrier's; -1 when nowhere. What lies
   * in the linked item of built furniture (a hospital's chest) is on the furniture's tile; the
   * linked item itself stays off the map.
   */
  tileOf(id: EntityId): TileIndex {
    let contained = false;
    for (let depth = 0; depth < 8; depth += 1) {
      const p = this.entities.get<Position>(id, C.Position);
      if (p !== undefined) return this.map.inBounds(p.x, p.y, p.z) ? this.map.index(p.x, p.y, p.z) : -1;
      const it = this.entities.get(id, C.Item);
      if (it === undefined) return this.host.holderTile?.(id) ?? -1;
      if (it.containerId !== 0) {
        id = it.containerId;
        contained = true;
      } else if (it.carriedBy !== 0) id = it.carriedBy;
      else return contained && (it.flags & ItemFlag.Installed) !== 0 ? (this.host.holderTile?.(id) ?? -1) : -1;
    }
    return -1;
  }

  /** The ids of the items lying on a tile (with a `Position`), ascending. */
  itemsOn(tile: TileIndex, entitiesAt: (i: TileIndex) => readonly EntityId[]): EntityId[] {
    return entitiesAt(tile).filter((id) => this.isItem(id));
  }

  /** `value(item)` of 13 § Value. */
  value(id: EntityId): number {
    const it = this.get(id);
    return it === undefined ? 0 : this.valueOf(it);
  }

  valueOf(it: Item): number {
    if (it.art !== undefined) return this.artifactWorth(it, it.art);
    return this.ordinaryValue(it);
  }

  /** § Value, an artifact: the factor of its trait points after its quality and before its stone's addition. */
  private artifactWorth(it: Item, art: ItemArt): number {
    const facts = this.host.facts;
    const row = facts.row(it.type);
    let worth = artifactValue(facts.materialValue(it.material), row.mult, it.quality, row.quality, facts.artifacts.traitPoints(art), art.floor);
    const story = art.kills === undefined ? undefined : facts.artifacts.effectsOf(art).find((e) => e.kind === 'value_per_kill_percent');
    if (story !== undefined) worth = storiedValue(worth, story.value, story.cap ?? 0, art.kills as number);
    return it.enchant === undefined ? worth : worth + facts.enchantValue(it.enchant.id, it.count);
  }

  /** 18 § Renown: what of an item's worth counts toward renown: all of it, but for an artifact's at most `ARTIFACT_RENOWN_CAP` or its ordinary value. */
  private renownValue(it: Item): number {
    return it.art === undefined ? this.valueOf(it) : Math.min(this.valueOf(it), Math.max(ARTIFACT_RENOWN_CAP, this.ordinaryValue(it)));
  }

  /** `value(item)` as if it were no artifact. */
  private ordinaryValue(it: Item): number {
    const row = this.host.facts.row(it.type);
    // 13 § Value: a stuffed item stuffed with feathers (a featherbed's bedding and pillow) is worth its type's `mult` × 2.
    const mult = it.stuffing !== undefined && this.host.facts.materialIdOf(it.stuffing) === FEATHER_STUFFING ? row.mult * 2 : row.mult;
    const base = itemValue(this.host.facts.materialValue(it.material), mult, it.quality, row.quality, it.count, it.age ?? 0, isCraftCategory(row.category));
    return it.enchant === undefined ? base : base + this.host.facts.enchantValue(it.enchant.id, it.count);
  }

  /** 13 § Value: fortress possessions, excluding merchants' goods and unrecovered foreign items. */
  private counted(it: Item): boolean {
    return (it.flags & (ItemFlag.Merchant | ItemFlag.Foreign)) === 0;
  }

  /**
   * 13 § Stock counts: whether the item is available: {@link isAvailable}, and in no forbidden container, out of which no
   * search takes anything (meals in barrels the player forbade once stood in the counts while the hall starved beside them).
   */
  free(it: Item): boolean {
    return isAvailable(it.flags, it.occupantId ?? 0, it.carriedBy) &&
      (it.containerId === 0 || ((this.get(it.containerId)?.flags ?? 0) & ItemFlag.Forbidden) === 0);
  }

  private contribution(it: Item): Contribution {
    return {
      type: it.type,
      units: it.count,
      materialClass: this.host.facts.materialClass(it.material),
      quality: it.quality,
      available: this.free(it),
    };
  }

  /**
   * The items (of any holder, merchants' and foreign ones too) that carry the melt mark: a search that
   * requires the mark looks at no other. Derived from the items; rebuilt after load.
   */
  readonly meltMarked = new Set<EntityId>();

  /** The only items that can carry every flag in `required`, in no order; undefined where it may be any (only the melt mark is tracked). */
  flagged(required: number): ReadonlySet<EntityId> | undefined {
    return (required & ItemFlag.Melt) !== 0 ? this.meltMarked : undefined;
  }

  /** The items holding a creature (an occupied cage), of any holder. Derived from the items; rebuilt after load. */
  private readonly occupied = new Set<EntityId>();

  /** The items holding a creature (`occupantId` set), in entity order. */
  occupiedItems(): EntityId[] {
    return Array.from(this.occupied).sort((a, b) => entityIndex(a) - entityIndex(b));
  }

  /** The items with a name of their own (`Item.name`), of any holder. Derived from the items; rebuilt after load. */
  private readonly named = new Set<EntityId>();

  /** The items with a name of their own; the order means nothing. */
  namedItems(): ReadonlySet<EntityId> {
    return this.named;
  }

  private account(id: EntityId, it: Item, sign: 1 | -1): void {
    if ((it.flags & ItemFlag.Melt) !== 0) {
      if (sign > 0) this.meltMarked.add(id);
      else this.meltMarked.delete(id);
    }
    if (it.name !== undefined) {
      if (sign > 0) this.named.add(id);
      else this.named.delete(id);
    }
    if ((it.occupantId ?? 0) !== 0) {
      if (sign > 0) this.occupied.add(id);
      else this.occupied.delete(id);
    }
    this.setPortable(id, sign > 0 ? it : null);
    if ((it.flags & UNRESERVABLE) === 0 && it.carriedBy === 0) this.availableUnits.addReservable(it.type, it.material, it.count, (it.occupantId ?? 0) === 0, sign);
    if (!this.counted(it)) return;
    this.counts.add(this.contribution(it), sign);
    if (this.free(it)) this.availableUnits.add(it.type, it.material, it.count, this.emptyOwn(id, it), sign);
    this.wealth += sign * this.valueOf(it);
  }

  /** Whether an item is an empty container of its type's own class (an empty-container filter of that class matches it). */
  private emptyOwn(id: EntityId, it: Item): boolean {
    const cls = this.host.facts.containerClassOf(it.type);
    if (cls === '') return false;
    const c = this.container(id);
    return c !== undefined && c.classId === cls && c.contents.length === 0;
  }

  /** Writes a holder's `Container` (its contents changed), keeping the available empty containers exact (T-1433). */
  private writeContainer(holder: EntityId, next: Container): void {
    const it = this.get(holder);
    const kept = it !== undefined && this.counted(it) && this.free(it);
    if (kept && this.emptyOwn(holder, it)) this.availableUnits.addEmpty(it.type, it.material, it.count, -1);
    this.entities.add(holder, C.Container, next);
    if (kept && this.emptyOwn(holder, it)) this.availableUnits.addEmpty(it.type, it.material, it.count, 1);
  }

  /** Rewrite an item's record, keeping the counts and the wealth exact. */
  private mutate(id: EntityId, patch: Partial<Item>): Item {
    const before = this.item(id);
    const after: Item = { ...before, ...patch };
    this.account(id, before, -1);
    this.entities.add(id, C.Item, after);
    if (before.containerId !== after.containerId || before.carriedBy !== after.carriedBy || ((before.flags ^ after.flags) & ItemFlag.Installed) !== 0) this.lieWrites += 1;
    this.account(id, after, 1);
    if (drawnChanged(before, after)) {
      this.markDrawn(id, before);
      this.markDrawn(id, after);
    }
    return after;
  }

  // ---------- placement ----------

  /**
   * Where a thing dropped on `tile` comes to rest: the tile itself when it has a bottom, else the
   * first solid-bottomed tile below, stopping on full fluid (13 § Placement and pickup: "the item
   * falls (movement helper rules) to the first solid-bottomed tile below").
   */
  landingTile(tile: TileIndex): TileIndex {
    const land = this.fallFrom(tile);
    const { map } = this;
    if (map.kindAt(land) !== TileKind.Open || map.fluidLevelAt(land) === FLUID_MAX_LEVEL) return land;
    // On top of a tree, a boulder or a wall, where nobody can go: it comes down beside it, the shortest way.
    let best = -1;
    for (const n of map.neighbors8(land)) {
      const at = this.fallFrom(n);
      if (isSolidBottomed(map.kindAt(at)) && (best < 0 || map.zOf(at) > map.zOf(best) || (map.zOf(at) === map.zOf(best) && at < best))) best = at;
    }
    return best < 0 ? land : best;
  }

  /** Straight down from a tile: to the first that things rest on, the top of deep water, or the open tile over what is neither. */
  private fallFrom(tile: TileIndex): TileIndex {
    const map = this.map;
    let cur = tile;
    for (;;) {
      const kind = map.kindAt(cur);
      if (isSolidBottomed(kind) || kind !== TileKind.Open) return cur;
      if (map.fluidLevelAt(cur) === FLUID_MAX_LEVEL) return cur;
      const below = map.below(cur);
      if (below < 0) return cur;
      const bk = map.kindAt(below);
      if (isSolidBottomed(bk)) return below;
      if (bk !== TileKind.Open) return cur;
      cur = below;
    }
  }

  private place(id: EntityId, tile: TileIndex): TileIndex {
    const land = this.landingTile(tile);
    const old = this.positionTile(id);
    this.markRender(old);
    this.markRender(land);
    this.entities.add<Position>(id, C.Position, this.map.unpack(land));
    const spatial = this.host.spatial();
    if (spatial !== null) {
      if (old < 0) spatial.insert(id, land);
      else spatial.move(id, old, land);
    }
    return land;
  }

  private positionTile(id: EntityId): TileIndex {
    const p = this.entities.get<Position>(id, C.Position);
    if (p === undefined || !this.map.inBounds(p.x, p.y, p.z)) return -1;
    return this.map.index(p.x, p.y, p.z);
  }

  private unplace(id: EntityId): void {
    const old = this.positionTile(id);
    if (old < 0 && !this.entities.has(id, C.Position)) return;
    this.markRender(old);
    this.host.spatial()?.remove(id, old);
    this.entities.remove(id, C.Position);
  }

  /**
   * Detach an item from wherever it is (ground, container, carrier); it ends up nowhere. An item that
   * leaves its carrier for anywhere but `stayingWith` leaves every equipment slot of that carrier
   * naming it (16 § Equipment): dropped, put away, installed or taken by another, it is no longer worn.
   */
  private detach(id: EntityId, stayingWith: EntityId = 0): void {
    const it = this.item(id);
    if (it.carriedBy !== 0 && it.carriedBy !== stayingWith) this.unequip(it.carriedBy, id);
    if (it.containerId !== 0) {
      const c = this.container(it.containerId);
      if (c !== undefined) {
        this.writeContainer(it.containerId, { ...c, contents: without(c.contents, id) });
        this.markDrawn(it.containerId, this.get(it.containerId));
      }
    }
    this.unplace(id);
    if (it.containerId !== 0 || it.carriedBy !== 0) this.mutate(id, { containerId: 0, carriedBy: 0 });
  }

  /** Clears the slots of `wearer`'s `Equipment` that name `itemId` (weapon, shield, quiver, armor, clothing). */
  private unequip(wearer: EntityId, itemId: EntityId): void {
    const eq = this.entities.get(wearer, C.Equipment);
    if (eq === undefined) return;
    if (eq.weapon === itemId) eq.weapon = 0;
    if (eq.shield === itemId) eq.shield = 0;
    if (eq.quiver === itemId) eq.quiver = 0;
    for (const slot of ['head', 'body', 'arms', 'legs', 'feet'] as const) if (eq.armor[slot] === itemId) eq.armor[slot] = 0;
    for (const slot of ['body', 'legs', 'feet', 'over'] as const) if (eq.clothing[slot] === itemId) eq.clothing[slot] = 0;
  }

  // ---------- creation ----------

  /**
   * `spawn.item(type, material, at | containerId, count, quality)`. A count above the type's stack
   * size makes several stacks at the same place (D-068); the first id is returned. `flags` are the new stacks' flags
   * from the start (a merchant's goods), as if set right after.
   */
  create(type: number, material: number, at: TileIndex | { containerId: EntityId }, count = 1, quality = 1, flags = 0): EntityId {
    const row = this.host.facts.row(type);
    const stack = Math.max(1, row.stack);
    let remaining = Math.max(1, Math.floor(count));
    let first: EntityId = 0;
    while (remaining > 0) {
      const n = Math.min(stack, remaining);
      remaining -= n;
      const id = this.createOne(type, material, at, n, quality, flags);
      if (first === 0) first = id;
    }
    return first;
  }

  private createOne(type: number, material: number, at: TileIndex | { containerId: EntityId }, count: number, quality: number, flags: number): EntityId {
    const facts = this.host.facts;
    const id = this.entities.create('item');
    const cls = facts.containerClassOf(type);
    // T-1161: a new item that fits the container it is made in is written in it from the start (a caravan's hundreds of
    // goods), as `putInto` would leave it: nothing to take it from, and the counts and the wealth, which do not read the
    // holder, accounted once.
    const into = typeof at === 'number' ? 0 : this.fitsNew(at.containerId, cls !== '', count);
    const it: Item = {
      type,
      material,
      quality: Math.max(0, Math.min(5, quality)) as Quality,
      wear: 0,
      count,
      containerId: into,
      ownerId: 0,
      flags,
      crafterId: 0,
      rotStart: this.host.tick(),
      rotStage: 0,
      reservedBy: 0,
      carriedBy: 0,
    };
    this.entities.add(id, C.Item, it);
    this.account(id, it, 1);
    if (cls !== '') {
      this.writeContainer(id, { contents: [], capacity: facts.capacityOf(type), classId: cls as Container['classId'] });
    }
    if (typeof at === 'number') {
      this.place(id, at);
    } else if (into !== 0) {
      const fresh = this.container(into) as Container;
      const contents = fresh.contents.slice();
      withOne(contents, id);
      this.writeContainer(into, { ...fresh, contents });
      this.markDrawn(into, this.get(into));
      this.markDrawn(id, it);
    } else if (!this.putInto(id, at.containerId, false)) {
      // A full or missing container: the item lands where the container is.
      const tile = this.tileOf(at.containerId);
      if (tile >= 0) this.place(id, tile);
    }
    this.host.emit({
      type: 'ItemCreated',
      id,
      itemType: facts.row(type).id,
      material: facts.materialIdOf(material),
      count,
    });
    this.notify(id, 'created');
    return id;
  }

  // ---------- the item API ----------

  /** `items.attachToCarrier(itemId, carrierId)`: out of its container or off the ground, into hands. */
  attachToCarrier(itemId: EntityId, carrierId: EntityId): void {
    // A creature with no body carries nothing.
    if (isBodiless(this.entities, carrierId)) return;
    const ours = this.entities.get(carrierId, C.Creature)?.faction === 'fortress';
    const treasure = ours ? this.treasureAt(itemId) : [];
    this.detach(itemId, carrierId);
    this.mutate(itemId, { carriedBy: carrierId });
    if (ours) {
      this.recoverLoot(itemId, carrierId);
      this.foundArtifact(itemId, carrierId);
      if (treasure.length > 0) this.host.emit({ type: 'TreasureTaken', itemId, byId: carrierId, items: treasure });
    }
    this.notify(itemId, 'lifted');
    this.leftBearer(itemId);
  }

  /** § Value, *Old treasure*: the item and what lies with it, when it is of deepsilver, lies on the ground, was nobody's until now and is no artifact; else []. */
  private treasureAt(itemId: EntityId): EntityId[] {
    const { map, facts } = this.host;
    const deepsilver = facts.registry.table('materials').index(TREASURE_MATERIAL);
    const old = (id: EntityId): boolean => {
      const it = this.get(id);
      return it !== undefined && it.material === deepsilver && it.art === undefined && it.carriedBy === 0 && it.containerId === 0 && (it.flags & ItemFlag.Foreign) !== 0;
    };
    if (!old(itemId)) return [];
    const at = map.unpack(this.tileOf(itemId));
    const near = (id: EntityId): boolean => { const p = this.entities.get(id, C.Position); return p !== undefined && p.z === at.z && Math.max(Math.abs(p.x - at.x), Math.abs(p.y - at.y)) <= TREASURE_TILES; };
    return [itemId, ...this.entities.with(C.Item, C.Position).filter((id) => id !== itemId && old(id) && near(id))];
  }

  /** 13 § Value: physical recovery includes the contents of a carried container or corpse. */
  recoverLoot(itemId: EntityId, byId: EntityId = 0): void {
    const it = this.get(itemId);
    this.setFlag(itemId, ItemFlag.Foreign, false);
    if (it?.art !== undefined && (it.flags & ItemFlag.Foreign) !== 0) this.gainArtifact(itemId, it.art.road === 'vault' ? 'vault' : 'taken', byId);
    for (const id of this.container(itemId)?.contents ?? []) this.recoverLoot(id, byId);
    for (const id of this.entities.get(itemId, C.Corpse)?.wornItems ?? []) this.recoverLoot(id, byId);
  }

  // ---------- artifacts (§ Artifacts) ----------

  /** `items.designArtifact(spec, rng)`: an artifact drawn on `rng`, its name on no record of the list and of no idea; null when nothing fits. */
  designArtifact(spec: ArtifactSpec, rng: RngStream): ArtifactDesign | null {
    return this.host.facts.artifacts.design(spec, rng, (name) => this.artifacts.hasName(name) || this.host.thoughtOf?.(name) === true);
  }

  /**
   * `items.layArtifact(design, quality, at, options)`: the item of a design on a tile, in a container or
   * in a creature's hands, and its record. With `how` it is the hall's at once (`ArtifactGained`).
   */
  layArtifact(design: ArtifactDesign, quality: number, at: TileIndex | { containerId: EntityId } | { carrierId: EntityId }, options: LayOptions): EntityId {
    const { facts } = this.host;
    const type = facts.typeIndex(design.type);
    const material = facts.materialIndex(design.material);
    if (type === 0 || material === 0) return 0;
    const carrier = typeof at === 'object' && 'carrierId' in at ? at.carrierId : 0;
    const id = this.create(type, material, typeof at === 'object' && 'carrierId' in at ? this.tileOf(at.carrierId) : at, 1, quality, options.flags ?? 0);
    const art = facts.artifacts.artOf(design, options.road, options.fromTick ?? this.host.tick());
    const { from, floor, bearers, kills, crafterId, stone, enchant } = options;
    this.mutate(id, {
      name: design.name,
      art: {
        ...art, ...(from === undefined ? {} : { from }), ...(floor === undefined ? {} : { floor }),
        ...(bearers === undefined ? {} : { bearers: bearers.slice() }), ...(kills === undefined ? {} : { kills }),
      },
      ...(crafterId === undefined ? {} : { crafterId }),
      ...(stone === undefined ? {} : { stone: facts.materialIndex(stone) as Idx<'MaterialDef'> }),
      ...(enchant === undefined ? {} : { enchant: { id: facts.registry.table('enchants').index(enchant.id), tier: enchant.tier as Quality } }),
    });
    this.artifacts.laid(id, design.name, design.type, design.material);
    this.notify(id, 'flags');
    if (carrier !== 0) this.attachToCarrier(id, carrier);
    if (options.how !== undefined) this.gainArtifact(id, options.how);
    return id;
  }

  /** `items.artifactOf(itemId)`: an artifact apart from its entity, to lay again; undefined for any other item. */
  artifactOf(itemId: EntityId): KeptArtifact | undefined {
    const it = this.get(itemId);
    return it?.art === undefined ? undefined : this.keepArtifact(it, it.art);
  }

  private keepArtifact(it: Item, art: ItemArt): KeptArtifact {
    const { facts } = this.host;
    return {
      design: { type: facts.row(it.type).id, material: facts.materialIdOf(it.material), ...facts.artifacts.idsOf(art), name: it.name ?? '' },
      quality: it.quality,
      road: art.road,
      fromTick: art.fromTick,
      ...(art.from === undefined ? {} : { from: art.from }),
      ...(art.floor === undefined ? {} : { floor: art.floor }),
      ...(art.bearers === undefined ? {} : { bearers: art.bearers.slice() }),
      ...(art.kills === undefined ? {} : { kills: art.kills }),
      ...(it.crafterId === 0 ? {} : { crafterId: it.crafterId }),
      ...(it.stone === undefined ? {} : { stone: facts.materialIdOf(it.stone) }),
      ...(it.enchant === undefined ? {} : { enchant: { id: facts.registry.table('enchants').idOf(it.enchant.id), tier: it.enchant.tier } }),
    };
  }

  /** `items.gainArtifact(itemId, how, byId)`: it is the hall's now; `ArtifactGained` once, `regained` for one that was. */
  gainArtifact(itemId: EntityId, how: ArtifactGain, byId: EntityId = 0): void {
    const it = this.get(itemId);
    if (it?.art !== undefined) this.artifacts.gain(itemId, it.name ?? '', this.host.facts.row(it.type).id, this.host.facts.materialIdOf(it.material), how, byId);
  }

  /** `items.loseArtifact(itemId, how, civ)`: it leaves the hall, recorded away; the caller then destroys it or hands it over. */
  loseArtifact(itemId: EntityId, how: ArtifactLoss, civ?: string): void {
    const it = this.get(itemId);
    if (it !== undefined) this.artifacts.lose(itemId, it, how, civ);
  }

  /** `items.cameBack(itemId, now)`: 27 writes back what a raid did to a thing it took along. */
  cameBack(itemId: EntityId, now: Item): void {
    const it = this.get(itemId);
    if (it === undefined) return;
    this.account(itemId, it, -1);
    this.entities.add<Item>(itemId, C.Item, { ...now, containerId: it.containerId, carriedBy: it.carriedBy, reservedBy: it.reservedBy, ownerId: it.ownerId, flags: it.flags });
    this.account(itemId, this.item(itemId), 1);
    this.notify(itemId, 'count');
  }

  /**
   * `items.setBearer(itemId, dwarfId)` (16 § Bearing an artifact): the order's half that is the item's. The
   * caller moves the item afterwards, so that no `fell` is told of a thing the player took back.
   */
  setBearer(itemId: EntityId, dwarfId: EntityId): void {
    const art = this.get(itemId)?.art;
    const prevId = art?.bearerId ?? 0;
    if (art === undefined || prevId === dwarfId) return;
    this.writeBearer(itemId, art, dwarfId);
    this.host.emit({ type: 'BearerSet', itemId, dwarfId, prevId });
  }

  private writeBearer(itemId: EntityId, art: ItemArt, dwarfId: EntityId): void {
    const { bearerId: prevId, lastBearerId: _last, ...rest } = art;
    if (dwarfId === 0) {
      this.mutate(itemId, { art: { ...rest, ...(prevId === undefined ? {} : { lastBearerId: prevId }) } });
      return;
    }
    const name = this.entities.get(dwarfId, C.Creature)?.name ?? '';
    const before = art.bearers ?? [];
    const bearers = name === '' || before[before.length - 1] === name ? before : [...before, name].slice(-ART_BEARERS_KEPT);
    this.mutate(itemId, { art: { ...rest, bearerId: dwarfId, bearers } });
  }

  /** An artifact is borne while it is in its bearer's hands: one that has left them by no order is nobody's, where it lies now. */
  private leftBearer(itemId: EntityId): void {
    const it = this.get(itemId);
    const prevId = it?.art?.bearerId ?? 0;
    if (it?.art === undefined || prevId === 0 || it.carriedBy === prevId) return;
    const bearer = it.art.bearers?.[it.art.bearers.length - 1] ?? '';
    this.writeBearer(itemId, it.art, 0);
    const body = this.entities.get(prevId, C.Body);
    this.host.emit({ type: 'BearerSet', itemId, dwarfId: 0, prevId, fell: body === undefined || this.dying === prevId ? 'death' : 'dropped', name: it.name ?? '', bearer, tile: this.tileOf(itemId) });
  }

  /** The creature whose death is being dealt with, while it is (`CreatureDied`): what falls from it falls by its death. */
  dying: EntityId = 0;

  /** `items.effect(itemId, kind)`: the larger of its stone's and its art's value of the kind, 0 for neither. */
  effect(itemId: EntityId, kind: string): number {
    return itemEffect(this.entities, this.host.facts.registry, itemId, kind);
  }

  /** § Artifacts, State: a foe killed with it. Its worth may grow by it, so the wealth is counted again. */
  countKill(itemId: EntityId): void {
    const art = this.get(itemId)?.art;
    if (art !== undefined) this.mutate(itemId, { art: { ...art, kills: (art.kills ?? 0) + 1 } });
  }

  /** One of nobody's (a ruin's, a lost caravan's) in a dwarf's hands for the first time. */
  private foundArtifact(itemId: EntityId, byId: EntityId): void {
    const it = this.get(itemId);
    if (it?.art !== undefined && (it.flags & ItemFlag.Merchant) === 0) this.gainArtifact(itemId, 'found', byId);
  }

  /** An artifact is destroyed: recorded away by how it went, unless its road has recorded it already. */
  private artifactDestroyed(itemId: EntityId, it: Item, reason: string): void {
    const record = this.artifacts.of(itemId);
    if (record === undefined) return;
    if ((it.flags & ItemFlag.Merchant) !== 0 && record.held !== true && (reason === 'caravan_departed' || reason === 'left_map')) this.artifacts.forget(itemId);
    else this.artifacts.lose(itemId, it, reason === 'stolen' ? 'stolen' : reason === 'left_map' ? 'carried_off' : reason === 'caravan_departed' ? 'sold' : 'destroyed');
  }

  /** `items.dropAt(itemId, tile)`: on the ground, falling where the tile has no bottom. */
  dropAt(itemId: EntityId, tile: TileIndex): void {
    if (!this.isItem(itemId) || !this.map.validIndex(tile)) return;
    this.detach(itemId);
    this.place(itemId, tile);
    this.notify(itemId, 'placed');
    this.leftBearer(itemId);
  }

  /** Room left in a container: units for barrels, bags and buckets, items for bins and chests. */
  room(containerId: EntityId): number {
    const c = this.container(containerId);
    if (c === undefined) return 0;
    let used = 0;
    if (this.host.facts.countsUnits(c.classId)) {
      for (const x of c.contents) used += this.get(x)?.count ?? 0;
    } else {
      used = c.contents.length;
    }
    return c.capacity - used;
  }

  /** The room an item needs in a container of a class. */
  needs(itemId: EntityId, containerClass: string): number {
    return this.host.facts.countsUnits(containerClass) ? (this.get(itemId)?.count ?? 0) : 1;
  }

  /** `items.putIn(itemId, containerId)`; false when there is no room or the target is no container. */
  putIn(itemId: EntityId, containerId: EntityId): boolean {
    return this.putInto(itemId, containerId, true);
  }

  /**
   * `items.putAllIn(itemIds, containerId)`: a caravan's two thousand goods into a depot that holds as many. One by one each
   * of them wrote the depot's whole list anew.
   */
  putAllIn(itemIds: readonly EntityId[], containerId: EntityId): void {
    const c = this.container(containerId);
    if (c === undefined) return;
    if (this.isItem(containerId) || this.host.facts.countsUnits(c.classId)) {
      for (const id of itemIds) this.putIn(id, containerId);
      return;
    }
    const put = [...new Set(itemIds)].filter((id) => id !== containerId && this.isItem(id) && this.item(id).containerId !== containerId)
      .slice(0, Math.max(0, this.room(containerId)));
    if (put.length === 0) return;
    this.writeContainer(containerId, { ...c, contents: [...c.contents, ...put].sort((a, b) => a - b) });
    this.markDrawn(containerId, undefined);
    for (const id of put) {
      this.detach(id);
      this.mutate(id, { containerId });
      this.notify(id, 'contained');
      this.leftBearer(id);
    }
  }

  /**
   * The container a new item of `count` units (itself a container when `isContainer`) goes into when made in
   * `containerId`, as `putInto` decides it: 0 when it is no container, an item container would take a container, or
   * there is no room.
   */
  private fitsNew(containerId: EntityId, isContainer: boolean, count: number): EntityId {
    const c = this.container(containerId);
    if (c === undefined || (isContainer && this.isItem(containerId))) return 0;
    const needs = this.host.facts.countsUnits(c.classId) ? count : 1;
    return this.room(containerId) < needs ? 0 : containerId;
  }

  /** `putIn`; a new item (`notify` false) is told of once, as created, and not first as contained. */
  private putInto(itemId: EntityId, containerId: EntityId, notify: boolean): boolean {
    const c = this.container(containerId);
    // A container never goes inside another (13: "A container is hauled with its contents"); the
    // wagon, a building's own container, holds the barrels and bags of the supplies (D-076).
    if (c === undefined || itemId === containerId || !this.isItem(itemId)) return false;
    if (this.container(itemId) !== undefined && this.isItem(containerId)) return false;
    if (this.room(containerId) < this.needs(itemId, c.classId)) return false;
    this.detach(itemId);
    const fresh = this.container(containerId) as Container;
    const contents = fresh.contents.slice();
    withOne(contents, itemId);
    this.writeContainer(containerId, { ...fresh, contents });
    this.markDrawn(containerId, this.get(containerId));
    this.mutate(itemId, { containerId });
    if (notify) this.notify(itemId, 'contained');
    this.leftBearer(itemId);
    return true;
  }

  /** `items.takeOut(itemId)`: out of its container, onto the container's tile. */
  takeOut(itemId: EntityId): void {
    const it = this.get(itemId);
    if (it === undefined || it.containerId === 0) return;
    const tile = this.tileOf(it.containerId);
    this.detach(itemId);
    if (tile >= 0) this.place(itemId, tile);
    this.notify(itemId, 'placed');
  }

  /**
   * `items.split(itemId, count)`: a new stack of `count` beside the old one (same tile, same
   * container; a carried stack's part goes to the carrier's tile). Returns the new id, or 0 when
   * the split is not possible.
   */
  split(itemId: EntityId, count: number): EntityId {
    const it = this.get(itemId);
    if (it === undefined || count <= 0 || count >= it.count) return 0;
    this.mutate(itemId, { count: it.count - count });
    this.notify(itemId, 'count');
    const id = this.entities.create('item');
    const part: Item = { ...it, count, containerId: 0, carriedBy: 0, reservedBy: 0, flags: it.flags & ~ItemFlag.Reserved };
    this.entities.add(id, C.Item, part);
    this.account(id, part, 1);
    if (it.containerId !== 0) {
      const c = this.container(it.containerId) as Container;
      const contents = c.contents.slice();
      withOne(contents, id);
      this.writeContainer(it.containerId, { ...c, contents });
      this.markDrawn(it.containerId, this.get(it.containerId));
      this.mutate(id, { containerId: it.containerId });
      this.notify(id, 'contained');
    } else {
      const tile = this.tileOf(itemId);
      if (tile >= 0) this.place(id, tile);
      this.notify(id, 'placed');
    }
    return id;
  }

  /** Two stacks that may merge: same type, material, quality, stone, seasonings, enchantment, grave, flags and owner, within the stack size. */
  canMerge(a: EntityId, b: EntityId): boolean {
    if (a === b) return false;
    const x = this.get(a);
    const y = this.get(b);
    if (x === undefined || y === undefined) return false;
    if (this.container(a) !== undefined || this.container(b) !== undefined) return false;
    const stack = this.host.facts.row(x.type).stack;
    return (
      x.type === y.type &&
      x.material === y.material &&
      x.quality === y.quality &&
      x.stone === y.stone &&
      x.stoneSplit === y.stoneSplit &&
      (x.seasoned ?? []).join(',') === (y.seasoned ?? []).join(',') &&
      x.stuffing === y.stuffing &&
      x.dish === y.dish &&
      x.enchant?.id === y.enchant?.id &&
      x.enchant?.tier === y.enchant?.tier &&
      (x.age ?? 0) === (y.age ?? 0) &&
      x.graveOf === y.graveOf &&
      x.art === undefined &&
      y.art === undefined &&
      x.flags === y.flags &&
      x.ownerId === y.ownerId &&
      x.reservedBy === y.reservedBy &&
      x.count + y.count <= stack
    );
  }

  /**
   * `items.merge(a, b)`: `b` joins stack `a` and is gone; the units and the value are unchanged.
   * `ItemMerged { id: b, into: a, count }` (T-684) names the stack, so whoever holds `b` follows it or lets it go.
   */
  merge(a: EntityId, b: EntityId): boolean {
    if (!this.canMerge(a, b)) return false;
    const y = this.item(b);
    this.detach(b);
    this.account(b, this.item(b), -1);
    this.entities.destroy(b);
    const x = this.mutate(a, { count: this.item(a).count + y.count });
    // 13 § Aging in a cellar: a merged stack keeps the fewer cellar days of the two.
    const days = Math.min(x.cellarDays ?? 0, y.cellarDays ?? 0);
    if ((x.cellarDays ?? 0) !== days) this.setAge(a, x.age ?? 0, days);
    this.host.emit({ type: 'ItemMerged', id: b, into: a, count: y.count });
    this.notify(b, 'destroyed');
    this.notify(a, 'count');
    return true;
  }

  /** `items.consume(itemId, count)`: use up part of a stack, or all of it. */
  consume(itemId: EntityId, count: number): void {
    const it = this.get(itemId);
    if (it === undefined || count <= 0) return;
    if (count >= it.count) {
      this.destroy(itemId, 'consumed');
      return;
    }
    this.mutate(itemId, { count: it.count - count });
    this.notify(itemId, 'count');
  }

  /**
   * `items.destroy(itemId, reason)`: `ItemDestroyed { id, type, reason, crafterId }`, and 11 lets the item go
   * from its jobs in the same call, so an item destroyed in the dispatch is in no job's lists at the tick's end. A container's
   * contents are left where it was, and a corpse drops its worn kit on its tile; when it is on no tile
   * (it left the map with its holder), they are destroyed with it, with the same reason.
   */
  destroy(itemId: EntityId, reason: string): void {
    const it = this.get(itemId);
    if (it === undefined) return;
    const corpse = this.entities.get(itemId, C.Corpse);
    if (corpse !== undefined) {
      const tile = this.tileOf(itemId);
      for (const wornId of new Set(corpse.wornItems)) {
        const worn = this.get(wornId);
        if (wornId === itemId || worn?.carriedBy !== itemId) continue;
        // A corpse on no tile has left the map with its holder (escaped loot): what it wears goes with it.
        if (tile < 0 || (worn.art === undefined && this.host.facts.row(worn.type).category.startsWith('clothing/'))) {
          this.destroy(wornId, reason);
        } else {
          this.setOwner(wornId, 0);
          this.detach(wornId);
          if (tile >= 0) this.place(wornId, tile);
          this.notify(wornId, 'placed');
        }
      }
    }
    const c = this.container(itemId);
    if (c !== undefined && c.contents.length > 0) {
      for (const inner of c.contents.slice()) {
        // Where the contents are (a built chest's lie on its furniture's tile). A container that is on
        // no tile has left the map with its holder (escaped loot): what it holds goes with it.
        const tile = this.tileOf(inner);
        if (tile < 0) {
          this.destroy(inner, reason);
          continue;
        }
        this.detach(inner);
        this.place(inner, tile);
        this.notify(inner, 'placed');
      }
    }
    const held = (it.occupantId ?? 0) as EntityId;
    const at = held === 0 || OFF_THE_MAP.has(reason) ? -1 : this.tileOf(itemId);
    this.detach(itemId);
    const last = this.item(itemId);
    const count = last.count;
    if (last.art !== undefined) this.artifactDestroyed(itemId, last, reason);
    this.account(itemId, last, -1);
    this.entities.destroy(itemId);
    this.host.emit({ type: 'ItemDestroyed', id: itemId, itemType: this.host.facts.row(last.type).id, reason, crafterId: last.crafterId, quality: last.quality, count });
    this.notify(itemId, 'destroyed');
    this.host.destroyed?.(itemId);
    if (at >= 0) this.host.letOut?.(held, at);
    else if (held !== 0) this.host.gone?.(held);
  }

  /**
   * 08 § Habits, `strip`: a body picked clean. A dwarf's becomes its named skeleton, as rot makes it;
   * any other is gone, for its eater to lay down its bones. What it wore lies on its tile. Null for what is no body on a tile.
   */
  stripBody(corpseId: EntityId): 'skeleton' | 'gone' | null {
    const corpse = this.entities.get(corpseId, C.Corpse);
    const tile = this.tileOf(corpseId);
    if (corpse === undefined || tile < 0) return null;
    for (const wornId of new Set([...corpse.wornItems, ...this.carriedItems(corpseId)])) if (this.get(wornId)?.carriedBy === corpseId) this.dropAt(wornId, tile);
    if (corpse.dwarfName !== null) {
      this.entities.add(corpseId, C.Corpse, { ...corpse, wornItems: [] });
      this.setRot(corpseId, 3, this.host.facts.typeIndex('skeleton'), this.host.facts.materialIndex('skull_bone'));
      return 'skeleton';
    }
    this.destroy(corpseId, 'eaten');
    return 'gone';
  }

  /** 25's Raise: {@link raiseBody}. */
  raiseBody(corpseId: EntityId, risenId: EntityId): EntityId[] {
    return raiseBody(this, this.entities, corpseId, risenId);
  }

  /** 13 § Corpses: a stone only the hall's foes may use splits when its holder dies: the channel's stone is gone. */
  splitStone(itemId: EntityId): void {
    const it = this.get(itemId);
    if (it?.stone === undefined) return;
    const { stone: _split, ...rest } = it;
    this.account(itemId, it, -1);
    this.entities.add<Item>(itemId, C.Item, { ...rest, stoneSplit: true });
    this.account(itemId, this.item(itemId), 1);
    this.notify(itemId, 'flags');
  }

  /** `items.setFlag(itemId, flag, on)`. */
  setFlag(itemId: EntityId, flag: number, on: boolean): void {
    const it = this.get(itemId);
    if (it === undefined) return;
    const flags = on ? it.flags | flag : it.flags & ~flag;
    if (flags === it.flags) return;
    // What lies in a container is no more to be had than the container (`free`): its counts follow the mark.
    const inside = (flag & ItemFlag.Forbidden) === 0 ? [] : (this.container(itemId)?.contents ?? []).filter((id) => this.get(id) !== undefined);
    for (const id of inside) this.account(id, this.item(id), -1);
    this.mutate(itemId, { flags });
    for (const id of inside) this.account(id, this.item(id), 1);
    // One that was sold and that the merchants left behind (20 § Movement) is on the list again: here, and nobody's.
    if (it.art !== undefined && flag === ItemFlag.Merchant && !on) this.artifacts.laid(itemId, it.name ?? '', this.host.facts.row(it.type).id, this.host.facts.materialIdOf(it.material));
    this.notify(itemId, 'flags');
  }

  hasFlag(itemId: EntityId, flag: number): boolean {
    return ((this.get(itemId)?.flags ?? 0) & flag) !== 0;
  }

  /** `items.setOwner(itemId, dwarfId)`: 0 clears; the `owned` flag follows. */
  setOwner(itemId: EntityId, dwarfId: EntityId): void {
    const it = this.get(itemId);
    if (it === undefined) return;
    const flags = dwarfId !== 0 ? it.flags | ItemFlag.Owned : it.flags & ~ItemFlag.Owned;
    this.mutate(itemId, { ownerId: dwarfId, flags });
    this.notify(itemId, 'flags');
  }

  /** 11: `items.setFlag(it, Reserved, true); Item[it].reservedBy = job.id`. */
  reserve(itemId: EntityId, jobId: number): void {
    const it = this.get(itemId);
    if (it === undefined) return;
    this.mutate(itemId, { reservedBy: jobId, flags: it.flags | ItemFlag.Reserved });
    this.notify(itemId, 'flags');
  }

  /** The caller (11 for jobs, 10 for need errands) emits `ItemReleased` when it releases. */
  release(itemId: EntityId): void {
    const it = this.get(itemId);
    if (it === undefined || (it.reservedBy === 0 && (it.flags & ItemFlag.Reserved) === 0)) return;
    this.mutate(itemId, { reservedBy: 0, flags: it.flags & ~ItemFlag.Reserved });
    this.notify(itemId, 'flags');
  }

  /**
   * `install(itemId)`: the item is linked to a built piece of furniture (14 § Placement): it leaves
   * the ground, its container or its carrier, and carries `Installed`, which keeps it out of every
   * search and of the available stock while it still counts in the totals and the wealth (D-074).
   */
  install(itemId: EntityId): void {
    if (!this.isItem(itemId)) return;
    this.detach(itemId);
    const it = this.item(itemId);
    this.mutate(itemId, { flags: (it.flags | ItemFlag.Installed) & ~ItemFlag.Reserved, reservedBy: 0 });
    this.notify(itemId, 'flags');
    this.leftBearer(itemId);
  }

  /** `uninstall(itemId, tile)`: deconstruction returns the linked item to the ground (14 § Placement). */
  uninstall(itemId: EntityId, tile: TileIndex): void {
    const it = this.get(itemId);
    if (it === undefined || !this.map.validIndex(tile)) return;
    this.mutate(itemId, { flags: it.flags & ~ItemFlag.Installed });
    this.place(itemId, tile);
    this.notify(itemId, 'placed');
  }

  /** A cage holds the creature (0: it holds none); the stock counts follow. */
  setOccupant(itemId: EntityId, creatureId: EntityId): void {
    if (this.isItem(itemId)) this.mutate(itemId, { occupantId: creatureId });
  }

  /** `items.setName(itemId, name)`: a name of its own (a relic's, `03` § Sealed vaults; the dead one's on remains, `14` § Burial). */
  setName(itemId: EntityId, name: string): void {
    if (this.isItem(itemId)) this.mutate(itemId, { name });
  }

  /**
   * `items.setEnchant(itemId, enchant)`: the stone a runesmith set (`25` § Setting stones). The value
   * and the wealth are re-accounted, as every mutation is.
   */
  /**
   * `items.setStuffing(itemId, material)`: a `stuffed` item's stuffing (`12` § Operation); the value
   * and the wealth are re-accounted, as every mutation is (feathers double it, 13 § Value).
   */
  setStuffing(itemId: EntityId, material: number): void {
    if (!this.isItem(itemId) || material === 0) return;
    this.mutate(itemId, { stuffing: material as Idx<'MaterialDef'> });
  }

  setEnchant(itemId: EntityId, enchant: ItemEnchant): void {
    if (!this.isItem(itemId)) return;
    this.mutate(itemId, { enchant: { id: enchant.id, tier: enchant.tier } });
    this.notify(itemId, 'flags');
  }

  /** Set the crafter (12 writes it after `spawn.item`; 13's `ItemDestroyed` carries it). */
  setCrafter(itemId: EntityId, crafterId: EntityId): void {
    if (this.isItem(itemId)) this.mutate(itemId, { crafterId });
  }

  /** 13 § Rot: change stage and, when needed, the stock category through the accounting path. */
  /**
   * 13 § Aging in a cellar: the item's aging stage and its cellar days. A new stage re-accounts the
   * wealth; cellar days alone change no count and no value, so they are written without accounting.
   */
  setAge(itemId: EntityId, age: 0 | 1 | 2, cellarDays: number): void {
    const it = this.get(itemId);
    if (it === undefined) return;
    const { age: _age, cellarDays: _days, ...rest } = it;
    const next: Item = { ...rest, ...(age > 0 ? { age: age as 1 | 2 } : {}), ...(cellarDays > 0 ? { cellarDays } : {}) };
    if ((it.age ?? 0) === age) {
      this.entities.add(itemId, C.Item, next);
      return;
    }
    this.account(itemId, it, -1);
    this.entities.add(itemId, C.Item, next);
    this.account(itemId, next, 1);
    this.markDrawn(itemId, next);
    this.notify(itemId, 'flags');
  }

  /**
   * 13 § The compost heap: the tick the item turns to compost, or 0 to clear its count. It changes no count and
   * no value, so it is written without accounting or notice.
   */
  setCompostAt(itemId: EntityId, tick: number): void {
    const it = this.get(itemId);
    if (it === undefined || (it.compostAt ?? 0) === tick) return;
    const { compostAt: _at, ...rest } = it;
    this.entities.add(itemId, C.Item, tick > 0 ? { ...rest, compostAt: tick as Tick } : rest);
  }

  /** `items.setReturning(itemId, on)`: whether a grave good is ordered put back (`13` § Putting a grave good back). */
  setReturning(itemId: EntityId, on: boolean): void {
    const it = this.get(itemId);
    if (it === undefined || (it.returning === true) === on) return;
    const { returning: _was, ...rest } = it;
    this.entities.add(itemId, C.Item, on ? { ...rest, returning: true } : rest);
    this.notify(itemId, 'flags');
  }

  setRot(itemId: EntityId, stage: 0 | 1 | 2 | 3, type?: number, material?: number): void {
    if (!this.isItem(itemId)) return;
    // 13 § Rot: a dish keeps its name (T-1677).
    const was = this.item(itemId).type;
    const dish = stage === 2 && type !== undefined && this.host.facts.row(was).category.startsWith('food/meal/') ? { dish: was } : {};
    this.mutate(itemId, { rotStage: stage, ...dish, ...(type === undefined ? {} : { type }), ...(material === undefined ? {} : { material }) });
    this.notify(itemId, 'flags');
  }

  // ---------- falling ----------

  /** Items on a tile that no longer has a bottom fall (13 § Events consumed, `TilesChanged`). */
  settleTile(tile: TileIndex, entitiesAt: (i: TileIndex) => readonly EntityId[]): void {
    const land = this.landingTile(tile);
    if (land === tile) return;
    for (const id of this.itemsOn(tile, entitiesAt)) {
      this.place(id, land);
      this.notify(id, 'placed');
    }
  }

  /** § Placement and pickup, once a day: what hangs over a tree that has been felled since, or in a save from when it stayed there. */
  settleHanging(): void {
    const { map } = this;
    for (const id of this.entities.with(C.Item)) {
      const at = this.positionTile(id);
      if (at < 0 || map.kindAt(at) !== TileKind.Open || map.buildingAtTile(at) !== 0 || (this.item(id).flags & ItemFlag.Installed) !== 0 || this.landingTile(at) === at) continue;
      this.place(id, at);
      this.notify(id, 'placed');
    }
  }

  /** Rebuild all stock dimensions and the item wealth from restored items; preserve the saved dirty queue in the caller. */
  rebuildStockCounts(): void {
    // T-1452: the item wealth too, at this build's values, so a save from before a value change loads with today's sum.
    let wealth = 0;
    this.counts.clear();
    this.availableUnits.clear();
    this.meltMarked.clear();
    this.occupied.clear();
    this.named.clear();
    this.portableKind.fill(PORTABLE_NONE);
    for (const id of this.entities.with(C.Item)) {
      const item = this.item(id);
      if ((item.flags & ItemFlag.Melt) !== 0) this.meltMarked.add(id);
      if ((item.occupantId ?? 0) !== 0) this.occupied.add(id);
      if (item.name !== undefined) this.named.add(id);
      if ((item.flags & UNRESERVABLE) === 0 && item.carriedBy === 0) this.availableUnits.addReservable(item.type, item.material, item.count, (item.occupantId ?? 0) === 0, 1);
      if (this.counted(item)) {
        this.counts.add(this.contribution(item), 1);
        if (this.free(item)) this.availableUnits.add(item.type, item.material, item.count, this.emptyOwn(id, item), 1);
        wealth += this.valueOf(item);
      }
      this.setPortable(id, item);
    }
    this.wealth = wealth;
  }

  // ---------- recount ----------

  /** A full recount from the entities: `[type, total, available]` rows, and the wealth. */
  recount(): { rows: [number, number, number][]; wealth: number } {
    const per = new Map<number, [number, number]>();
    let wealth = 0;
    for (const id of this.entities.with(C.Item)) {
      const it = this.item(id);
      if (!this.counted(it)) continue;
      const row = per.get(it.type) ?? [0, 0];
      row[0] += it.count;
      if (this.free(it)) row[1] += it.count;
      per.set(it.type, row);
      wealth += this.valueOf(it);
    }
    const rows = Array.from(per.keys())
      .sort((a, b) => a - b)
      .map((t): [number, number, number] => {
        const r = per.get(t) as [number, number];
        return [t, r[0], r[1]];
      });
    return { rows, wealth };
  }

  /**
   * 13 § Portable value: the fortress's items (as wealth counts them, less the furniture installed
   * as a building) at their portable value with `cap` marks a unit of weight, food and drink apart.
   */
  portableWealth(cap: number): { goods: number; food: number } {
    let goods = 0;
    let food = 0;
    const kinds = this.portableKind;
    const n = kinds.length;
    // In entity order, as a scan of the items adds them. The first read at a cap (the first after a load) writes each
    // slot's term in the same walk that sums them (T-1161).
    if (this.termsCap !== cap || this.portableTerms.length !== n) {
      const terms = new Float64Array(n);
      const values = this.portableValues;
      const weights = this.portableWeights;
      for (let i = 0; i < n; i += 1) {
        const kind = kinds[i] as number;
        if (kind === PORTABLE_NONE) continue;
        const term = portableValue(values[i] as number, weights[i] as number, cap);
        terms[i] = term;
        if (kind === PORTABLE_FOOD) food += term;
        else goods += term;
      }
      this.portableTerms = terms;
      this.termsCap = cap;
      return { goods, food };
    }
    const terms = this.portableTerms;
    for (let i = 0; i < n; i += 1) {
      const kind = kinds[i] as number;
      if (kind === PORTABLE_NONE) continue;
      if (kind === PORTABLE_FOOD) food += terms[i] as number;
      else goods += terms[i] as number;
    }
    return { goods, food };
  }

  /** Writes an item's portable terms at its slot, or clears them (`null`, or an item portable wealth leaves out). */
  private setPortable(id: EntityId, it: Item | null): void {
    const i = entityIndex(id);
    if (it === null || !this.counted(it) || (it.flags & ItemFlag.Installed) !== 0) {
      if (i < this.portableKind.length) this.portableKind[i] = PORTABLE_NONE;
      return;
    }
    if (i >= this.portableKind.length) this.growPortable(i + 1);
    const row = this.host.facts.row(it.type);
    this.portableKind[i] = isFoodCategory(row.category) ? PORTABLE_FOOD : PORTABLE_GOODS;
    this.portableValues[i] = this.renownValue(it);
    this.portableWeights[i] = weightUnits(row.weight) * it.count;
    if (this.termsCap !== null && i < this.portableTerms.length) {
      this.portableTerms[i] = portableValue(this.portableValues[i] as number, this.portableWeights[i] as number, this.termsCap);
    }
  }

  private growPortable(size: number): void {
    const n = Math.max(size, this.portableKind.length * 2, 1024);
    const kind = new Uint8Array(n);
    kind.set(this.portableKind);
    const values = new Float64Array(n);
    values.set(this.portableValues);
    const weights = new Float64Array(n);
    weights.set(this.portableWeights);
    this.portableKind = kind;
    this.portableValues = values;
    this.portableWeights = weights;
    // The terms grow with the slots (new slots hold none yet): more items made do not cost every term again.
    if (this.termsCap !== null) {
      const terms = new Float64Array(n);
      terms.set(this.portableTerms.subarray(0, Math.min(this.portableTerms.length, n)));
      this.portableTerms = terms;
    }
  }
}

/** A list without one of its members, copied and cut: a caravan's depot holds some thousand things, taken out one by one. */
function without(ids: readonly EntityId[], id: EntityId): EntityId[] {
  const out = ids.slice();
  for (let at = out.indexOf(id); at >= 0; at = out.indexOf(id, at)) out.splice(at, 1);
  return out;
}

/** 13 § Portable value: food and drink, the categories under `food` and `drink`. */
/** Whether a rewrite changes what the map draws of an item: its row, material, units, holder, or the value that ranks it on its tile. */
function drawnChanged(a: Item, b: Item): boolean {
  return (
    a.type !== b.type ||
    a.material !== b.material ||
    a.count !== b.count ||
    a.quality !== b.quality ||
    a.containerId !== b.containerId ||
    a.carriedBy !== b.carriedBy ||
    (a.age ?? 0) !== (b.age ?? 0) ||
    a.stuffing !== b.stuffing ||
    (a.art === undefined) !== (b.art === undefined) ||
    a.enchant?.id !== b.enchant?.id ||
    a.enchant?.tier !== b.enchant?.tier
  );
}

function isFoodCategory(category: string): boolean {
  return category === 'drink' || category.startsWith('drink/') || category === 'food' || category.startsWith('food/');
}
