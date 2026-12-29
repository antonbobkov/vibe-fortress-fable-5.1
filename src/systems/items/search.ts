/**
 * Item search: `02-systems/13-items-and-storage.md` § Searching and
 * `algorithms/jobs-and-hauling.md` § Item search.
 *
 * ```
 * findItem(filter, from, cls, opts):
 *   fromLabel = pathing.label(from, cls)
 *   for r in [4, 8, 16, 32, FIND_RADIUS_MAX]:
 *     best = none
 *     for it in spatial.inRadius(from, r, kind=item) (ascending id): if not match(it, filter): continue
 *        if opts.reservable and (flags & (Forbidden|Reserved|Owned|AtDepot)): continue
 *        t = tileOf(it) (container's tile if inside one); if pathing.label(t, cls) != fromLabel: continue
 *        d = chebyshev(from, t) + |dz|*Z_DISTANCE_WEIGHT; if d < bestD: best = it
 *     if best: return best
 *   // fallback through the stock index
 *   for it in counts[filter.type].instances (stockpiles first): same checks; return first
 *   return 0
 * ```
 *
 * "including containers, whose contents are matched": a container found in the radius offers its
 * contents too. The stock index fallback walks every item of the fortress in id order, items in a
 * stockpile first (13 keeps no per-type instance list; the order is the documented one).
 */

import { C, ItemFlag, type Item } from '@core/components';
import type { EntityReader, PathingReader, SpatialReader } from '@core/readers';
import type { EntityId, MovementClass, TileIndex } from '@core/types';
import { underWater } from '@core/wading';
import type { ItemCore } from './api';
import { FIND_RADII } from './constants';
import { UNRESERVABLE } from './counts';
import { categoryUnder } from './facts';
// Tiles of horizontal distance one z-level counts as: 11's `Z_DISTANCE_WEIGHT`, which the algorithm uses.
import { Z_DISTANCE_WEIGHT } from '@systems/jobs/constants';

/** `schemas/system-state.md` `ItemFilter`, plus `types` (any of several item types; T-M2-05). */
export interface ItemFilter {
  type?: number;
  /** Any of these item types (a building input's alternatives, D-012). */
  types?: readonly number[];
  /** Exactly this item (a haul job's input; D-072). */
  itemId?: EntityId;
  category?: string;
  tag?: string;
  materialClass?: string;
  materialId?: number;
  /** One of several materials (for a flux-tagged stone input). */
  materialIds?: readonly number[];
  /** None of these materials: the units kept for another order (`12` § Materials kept for orders). */
  excludeMaterialIds?: readonly number[];
  minQuality?: number;
  edible?: boolean;
  drinkable?: boolean;
  /** An empty container of this class. */
  emptyContainer?: string;
  /** An item with no occupant: a cage that holds no creature. */
  unoccupied?: boolean;
  /** An item with an occupant: a cage with the creature that was caught in it (`14` § Special buildings: a built cage is placed with its creature). */
  occupied?: boolean;
  excludeIds?: readonly EntityId[];
  /** Item flags that must all be present (12's marked-for-melting input). */
  requiredFlags?: number;
  /** Only an item with no enchantment: a transform recipe's input 0 (`12` § Work orders). */
  noEnchant?: boolean;
  /** Only an item without a name of its own (`12` § Operation: a named item is no recipe's input). */
  unnamed?: boolean;
  /** No artifact (§ Artifacts): what a job takes by type or material, a trap's load, a building's part. */
  noArt?: boolean;
}

export interface SearchOptions {
  /** Skip forbidden, reserved, owned and depot items (`{ reservable: true }`). */
  readonly reservable?: boolean;
  /** Require an item in a container of this class, located in a stockpile. */
  readonly stockpiledContainerClass?: string;
  /** With `stockpiledContainerClass`: the container may stand anywhere, on a stockpile or off one. */
  readonly anywhere?: boolean;
  /** Reject candidate locations, including container tiles, without changing search order. */
  readonly allowedTile?: (tile: TileIndex) => boolean;
  /** Only what lies under water too deep to stand in (`underWater`), which every other search of a walker passes by. */
  readonly sunk?: boolean;
  /** `findItems`: one item of each tile, the first in its order (a search for places to go to). */
  readonly onePerTile?: boolean;
}

/**
 * The filter keys `countAvailable` answers from the available units kept by type and material (T-1433): those that
 * `candidateTypes` decides by type, the materials, and an empty container of the type's class.
 */
const KEPT_KEYS: ReadonlySet<string> = new Set(['type', 'types', 'category', 'tag', 'edible', 'drinkable', 'emptyContainer',
  'materialId', 'materialIds', 'excludeMaterialIds', 'materialClass']);

/** Whether a filter names a type-level term, so the items it matches are those of `candidateTypes`' types. */
function byType(filter: ItemFilter): boolean {
  return filter.type !== undefined || filter.types !== undefined || filter.category !== undefined || filter.tag !== undefined
    || filter.edible !== undefined || filter.drinkable !== undefined || filter.emptyContainer !== undefined;
}

/** The keys a filter gives a value. */
function keysOf(filter: ItemFilter): string[] {
  return Object.keys(filter).filter((k) => (filter as Record<string, unknown>)[k] !== undefined);
}

/** Whether the kept units answer the filter: every key it gives is one of {@link KEPT_KEYS} (or excludes nothing). One that names no type is answered from the units of them all. */
function isKept(filter: ItemFilter, keys: readonly string[]): boolean {
  return keys.every((k) => KEPT_KEYS.has(k) || (k === 'excludeIds' && (filter.excludeIds as readonly EntityId[]).length === 0));
}

/** The walkers of a fortress: the labels know the terrain only, and the forbidden set and the like bind these. */
const FORTRESS_MOVER = Object.freeze({ faction: 'fortress' });


export interface SearchHost {
  readonly core: ItemCore;
  readonly entities: EntityReader;
  spatial(): SpatialReader | null;
  pathing(): PathingReader | null;
  /** The stockpile a tile belongs to, 0 when none (T-M2-03). */
  stockpileAt(i: TileIndex): EntityId;
}

/** `match(it, filter)`: type, category, tag, material, quality, edible, drinkable, empty container. */
export function matches(core: ItemCore, id: EntityId, it: Item, filter: ItemFilter): boolean {
  const facts = core.host.facts;
  if (filter.excludeIds !== undefined && filter.excludeIds.includes(id)) return false;
  if (filter.itemId !== undefined && id !== filter.itemId) return false;
  if (filter.requiredFlags !== undefined && (it.flags & filter.requiredFlags) !== filter.requiredFlags) return false;
  if (filter.type !== undefined && it.type !== filter.type) return false;
  if (filter.types !== undefined && !filter.types.includes(it.type)) return false;
  const row = facts.types[it.type];
  if (row === undefined) return false;
  if (filter.category !== undefined && !categoryUnder(row.category, filter.category)) return false;
  if (filter.tag !== undefined && !facts.hasTag(it.type, filter.tag)) return false;
  if (filter.materialClass !== undefined && facts.materialClass(it.material) !== filter.materialClass) return false;
  if (filter.materialId !== undefined && it.material !== filter.materialId) return false;
  if (filter.materialIds !== undefined && !filter.materialIds.includes(it.material)) return false;
  if (filter.excludeMaterialIds !== undefined && filter.excludeMaterialIds.includes(it.material)) return false;
  if (filter.minQuality !== undefined && (!row.quality || it.quality < filter.minQuality)) return false;
  if (filter.edible !== undefined && (row.edible === true) !== filter.edible) return false;
  if (filter.drinkable !== undefined && (row.drinkable === true) !== filter.drinkable) return false;
  if (filter.emptyContainer !== undefined) {
    const c = core.container(id);
    if (c === undefined || c.classId !== filter.emptyContainer || c.contents.length > 0) return false;
  }
  if (filter.unoccupied === true && (it.occupantId ?? 0) !== 0) return false;
  if (filter.occupied === true && (it.occupantId ?? 0) === 0) return false;
  if (filter.noEnchant === true && it.enchant !== undefined) return false;
  if (filter.unnamed === true && it.name !== undefined) return false;
  if (filter.noArt === true && it.art !== undefined) return false;
  return true;
}

/** Whether a search may take the item at all: carried items and those inside carried containers are out. */
function inReach(core: ItemCore, it: Item): boolean {
  if (it.carriedBy !== 0) return false;
  if (it.containerId !== 0) {
    const c = core.get(it.containerId);
    // A building's own container (the wagon) stands where it is (D-074).
    if (c === undefined) return core.container(it.containerId) !== undefined;
    if (c.carriedBy !== 0) return false;
  }
  return true;
}

function distance(core: ItemCore, from: TileIndex, to: TileIndex): number {
  const map = core.host.map;
  const dx = Math.abs(map.xOf(from) - map.xOf(to));
  const dy = Math.abs(map.yOf(from) - map.yOf(to));
  const dz = Math.abs(map.zOf(from) - map.zOf(to));
  return Math.max(dx, dy) + dz * Z_DISTANCE_WEIGHT;
}

export class ItemSearch {
  private readonly typeFilters = new Map<string, number[]>();
  constructor(private readonly host: SearchHost) {}

  /**
   * The items of `contained` that pass the part of `acceptable` that reads only the items and their containers (not
   * where the search starts, where they lie, the paths or the call's tile test): kept while no item and no container
   * changes and the list is the same, so that the searches of one tick that find nothing (dwarves looking for a drink
   * in barrels all taken) do not ask it of every barrelled drink again. `acceptable` is asked of them as before.
   */
  private standing(contained: readonly EntityId[], filter: ItemFilter, opts: SearchOptions): readonly EntityId[] {
    const e = this.host.core.host.entities;
    const key = e.revision(C.Item) + e.revision(C.Container);
    const at = JSON.stringify([filter, opts.reservable === true, opts.stockpiledContainerClass]);
    if (this.standingKept === null || this.standingKept.key !== key) this.standingKept = { key, lists: new Map() };
    const kept = this.standingKept.lists.get(at);
    if (kept !== undefined && kept.from === contained) return kept.ids;
    const ids = contained.filter((id) => this.stands(id, filter, opts));
    this.standingKept.lists.set(at, { from: contained, ids });
    return ids;
  }

  private standingKept: { readonly key: number; readonly lists: Map<string, { readonly from: readonly EntityId[]; readonly ids: readonly EntityId[] }> } | null = null;

  /**
   * The items of a `standing` list that a mover of the label reaches where they lie (`reached`), in its order: kept
   * while no item moves, no building changes and the labels stand, so that the searches of one tick from one area
   * that find nothing do not read where each barrelled drink lies again. `acceptable` is asked of them as before.
   */
  private reachedFrom(list: readonly EntityId[], fromLabel: number, cls: MovementClass): readonly EntityId[] {
    const pathing = this.host.pathing();
    if (pathing === null) return list;
    const core = this.host.core;
    const key = `${core.placeNotices}|${core.host.entities.revision(C.Building)}|${pathing.connectivityRevision()}|${cls}|${fromLabel}`;
    if (this.reachedKept === null || this.reachedKept.key !== key) this.reachedKept = { key, lists: new Map() };
    const kept = this.reachedKept.lists.get(list);
    if (kept !== undefined) return kept;
    const ids = list.filter((id) => {
      const it = core.get(id);
      const t = core.tileOf(id);
      return it !== undefined && t >= 0 && this.reached(pathing, it, t, cls, fromLabel);
    });
    this.reachedKept.lists.set(list, ids);
    return ids;
  }

  private reachedKept: { readonly key: string; readonly lists: Map<readonly EntityId[], readonly EntityId[]> } | null = null;

  /** `acceptable`'s tests that read only the item and its holder. */
  private stands(id: EntityId, filter: ItemFilter, opts: SearchOptions): boolean {
    const core = this.host.core;
    const it = core.get(id);
    if (it === undefined || !inReach(core, it)) return false;
    if (opts.reservable === true && (it.flags & UNRESERVABLE) !== 0) return false;
    if (it.containerId !== 0 && opts.reservable === true && core.hasFlag(it.containerId, ItemFlag.Forbidden)) return false;
    if (opts.stockpiledContainerClass !== undefined && core.container(it.containerId)?.classId !== opts.stockpiledContainerClass) return false;
    return matches(core, id, it, filter);
  }

  private acceptable(id: EntityId, filter: ItemFilter, opts: SearchOptions, fromLabel: number, cls: MovementClass): TileIndex {
    const core = this.host.core;
    const it = core.get(id);
    if (it === undefined || !inReach(core, it)) return -1;
    // § Putting a grave good back: the haul that names it takes it, forbidden as it is to every other search.
    const held = it.returning === true && filter.itemId === id ? UNRESERVABLE & ~ItemFlag.Forbidden : UNRESERVABLE;
    if (opts.reservable === true && (it.flags & held) !== 0) return -1;
    if (it.containerId !== 0 && opts.reservable === true && core.hasFlag(it.containerId, ItemFlag.Forbidden)) return -1;
    if (opts.stockpiledContainerClass !== undefined && core.container(it.containerId)?.classId !== opts.stockpiledContainerClass) return -1;
    const t = core.tileOf(id);
    if (t < 0) return -1;
    if (opts.stockpiledContainerClass !== undefined && opts.anywhere !== true && this.host.stockpileAt(t) === 0) return -1;
    const pathing = this.host.pathing();
    if (pathing !== null && (fromLabel === 0 || !this.reached(pathing, it, t, cls, fromLabel))) return -1;
    if (!matches(core, id, it, filter)) return -1;
    if (opts.allowedTile !== undefined && !opts.allowedTile(t)) return -1;
    // § Searching: nobody stops in water of `FLUID_WADE_LEVEL` or more to take a thing up.
    const sunk = cls === 'walker' && underWater(core.host.map, t);
    if (opts.sunk === true) return sunk ? t : -1;
    if (sunk) return -1;
    // Connected by label is not standable: an item on a tile no dwarf may enter (a forbidden tile) is out of reach.
    if (pathing !== null && pathing.labelOf(t, cls) !== 0 && !pathing.passable(t, cls, FORTRESS_MOVER)) return -1;
    return t;
  }

  private anyAcceptable(ids: ReadonlySet<EntityId>, filter: ItemFilter, opts: SearchOptions, fromLabel: number, cls: MovementClass): boolean {
    for (const id of ids) if (this.acceptable(id, filter, opts, fromLabel, cls) >= 0) return true;
    return false;
  }

  /**
   * Whether a mover of the label reaches the item: it stands on the item's tile, or, for an item in
   * a container on a tile nobody stands on (a built chest), on a tile beside it.
   */
  private reached(pathing: PathingReader, it: Item, t: TileIndex, cls: MovementClass, fromLabel: number): boolean {
    const label = pathing.labelOf(t, cls);
    if (label === fromLabel) return true;
    if (label !== 0 || it.containerId === 0) return false;
    return this.host.core.host.map.neighbors8(t).some((n) => pathing.labelOf(n, cls) === fromLabel);
  }

  /** Filter content types once before visiting stock instances (not every spatial entity). */
  private candidateTypes(filter: ItemFilter): number[] {
    // T-1433: the calls in a row for one filter with another material (12's one-material search asks each material of
    // an input in turn) share the type terms, and are answered by the last list without building its key.
    const last = this.lastTypes;
    if (last !== null && last.type === filter.type && last.types === filter.types && last.typesLength === filter.types?.length
      && last.category === filter.category && last.tag === filter.tag
      && last.edible === filter.edible && last.drinkable === filter.drinkable && last.emptyContainer === filter.emptyContainer) return last.out;
    const out = this.candidateTypesKept(filter);
    this.lastTypes = { type: filter.type, types: filter.types, typesLength: filter.types?.length, category: filter.category, tag: filter.tag, edible: filter.edible,
      drinkable: filter.drinkable, emptyContainer: filter.emptyContainer, out };
    return out;
  }

  private lastTypes: { readonly [K in 'type' | 'types' | 'category' | 'tag' | 'edible' | 'drinkable' | 'emptyContainer']: ItemFilter[K] | undefined } & { readonly typesLength: number | undefined; readonly out: number[] } | null = null;

  private candidateTypesKept(filter: ItemFilter): number[] {
    // (A key of the type-level terms, written out: JSON of them cost 0.17 ms a tick in year three, T-1433.)
    const key = `${filter.type}|${filter.types?.join(',')}|${filter.category}|${filter.tag}|${filter.edible}|${filter.drinkable}|${filter.emptyContainer}`;
    const cached = this.typeFilters.get(key);
    if (cached !== undefined) return cached;
    const facts = this.host.core.host.facts;
    const types: number[] = [];
    for (let type = 1; type <= facts.typeCount; type += 1) {
      const row = facts.row(type);
      if (filter.type !== undefined && type !== filter.type) continue;
      if (filter.types !== undefined && !filter.types.includes(type)) continue;
      if (filter.category !== undefined && !categoryUnder(row.category, filter.category)) continue;
      if (filter.tag !== undefined && !facts.hasTag(type, filter.tag)) continue;
      if (filter.edible !== undefined && (row.edible === true) !== filter.edible) continue;
      if (filter.drinkable !== undefined && (row.drinkable === true) !== filter.drinkable) continue;
      if (filter.emptyContainer !== undefined && facts.containerClassOf(type) !== filter.emptyContainer) continue;
      types.push(type);
    }
    this.typeFilters.set(key, types);
    return types;
  }

  /** `items.findItem(filter, fromTile, movementClass, opts)`: the nearest match, or 0. */
  findItem(filter: ItemFilter, from: TileIndex, cls: MovementClass = 'walker', opts: SearchOptions = { reservable: true }): EntityId {
    const core = this.host.core;
    if (!core.host.map.validIndex(from)) return 0;
    const flagged = filter.requiredFlags === undefined ? undefined : core.flagged(filter.requiredFlags);
    if (flagged?.size === 0) return 0;
    const pathing = this.host.pathing();
    const fromLabel = pathing === null ? 1 : pathing.labelOf(from, cls);
    // Every candidate would fail the same connectivity precheck, including the stock fallback.
    if (pathing !== null && fromLabel === 0) return 0;
    // An idle smelter asks at every look for a thing marked for melting: while those marked are all forbidden or out of
    // reach, the answer is found by asking them, not the hall's whole stock.
    if (flagged !== undefined && !this.anyAcceptable(flagged, filter, opts, fromLabel, cls)) return 0;
    if (filter.itemId !== undefined) return this.acceptable(filter.itemId, filter, opts, fromLabel, cls) >= 0 ? filter.itemId : 0;
    const types = this.candidateTypes(filter);
    if (!core.hasTypes(types)) return 0;
    const contained = opts.stockpiledContainerClass === undefined ? undefined
      : this.reachedFrom(this.standing(core.containedItems(opts.stockpiledContainerClass, types), filter, opts), fromLabel, cls);
    if (contained?.length === 0) return 0;
    const spatial = this.host.spatial();
    const rejected = new Set<EntityId>();
    if (spatial !== null && contained === undefined) {
      for (const r of FIND_RADII) {
        const candidates = core.radiusItems(types, from, r);
        let best = 0;
        let bestD = Number.POSITIVE_INFINITY;
        for (const id of candidates) {
          if (rejected.has(id)) continue;
          const t = this.acceptable(id, filter, opts, fromLabel, cls);
          if (t < 0) { rejected.add(id); continue; }
          const d = distance(core, from, t);
          if (d < bestD) { best = id; bestD = d; }
        }
        if (best !== 0) return best;
      }
    } else if (spatial !== null && contained !== undefined) {
      // The acceptable item of the nearest ring, then the nearest, then the lowest id: the candidates are ranked first
      // (the ring and distance read only where each lies) and asked whether they are acceptable in that order.
      const ranked = this.rankedFrom(contained, from);
      for (const c of ranked) {
        // (`acceptable` takes no item whose tile the call's test refuses: that test is asked first, of the tile it reads.)
        if ((opts.allowedTile === undefined || opts.allowedTile(c.t)) && this.acceptable(c.id, filter, opts, fromLabel, cls) >= 0) return c.id;
        rejected.add(c.id);
      }
    }
    // The stock index: items in stockpiles first, then the rest, each in id order.
    const all = contained ?? core.idsOfTypes(types);
    const inPile: EntityId[] = [];
    const rest: EntityId[] = [];
    for (const id of all) {
      if (rejected.has(id)) continue;
      const t = core.tileOf(id);
      (t >= 0 && this.host.stockpileAt(t) !== 0 ? inPile : rest).push(id);
    }
    for (const id of [...inPile, ...rest]) {
      if (this.acceptable(id, filter, opts, fromLabel, cls) >= 0) return id;
    }
    return 0;
  }

  /**
   * The contained candidates ranked by ring, distance and id from `from` (reading only where each lies), kept for the
   * next call with the same list from the same tile while no item, container or position changes: a dwarf's drink
   * search asks for the nearest barrels one after another (T-1161).
   */
  private rankedFrom(contained: readonly EntityId[], from: TileIndex): readonly { readonly id: EntityId; readonly ring: number; readonly d: number; readonly t: TileIndex }[] {
    const core = this.host.core;
    const e = core.host.entities;
    const key = core.placeNotices + e.revision(C.Item) + e.revision(C.Container) + e.revision(C.Position);
    const kept = this.rankedKept;
    if (kept !== null && kept.from === from && kept.list === contained && kept.key === key) return kept.ranked;
    const map = core.host.map;
    const ranked: { readonly id: EntityId; readonly ring: number; readonly d: number; readonly t: TileIndex }[] = [];
    for (const id of contained) {
      const item = core.get(id);
      if (item === undefined) continue;
      // The old spatial expansion offers ground items and one level of an item container's
      // contents. Building containers (wagon) participate only in the stock fallback.
      const holder = core.host.entities.has(id, C.Position) ? id : item.containerId;
      if (!core.isItem(holder) || (holder !== id && !core.container(holder)?.contents.includes(id))) continue;
      const pos = core.host.entities.get(holder, C.Position);
      if (pos === undefined || !map.inBounds(pos.x, pos.y, pos.z)) continue;
      const radius = Math.max(Math.abs(map.xOf(from) - pos.x), Math.abs(map.yOf(from) - pos.y), Math.abs(map.zOf(from) - pos.z));
      const ring = FIND_RADII.findIndex((r) => radius <= r);
      if (ring < 0) continue;
      // `acceptable` answers the item's tile, `tileOf`, when it takes the item.
      const t = core.tileOf(id);
      if (t < 0) continue;
      ranked.push({ id, ring, d: distance(core, from, t), t });
    }
    ranked.sort((a, b) => a.ring - b.ring || a.d - b.d || a.id - b.id);
    this.rankedKept = { key, from, list: contained, ranked };
    return ranked;
  }

  private rankedKept: { readonly key: number; readonly from: TileIndex; readonly list: readonly EntityId[]; readonly ranked: readonly { readonly id: EntityId; readonly ring: number; readonly d: number; readonly t: TileIndex }[] } | null = null;

  /**
   * `items.findItems(filter, count, fromTile, movementClass)`: what `findItem` returns when repeated with `excludeIds`
   * accumulating, stopping at `count`, found in one pass: the first radius that holds a match, nearest first (the order
   * of the radius list breaks ties), then the next radius, then the stock index in its order. With `onePerTile`, the
   * first of each tile only: what `findItem` returns when repeated with the tiles so far refused (T-1595).
   */
  findItems(filter: ItemFilter, count: number, from: TileIndex, cls: MovementClass = 'walker', opts: SearchOptions = { reservable: true }): EntityId[] {
    const core = this.host.core;
    const spatial = this.host.spatial();
    if (opts.stockpiledContainerClass !== undefined || filter.itemId !== undefined || spatial === null || !core.host.map.validIndex(from)) {
      return this.findItemsOneByOne(filter, count, from, cls, opts);
    }
    const flagged = filter.requiredFlags === undefined ? undefined : core.flagged(filter.requiredFlags);
    if (flagged?.size === 0) return [];
    const pathing = this.host.pathing();
    const fromLabel = pathing === null ? 1 : pathing.labelOf(from, cls);
    if (pathing !== null && fromLabel === 0) return [];
    if (flagged !== undefined && !this.anyAcceptable(flagged, filter, opts, fromLabel, cls)) return [];
    const types = this.candidateTypes(filter);
    if (!core.hasTypes(types)) return [];
    const found: EntityId[] = [];
    const taken = opts.onePerTile === true ? new Set<TileIndex>() : null;
    const take = (id: EntityId, t: TileIndex): void => {
      if (taken?.has(t) === true) return;
      taken?.add(t);
      found.push(id);
    };
    const seen = new Set<EntityId>();
    for (const r of FIND_RADII) {
      if (found.length >= count) return found.slice(0, count);
      const fresh: { id: EntityId; d: number; k: number; t: TileIndex }[] = [];
      const candidates = core.radiusItems(types, from, r);
      for (let k = 0; k < candidates.length; k += 1) {
        const id = candidates[k] as EntityId;
        if (seen.has(id)) continue;
        const t = this.acceptable(id, filter, opts, fromLabel, cls);
        // An item that is not acceptable now is not at a larger radius either.
        seen.add(id);
        if (t >= 0) fresh.push({ id, d: distance(core, from, t), k, t });
      }
      fresh.sort((a, b) => a.d - b.d || a.k - b.k);
      for (const f of fresh) take(f.id, f.t);
    }
    if (found.length >= count) return found.slice(0, count);
    // The stock index: items in stockpiles first, then the rest, each in id order.
    const inPile: EntityId[] = [];
    const rest: EntityId[] = [];
    for (const id of core.idsOfTypes(types)) {
      if (seen.has(id)) continue;
      const t = core.tileOf(id);
      (t >= 0 && this.host.stockpileAt(t) !== 0 ? inPile : rest).push(id);
    }
    for (const id of [...inPile, ...rest]) {
      if (found.length >= count) break;
      const t = this.acceptable(id, filter, opts, fromLabel, cls);
      if (t >= 0) take(id, t);
    }
    return found.slice(0, count);
  }

  /**
   * T-1796: whether `findItems`, with `opts.allowedTile` refusing every tile that is not one of `area`, finds `needed`
   * of the filter's items, or with `units` as many units: the same tests of each item (`acceptable`), asked only of the
   * items that lie in the area, whose order does not matter. Nothing is kept, so nothing can be out of date.
   */
  foundWithin(filter: ItemFilter, needed: number, units: boolean, from: TileIndex, area: ReadonlySet<TileIndex>, cls: MovementClass = 'walker',
    opts: SearchOptions = { reservable: true }): boolean {
    if (needed <= 0) return true;
    const core = this.host.core;
    if (!core.host.map.validIndex(from)) return false;
    const pathing = this.host.pathing();
    const fromLabel = pathing === null ? 1 : pathing.labelOf(from, cls);
    if (pathing !== null && fromLabel === 0) return false;
    let left = needed;
    const visit = (id: EntityId): boolean => {
      if (area.has(this.acceptable(id, filter, opts, fromLabel, cls))) left -= units ? (core.get(id)?.count ?? 0) : 1;
      return left > 0;
    };
    if (filter.itemId !== undefined) visit(filter.itemId);
    else core.forEachWithin(this.candidateTypes(filter), area, visit);
    return left <= 0;
  }

  private findItemsOneByOne(filter: ItemFilter, count: number, from: TileIndex, cls: MovementClass, opts: SearchOptions): EntityId[] {
    const found: EntityId[] = [];
    const exclude = [...(filter.excludeIds ?? [])];
    const taken = new Set<TileIndex>();
    const elsewhere = opts.onePerTile !== true ? opts
      : { ...opts, allowedTile: (t: TileIndex): boolean => !taken.has(t) && (opts.allowedTile === undefined || opts.allowedTile(t)) };
    while (found.length < count) {
      const id = opts.onePerTile === true ? this.findItem(filter, from, cls, elsewhere) : this.findItem({ ...filter, excludeIds: exclude }, from, cls, opts);
      if (id === 0) break;
      found.push(id);
      if (opts.onePerTile === true) { taken.add(this.host.core.tileOf(id)); continue; }
      exclude.push(id);
    }
    return found;
  }

  /**
   * `items.countAvailable(filter)`: units of matching items that are available as the stock counts
   * say (`ItemCore.free`: not forbidden nor in a forbidden container, reserved, owned, carried, installed, at the trade depot or a
   * merchant's, nor a cage with a creature in it), and not foreign. A filter of one type reads the
   * stock counts; any other filter counts the items by the same rule.
   */
  countAvailable(filter: ItemFilter): number {
    const core = this.host.core;
    const keys = keysOf(filter);
    if (keys.length === 1 && filter.type !== undefined) return core.counts.available(filter.type);
    if (filter.requiredFlags !== undefined && core.flagged(filter.requiredFlags)?.size === 0) return 0;
    // T-1433: a filter of types, materials and an empty container, or of nothing at all, reads the available units kept by type and material.
    if (isKept(filter, keys)) {
      return core.availableUnits.sum(this.candidateTypes(filter), filter.materialId, this.ofMaterial(filter), filter.emptyContainer !== undefined);
    }
    let n = 0;
    this.eachAvailable(filter, (it) => { n += it.count; });
    return n;
  }

  /** `items.countReachable(filter, from)`: the units of the items a `{ reservable: true }` search from the tile could find. */
  countReachable(filter: ItemFilter, from: TileIndex): number {
    const core = this.host.core;
    if (!core.host.map.validIndex(from)) return 0;
    const pathing = this.host.pathing();
    const label = pathing === null ? 1 : pathing.labelOf(from, 'walker');
    if (label === 0) return 0;
    let n = 0;
    const see = (id: EntityId): void => {
      if (this.acceptable(id, filter, { reservable: true }, label, 'walker') >= 0) n += core.item(id).count;
    };
    if (byType(filter)) core.forEachOfTypes(this.candidateTypes(filter), see);
    else for (const id of this.host.entities.with(C.Item)) see(id);
    return n;
  }

  /**
   * `items.availableByMaterial(filter)`: the units {@link countAvailable} counts, by material index, in no order; a
   * material with none is not in it. One look at the stock answers for every material (T-1595).
   */
  availableByMaterial(filter: ItemFilter): ReadonlyMap<number, number> {
    const core = this.host.core;
    if (filter.requiredFlags !== undefined && core.flagged(filter.requiredFlags)?.size === 0) return new Map();
    if (isKept(filter, keysOf(filter))) {
      return core.availableUnits.byMaterial(this.candidateTypes(filter), this.ofMaterial(filter), filter.emptyContainer !== undefined);
    }
    const out = new Map<number, number>();
    this.eachAvailable(filter, (it) => { out.set(it.material, (out.get(it.material) ?? 0) + it.count); });
    return out;
  }

  /** The types a count has to look through: those the filter's type terms leave, or with a quality alone those that are made in qualities. Null: them all, or one item's. */
  private typesToCount(filter: ItemFilter): readonly number[] | null {
    if (byType(filter)) return this.candidateTypes(filter);
    if (filter.itemId !== undefined || filter.minQuality === undefined) return null;
    const { facts } = this.host.core.host;
    return (this.qualityTypes ??= Array.from({ length: facts.typeCount }, (_, k) => k + 1).filter((type) => facts.row(type).quality));
  }

  private qualityTypes: readonly number[] | null = null;

  /** Each available item that matches the filter, not foreign (the stock counts' rule). */
  private eachAvailable(filter: ItemFilter, visit: (it: Item) => void): void {
    const core = this.host.core;
    const see = (id: EntityId): void => {
      const it = core.get(id);
      if (it === undefined) return;
      if ((it.flags & ItemFlag.Foreign) !== 0 || !core.free(it)) return;
      if (matches(core, id, it, filter)) visit(it);
    };
    // A filter that names a type, a tag, a category, a food or drink kind or a container class only
    // matches the items of the types that satisfy it: visit those, not every item of the fortress.
    const types = this.typesToCount(filter);
    if (types !== null) core.forEachOfTypes(types, see);
    // One item asked for by its id (a haul's own load): no other can match.
    else if (filter.itemId !== undefined) see(filter.itemId);
    else for (const id of this.host.entities.with(C.Item)) see(id);
  }

  /**
   * `items.reservableUnits(filter)`: no fewer units than a `{ reservable: true }` search under the filter could find,
   * from anywhere: the units of the items of the filter's types and materials that no flag keeps from such a search
   * and that nobody carries (and that hold no creature, for an `unoccupied` filter), read from the kept counts without
   * visiting an item. The
   * filter's other terms (an empty container, a quality, the ids it excludes) only narrow the search further. Infinity
   * for a filter that names an item or no type (T-1433: a blocked job's retry skips a search that cannot succeed).
   */
  reservableUnits(filter: ItemFilter): number {
    if (filter.itemId !== undefined || !byType(filter)) return Number.POSITIVE_INFINITY;
    return this.host.core.availableUnits.sumReservable(this.candidateTypes(filter), filter.materialId, this.ofMaterial(filter), filter.unoccupied === true);
  }

  /** Whether a material passes the filter's material terms. */
  private ofMaterial(filter: ItemFilter): (m: number) => boolean {
    const facts = this.host.core.host.facts;
    const { materialId, materialIds, excludeMaterialIds, materialClass } = filter;
    return (m) => (materialId === undefined || m === materialId) && (materialIds === undefined || materialIds.includes(m))
      && (excludeMaterialIds === undefined || !excludeMaterialIds.includes(m))
      && (materialClass === undefined || facts.materialClass(m) === materialClass);
  }

  /** Whether some item with a name of its own matches the filter, whatever its flags (few items have one). */
  takesNamed(filter: ItemFilter): boolean {
    const core = this.host.core;
    for (const id of core.namedItems()) {
      const it = core.get(id);
      if (it !== undefined && matches(core, id, it, filter)) return true;
    }
    return false;
  }

  /** Units of matching items of any state (the `no_tool` shim of D-070 asks whether any exist). */
  countAll(filter: ItemFilter): number {
    const core = this.host.core;
    if (filter.requiredFlags !== undefined && core.flagged(filter.requiredFlags)?.size === 0) return 0;
    let n = 0;
    const count = (id: EntityId): void => {
      const it = core.get(id);
      if (it === undefined || (it.flags & (ItemFlag.Merchant | ItemFlag.Foreign)) !== 0) return;
      if (matches(core, id, it, filter)) n += it.count;
    };
    // As countAvailable: one item, or the items of the types the filter can match, not every item
    // of the fortress (the Orders panel counts the units at the depot and reserved for each order).
    if (filter.itemId !== undefined) count(filter.itemId);
    else {
      const types = this.typesToCount(filter);
      if (types !== null) core.forEachOfTypes(types, count);
      else for (const id of this.host.entities.with(C.Item)) count(id);
    }
    return n;
  }
}
