/**
 * Hauling: `02-systems/13-items-and-storage.md` § The "wants hauling" set, § Stockpiles
 * (capacity, containers wanted), § Forbid, dump, melt, claim (`dump`), § Corpses (`strip_corpse`),
 * `11-jobs-and-labor.md` § Hauling, and `algorithms/jobs-and-hauling.md` § Wants-hauling:
 *
 * ```
 * created = 0
 * for it in wantsHauling (ascending id) while created < HAUL_JOBS_PER_TICK:
 *   if hasJob(it): continue
 *   sp = bestStockpileFor(it); if sp == none: wantsHauling.remove(it); noHome.add(it); continue
 *   slot = findSlot(sp, it); if slot == none: continue
 *   reserveSlot(slot, jobId); sink.create('haul:'+it, { type: haul_to_stockpile, target: it, workTile: slot.tile, … })
 *   created++
 * bestStockpileFor(it): among stockpiles that accept(it) and have a free slot:
 *   min by (chebyshev(tileOf(it), centroid(sp)) then sp.priority then id)
 * ```
 *
 * The set is kept incrementally from the item API's change notices. On delivery the item is put in
 * its container or merged with its stack and the slot is released. A stockpile at capacity emits
 * `StockpileFull` once until it has space again, and then the `noHome` items are looked at again
 * (D-072): `NO_HOME_RETURNS_PER_TICK` of them an items tick, in id order (`NoHomeReview`).
 */

import { C, ItemFlag, type Corpse, type Item } from '@core/components';
import { entityIndex } from '@core/entities';
import type { GameEvent } from '@core/events';
import { Designation, TileFlag, TileKind } from '@core/map3d';
import type { JobsApi, TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { ItemCore, ItemChange } from './api';
import { UNRESERVABLE } from './counts';
import type { RoomWanted } from './reader';
import { categoryUnder } from './facts';
import { CHUNK_SIZE, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { ASIDE_RADIUS, BODY_HAUL_PRIORITY, HAUL_JOBS_PER_TICK, HAUL_TURN_TICKS, JOB_KEYS_KEPT, NO_HOME_RETURNS_PER_TICK } from './constants';
import { HAUL_PRIORITY } from '@systems/jobs/constants';
import { lowerBound, sortedHas, sortedInsert, sortedMerge, sortedRemove } from './state';
import { NO_KIND, TurnOrder, WaitingIndex } from './waiting';
import { WANTED_CLASSES, type ContainerNeeded, type Slot, type SlotMemo, type StockpileStore, type TileScan, type ContainerScan } from './stockpiles';

/** What hauling reads of 11 (`readers.of('11')`). */
export interface JobsView {
  get(id: number): {
    readonly id: number; readonly key: string; readonly producer: string; readonly workTile?: unknown; readonly state?: string; readonly blockedReason?: string | null;
    readonly priority?: number; readonly createdTick?: number; readonly claimedTick?: number; readonly target?: { readonly ref: number };
    readonly data: Readonly<Record<string, unknown>>;
  } | undefined;
  /** `get` without the copy, read within the call (11's `jobs.peek`). */
  peek?(id: number): ReturnType<JobsView['get']>;
  byKey(key: string): { readonly id: number; readonly state?: string; readonly blockedReason?: string | null } | undefined;
  list(): readonly { readonly id: number; readonly producer: string; readonly workTile: unknown; readonly target?: { readonly ref: number }; readonly data: Readonly<Record<string, unknown>> }[];
}

export interface HaulHost {
  readonly core: ItemCore;
  readonly store: StockpileStore;
  jobs(): JobsApi;
  jobsView(): JobsView | null;
  /** 11's standing order `autoHaulRefuse`; absent: on. */
  haulsRefuse?(): boolean;
  /** The zone type on a tile (`dump`, …) or ''. */
  zoneTypeAt(i: TileIndex): string;
  /** The zones of a type, with their ascending tiles. */
  zonesOfType(type: string): readonly { readonly id: EntityId; readonly tiles: readonly TileIndex[] }[];
  /** Whether a dwarf can stand on the tile. */
  walkable(i: TileIndex): boolean;
  /** Whether a walker on one tile reaches the other (the connectivity labels); absent: always. */
  sameArea?(a: TileIndex, b: TileIndex): boolean;
  /** The walkers' area of a tile (`sameArea` is the same non-zero area), 0 when none. */
  areaOf?(t: TileIndex): number;
  /** The walkers' areas the hall's dwarves stand in (T-1790); null or absent: not told apart (no dwarf, or no labels). */
  peopled?(): ReadonlySet<number> | null;
  emit(event: GameEvent): void;
  /** 13 § Corpses, a body in the way: one fallen at a tick lies in the way on a tile, and is no worse off at the other (-1: no stockpile). Absent: never. */
  inTheWay?(diedTick: number, from: TileIndex, to: TileIndex): boolean;
  /** Ticks between two items ticks (the system's cadence); absent: 1. */
  readonly cadence?: number;
  /** 14's built buildings whose type has wants, ascending (13 § Buildings that want items); absent: none. */
  holders?(): readonly EntityId[];
  /** A building's wants (its row's `wants`) and the tile its hauls are worked beside; null when it holds nothing. */
  holderWants?(id: EntityId): { readonly wants: readonly HolderWant[]; readonly tile: TileIndex } | null;
  /** 10's `whimBed()`: the bed a wish waits for, filled before any other and with pieces of its stuffing alone; null or absent: none. */
  wishedHolder?(): { readonly id: EntityId; readonly stuffing: number } | null;
  /** The nearest available items of any of these types (of these materials, when named), from a tile, nearest first (13 § Searching). */
  nearestOf?(types: readonly number[], from: TileIndex, count: number, materials?: readonly number[]): readonly EntityId[];
}

/**
 * One want of a building that holds items (13 § Buildings that want items): `count` items of the
 * types (of the materials, when named). A want with `units` counts units, not items (a drying rack's
 * stacks); wants with the same `pool` share their count (a rack's 5 units over its drying rows).
 */
export interface HolderWant {
  readonly types: readonly number[];
  readonly count: number;
  readonly materials?: readonly number[];
  readonly pool?: number;
  readonly units?: boolean;
  /** The stuffing its items must have (the bed a wish waits for); absent: any. */
  readonly stuffing?: number;
  /** Units of its types that work orders still need, which it leaves in stock (a stand's candles); absent: none. */
  readonly leave?: number;
  /** The items of its types it takes, where it does not take them all (a pyre's bodies); absent: all. */
  readonly accepts?: (itemId: EntityId) => boolean;
}

export function haulKey(itemId: EntityId): string {
  return `haul:${itemId}`;
}

export function dumpKey(itemId: EntityId): string {
  return `dump:${itemId}`;
}

export function stripKey(corpseId: EntityId): string {
  return `strip:${corpseId}`;
}

/**
 * What a pass over thousands of items asks of one stockpile, kept while nothing it is read from changes: whether the
 * stockpile's answer to an item follows from the item's kind alone (no linked sources), the filter's answer for each
 * kind, the slot found for each kind, and the scans of its tiles and containers those slots come from.
 */
interface StockpileCache {
  readonly byKind: boolean;
  /** A hospital or a compost heap: its slots are found item by item (`store.findSlot`), not from the shared scans. */
  readonly hospital: boolean;
  readonly accepts: Map<number, boolean>;
  readonly slots: Map<string, Slot | ContainerNeeded | null>;
  tiles: TileScan | null;
  readonly containers: Map<string, ContainerScan>;
  /** The centroid of its tiles (`distanceTo`), once asked. */
  centre: { readonly x: number; readonly y: number; readonly z: number } | null;
}

/**
 * 13 § The "wants hauling" set: the goods without a home going back to the set after a notice, `NO_HOME_RETURNS_PER_TICK`
 * an items tick, once round `noHome` in id order: from `lapStart` up (`wrapped` false), then from the lowest id up to
 * `lapStart` (`wrapped` true); `at` is the next id to return. A notice during a review starts a new lap at `at`.
 */
export interface NoHomeReview {
  at: EntityId;
  lapStart: EntityId;
  wrapped: boolean;
}

/** One chunk's tiles out of the way, and the chunk's counts they were read at. */
/** `bestFor`'s kept answers hold an item's age and count as `age × OUTCOME_COUNT_LIMIT + count`, exact below these. */
const OUTCOME_COUNT_LIMIT = 1 << 20;
const OUTCOME_AGE_LIMIT = 2 ** 32;
/** `bestFor`: a strongroom an artifact does not reach counts as farther than any stockpile. */
const SHUT_STRONGROOM = 1 << 20;

/** A haul whose turn at its slot is up (§ Stockpiles), and whether it waits for a worker and nothing else. */
interface Turn { readonly jobId: number; readonly item: EntityId; readonly sp: EntityId; readonly waits: boolean }

interface AsideBlock {
  readonly writes: number;
  readonly items: number;
  /** The tiles out of the way but for the items on them, ascending. */
  readonly still: readonly TileIndex[];
  readonly tiles: readonly TileIndex[];
}

/** What `requestContainers` reads of a stockpile's containers of a class. */
interface ContainerPlan {
  /** The room left in each, and whether nothing is laid in it. */
  readonly rooms: { room: number; empty: boolean }[];
  /** The least room a waiting good wants that no container has (0: none waits so). */
  short: number;
}

type WantedClass = ContainerNeeded['needContainer'];

interface PassCache {
  key: number;
  readonly stockpiles: readonly EntityId[];
  /** By an item's filter kind, the stockpiles that may accept it (`mayAccept`). */
  readonly byKind: Map<number, readonly EntityId[]>;
  readonly bySp: Map<EntityId, StockpileCache>;
  /**
   * `bestFor`'s answers that found no slot, by what it read of the item (its kind, the stockpile it lies on, its age and its units), for the kinds whose stockpiles
   * all answer by kind from the shared scans (`sharedKinds`). Forgotten with any reservation (`reserving`).
   */
  readonly outcomes: Map<number, Map<number, Map<number, 'wait' | 'soon' | 'full' | null>>>;
  readonly sharedKinds: Map<number, boolean>;
}

export class Hauling {
  readonly host: HaulHost;
  /** `wantsHauling`, ascending id. */
  readonly wants: EntityId[] = [];
  /** `noHome`, ascending id. */
  readonly noHome: EntityId[] = [];
  /** Stockpiles that announced `StockpileFull` and have not had space since, ascending. */
  readonly full: EntityId[] = [];
  /** The goods without a home still to go back to the set since the last notice; null: none. */
  review: NoHomeReview | null = null;
  /** The item whose haul is being completed. */
  private completing: EntityId = 0;
  /**
   * Within one pass over `wants`, the items found to have no home leave `wants` and join `noHome` one at a time; as
   * array splices that costs the pass two moves of the set per item. They are held here, as the set of ids that have
   * left `wants` (`left`) and the ids that joined `noHome` (`homeless`, with `homelessList` in the ascending order they
   * were found in), and applied to the two arrays once (`settle`). `inNoHome` and `examine` read both, so what the
   * pass and everything it calls sees is what the arrays alone would hold.
   */
  private readonly left = new Set<EntityId>();
  /** The lowest and highest ids put in `left`: no id outside them has left `wants`, so `settle` reads only those between. */
  private leftMin = Number.MAX_SAFE_INTEGER;
  private leftMax = 0;
  private readonly homeless = new Set<EntityId>();
  private readonly homelessList: EntityId[] = [];
  /**
   * Items that waited for a container and what would make them worth another look (derived, never saved).
   * A waiting item is skipped while the stockpiles stand as they did (`epoch`) and no container could hold it.
   */
  private readonly parked = new Map<EntityId, { readonly epoch: number; readonly cls: string; readonly needs: number }>();
  /**
   * 13 § The "wants hauling" set (T-1790): the items of the set that lie where no dwarf of the hall can walk, so that no
   * job is made for them. Each pass asks all of them again, as the first pass after a load does (derived, never saved).
   */
  private readonly beyond = new Set<EntityId>();
  private roomCache: { readonly key: number; readonly rooms: Map<string, number> } | null = null;
  private passCache: PassCache | null = null;
  /** By stockpile and class, the most room a container `canFetch` could bring has; kept within a tick while nothing it reads changes. */
  private fetchKept: { readonly tick: number; readonly key: number; readonly rooms: Map<string, number> } | null = null;
  /** Each item's haul and dump job keys, made once (a pass asks thousands of items whether they have a job). */
  private readonly jobKeys = new Map<EntityId, readonly [string, string]>();
  /**
   * The tiles out of the way of each chunk (`asideTile`'s test of a tile, but for the reservations, the walkers and the
   * labels, which are read when a tile is asked for), by chunk: kept while the chunk's tiles (`Map3D.chunkWrites`) and
   * loose items (`ItemCore.looseItemsStamp`) stand as they were read, and the zones and the stockpiles' tiles everywhere
   * (`asideKey`). Hundreds of items on a stockpile with no tile out of the way near ask the same chunks, tick after tick.
   */
  private asideBlocks: { readonly key: number; readonly blocks: Map<number, AsideBlock> } | null = null;
  /**
   * `asideTile`'s answer by the tile asked from, kept within a tick while no reservation, zone, stockpile tile, building
   * or item place changes: the items on one stockpile tile with no tile out of the way near ask it once.
   */
  private asideAnswers: { readonly key: readonly number[]; readonly byTile: Map<TileIndex, TileIndex> } | null = null;
  /**
   * The tiles of a chunk out of the way that a dwarf may walk, by area (`asideFree`), kept within a tick while no zone,
   * stockpile tile, building or item place changes: a reservation, which each job made aside writes, is read when a
   * tile is asked for, so the lists outlast it.
   */
  private asideFreeKept: { readonly key: readonly number[]; readonly free: Map<number, readonly TileIndex[]> } | null = null;
  /** `noHome` by the goods' kinds as a filter sees them (`filterKind`), for the turns (`takeTurns`). */
  private readonly waiting: WaitingIndex;
  /**
   * T-1161: the goods in `noHome` that may lie loose on a stockpile's tile (a superset: each is read again by the hourly
   * sweep, `sweepForeign`), so the sweep reads them and not every item on every stockpile tile. A good is put here when
   * it joins `noHome` lying loose on a stockpile tile and when it changes while in `noHome` lying so; null (after a load)
   * or kept for other stockpile tiles (`foreignTiles`, `foreignTilesKey`) than stand: the sweep reads the tiles again.
   * Derived, never saved.
   */
  private foreignMaybe: Set<EntityId> | null = null;
  private foreignTiles: unknown = null;
  private foreignTilesKey = -1;
  /** The last item `foreignOn` read lying loose, and the stockpile it lies on (0: none): the pass notes it in `foreignMaybe`. */
  private looseId: EntityId = 0;
  private looseSp: EntityId = 0;
  /** By stockpile, its filter's answer by kind (`kindAnswers`). */
  private kindAnswersKept: { readonly key: number; readonly bySp: Map<EntityId, Map<number, boolean>> } | null = null;

  constructor(host: HaulHost) {
    this.host = host;
    host.store.canFetch = (sp, cls, needs) => this.canFetch(sp, cls, needs);
    this.waiting = new WaitingIndex((id) => {
      const it = this.core.get(id);
      return it === undefined || (it.flags & ItemFlag.Forbidden) !== 0 ? NO_KIND : this.filterKind(it, this.core.container(id));
    }, (id) => sortedHas(this.noHome, id));
  }

  private get core(): ItemCore {
    return this.host.core;
  }

  // ---------- the wants set ----------

  /** An item leaves the wants set: what it waited for is forgotten with it. */
  private leaveWants(id: EntityId): void {
    sortedRemove(this.wants, id);
    this.parked.delete(id);
    this.beyond.delete(id);
  }

  /** Apply what a pass has held back to `wants` and `noHome`. */
  private settle(): void {
    if (this.left.size > 0) {
      const wants = this.wants;
      const cut = lowerBound(wants, this.leftMax + 1);
      let kept = lowerBound(wants, this.leftMin);
      for (let k = kept; k < cut; k += 1) {
        const id = wants[k] as EntityId;
        if (!this.left.has(id)) wants[kept++] = id;
      }
      if (kept < cut) {
        wants.copyWithin(kept, cut);
        wants.length -= cut - kept;
      }
      this.left.clear();
      this.leftMin = Number.MAX_SAFE_INTEGER;
      this.leftMax = 0;
    }
    if (this.homelessList.length > 0) {
      const joined = this.homelessList.filter((id) => this.homeless.has(id));
      this.homelessList.length = 0;
      this.homeless.clear();
      sortedMerge(this.noHome, joined);
      for (const id of joined) this.waiting.add(id);
    }
  }

  /** The item has no home (`noHome`), counting the ones a pass has not yet written to the array. */
  private inNoHome(id: EntityId): boolean {
    return this.homeless.has(id) || sortedHas(this.noHome, id);
  }

  private leaveNoHome(id: EntityId): void {
    this.homeless.delete(id);
    sortedRemove(this.noHome, id);
    this.waiting.remove(id);
  }

  /** In a pass: an item leaves `wants` (it wants hauling no more, or it has no home and joins `noHome`). */
  private passLeaves(id: EntityId, homeless: boolean): void {
    this.parked.delete(id);
    this.beyond.delete(id);
    this.left.add(id);
    if (id > this.leftMax) this.leftMax = id;
    if (id < this.leftMin) this.leftMin = id;
    if (!homeless) return;
    const last = this.homelessList[this.homelessList.length - 1];
    if (last !== undefined && id <= last) this.settle();
    this.homelessList.push(id);
    this.homeless.add(id);
  }

  /** After a load, the goods without a home are read by kind again (`noHome` restored). */
  restored(): void {
    this.foreignMaybe = null;
    this.waiting.sync(this.noHome);
  }

  /** After a load every waiting item is looked at again. */
  forgetParked(): void {
    this.parked.clear();
    this.beyond.clear();
    this.foreignMaybe = null;
    this.roomCache = null;
    this.passCache = null;
    this.fetchKept = null;
    this.asideBlocks = null;
    this.asideAnswers = null;
    this.asideFreeKept = null;
    this.kindAnswersKept = null;
    this.waiting.reset();
  }

  /** The item API reports a change: decide again whether the item wants hauling. */
  onChange(id: EntityId, change: ItemChange): void {
    this.parked.delete(id);
    if (change === 'destroyed') {
      this.leaveWants(id);
      this.leaveNoHome(id);
      // A stack merged away by its own delivery is not a lost target.
      if (id !== this.completing) this.cancelFor(id);
      return;
    }
    if (change === 'created') {
      // T-1161: a new item is in no set and no job names it, so of `examine` only the join is left to do (a caravan's
      // hundreds of goods, which want no hauling).
      this.parked.delete(id);
      if (this.wantsHauling(id) && !this.inNoHome(id)) {
        this.left.delete(id);
        sortedInsert(this.wants, id);
      }
      this.waiting.touch(id);
    } else {
      this.examine(id);
    }
    // A container's contents decide whether it is accepted: look at the container too (a creature that holds it, a
    // pack animal's load, is in no set and wants no hauling).
    const holder = this.core.get(id)?.containerId ?? 0;
    if (holder !== 0 && this.core.isItem(holder)) this.examine(holder);
  }

  /** Whether an item wants hauling now (13 § The "wants hauling" set). */
  wantsHauling(id: EntityId): boolean {
    return this.wantsHaulingRead(id) !== 0;
  }

  /** `wantsHauling`: 0 when not, 1 when it does and lies in no accepting stockpile slot (`isStored` false), 2 when it does otherwise. */
  private wantsHaulingRead(id: EntityId): 0 | 1 | 2 {
    const it = this.core.get(id);
    if (it === undefined) return 0;
    // Picked up, or inside a container (the container is hauled with its contents); what lies in
    // the wagon (a building's container) is unloaded like anything on the ground (D-074).
    if (it.carriedBy !== 0) return 0;
    if (it.containerId !== 0 && this.core.isItem(it.containerId)) return this.wantsDecanting(id) || this.wantsOutOfBin(id, it) ? 2 : 0;
    if ((it.flags & ItemFlag.Installed) !== 0 || it.returning === true) return 0;
    if ((it.flags & (ItemFlag.Forbidden | ItemFlag.Reserved | ItemFlag.Owned | ItemFlag.Merchant | ItemFlag.AtDepot)) !== 0) return 0;
    const t = this.core.tileOf(id);
    if (t < 0) return 0;
    if ((it.flags & ItemFlag.Dump) !== 0) return this.host.zoneTypeAt(t) !== 'dump' ? 2 : 0;
    // Dumped items stay on their dump (D-072).
    if (this.host.zoneTypeAt(t) === 'dump') return 0;
    // An artifact in a strongroom that takes it stays there, whatever another strongroom, a link or a hospital would have.
    if (it.art !== undefined && this.inStrongroom(id)) return 0;
    if (!this.stored(id)) return 1;
    return this.drawn(id, it) || this.forHospital(id) ? 2 : 0;
  }

  // ---------- the strongroom (13 § Stockpiles) ----------

  /** The stockpiles set to take only artifacts, ascending. */
  private strongrooms(): EntityId[] {
    const store = this.host.store;
    return store.all().filter((sp) => store.stockpile(sp)?.artifacts === 'only');
  }

  /** The item lies, loose or in a container, on a strongroom whose filter takes it. */
  private inStrongroom(id: EntityId): boolean {
    const store = this.host.store;
    const sp = store.stockpileAt(this.core.tileOf(id));
    return sp !== 0 && store.stockpile(sp)?.artifacts === 'only' && store.belongs(sp, id);
  }

  /** A walker gets from one tile to the other; what lies where none walks (in the wagon) is taken from beside it. */
  private reaches(from: TileIndex, to: TileIndex): boolean {
    return this.host.areaOf?.(from) === 0 || (this.host.sameArea?.(from, to) ?? true);
  }

  /** No dwarf of the hall can walk to the item: it lies in an area with none of them in it. What lies where none walks (in the wagon) is not told. */
  private outOfTheHall(id: EntityId): boolean {
    const peopled = this.host.peopled?.() ?? null;
    if (peopled === null) return false;
    const t = this.core.tileOf(id);
    const area = t < 0 ? 0 : this.host.areaOf?.(t) ?? 0;
    return area !== 0 && !peopled.has(area);
  }

  /** Whether a thing with no home would lie on this stockpile if it had room (`noHome`; T-1793). */
  waitsForRoom(stockpileId: EntityId): boolean {
    return this.noHome.some((id) => !this.refuseStays(id) && this.host.store.accepts(stockpileId, id));
  }

  /** What waits for room, as it stood when first asked in this hour (T-1864). Derived, never saved. */
  private roomAsked: (RoomWanted & { readonly hour: number }) | null = null;

  /** The things without a home that some stockpile takes, their top categories, the most first, and how many of them would go into bins that no such stockpile has or wants. */
  wantRoom(hour: number): RoomWanted {
    if (this.roomAsked?.hour === hour) return this.roomAsked;
    const store = this.host.store;
    const counts = new Map<string, number>();
    // Goods of a kind get one answer: what lies in a link's source or not is let go, this being for the player's eye.
    const byKind = new Map<number, { readonly top: string; readonly binless: boolean } | null>();
    const look = (id: EntityId): { readonly top: string; readonly binless: boolean } | null => {
      const takers = this.refuseStays(id) ? [] : store.all().filter((sp) => store.accepts(sp, id));
      if (takers.length === 0) return null;
      const goods = this.core.get(this.core.container(id)?.contents[0] ?? id) ?? this.core.item(id);
      const binned = this.core.container(id) === undefined && this.core.host.facts.row(goods.type).container === 'bin';
      return { top: store.categoryOf(goods).split('/')[0] ?? '', binless: binned && !takers.some((sp) => (store.stockpile(sp)?.containersWanted.bin ?? 0) > 0 || store.containersIn(sp, 'bin').length > 0) };
    };
    let n = 0;
    let binless = 0;
    for (const id of this.noHome) {
      const it = this.core.item(id);
      const kind = (it.flags & ItemFlag.Forbidden) !== 0 ? -1 : this.filterKind(it, this.core.container(id));
      let seen = byKind.get(kind);
      if (seen === undefined || kind < 0) {
        seen = look(id);
        if (kind >= 0) byKind.set(kind, seen);
      }
      if (seen === null) continue;
      n += 1;
      if (seen.binless) binless += 1;
      counts.set(seen.top, (counts.get(seen.top) ?? 0) + 1);
    }
    this.roomAsked = { hour, n, binless, kinds: [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([kind]) => kind) };
    return this.roomAsked;
  }

  /** How many items of the set lie where no dwarf can walk (T-1790), less those on ground nobody has seen: no panel tells of them. */
  beyondCount(): number {
    const map = this.core.host.map;
    let n = 0;
    for (const id of this.beyond) {
      const t = this.core.tileOf(id);
      if (t < 0 || (map.flagsAt(t) & TileFlag.Discovered) !== 0) n += 1;
    }
    return n;
  }

  /**
   * Each hour (T-1790): the blocked hauls to a stockpile, or aside, of what lies where no dwarf can walk now are called
   * off. The items stay in the set, and get a job when there is a way.
   */
  letGoBeyond(): void {
    for (const job of this.host.jobsView()?.list() ?? []) {
      const id = job.target?.ref;
      if (job.producer !== 'items' || id === undefined || (typeof job.data['stockpile'] !== 'number' && typeof job.data['aside'] !== 'number')) continue;
      if (!this.core.isItem(id) || !this.outOfTheHall(id) || this.host.jobsView()?.get(job.id)?.state !== 'blocked') continue;
      this.host.jobs().cancel(job.id, 'target_invalid');
      this.examine(id);
    }
  }

  /** The nearest strongroom that accepts the artifact, has a slot for it now and is reached from where it lies; or null. */
  private strongroomFor(id: EntityId): { sp: EntityId; slot: Slot } | null {
    const store = this.host.store;
    const tile = this.core.tileOf(id);
    let best: { sp: EntityId; slot: Slot; d: number; p: number } | null = null;
    for (const sp of this.strongrooms()) {
      if (store.stockpileAt(tile) === sp || !store.accepts(sp, id)) continue;
      const slot = store.findSlot(sp, id);
      if (slot === null || 'needContainer' in slot || !this.reaches(tile, slot.tile)) continue;
      const d = this.distanceTo(tile, store.tilesOf(sp));
      const p = store.stockpile(sp)?.priority ?? 0;
      if (best === null || d < best.d || (d === best.d && p < best.p)) best = { sp, slot, d, p };
    }
    return best === null ? null : { sp: best.sp, slot: best.slot };
  }

  /**
   * A stored artifact a strongroom draws to it: from any stockpile but a strongroom that takes it, a hospital's
   * supplies aside. One with a haul of its own is drawn still (the haul holds the slot).
   */
  private drawn(id: EntityId, it: Item): boolean {
    if (it.art === undefined || this.host.store.isHospital(this.host.store.stockpileAt(this.core.tileOf(id)))) return false;
    return this.hasJob(id) || this.strongroomFor(id) !== null;
  }

  /** An artifact in a bin that stands anywhere but in a strongroom goes out of it by itself when a strongroom draws it. */
  private wantsOutOfBin(id: EntityId, it: Item): boolean {
    if (it.art === undefined) return false;
    const holder = this.core.get(it.containerId);
    const blocked = ItemFlag.Forbidden | ItemFlag.Reserved | ItemFlag.Owned | ItemFlag.Merchant | ItemFlag.AtDepot | ItemFlag.Installed;
    if (holder === undefined || (it.flags & (blocked | ItemFlag.Dump)) !== 0 || (holder.flags & (blocked | ItemFlag.Dump)) !== 0) return false;
    if (holder.carriedBy !== 0 || holder.containerId !== 0 || this.core.tileOf(it.containerId) < 0 || this.hasJob(it.containerId)) return false;
    return !this.inStrongroom(id) && this.drawn(id, it);
  }

  /**
   * Each hour, and when a strongroom changes: the artifacts on the map are looked at again, for a strongroom that has
   * room now or is reached now. A haul nobody has taken up to one that is reached no more is called off when the
   * artifact has another home to go to. With no strongroom nothing is read.
   */
  drawArtifacts(): void {
    if (this.strongrooms().length === 0) return;
    const store = this.host.store;
    for (const id of this.core.artifacts.onMap()) {
      const at = this.core.tileOf(id);
      if (at < 0) continue;
      if (!this.hasJob(id)) {
        // One without a home goes back to the set, as `noHomeReturns` puts it there.
        if (this.inNoHome(id)) {
          this.settle();
          this.leaveNoHome(id);
        }
        this.examine(id);
        continue;
      }
      const job = this.host.jobsView()?.byKey(haulKey(id));
      const full = job === undefined ? undefined : this.host.jobsView()?.get(job.id);
      const sp = full?.data['stockpile'];
      if (full === undefined || typeof sp !== 'number' || store.stockpile(sp)?.artifacts !== 'only') continue;
      if ((full.state !== 'open' && full.state !== 'blocked') || typeof full.workTile !== 'number' || this.reaches(at, full.workTile)) continue;
      // With no home it can reach it would get the same haul again, each hour anew: the one it has waits for the way.
      const home = this.bestFor(id);
      if (home === null || home === 'full' || (typeof home === 'object' && !this.reaches(at, home.slot.tile))) continue;
      this.host.jobs().cancel(full.id, 'target_invalid');
      this.examine(id);
    }
  }

  /**
   * 13 § Stockpiles (T-676): a hospital takes its supplies from the stockpiles. An item lying in an
   * ordinary stockpile wants hauling while a hospital accepts it (its supply limit not reached) and
   * a chest of the hospital has room for it.
   */
  private forHospital(id: EntityId): boolean {
    const store = this.host.store;
    const sp = store.stockpileAt(this.core.tileOf(id));
    if (sp === 0 || store.isHospital(sp) || this.core.container(id) !== undefined) return false;
    const hospitals = store.hospitals();
    return hospitals.length > 0 && store.hospitalHasSlot(hospitals, id);
  }

  /**
   * Every hour: the items lying in ordinary stockpiles that a hospital would now take (a chest built,
   * supplies used or a limit raised) are looked at again. Nothing is read in a fortress whose
   * hospitals have no built chest.
   */
  restockHospitals(): void {
    const store = this.host.store;
    const hospitals = store.hospitals();
    if (!hospitals.some((h) => store.containersIn(h, 'chest').length > 0)) return;
    // The items lying on the ordinary stockpiles, of the types a hospital may take, in the order of a walk over the
    // stockpiles' tiles (stockpile, tile, id): no other item would be taken.
    const found = this.onStockpiles(store.hospitalTypes(hospitals), (sp) => !store.isHospital(sp) && !store.isCompost(sp));
    for (const id of found) {
      if (!sortedHas(this.wants, id) && !this.hasJob(id) && this.forHospital(id)) this.examine(id);
    }
  }

  /**
   * The items of these types that lie on a tile (with a position) of a stockpile `on` names, in the order of a walk over
   * the stockpiles in id order, each one's tiles ascending, each tile's items ascending.
   */
  private onStockpiles(types: readonly number[], on: (sp: EntityId) => boolean): EntityId[] {
    const store = this.host.store;
    const entities = this.core.host.entities;
    const found: { readonly id: EntityId; readonly sp: EntityId; readonly t: TileIndex }[] = [];
    this.core.forEachOfTypes(types, (id) => {
      if (!entities.has(id, C.Position)) return;
      const t = this.core.tileOf(id);
      const sp = t < 0 ? 0 : store.stockpileAt(t);
      if (sp !== 0 && on(sp)) found.push({ id, sp, t });
    });
    found.sort((a, b) => entityIndex(a.sp) - entityIndex(b.sp) || a.t - b.t || a.id - b.id);
    return found.map((f) => f.id);
  }

  /**
   * 13 § Stockpiles: goods counted in units inside a container that stands on no stockpile
   * accepting it, and that found no free tile to go to whole, go by their stack into a container
   * with room on a stockpile that accepts them (brew left in its barrel at the still reaches the
   * drink stockpile's barrels). A good in a container on a stockpile that accepts it stays in it.
   */
  private wantsDecanting(id: EntityId): boolean {
    const it = this.core.get(id);
    if (it === undefined) return false;
    const holderId = it.containerId;
    const holder = this.core.get(holderId);
    const c = this.core.container(holderId);
    if (holder === undefined || c === undefined || !this.core.host.facts.countsUnits(c.classId)) return false;
    if (this.core.host.facts.row(it.type).container !== c.classId) return false;
    const blocked = ItemFlag.Forbidden | ItemFlag.Reserved | ItemFlag.Owned | ItemFlag.Merchant | ItemFlag.AtDepot | ItemFlag.Installed;
    if ((it.flags & blocked) !== 0 || (holder.flags & blocked) !== 0 || holder.carriedBy !== 0 || holder.containerId !== 0) return false;
    if (this.core.tileOf(holderId) < 0 || this.host.store.isStored(holderId)) return false;
    // A good that the stockpile under its container takes stays there, whatever else has gone bad in the container.
    if (this.host.store.filterTakesKind(this.host.store.stockpileAt(this.core.tileOf(holderId)), it)) return false;
    // The whole container goes first, to a free tile, when one is found.
    return this.inNoHome(holderId) && !this.hasJob(holderId);
  }

  private contentsBusy(id: EntityId): boolean {
    for (const inner of this.core.container(id)?.contents ?? []) {
      if (((this.core.get(inner)?.flags ?? 0) & ItemFlag.Reserved) !== 0 || this.hasJob(inner)) return true;
    }
    return false;
  }

  /** In an accepting stockpile slot, or an empty container (or one with nothing but rot in it) the stockpile it lies on wants. */
  private stored(id: EntityId): boolean {
    const store = this.host.store;
    if (store.isStored(id)) return true;
    const c = this.core.container(id);
    if (c === undefined || store.holdsGoods(c.contents)) return false;
    const sp = store.stockpileAt(this.core.tileOf(id));
    if (sp === 0) return false;
    const wanted = store.stockpile(sp)?.containersWanted[c.classId as 'barrel' | 'bag' | 'bin'] ?? 0;
    return wanted > 0;
  }

  examine(id: EntityId): void {
    this.parked.delete(id);
    if (this.wantsHauling(id)) {
      if (!this.inNoHome(id)) {
        this.left.delete(id);
        sortedInsert(this.wants, id);
      } else if (this.foreignMaybe !== null) {
        this.noteForeign(id);
      }
    } else {
      this.leaveWants(id);
      this.leaveNoHome(id);
      this.cancelFor(id, true);
    }
    this.waiting.touch(id);
  }

  /** A stockpile gained a slot (a built container, a container hauled in): `noHome` returns to the set. */
  slotsGained(): void {
    this.noHomeReturns();
  }

  /**
   * Every item without a home returns to `wants`: from the next items tick on, `NO_HOME_RETURNS_PER_TICK` a tick in id
   * order (`returnSome`). A review under way goes on from where it is, round to there again.
   */
  private noHomeReturns(): void {
    const at = this.review?.at ?? 0;
    this.review = { at, lapStart: at, wrapped: false };
    // 13 § Artifacts, A named piece first: it does not wait for its number.
    const named = this.namedIn((id) => this.inNoHome(id));
    if (named.length === 0) return;
    this.settle();
    for (const id of named) {
      this.leaveNoHome(id);
      sortedInsert(this.wants, id);
    }
  }

  /** The artifacts on the map that pass a test, ascending: there are few, and the list knows them, so no set is searched. */
  private namedIn(test: (id: EntityId) => boolean): EntityId[] {
    return this.core.artifacts.onMap().filter(test).sort((a, b) => a - b);
  }

  /** The goods that want hauling in the order a pass reads them: the named pieces first (13 § Artifacts), then by id. */
  private passOrder(): EntityId[] {
    const named = this.namedIn((id) => sortedHas(this.wants, id));
    return named.length === 0 ? this.wants.slice() : [...named, ...this.wants.filter((id) => !named.includes(id))];
  }

  /** The next `NO_HOME_RETURNS_PER_TICK` goods of the review return to `wants`. */
  private returnSome(): void {
    const review = this.review;
    if (review === null) return;
    this.settle();
    let budget = NO_HOME_RETURNS_PER_TICK;
    const back: EntityId[] = [];
    for (;;) {
      const from = lowerBound(this.noHome, review.at);
      const to = review.wrapped ? lowerBound(this.noHome, review.lapStart) : this.noHome.length;
      const n = Math.min(budget, Math.max(0, to - from));
      if (n > 0) {
        for (let k = from; k < from + n; k += 1) back.push(this.noHome[k] as EntityId);
        this.noHome.copyWithin(from, from + n);
        this.noHome.length -= n;
        budget -= n;
        review.at = (back[back.length - 1] as EntityId) + 1;
      }
      if (budget === 0 && from + n < to) break;
      if (review.wrapped) {
        this.review = null;
        break;
      }
      review.wrapped = true;
      review.at = 0;
      if (budget === 0) {
        if (lowerBound(this.noHome, review.lapStart) === 0) this.review = null;
        break;
      }
    }
    sortedMerge(this.wants, back);
    for (const id of back) this.waiting.remove(id);
  }

  /**
   * 13 § Stockpiles (T-682): a haul left a loose stack on a stockpile with room for more of its kind. The items without a
   * home of its type, material and quality return to the set (not the whole of `noHome`, which costs a pass): one judged
   * `full` while the stockpile's last empty tiles were reserved finds the stack to join.
   */
  stackJoinable(id: EntityId): void {
    const it = this.core.get(id);
    if (it === undefined || it.containerId !== 0 || it.carriedBy !== 0 || this.core.container(id) !== undefined) return;
    if (it.count >= this.core.host.facts.row(it.type).stack) return;
    const store = this.host.store;
    if (store.stockpileAt(this.core.tileOf(id)) === 0 || !store.isStored(id)) return;
    this.settle();
    let kept = 0;
    const back: EntityId[] = [];
    for (const other of this.noHome) {
      const x = this.core.get(other);
      if (x !== undefined && x.type === it.type && x.material === it.material && x.quality === it.quality) back.push(other);
      else this.noHome[kept++] = other;
    }
    if (back.length === 0) return;
    this.noHome.length = kept;
    sortedMerge(this.wants, back);
    for (const id of back) this.waiting.remove(id);
  }

  /**
   * Why an item is where it is as hauling sees it (13's Reader `haulState`, T-681): `job` (a haul or dump job holds it),
   * `container` (waiting in the set for a wanted container), `wants` (in the set, a job to come), `no_stockpile` (no
   * home: no stockpile accepts it), `full` (no home: the stockpiles that accept it have no room), `none` (it wants no
   * hauling: stored, forbidden, carried, in a container that goes with it), `beyond` (in the set, and no dwarf can walk
   * to it). Presentation only: nothing is changed.
   */
  haulState(id: EntityId): 'job' | 'container' | 'wants' | 'no_stockpile' | 'full' | 'beyond' | 'none' {
    if (!this.core.isItem(id)) return 'none';
    if (this.hasJob(id)) return 'job';
    if ((this.core.item(id).flags & ItemFlag.Dump) === 0 && this.refuseStays(id)) return 'none';
    if (this.inNoHome(id)) {
      const store = this.host.store;
      return store.all().some((sp) => store.accepts(sp, id)) ? 'full' : 'no_stockpile';
    }
    if (sortedHas(this.wants, id)) return this.beyond.has(id) ? 'beyond' : this.parked.has(id) ? 'container' : 'wants';
    return 'none';
  }

  /** The item is refuse, and the hall hauls none (11 § Standing orders, `autoHaulRefuse`). */
  private refuseStays(id: EntityId): boolean {
    return this.host.haulsRefuse?.() === false && categoryUnder(this.host.store.categoryOf(this.core.item(id)), 'refuse');
  }

  /** Each hour: a haul of refuse that its hauler gave back while the order is off is called off too. */
  sweepRefuse(): void {
    if (this.host.haulsRefuse?.() === false) this.refuseOrder(false);
  }

  /** `autoHaulRefuse` was turned on or off: off, the hauls of refuse to a stockpile that nobody has taken up go; on, what lies is looked at again. */
  refuseOrder(on: boolean): void {
    if (on) {
      this.noHomeReturns();
      return;
    }
    for (const job of this.host.jobsView()?.list() ?? []) {
      const id = job.target?.ref;
      if (job.producer !== 'items' || id === undefined || (typeof job.data['stockpile'] !== 'number' && typeof job.data['aside'] !== 'number')) continue;
      const state = this.host.jobsView()?.get(job.id)?.state;
      if ((state === 'open' || state === 'blocked') && this.core.isItem(id) && this.refuseStays(id)) {
        this.host.jobs().cancel(job.id, 'target_invalid');
        this.examine(id);
      }
    }
  }

  /** The player took back the order to dump the item (§ Commands, `DumpItem` off): who carries it there puts it down. */
  keep(id: EntityId): void {
    const job = this.host.jobsView()?.byKey(dumpKey(id));
    if (job !== undefined) this.host.jobs().cancel(job.id, 'target_invalid');
    this.examine(id);
  }

  /** The player changed what a stockpile takes: the hauls to it of what it takes no longer, that nobody has taken up, go. */
  refused(spId: EntityId): void {
    for (const job of this.host.jobsView()?.list() ?? []) {
      const id = job.target?.ref;
      if (job.producer !== 'items' || id === undefined || job.data['stockpile'] !== spId || !this.core.isItem(id) || this.host.store.belongs(spId, id)) continue;
      const state = this.host.jobsView()?.get(job.id)?.state;
      if (state !== 'open' && state !== 'blocked') continue;
      this.host.jobs().cancel(job.id, 'target_invalid');
      this.examine(id);
    }
  }

  /** A stockpile was created, changed or removed: `noHome` returns to the set; its own items are looked at again. */
  stockpileChanged(spId: EntityId, tiles: readonly TileIndex[]): void {
    this.noHomeReturns();
    for (const t of tiles) for (const id of this.host.store.host.itemsOn(t)) this.examine(id);
    const at = this.full.indexOf(spId);
    if (at >= 0) this.full.splice(at, 1);
    if (this.host.store.stockpile(spId)?.artifacts === 'only') this.drawArtifacts();
  }

  // ---------- jobs ----------

  private hasJob(id: EntityId): boolean {
    const jobs = this.host.jobs();
    // Every haul and dump job names its item as its target: an item no job names has neither, and no key is made.
    if (jobs.targeted !== undefined && !jobs.targeted(id)) return false;
    let keys = this.jobKeys.get(id);
    if (keys === undefined) {
      if (this.jobKeys.size >= JOB_KEYS_KEPT) this.jobKeys.clear();
      keys = [haulKey(id), dumpKey(id)];
      this.jobKeys.set(id, keys);
    }
    return jobs.exists(keys[0]) || jobs.exists(keys[1]);
  }

  /** The item is gone (or stops wanting hauling): its haul jobs go too (Decision F-01d, D-154). */
  private cancelFor(id: EntityId, onlyUnclaimed = false): void {
    // Its haul, dump and strip jobs all name it as their target: with no job naming it there is none to cancel.
    const jobs = this.host.jobs();
    if (jobs.targeted !== undefined && !jobs.targeted(id)) return;
    const view = this.host.jobsView();
    for (const key of [haulKey(id), dumpKey(id), stripKey(id)]) {
      const job = view?.byKey(key);
      if (job === undefined || job.id === 0) continue;
      if (!onlyUnclaimed || job.state === 'open' || job.state === 'blocked') {
        this.host.jobs().cancel(job.id, 'target_invalid');
      }
    }
  }

  private centroid(tiles: readonly TileIndex[]): { x: number; y: number; z: number } {
    const map = this.core.host.map;
    let x = 0;
    let y = 0;
    let z = 0;
    for (const t of tiles) {
      x += map.xOf(t);
      y += map.yOf(t);
      z += map.zOf(t);
    }
    const n = Math.max(1, tiles.length);
    return { x: Math.floor(x / n), y: Math.floor(y / n), z: Math.floor(z / n) };
  }

  private distanceTo(tile: TileIndex, tiles: readonly TileIndex[], centre?: { readonly x: number; readonly y: number; readonly z: number }): number {
    const map = this.core.host.map;
    const c = centre ?? this.centroid(tiles);
    return Math.max(Math.abs(map.xOf(tile) - c.x), Math.abs(map.yOf(tile) - c.y), Math.abs(map.zOf(tile) - c.z));
  }

  /** What the answers kept for a pass are read from; equal values mean none of it has changed. */
  private slotKey(): number {
    const e = this.core.host.entities;
    const store = this.host.store;
    return e.revision(C.Item) + e.revision(C.Container) + e.revision(C.Position) + e.revision(C.Stockpile) + e.revision(C.Zone)
      + e.revision(C.Building) + store.reservations.changes + store.tiles.changes + store.groundChanges;
  }

  /**
   * A reservation is about to be made (`reserve`), and nothing else changes with it. Answers kept for a pass that
   * were current before it stay current but those that read it: the slots of the stockpile whose tile or container it
   * holds (and of any that scanned that container, and of the hospitals, whose supply counts read reservations into
   * their chests).
   */
  private reserving(slot: { readonly tile: TileIndex; readonly container: EntityId }, reserve: () => void): void {
    const pass = this.passCache;
    const passFresh = pass !== null && pass.key === this.slotKey();
    const before = this.host.store.reservations.changes;
    reserve();
    // Only the reservation itself may have changed what the kept answers are read from.
    if (this.host.store.reservations.changes !== before + 1) return;
    if (passFresh) {
      const store = this.host.store;
      const sp = store.stockpileAt(slot.tile);
      for (const [id, spc] of pass.bySp) {
        let reads = id === sp || (slot.container !== 0 && store.isHospital(id));
        if (!reads && slot.container !== 0) {
          // Which containers a scan read does not depend on the order the scans are looked at in.
          reads = Array.from(spc.containers.keys()).some((cls) => (spc.containers.get(cls) as ContainerScan).rooms.some((r) => r.container === slot.container));
        }
        if (reads) pass.bySp.delete(id);
      }
      pass.key = this.slotKey();
      pass.outcomes.clear();
    }
  }

  private cache(): PassCache {
    const key = this.slotKey();
    if (this.passCache === null || this.passCache.key !== key) {
      this.passCache = { key, stockpiles: this.host.store.all(), bySp: new Map(), byKind: new Map(), outcomes: new Map(), sharedKinds: new Map() };
    }
    return this.passCache;
  }

  private stockpileCache(cache: PassCache, sp: EntityId): StockpileCache {
    let spc = cache.bySp.get(sp);
    if (spc === undefined) {
      const store = this.host.store;
      spc = { byKind: store.acceptsByKind(sp), hospital: store.isHospital(sp) || store.isCompost(sp), accepts: new Map(), slots: new Map(), tiles: null, containers: new Map(), centre: null };
      cache.bySp.set(sp, spc);
    }
    return spc;
  }

  /**
   * `store.accepts(sp, id)`. Where the answer follows from the item's kind (an item with nothing in it, a stockpile
   * with no linked sources), a pass over thousands of items asks the stockpile once for each kind.
   */
  private accepts(spc: StockpileCache, sp: EntityId, id: EntityId, it: Item, kind: number): boolean {
    const store = this.host.store;
    if (kind < 0 || !spc.byKind) return store.accepts(sp, id);
    if ((it.flags & ItemFlag.Forbidden) !== 0) return false;
    let ok = spc.accepts.get(kind);
    if (ok === undefined) {
      ok = store.acceptsKind(sp, it);
      spc.accepts.set(kind, ok);
    }
    return ok;
  }

  /**
   * `store.findSlot(sp, id)`. An item that goes on a tile (no container class) finds the same slot as any other of
   * its type, material, quality and count, and one that goes into a container finds the same answer, when there is
   * none, as any other that needs as much room, while the tiles, the items on them and the reservations stand as
   * they are: a pass over thousands of items asks the stockpile once for each kind. `kind` names the item's.
   */
  private slotFor(spc: StockpileCache, sp: EntityId, id: EntityId, cls: string, kind: string): Slot | ContainerNeeded | null {
    const store = this.host.store;
    if (spc.hospital) return store.findSlot(sp, id);
    let slot = spc.slots.get(kind);
    if (slot === undefined) {
      // Every item that goes on a tile reads the same tiles of the stockpile, and every item that goes into a container
      // of a class the same containers: they are scanned once.
      if (cls === 'none') {
        spc.tiles ??= store.scanTiles(sp);
        slot = store.slotInScan(spc.tiles, id);
      } else {
        let scan = spc.containers.get(cls);
        if (scan === undefined) {
          scan = store.scanContainers(sp, cls);
          spc.containers.set(cls, scan);
        }
        slot = store.slotInContainerScan(sp, id, cls, scan);
      }
      // A slot in a container is keyed by the item that will fill it: only the refusals are shared.
      if (cls === 'none' || slot === null || 'needContainer' in slot) spc.slots.set(kind, slot);
    }
    // No container to fill and none on its way: the goods lie loose (T-676), from the tiles scanned once.
    const vain = slot !== null && cls !== 'none' && store.waitsInVain(sp, id, slot, spc.containers.get(cls) as ContainerScan);
    if ((slot === null || vain) && cls !== 'none' && store.mayLieLoose(id)) {
      // The wagon's food waits there for a container (13 § Stockpiles, the wagon's larder).
      const wait = store.wagonWait(id, cls);
      if (wait !== null) return wait;
      spc.tiles ??= store.scanTiles(sp);
      return store.slotInScan(spc.tiles, id);
    }
    return slot;
  }

  /** The item's kind as a filter sees it (`accepts`): -1 for a container with goods in it, which the stockpile asks about its goods, and for an artifact, which it asks about itself. */
  private filterKind(it: Item, holds: { readonly contents: readonly EntityId[] } | undefined): number {
    return (holds !== undefined && holds.contents.length > 0) || it.art !== undefined
      ? -1 : ((it.type * 65536 + it.material) * 8 + it.quality) * 2 + (it.rotStage >= 2 ? 1 : 0);
  }

  /**
   * The stockpiles of a pass that may accept an item of a kind, in their order: all but those whose filter's answer
   * follows from the kind alone and refuses it. A hospital stays in the list (its supply count can change in a pass).
   */
  private mayAccept(cache: PassCache, kind: number, it: Item): readonly EntityId[] {
    if (kind < 0 || (it.flags & ItemFlag.Forbidden) !== 0) return cache.stockpiles;
    let list = cache.byKind.get(kind);
    if (list === undefined) {
      list = cache.stockpiles.filter((sp) => {
        const spc = this.stockpileCache(cache, sp);
        return !spc.byKind || spc.hospital || this.accepts(spc, sp, 0, it, kind);
      });
      cache.byKind.set(kind, list);
    }
    return list;
  }

  /**
   * `bestStockpileFor(it)`: accepting stockpiles with a slot; `full` when some accept but none has room; `wait` for a
   * container on its way (or wanted, with none to be had), `soon` for one the next tick asks for. An artifact goes
   * to a strongroom that has room and is reached before any other, and to one that is not reached after all others.
   */
  bestFor(id: EntityId, notStored = false): { sp: EntityId; slot: Slot } | 'wait' | 'soon' | 'full' | null {
    const store = this.host.store;
    const tile = this.core.tileOf(id);
    let best: { sp: EntityId; slot: Slot; d: number; p: number } | null = null;
    let accepted = false;
    let waiting = false;
    let soon = false;
    /** How far the nearest stockpile is that a container is coming to for it. */
    let comingD = Number.POSITIVE_INFINITY;
    const cache = this.cache();
    const it = this.core.get(id);
    if (it === undefined) return null;
    if (it.art !== undefined && !this.inStrongroom(id)) {
      const drawn = this.strongroomFor(id);
      if (drawn !== null) return drawn;
    }
    // The item's kind: for the filter its type, material, quality and whether it has rotted (-1 for a container with
    // goods in it, which the stockpile asks about its goods), and for a slot what the slot is found by.
    const holds = this.core.container(id);
    const kind = this.filterKind(it, holds);
    const cls = holds !== undefined ? 'none' : this.core.host.facts.row(it.type).container;
    let slotKind: string | null = null;
    // An item stored in a stockpile moves only to a hospital that takes it (`forHospital`).
    // (`notStored`: the caller has just read `isStored` false, with nothing changed since.)
    const stored = notStored ? false : store.isStored(id);
    const list = this.mayAccept(cache, kind, it);
    // An item lying loose finds what any other loose item of its kind, units and age on the same stockpile tile (or none)
    // found before it in this pass, while no reservation has been made: when its stockpiles answer by kind from the shared
    // scans (no hospital or compost heap, no linked sources), the loop below reads nothing else of it but where a slot is
    // found, which is not kept. Hundreds of goods without a home go back to the set together.
    // (Kept by the kind, then the stockpile it lies on with whether it is stored and holds a container, then its age and
    // units, as numbers: an age or a count past what one number holds apart is not kept.)
    let outcomes: Map<number, 'wait' | 'soon' | 'full' | null> | null = null;
    let unitsKey = 0;
    const age = it.age ?? 0;
    if (kind >= 0 && it.containerId === 0 && (it.flags & ItemFlag.Forbidden) === 0 && Number.isInteger(age) && age >= 0 && age < OUTCOME_AGE_LIMIT &&
      Number.isInteger(it.count) && it.count >= 0 && it.count < OUTCOME_COUNT_LIMIT && this.sharedKind(cache, kind, list)) {
      let bySp = cache.outcomes.get(kind);
      if (bySp === undefined) {
        bySp = new Map();
        cache.outcomes.set(kind, bySp);
      }
      const placeKey = store.stockpileAt(tile) * 4 + (stored ? 2 : 0) + (holds === undefined ? 0 : 1);
      outcomes = bySp.get(placeKey) ?? null;
      if (outcomes === null) {
        outcomes = new Map();
        bySp.set(placeKey, outcomes);
      }
      unitsKey = age * OUTCOME_COUNT_LIMIT + it.count;
      const kept = outcomes.get(unitsKey);
      if (kept !== undefined) return kept;
    }
    for (const sp of list) {
      const spc = this.stockpileCache(cache, sp);
      if (stored && !store.isHospital(sp)) continue;
      if (!this.accepts(spc, sp, id, it, kind)) continue;
      // An item already in this stockpile stays.
      if (store.stockpileAt(tile) === sp) continue;
      accepted = true;
      slotKind ??= cls === 'none' ? `${it.type}:${it.material}:${it.quality}:${it.count}` : `${cls}:${this.core.needs(id, cls)}`;
      const slot = this.slotFor(spc, sp, id, cls, slotKind);
      if (slot === null) continue;
      if ('needContainer' in slot) {
        waiting = true;
        const scan = spc.containers.get(cls) ?? store.scanContainers(sp, cls);
        const asked = store.noneComing(slot, scan) && this.canFetch(sp, 'barrel', this.core.needs(id, cls));
        if (asked) soon = true;
        if (asked || scan.present > scan.lying) {
          spc.centre ??= this.centroid(store.tilesOf(sp));
          comingD = Math.min(comingD, this.distanceTo(tile, store.tilesOf(sp), spc.centre));
        }
        continue;
      }
      spc.centre ??= this.centroid(store.tilesOf(sp));
      const shut = it.art !== undefined && store.stockpile(sp)?.artifacts === 'only' ? SHUT_STRONGROOM : 0;
      const d = shut + this.distanceTo(tile, store.tilesOf(sp), spc.centre);
      const p = store.stockpile(sp)?.priority ?? 0;
      if (best === null || d < best.d || (d === best.d && p < best.p)) best = { sp, slot, d, p };
    }
    // It does not go to lie loose farther off than the stockpile a container is coming to. (Not kept: it reads where the item lies.)
    if (best !== null && best.slot.container === 0 && cls !== 'none' && comingD <= best.d) return soon ? 'soon' : 'wait';
    if (best !== null) return { sp: best.sp, slot: best.slot };
    // A wanted container is on its way (or will be asked for): the item waits in the set.
    const outcome = soon ? 'soon' : waiting ? 'wait' : accepted ? 'full' : null;
    if (outcomes !== null && this.passCache === cache) outcomes.set(unitsKey, outcome);
    return outcome;
  }

  /** Whether every stockpile of a kind's list answers by kind from the shared scans: no hospital or compost heap, no linked sources. */
  private sharedKind(cache: PassCache, kind: number, list: readonly EntityId[]): boolean {
    let shared = cache.sharedKinds.get(kind);
    if (shared === undefined) {
      shared = list.every((sp) => {
        const spc = this.stockpileCache(cache, sp);
        return spc.byKind && !spc.hospital;
      });
      cache.sharedKinds.set(kind, shared);
    }
    return shared;
  }

  /**
   * Everything but the room in containers that decides whether a waiting item is still waiting: the
   * stockpiles' places and settings, the zones and buildings, the containers standing on them, and the
   * containers on their way. It only grows, so equal values mean nothing of that has changed.
   */
  private epoch(): number {
    const e = this.core.host.entities;
    const store = this.host.store;
    return store.tiles.changes + store.incomingContainers.losses + this.core.containerNotices + store.groundChanges
      + e.revision(C.Stockpile) + e.revision(C.Zone) + e.revision(C.Building);
  }

  /** `store.maxFreeRoom(cls)`, kept while nothing it reads has changed (`key`: `epoch` and what the rooms are read from). */
  private freeRoom(cls: string, key: number): number {
    if (this.roomCache === null || this.roomCache.key !== key) this.roomCache = { key, rooms: new Map() };
    let room = this.roomCache.rooms.get(cls);
    if (room === undefined) {
      room = this.host.store.maxFreeRoom(cls);
      this.roomCache.rooms.set(cls, room);
    }
    return room;
  }

  /**
   * An item that has to wait for a container is not looked at again until a stockpile changes or a
   * container could take it: `findSlot` finds a slot for it only in a container with room for it, and
   * it waits only while a wanted container is missing or on its way.
   */
  private roomKey(epoch: number): number {
    const e = this.core.host.entities;
    return e.revision(C.Item) + e.revision(C.Container) + this.host.store.reservations.changes + epoch;
  }

  private park(id: EntityId): void {
    const it = this.core.get(id);
    // An item in an item container is not parked; one in a building's (the wagon's food waiting for a barrel) is.
    if (it === undefined || (it.containerId !== 0 && this.core.isItem(it.containerId)) || (it.flags & ItemFlag.Dump) !== 0 || this.core.container(id) !== undefined) return;
    const cls = this.core.host.facts.row(it.type).container;
    if (cls !== 'barrel' && cls !== 'bag' && cls !== 'bin') return;
    this.parked.set(id, { epoch: this.epoch(), cls, needs: this.core.needs(id, cls) });
  }

  /** The 13 tick: capacity notices, wanted containers, then up to `HAUL_JOBS_PER_TICK` haul jobs. */
  tick(ctx: TickContext): void {
    const store = this.host.store;
    this.takeTurns(this.dropStaleReservations());
    // Capacity: `StockpileFull` once until there is space again, when `noHome` is looked at again.
    for (const sp of store.all()) {
      const isFull = store.freeSlots(sp) === 0;
      const was = sortedHas(this.full, sp);
      if (isFull && !was) {
        sortedInsert(this.full, sp);
        ctx.emit({ type: 'StockpileFull', id: sp });
      } else if (!isFull && was) {
        sortedRemove(this.full, sp);
        this.noHomeReturns();
      }
    }
    this.returnSome();
    let created = this.requestContainers();
    created += this.sendSpares(HAUL_JOBS_PER_TICK - created);
    created += this.fillHolders(HAUL_JOBS_PER_TICK - created);
    const jobs = this.host.jobs();
    // A hospital takes an item into a chest, which no container count or room tells: a waiting item is looked at
    // again when a hospital would take it.
    const hospitals = this.host.store.hospitals();
    // What the waiting items are compared with; read again after any item has been dealt with.
    let epoch = this.epoch();
    let roomKey = this.roomKey(epoch);
    let worked = false;
    try {
      for (const id of this.passOrder()) {
        if (created >= HAUL_JOBS_PER_TICK) break;
        const waiting = this.parked.get(id);
        if (waiting !== undefined) {
          // (Read again only when a waiting item is compared with them: nothing else reads them.)
          if (worked) {
            epoch = this.epoch();
            roomKey = this.roomKey(epoch);
            worked = false;
          }
          if (waiting.epoch === epoch && waiting.needs > this.freeRoom(waiting.cls, roomKey) &&
            !(hospitals.length > 0 && this.host.store.hospitalHasSlot(hospitals, id))) continue;
          this.parked.delete(id);
        }
        worked = true;
        if (this.hasJob(id)) continue;
        // A container whose goods are spoken for (a stack on its way to a stockpile's barrel, a unit
        // a dwarf is about to drink) waits in the set until they are taken or released.
        if (this.contentsBusy(id)) continue;
        const wants = this.wantsHaulingRead(id);
        if (wants === 0) {
          this.passLeaves(id, false);
          continue;
        }
        const it = this.core.item(id);
        if ((it.flags & ItemFlag.Dump) !== 0) {
          if (this.createDump(id, jobs)) created += 1;
          continue;
        }
        // 11 § Standing orders: refuse stays where it lies while its hauling is off.
        if (this.refuseStays(id)) {
          this.passLeaves(id, true);
          this.noteForeign(id);
          continue;
        }
        if (this.outOfTheHall(id)) {
          this.beyond.add(id);
          continue;
        }
        this.beyond.delete(id);
        const best = this.bestFor(id, wants === 1);
        if (best === 'wait') {
          this.park(id);
          continue;
        }
        // A barrel can be fetched for it, and the next tick asks for one.
        if (best === 'soon') continue;
        if (best === null || best === 'full') {
          // An item on a stockpile that does not take it is moved off it, out of the way (T-677).
          if (this.clearAside(id, jobs)) {
            created += 1;
            continue;
          }
          this.passLeaves(id, true);
          // (`clearAside` read where it lies.)
          if (this.foreignMaybe !== null && this.looseId === id && this.looseSp !== 0) this.foreignMaybe.add(id);
          // A container with no tile to go to: its goods may still go by their stack.
          for (const inner of this.core.container(id)?.contents ?? []) this.examine(inner);
          continue;
        }
        this.createHaul(id, best.sp, best.slot, jobs);
        created += 1;
      }
    } finally {
      this.settle();
    }
    created += this.createStrips(jobs, HAUL_JOBS_PER_TICK - created);
  }

  /**
   * 13 § Buildings that want items: for each built building with wants, in id order, each want not
   * met by the items it holds and those on their way gets a `haul_to_stockpile` job for the nearest
   * available item that answers it, worked from a tile beside the building. What is on its way is read
   * from the haul jobs (`data.holder`) only when an item could be sent, so a fortress with nothing to
   * send reads no job list. The bed a wish waits for comes first and takes only pieces of its stuffing,
   * also one that waits to be carried to another bed. Returns the jobs made.
   */
  private fillHolders(budget: number): number {
    let holders = this.host.holders?.() ?? [];
    if (holders.length === 0 || budget <= 0) return 0;
    const wished = this.host.wishedHolder?.() ?? null;
    if (wished !== null && holders.includes(wished.id)) holders = [wished.id, ...holders.filter((id) => id !== wished.id)];
    const core = this.core;
    const entities = core.host.entities;
    let coming: Map<EntityId, EntityId[]> | null = null;
    let made = 0;
    for (const id of holders) {
      if (made >= budget) break;
      const spec = this.wantsOf(id, wished);
      if (spec === null) continue;
      const held = (entities.get(id, C.Building)?.held ?? []).filter((it) => ((core.get(it)?.flags ?? 0) & ItemFlag.Installed) !== 0);
      for (const want of spec.wants) {
        if (made >= budget) break;
        const group = want.pool === undefined ? [want] : spec.wants.filter((w) => w.pool === want.pool);
        const answers = (it: EntityId): boolean => group.some((w) => this.answersWant(w, it));
        const size = (it: EntityId): number => (want.units === true ? (core.get(it)?.count ?? 1) : 1);
        const sum = (ids: readonly EntityId[]): number => ids.filter(answers).reduce((n, it) => n + size(it), 0);
        const have = sum(held);
        if (have >= want.count) continue;
        if (!want.types.some((t) => core.counts.available(t) > 0)) continue;
        if (coming === null) coming = this.holderHauls();
        const onWay = sum((coming.get(id) ?? []).filter((it) => !this.stuck(it)));
        let short = want.count - have - onWay;
        if (short <= 0) continue;
        // A want of one stuffing, or a pyre's of some bodies, looks past the pieces it does not take.
        // T-1677: a stand leaves the candles that an order still needs.
        let spare = want.leave === undefined ? Infinity : this.unspoken(want.types, coming) - want.leave;
        const picky = want.stuffing !== undefined || want.accepts !== undefined;
        const look = !picky ? short + 4 : want.types.reduce((n, t) => n + core.counts.available(t), 0);
        for (const it of this.host.nearestOf?.(want.types, spec.tile, look, want.materials) ?? []) {
          if (short <= 0 || made >= budget) break;
          if (picky && !this.answersWant(want, it)) continue;
          // Only the bed of a wish takes a piece from another: two pyres once took the same body from each other every tick.
          if (want.stuffing !== undefined && !this.freeFromHolder(it, id, coming)) continue;
          if (this.hasJob(it) || (core.get(it)?.count ?? 1) > spare) continue;
          spare -= core.get(it)?.count ?? 1;
          this.host.jobs().create(haulKey(it), {
            type: 'haul_to_stockpile',
            priority: this.bodyInTheWay(it, -1) ? BODY_HAUL_PRIORITY : HAUL_PRIORITY,
            target: { kind: 'entity', ref: it },
            workTile: 'adjacent',
            inputs: [{ filter: { itemId: it }, count: 1 }],
            data: { holder: id, anchorTile: spec.tile },
          });
          const list = coming.get(id) ?? [];
          list.push(it);
          coming.set(id, list);
          short -= size(it);
          made += 1;
        }
      }
    }
    return made;
  }

  /** The item's haul is blocked by more than a foe who passes: nobody comes to it, and another item is looked for. */
  private stuck(it: EntityId): boolean {
    const job = this.host.jobsView()?.byKey(haulKey(it));
    return job?.state === 'blocked' && job.blockedReason !== 'threatened';
  }

  /** The available units of the types that are not on their way to a building. */
  private unspoken(types: readonly number[], coming: ReadonlyMap<EntityId, readonly EntityId[]>): number {
    let n = types.reduce((sum, t) => sum + this.core.counts.available(t), 0);
    for (const [, ids] of Array.from(coming).sort(([a], [b]) => a - b)) for (const id of ids) {
      const it = this.core.get(id);
      if (it !== undefined && types.includes(it.type) && (it.flags & ItemFlag.Reserved) === 0 && it.carriedBy === 0) n -= it.count;
    }
    return n;
  }

  /** The item answers the want: one of its types, of one of its materials and of its stuffing when it names them. */
  private answersWant(want: HolderWant, it: EntityId): boolean {
    const item = this.core.get(it);
    return item !== undefined && want.types.includes(item.type) && (want.materials === undefined || want.materials.includes(item.material)) &&
      (want.stuffing === undefined || item.stuffing === want.stuffing) && (want.accepts === undefined || want.accepts(it));
  }

  /** What a building wants now: the bed a wish waits for wants pieces of the wish's stuffing. */
  private wantsOf(id: EntityId, wished: { readonly id: EntityId; readonly stuffing: number } | null): { readonly wants: readonly HolderWant[]; readonly tile: TileIndex } | null {
    const spec = this.host.holderWants?.(id) ?? null;
    return spec === null || wished === null || wished.id !== id ? spec : { ...spec, wants: spec.wants.map((w) => ({ ...w, stuffing: wished.stuffing })) };
  }

  /** The item has no haul to another building in the way: one that nobody has taken up yet is called off. */
  private freeFromHolder(it: EntityId, holder: EntityId, coming: Map<EntityId, EntityId[]>): boolean {
    for (const [other, items] of coming) {
      if (other === holder || !items.includes(it)) continue;
      const job = this.host.jobsView()?.byKey(haulKey(it));
      if (job === undefined || (job.state !== 'open' && job.state !== 'blocked')) return false;
      this.host.jobs().cancel(job.id, 'target_invalid');
      coming.set(other, items.filter((i) => i !== it));
    }
    return true;
  }

  /** The items on their way to each building that holds items: 13's haul jobs with `data.holder`. */
  private holderHauls(): Map<EntityId, EntityId[]> {
    const out = new Map<EntityId, EntityId[]>();
    const view = this.host.jobsView();
    if (view === null) return out;
    for (const job of view.list()) {
      const holder = job.data['holder'];
      if (job.producer !== 'items' || typeof holder !== 'number') continue;
      const ref = job.target?.ref;
      if (ref === undefined) continue;
      const list = out.get(holder) ?? [];
      list.push(ref);
      out.set(holder, list);
    }
    return out;
  }

  private createHaul(id: EntityId, sp: EntityId, slot: Slot, jobs: JobsApi): void {
    const store = this.host.store;
    const priority = !store.explicitPriority.includes(sp) && this.bodyInTheWay(id, slot.tile) ? BODY_HAUL_PRIORITY : store.stockpile(sp)?.priority;
    // A container that is built furniture (a hospital's chest) stands on a tile nobody walks: the
    // hauler fills it from a tile beside it.
    const beside = slot.container !== 0 && !this.host.walkable(slot.tile);
    const jobId = jobs.create(haulKey(id), {
      type: 'haul_to_stockpile',
      target: { kind: 'entity', ref: id },
      workTile: beside ? 'adjacent' : slot.tile,
      ...(priority === undefined ? {} : { priority }),
      inputs: [{ filter: { itemId: id }, count: 1 }],
      data: { stockpile: sp, slotKey: slot.key, container: slot.container, merge: slot.merge, ...(beside ? { anchorTile: slot.tile } : {}) },
    });
    this.reserving(slot, () => store.reserve(slot, jobId));
  }

  /** 13 § Corpses, a body in the way: the body of a foe or beast, a day old, that lies inside the hall or near a door. */
  private bodyInTheWay(id: EntityId, to: TileIndex): boolean {
    const corpse = this.core.host.entities.get<Corpse>(id, C.Corpse);
    const it = this.core.get(id);
    if (corpse === undefined || corpse.dwarfName !== null || it === undefined || this.core.host.facts.row(it.type).category !== 'refuse/corpse') return false;
    const from = this.core.tileOf(id);
    return from >= 0 && this.host.inTheWay?.(corpse.diedTick, from, to) === true;
  }

  /** Each hour: the hauls of a body that has lain a day now go up to ordinary work, where nobody has set another priority. */
  hurryBodies(tick: number): void {
    const view = this.host.jobsView();
    if (view === null) return;
    for (const id of this.core.host.entities.with(C.Corpse)) {
      const age = tick - (this.core.host.entities.get<Corpse>(id, C.Corpse)?.diedTick ?? tick);
      if (age < TICKS_PER_DAY || age >= TICKS_PER_DAY + TICKS_PER_HOUR) continue;
      for (const key of [haulKey(id), dumpKey(id), stripKey(id)]) {
        const job = view.get(view.byKey(key)?.id ?? 0);
        if (job === undefined || job.priority !== HAUL_PRIORITY || this.host.store.explicitPriority.includes(job.data['stockpile'] as EntityId)) continue;
        const to = typeof job.data['stockpile'] === 'number' || key === dumpKey(id) ? job.workTile : -1;
        if (this.bodyInTheWay(id, typeof to === 'number' ? to : -1)) this.host.jobs().setPriority?.(job.id, BODY_HAUL_PRIORITY);
      }
    }
  }

  /** The ordinary stockpile an item lies on loose and does not belong on (13 § Stockpiles, T-677), or 0. */
  private foreignOn(id: EntityId): EntityId {
    const it = this.core.get(id);
    // In the wagon or another building's container, the building decides; in an item container, the container does.
    if (it === undefined || it.containerId !== 0 || it.carriedBy !== 0) {
      this.looseId = 0;
      return 0;
    }
    const store = this.host.store;
    const sp = store.stockpileAt(this.core.tileOf(id));
    this.looseId = id;
    this.looseSp = sp;
    if (sp === 0 || store.isHospital(sp) || store.belongs(sp, id) || this.refuseStays(id)) return 0;
    // A stockpile whose filter selects nothing (a new one, before the player picks what it takes) clears nothing.
    if ((store.stockpile(sp)?.filter.categories.length ?? 0) === 0) return 0;
    // A corpse a coffin waits for is left to its burial.
    if (this.core.host.entities.has(id, C.Corpse) && this.host.jobsView()?.byKey(`bury:${id}`) !== undefined) return 0;
    return sp;
  }

  /**
   * 13 § Stockpiles (T-677): an item lying on a stockpile that does not take it, and with no stockpile that would take it
   * with room, is hauled to the nearest free tile out of the way (`asideTile`), so the stockpile tile frees up. Returns
   * whether a job was made.
   */
  private clearAside(id: EntityId, jobs: JobsApi): boolean {
    const sp = this.foreignOn(id);
    if (sp === 0) return false;
    const dest = this.asideTile(this.core.tileOf(id));
    if (dest < 0) return false;
    const key = `t${dest}`;
    const jobId = jobs.create(haulKey(id), {
      type: 'haul_to_stockpile',
      priority: HAUL_PRIORITY,
      target: { kind: 'entity', ref: id },
      workTile: dest,
      inputs: [{ filter: { itemId: id }, count: 1 }],
      data: { aside: sp, slotKey: key },
    });
    this.reserving({ tile: dest, container: 0 }, () => this.host.store.reservations.set(key, jobId));
    return true;
  }

  /** What the tiles out of the way are read from beyond their chunk: equal values mean none of it has changed. */
  private asideKey(): number {
    return this.core.host.entities.revision(C.Zone) + this.host.store.tiles.changes;
  }

  /**
   * The tiles out of the way in one chunk of a level, ascending, but for what is read when a tile is asked for (no haul
   * bound for it, a dwarf may walk it, it is reached from the item): a floor with no designation, in no zone or
   * stockpile, with no building and no item.
   */
  private asideBlock(cx: number, cy: number, z: number): readonly TileIndex[] {
    const map = this.core.host.map;
    const key = this.asideKey();
    if (this.asideBlocks === null || this.asideBlocks.key !== key) this.asideBlocks = { key, blocks: new Map() };
    const c = map.chunkAt(cx, cy, z);
    const first = map.index(cx * CHUNK_SIZE, cy * CHUNK_SIZE, z);
    const writes = map.chunkWrites[c] as number;
    const items = this.core.looseItemsStamp(first);
    let block = this.asideBlocks.blocks.get(c);
    if (block === undefined || block.writes !== writes || block.items !== items) {
      // The tiles the chunk's tiles (`Map3D.chunkWrites`), zones and stockpiles leave out of the way are kept while those
      // stand; only the items on them are read again when the chunk's loose items change.
      let still = block !== undefined && block.writes === writes ? block.still : null;
      if (still === null) {
        const found: TileIndex[] = [];
        // A floor with no designation, in no stockpile, building or zone (the cheapest tests first).
        const store = this.host.store;
        const floor = TileKind.Floor;
        const none = Designation.None;
        for (let y = cy * CHUNK_SIZE; y < Math.min(map.h, (cy + 1) * CHUNK_SIZE); y += 1) {
          for (let x = cx * CHUNK_SIZE; x < Math.min(map.w, (cx + 1) * CHUNK_SIZE); x += 1) {
            const t = map.index(x, y, z);
            if (map.kindAt(t) !== floor || map.designationAt(t) !== none) continue;
            if (store.stockpileAt(t) !== 0 || map.buildingAtTile(t) !== 0 || this.host.zoneTypeAt(t) !== '') continue;
            found.push(t);
          }
        }
        still = found;
      }
      const store = this.host.store;
      const tiles = still.length === 0 ? still : still.filter((t) => !store.anyItemOn(t));
      block = { writes, items, still, tiles };
      this.asideBlocks.blocks.set(c, block);
    }
    return block.tiles;
  }

  /**
   * The nearest tile, ring by ring on the item's level within `ASIDE_RADIUS` of it (each ring in `(y, x)` order), that is
   * out of the way (`asideBlock`), that no haul is bound for, that a dwarf may walk and that is reached from where the
   * item lies; or -1.
   */
  private asideTile(from: TileIndex): TileIndex {
    const store = this.host.store;
    const tick = this.core.host.tick();
    const asideKey = this.asideKey();
    const buildings = this.core.host.entities.revision(C.Building);
    const places = this.core.placeNotices;
    const key = [tick, store.reservations.changes, asideKey, buildings, places];
    const was = this.asideAnswers?.key;
    if (this.asideAnswers === null || was === undefined || key.some((v, k) => v !== was[k])) this.asideAnswers = { key, byTile: new Map() };
    let answer = this.asideAnswers.byTile.get(from);
    if (answer === undefined) {
      const freeKey = [tick, asideKey, buildings, places];
      const kept = this.asideFreeKept?.key;
      if (this.asideFreeKept === null || kept === undefined || freeKey.some((v, k) => v !== kept[k])) this.asideFreeKept = { key: freeKey, free: new Map() };
      answer = this.asideTileAfresh(from, this.asideFreeKept.free);
      this.asideAnswers.byTile.set(from, answer);
    }
    return answer;
  }

  /**
   * The tiles of a chunk out of the way (`asideBlock`) that a dwarf may walk and that lie in the area, ascending; kept in
   * `free` (`asideFreeKept`). Whether a haul is bound for one is read when it is asked for.
   */
  private asideFree(cx: number, cy: number, z: number, area: number, free: Map<number, readonly TileIndex[]>, areaOf: (t: TileIndex) => number): readonly TileIndex[] {
    const map = this.core.host.map;
    const at = area * map.chunkWrites.length + map.chunkAt(cx, cy, z);
    let tiles = free.get(at);
    if (tiles === undefined) {
      tiles = this.asideBlock(cx, cy, z).filter((t) => this.host.walkable(t) && areaOf(t) === area);
      free.set(at, tiles);
    }
    return tiles;
  }

  private asideTileAfresh(from: TileIndex, free: Map<number, readonly TileIndex[]>): TileIndex {
    const map = this.core.host.map;
    const store = this.host.store;
    const areaOf = this.host.areaOf;
    const area = areaOf?.(from) ?? 0;
    // With the areas known, a tile from no area reaches none, and a chunk's free tiles in the area are read once.
    if (areaOf !== undefined && area === 0) return -1;
    const x0 = map.xOf(from);
    const y0 = map.yOf(from);
    const z = map.zOf(from);
    // Each tile as `r × tiles + t`: ring by ring, and within a ring in `(y, x)` order, which is the order of the tiles'
    // indices on one level. The least such key whose tile passes is the answer, so a tile is asked about only when
    // it would come before the best found so far.
    const tiles = map.w * map.h * map.d;
    let best = -1;
    const cx1 = Math.floor(Math.min(map.w - 1, x0 + ASIDE_RADIUS) / CHUNK_SIZE);
    const cy1 = Math.floor(Math.min(map.h - 1, y0 + ASIDE_RADIUS) / CHUNK_SIZE);
    for (let cy = Math.floor(Math.max(0, y0 - ASIDE_RADIUS) / CHUNK_SIZE); cy <= cy1; cy += 1) {
      for (let cx = Math.floor(Math.max(0, x0 - ASIDE_RADIUS) / CHUNK_SIZE); cx <= cx1; cx += 1) {
        if (areaOf !== undefined) {
          for (const t of this.asideFree(cx, cy, z, area, free, areaOf)) {
            const r = Math.max(Math.abs(map.xOf(t) - x0), Math.abs(map.yOf(t) - y0));
            if (r < 1 || r > ASIDE_RADIUS) continue;
            const key = r * tiles + t;
            if (best >= 0 && key >= best) continue;
            if (store.reservations.has(`t${t}`)) continue;
            best = key;
          }
          continue;
        }
        for (const t of this.asideBlock(cx, cy, z)) {
          const r = Math.max(Math.abs(map.xOf(t) - x0), Math.abs(map.yOf(t) - y0));
          if (r < 1 || r > ASIDE_RADIUS) continue;
          const key = r * tiles + t;
          if (best >= 0 && key >= best) continue;
          if (store.reservations.has(`t${t}`) || !this.host.walkable(t)) continue;
          if (!(this.host.sameArea?.(from, t) ?? true)) continue;
          best = key;
        }
      }
    }
    return best < 0 ? -1 : best % tiles;
  }

  /**
   * The slow sweep (each `HourPassed`): an item without a home that lies on an ordinary stockpile it does not belong on
   * (no tile out of the way was free when it was looked at) is looked at again.
   */
  sweepForeign(): void {
    if (this.noHome.length === 0) return;
    this.settle();
    // The items without a home that lie on such a stockpile, in the order of a walk over the stockpiles' tiles
    // (stockpile, tile, id); they leave `noHome` together, then each is looked at again.
    const found: { readonly id: EntityId; readonly sp: EntityId; readonly t: TileIndex }[] = [];
    const visit = (id: EntityId): void => {
      const sp = this.foreignOn(id);
      if (sp !== 0) found.push({ id, sp, t: this.core.tileOf(id) });
    };
    // Such an item lies on a stockpile's tile: when there are fewer stockpile tiles than goods in `noHome`, the items on
    // those tiles are read instead (the same items, sorted below, so the order the tiles are read in does not matter).
    const store = this.host.store;
    const each = store.host.eachItemOn;
    const maybe = this.foreignMaybe;
    if (maybe !== null && this.foreignTiles === store.tiles && this.foreignTilesKey === store.tiles.changes) {
      // T-1161: only the goods that may lie so are read; those that no longer do are forgotten.
      for (const id of maybe) {
        if (!sortedHas(this.noHome, id) || !this.looseOnStockpile(id)) maybe.delete(id);
        else visit(id);
      }
    } else {
      const kept = new Set<EntityId>();
      const note = (id: EntityId): void => {
        if (this.looseOnStockpile(id)) kept.add(id);
        visit(id);
      };
      if (each !== undefined && store.tiles.size < this.noHome.length) {
        for (const t of Array.from(store.tiles.keys())) each(t, (id) => { if (sortedHas(this.noHome, id)) note(id); });
      } else {
        for (const id of this.noHome) note(id);
      }
      this.foreignMaybe = kept;
      this.foreignTiles = store.tiles;
      this.foreignTilesKey = store.tiles.changes;
    }
    if (found.length === 0) return;
    found.sort((a, b) => entityIndex(a.sp) - entityIndex(b.sp) || a.t - b.t || a.id - b.id);
    // They leave `noHome` in one walk beside their ids in ascending order (each is in `noHome` once).
    const leaving = found.map((f) => f.id).sort((a, b) => a - b);
    let kept = 0;
    let next = 0;
    for (const id of this.noHome) {
      if (next < leaving.length && id === leaving[next]) next += 1;
      else this.noHome[kept++] = id;
    }
    this.noHome.length = kept;
    for (const { id } of found) this.waiting.remove(id);
    for (const { id } of found) this.examine(id);
  }

  /**
   * Each day (T-1865): a container that does not belong on the Refuse stockpile it stands on, in no set yet, is looked at
   * again: what it held has rotted away and told nobody. On any other stockpile an emptied barrel stays, to be filled again.
   */
  sweepContainers(): void {
    const store = this.host.store;
    if (!store.all().some((sp) => store.refuseOnly(sp))) return;
    const ids = this.core.host.entities.with(C.Container).filter((id) => this.core.isItem(id) && this.looseOnStockpile(id) &&
      store.refuseOnly(store.stockpileAt(this.core.tileOf(id))) &&
      !this.inNoHome(id) && !sortedHas(this.wants, id) && this.foreignOn(id) !== 0);
    for (const id of ids) this.examine(id);
  }

  /** The item lies loose (in no container, carried by none) on a stockpile's tile. */
  private looseOnStockpile(id: EntityId): boolean {
    const it = this.core.get(id);
    return it !== undefined && it.containerId === 0 && it.carriedBy === 0 && this.host.store.stockpileAt(this.core.tileOf(id)) !== 0;
  }

  /** A good in `noHome` that lies loose on a stockpile tile is one the hourly sweep reads (`foreignMaybe`). */
  private noteForeign(id: EntityId): void {
    if (this.foreignMaybe !== null && this.looseOnStockpile(id)) this.foreignMaybe.add(id);
  }

  /**
   * 13 § Stockpiles, One empty container: a stockpile that may have more containers of a class (`containersWanted` is the
   * most) is brought one, the nearest free, while a good that waits finds no room, or while no container there, or on
   * its way, is left empty by what waits. One per class per stockpile per tick.
   */
  private requestContainers(): number {
    const store = this.host.store;
    const asks: { readonly sp: EntityId; readonly cls: WantedClass }[] = [];
    for (const sp of store.all()) {
      const rec = store.stockpile(sp);
      if (rec === undefined) continue;
      for (const cls of WANTED_CLASSES) {
        // (None wanted: as many are present as wanted, with no read of the tiles.)
        if (rec.containersWanted[cls] > 0 && rec.containersWanted[cls] > store.containersPresent(sp, cls)) asks.push({ sp, cls });
      }
    }
    if (asks.length === 0) return 0;
    const jobs = this.host.jobs();
    const plans = this.packWaiting(new Set(asks.map((a) => a.cls)));
    let n = 0;
    for (const { sp, cls } of asks) {
      const plan = this.planOf(plans, sp, cls);
      let container = plan.short > 0 ? this.freeContainer(cls, sp, plan.short) : 0;
      if (container === 0 && !plan.rooms.some((r) => r.empty)) container = this.freeContainer(cls, sp, 0);
      if (container === 0) continue;
      const slot = store.containerSlot(sp);
      if (slot === null) continue;
      store.incomingContainers.set(container, sp);
      this.createHaul(container, sp, slot, jobs);
      n += 1;
    }
    return n;
  }

  /** What a stockpile's containers of a class, and those on their way to it, hold room for, once. */
  private planOf(plans: Map<string, ContainerPlan>, sp: EntityId, cls: WantedClass): ContainerPlan {
    const key = `${sp}:${cls}`;
    let plan = plans.get(key);
    if (plan === undefined) {
      const store = this.host.store;
      const empties = new Set(store.emptiesIn(sp, cls));
      const rooms = store.scanContainers(sp, cls).rooms.map((r) => ({ room: r.room, empty: empties.delete(r.container) }));
      // (An empty one that a job has reserved stands there still: it is the empty one until it is taken.)
      for (let k = empties.size; k > 0; k -= 1) rooms.push({ room: 0, empty: true });
      for (const [c, to] of store.incomingContainers) if (to === sp && this.core.container(c)?.classId === cls) rooms.push({ room: this.core.room(c), empty: true });
      plan = { rooms, short: 0 };
      plans.set(key, plan);
    }
    return plan;
  }

  /**
   * The goods in the set that go into containers of these classes, laid out in the room there is and is coming, each at
   * the nearest stockpile that takes it: a good that finds no room is short at the nearest that could be brought a
   * container for it. Read from the set alone, so that a loaded game asks for the same.
   */
  private packWaiting(classes: ReadonlySet<string>): Map<string, ContainerPlan> {
    const store = this.host.store;
    const facts = this.core.host.facts;
    const plans = new Map<string, ContainerPlan>();
    const cache = this.cache();
    // Nothing is laid down or taken here, so a stockpile has an empty tile for all of the goods or for none: read once.
    const empty = new Map<EntityId, boolean>();
    const hasEmpty = (sp: EntityId): boolean => {
      let has = empty.get(sp);
      if (has === undefined) empty.set(sp, (has = store.emptyTile(sp) >= 0));
      return has;
    };
    for (const id of this.wants) {
      const it = this.core.get(id);
      if (it === undefined) continue;
      const cls = facts.row(it.type).container as WantedClass;
      if (!classes.has(cls) || (it.flags & ItemFlag.Dump) !== 0 || (it.containerId !== 0 && this.core.isItem(it.containerId)) || this.core.container(id) !== undefined) continue;
      if (this.hasJob(id) || this.outOfTheHall(id) || this.refuseStays(id) || !this.wantsHauling(id)) continue;
      const kind = this.filterKind(it, undefined);
      const needs = this.core.needs(id, cls);
      const tile = this.core.tileOf(id);
      const here = store.stockpileAt(tile);
      const takers: { readonly sp: EntityId; readonly d: number }[] = [];
      for (const sp of this.mayAccept(cache, kind, it)) {
        const spc = this.stockpileCache(cache, sp);
        if (sp === here || store.isCompost(sp) || !this.accepts(spc, sp, id, it, kind)) continue;
        spc.centre ??= this.centroid(store.tilesOf(sp));
        takers.push({ sp, d: this.distanceTo(tile, store.tilesOf(sp), spc.centre) });
      }
      takers.sort((a, b) => a.d - b.d);
      // As `bestFor` answers it: the nearest room, else the nearest stockpile to bring a container to, unless it would lie
      // loose nearer than that.
      const loose = store.mayLieLoose(id) && store.wagonWait(id, cls) === null;
      let laid = false;
      let at: EntityId = 0;
      for (const { sp } of takers) {
        const room = this.planOf(plans, sp, cls).rooms.find((r) => r.room >= needs);
        if (room !== undefined) {
          room.room -= needs;
          room.empty = false;
          laid = true;
          break;
        }
        if (at !== 0) continue;
        if (this.canFetch(sp, cls, needs)) at = sp;
        else if (loose && hasEmpty(sp)) break;
      }
      if (laid || at === 0) continue;
      const plan = this.planOf(plans, at, cls);
      plan.short = plan.short === 0 ? needs : Math.min(plan.short, needs);
    }
    return plans;
  }

  /**
   * Whether a free container of a class with room for so much could be brought to the stockpile now: it may have more,
   * there is one, and an empty tile to set it on.
   */
  canFetch(sp: EntityId, cls: WantedClass, needs: number): boolean {
    const store = this.host.store;
    const key = this.slotKey() + store.incomingContainers.changes;
    const tick = this.core.host.tick();
    if (this.fetchKept === null || this.fetchKept.key !== key || this.fetchKept.tick !== tick) this.fetchKept = { tick, key, rooms: new Map() };
    const at = `${sp}:${cls}`;
    let room = this.fetchKept.rooms.get(at);
    if (room === undefined) {
      room = -1;
      if ((store.stockpile(sp)?.containersWanted[cls] ?? 0) > store.containersPresent(sp, cls) && store.containerSlot(sp) !== null) this.eachFree(cls, sp, (id) => { room = Math.max(room as number, this.core.room(id)); });
      this.fetchKept.rooms.set(at, room);
    }
    return room >= needs;
  }

  /** The nearest free container of a class with room for so much. */
  private freeContainer(cls: WantedClass, sp: EntityId, needs: number): EntityId {
    let best: EntityId = 0;
    let bestD = Number.POSITIVE_INFINITY;
    this.eachFree(cls, sp, (id, d) => {
      if (d >= bestD || this.core.room(id) < needs) return;
      bestD = d;
      best = id;
    });
    return best;
  }

  /**
   * The empty containers of a class that a hauler may take and bring to the stockpile, with how far each is: not on its
   * way anywhere, nor the one empty container of another stockpile that keeps one. A stockpile that takes empty
   * containers as goods and keeps none for itself gives any.
   */
  private eachFree(cls: WantedClass, sp: EntityId, found: (id: EntityId, d: number) => void): void {
    const store = this.host.store;
    const tiles = store.tilesOf(sp);
    const ground = tiles.find((t) => store.host.standable(t)) ?? -1;
    if (ground < 0) return;
    const centre = this.centroid(tiles);
    /** By stockpile that keeps an empty container: those it has to spare. */
    const spares = new Map<EntityId, readonly EntityId[]>();
    for (const id of this.core.host.entities.with(C.Container)) {
      const c = this.core.container(id);
      if (c === undefined || c.classId !== cls || c.contents.length > 0) continue;
      const it = this.core.get(id);
      if (it === undefined || it.carriedBy !== 0 || (it.flags & UNRESERVABLE) !== 0) continue;
      if (store.incomingContainers.has(id) || (store.reservations.promisedTo(id)?.size ?? 0) > 0 || this.hasJob(id)) continue;
      const t = this.core.tileOf(id);
      if (t < 0) continue;
      const here = store.stockpileAt(t);
      if (here === sp) continue;
      if (here !== 0 && (store.stockpile(here)?.containersWanted[cls] ?? 0) > 0) {
        let spare = spares.get(here);
        if (spare === undefined) {
          spare = this.sparesOn(here, cls);
          spares.set(here, spare);
        }
        if (!spare.includes(id)) continue;
      }
      // (Behind the same locked door as the stockpile, it would be fetched by nobody, and called off each hour: `letGoBeyond`.)
      if (this.reaches(t, ground) && !this.outOfTheHall(id)) found(id, this.distanceTo(t, tiles, centre));
    }
  }

  /** The empty containers of a class on a stockpile that nobody has spoken for, but for the first, which it keeps. */
  private sparesOn(sp: EntityId, cls: WantedClass): EntityId[] {
    return this.host.store.emptiesIn(sp, cls)
      .filter((id) => ((this.core.get(id)?.flags ?? 0) & UNRESERVABLE) === 0 && !this.hasJob(id)).slice(1);
  }

  /**
   * 13 § Stockpiles, One empty container: at the first items tick of each day the empty containers a stockpile has to
   * spare go to a stockpile that takes them as goods, where one has room; else they stay where they are. Once a day, so
   * that a barrel drunk empty today and wanted tomorrow is not carried off and back all day.
   */
  private sendSpares(budget: number): number {
    if (this.core.host.tick() % TICKS_PER_DAY >= (this.host.cadence ?? 1)) return 0;
    const store = this.host.store;
    const jobs = this.host.jobs();
    let n = 0;
    for (const sp of store.all()) {
      for (const cls of WANTED_CLASSES) {
        if ((store.stockpile(sp)?.containersWanted[cls] ?? 0) <= 0) continue;
        for (const id of this.sparesOn(sp, cls)) {
          if (n >= budget) return n;
          // (It is a good of the stockpile's own.)
          if (store.accepts(sp, id)) break;
          const best = this.bestFor(id, true);
          if (best === null || typeof best === 'string') break;
          this.createHaul(id, best.sp, best.slot, jobs);
          n += 1;
        }
      }
    }
    return n;
  }

  /** `haul_to_dump`: the nearest dump zone's first standable tile; with no dump zone the item has no home. */
  private createDump(id: EntityId, jobs: JobsApi): boolean {
    const tile = this.core.tileOf(id);
    let best: { tile: TileIndex; d: number } | null = null;
    for (const z of this.host.zonesOfType('dump')) {
      // The zone's first tile a dwarf can stand on (13 § Stockpiles: a tile nobody stands on takes nothing).
      const first = z.tiles.find((t) => this.host.store.host.standable(t));
      if (first === undefined) continue;
      const d = this.distanceTo(tile, z.tiles);
      if (best === null || d < best.d) best = { tile: first, d };
    }
    if (best === null) {
      this.passLeaves(id, true);
      if (this.foreignMaybe !== null) this.noteForeign(id);
      return false;
    }
    jobs.create(dumpKey(id), {
      type: 'haul_to_dump',
      priority: this.bodyInTheWay(id, best.tile) ? BODY_HAUL_PRIORITY : HAUL_PRIORITY,
      target: { kind: 'entity', ref: id },
      workTile: best.tile,
      inputs: [{ filter: { itemId: id }, count: 1 }],
      data: {},
    });
    return true;
  }

  /**
   * `strip_corpse`: a corpse that is not a dwarf's and still wears items gets one job that moves
   * the equipment to the ground (13 § Forbid, dump, melt, claim; § Corpses).
   */
  private createStrips(jobs: JobsApi, budget: number): number {
    let n = 0;
    for (const id of this.core.host.entities.with(C.Corpse)) {
      if (n >= budget) break;
      const corpse = this.core.host.entities.get<Corpse>(id, C.Corpse) as Corpse;
      if (corpse.dwarfName !== null || corpse.wornItems.length === 0 || jobs.exists(stripKey(id))) continue;
      const it = this.core.get(id);
      if (it === undefined || (it.flags & ItemFlag.Forbidden) !== 0 || it.carriedBy !== 0) continue;
      const tile = this.core.tileOf(id);
      if (tile < 0) continue;
      jobs.create(stripKey(id), { type: 'strip_corpse', priority: this.bodyInTheWay(id, -1) ? BODY_HAUL_PRIORITY : HAUL_PRIORITY, target: { kind: 'entity', ref: id }, workTile: 'adjacent', data: { anchorTile: tile } });
      n += 1;
    }
    return n;
  }

  // ---------- completion ----------

  /** The producer side: delivery of a haul, a dump, or a strip. */
  complete(job: { readonly key: string; readonly target: { readonly ref: number }; readonly data: Readonly<Record<string, unknown>> }): void {
    const core = this.core;
    const id = job.target.ref;
    if (job.key.startsWith('strip:')) {
      this.strip(id);
      return;
    }
    if (!core.isItem(id)) return;
    this.completing = id;
    try {
      this.deliver(job, id);
    } finally {
      this.completing = 0;
    }
  }

  /** What a body wears is laid on the tile it lies on. */
  private strip(id: EntityId): void {
    const core = this.core;
    const corpse = core.host.entities.get<Corpse>(id, C.Corpse);
    const tile = core.tileOf(id);
    if (corpse === undefined || corpse.wornItems.length === 0 || tile < 0) return;
    for (const worn of corpse.wornItems) {
      core.recoverLoot(worn);
      core.dropAt(worn, tile);
    }
    core.host.entities.add<Corpse>(id, C.Corpse, { ...corpse, wornItems: [] });
  }

  private deliver(job: { readonly key: string; readonly data: Readonly<Record<string, unknown>> }, id: EntityId): void {
    const core = this.core;
    core.release(id);
    const holder = job.data['holder'];
    if (typeof holder === 'number') {
      this.hold(holder, id);
      return;
    }
    if (job.key.startsWith('dump:')) {
      // "on arrival the flag clears".
      core.setFlag(id, ItemFlag.Dump, false);
      return;
    }
    const container = job.data['container'];
    const merge = job.data['merge'];
    if (typeof container === 'number' && container !== 0) {
      const destination = core.get(container);
      // A workshop can reserve and move the barrel after this haul selected its slot.
      // Leave the delivered item on the ground so it can find another home.
      if (destination !== undefined && (destination.flags & ItemFlag.Reserved) === 0 &&
        this.host.store.stockpileAt(this.host.store.containerTile(container)) === job.data['stockpile']) {
        core.putIn(id, container);
      }
    }
    else if (typeof merge === 'number' && merge !== 0) core.merge(merge, id);
    // A container brought into a stockpile gives it slots.
    const containerIn = this.host.store.incomingContainers.has(id) && core.container(id) !== undefined;
    this.endJob(job.data, id);
    if (core.isItem(id)) this.examine(id);
    if (containerIn) this.slotsGained();
    // The loose stack it made or joined may take more of its kind (T-682).
    const stack = core.isItem(id) ? id : typeof merge === 'number' ? merge : 0;
    if (stack !== 0 && core.isItem(stack)) this.stackJoinable(stack);
  }

  /**
   * 13 § Buildings that want items: on delivery the item is held by the building (`Building.held`),
   * flagged `installed`, while the building stands built and still wants it; otherwise it lies where it
   * was brought and finds another home. A piece of the stuffing a wish waits for takes the place of what the bed
   * held for the same want, which drops on the tile.
   */
  private hold(holder: EntityId, id: EntityId): void {
    const core = this.core;
    const entities = core.host.entities;
    const b = entities.get(holder, C.Building);
    const spec = this.wantsOf(holder, this.host.wishedHolder?.() ?? null);
    const held = (b?.held ?? []).filter((it) => ((core.get(it)?.flags ?? 0) & ItemFlag.Installed) !== 0);
    const want = spec?.wants.find((w) => this.answersWant(w, id));
    const group = want === undefined ? [] : want.pool === undefined ? [want] : (spec?.wants ?? []).filter((w) => w.pool === want.pool);
    const have = held.filter((it) => group.some((w) => this.answersWant(w, it)))
      .reduce((n, it) => n + (want?.units === true ? (core.get(it)?.count ?? 1) : 1), 0);
    if (b === undefined || b.state !== 'built' || want === undefined || have >= want.count) {
      this.examine(id);
      return;
    }
    // 14 § The pyre: what a body still wears is taken off it where it was brought, and burns with nobody.
    this.strip(id);
    core.install(id);
    const out = want.stuffing === undefined ? [] : held.filter((it) => want.types.includes(core.get(it)?.type ?? -1));
    entities.add(holder, C.Building, { ...b, held: [...held.filter((it) => !out.includes(it)), id] });
    for (const it of out) core.uninstall(it, b.origin);
  }

  /** A haul job ended (done or cancelled): its slot and any incoming-container mark are released. */
  endJob(data: Readonly<Record<string, unknown>>, itemId: EntityId): void {
    const key = data['slotKey'];
    if (typeof key === 'string') this.host.store.releaseKey(key);
    this.host.store.incomingContainers.delete(itemId);
  }

  /**
   * Reservations whose job no longer exists are dropped (a cancelled job, a load). A haul into a container whose
   * container no longer lies where the haul would fill it is cancelled (`containerMoved`). Returns the hauls whose turn
   * at their slot is up (`turnUp`), ascending job id.
   */
  private dropStaleReservations(): readonly Turn[] {
    const view = this.host.jobsView();
    if (view === null) return [];
    const store = this.host.store;
    const due: Turn[] = [];
    const now = this.core.host.tick();
    for (const key of Array.from(store.reservations.keys())) {
      const jobId = store.reservations.get(key) as number;
      const job = view.peek !== undefined ? view.peek(jobId) : view.get(jobId);
      if (job === undefined) store.releaseKey(key);
      else if (key.startsWith('c') && this.containerMoved(job)) this.host.jobs().cancel(job.id, 'target_invalid');
      else if (this.turnUp(job, key, now)) due.push({ jobId: job.id, item: job.target?.ref ?? 0, sp: job.data['stockpile'] as EntityId, waits: job.state === 'open' || job.blockedReason === 'no_worker' });
    }
    for (const c of Array.from(store.incomingContainers.keys())) {
      const job = view.byKey(haulKey(c));
      if (job === undefined) store.incomingContainers.delete(c);
      // One that nobody can fetch (shut off, or in no hauler's reach) is waited for no longer: another is asked for.
      else if (job.state === 'blocked' && job.blockedReason !== 'threatened') {
        const full = view.get(job.id);
        if (now - Math.max(full?.createdTick ?? now, full?.claimedTick ?? 0) >= HAUL_TURN_TICKS) this.host.jobs().cancel(job.id, 'target_invalid');
      }
    }
    return due.sort((a, b) => a.jobId - b.jobId);
  }

  /**
   * 13 § Stockpiles, a waiting haul's turn: a haul to a stockpile slot that no worker has taken for `HAUL_TURN_TICKS`
   * since it was made or last claimed (and each `HAUL_TURN_TICKS` after), at its stockpile's priority or less urgent,
   * has had its turn. Not a haul the player raised, a haul of a container the stockpile asked for, a haul to a building
   * or out of the way, nor a stale one. Read at one items tick in each `HAUL_TURN_TICKS`.
   */
  private turnUp(job: NonNullable<ReturnType<JobsView['get']>>, key: string, now: number): boolean {
    if (job.producer !== 'items' || (job.state !== 'open' && job.state !== 'blocked') || job.data['slotKey'] !== key) return false;
    const sp = job.data['stockpile'];
    const item = job.target?.ref ?? 0;
    if (typeof sp !== 'number' || item === 0 || this.host.store.incomingContainers.has(item)) return false;
    const age = now - Math.max(job.createdTick ?? now, job.claimedTick ?? 0);
    if (age < HAUL_TURN_TICKS || age % HAUL_TURN_TICKS >= (this.host.cadence ?? 1)) return false;
    const priority = this.host.store.stockpile(sp)?.priority;
    // (A body in the way goes up by itself: that is no order of the player's.)
    return priority !== undefined && ((job.priority ?? priority) >= priority || (job.priority === BODY_HAUL_PRIORITY && job.target !== undefined && this.core.host.entities.has(job.target.ref as EntityId, C.Corpse)));
  }

  /**
   * 13 § Stockpiles: a haul whose turn is up gives its slot to the next good waiting for room there: the first good
   * without a home (`noHome`) that the stockpile accepts, a named piece before all others (§ Artifacts) and then in id
   * order after the haul's own good and round again from the lowest, that finds a slot in the stockpile once the haul's
   * slot is released. The haul is cancelled (`waited`) and that good gets a haul at the stockpile's priority; the haul's
   * own good stays in the set and looks for a home in this tick's pass, where it finds the stockpile full again and joins
   * `noHome` to wait for its next turn. With no good waiting that the stockpile accepts, the haul keeps its slot; so
   * does a named piece's that a worker can reach, unless another named piece waits.
   */
  private takeTurns(due: readonly Turn[]): void {
    if (due.length === 0) return;
    this.settle();
    if (this.noHome.length === 0) return;
    const store = this.host.store;
    const jobs = this.host.jobs();
    /** The stockpiles found to accept no waiting good at this tick. */
    const none = new Set<EntityId>();
    // The waiting goods by their kind as a filter sees it, as they stand when first asked at this tick; read again only
    // when `noHome` changes otherwise than by the turns' own hauls.
    const index = this.waiting;
    let read = false;
    index.sync(this.noHome);
    index.freeze();
    try {
      for (const turn of due) {
        if (none.has(turn.sp) || !jobs.exists(haulKey(turn.item))) continue;
        const waiting = this.noHome;
        const n = waiting.length;
        if (n === 0) return;
        // The filter's answer by kind, as a pass asks it (the turn changes no filter).
        const spc = this.stockpileCache(this.cache(), turn.sp);
        const takes = (id: EntityId): boolean => {
          const it = this.core.get(id);
          return it !== undefined && id !== turn.item && this.accepts(spc, turn.sp, id, it, this.filterKind(it, this.core.container(id))) &&
            this.wantsHauling(id) && !this.hasJob(id) && !this.refuseStays(id);
        };
        // The waiting goods in turn after the haul's own: the first id above it, round again from the lowest. Only those
        // the stockpile's filter takes can take the slot: where the filter's answer follows from a good's kind and from
        // nothing the turn changes (no linked sources, no hospital's supply count), only the goods of the kinds it takes
        // are looked at.
        let order: TurnOrder;
        if (spc.byKind && !store.isHospital(turn.sp)) {
          if (!read || index.size !== n) {
            index.thaw();
            index.sync(waiting);
            index.freeze();
            read = true;
          }
          const taken = this.takenOf(index, turn.sp);
          order = new TurnOrder(taken.lists, turn.item, (id, k) => index.holds(id, taken.kinds[k] as number));
        } else {
          // A hospital's or a linked stockpile's filter is asked good by good; when no waiting good's kind passes it,
          // none would be found.
          if (!this.mayTakeAny(index, turn.sp)) {
            none.add(turn.sp);
            continue;
          }
          order = new TurnOrder([waiting.slice()], turn.item);
        }
        // A named piece that waits has the turn before them all.
        const named = this.namedIn((id) => sortedHas(waiting, id));
        // And its own haul, while a worker may yet take it, gives its slot to no other good.
        const held = turn.waits && this.core.get(turn.item)?.art !== undefined;
        const next = (): EntityId => named.shift() ?? (held ? 0 : order.next());
        let id = next();
        while (id !== 0 && !takes(id)) id = next();
        if (id === 0) {
          if (!held) none.add(turn.sp);
          continue;
        }
        jobs.cancel(turn.jobId, 'waited');
        // Nothing changes between the slots asked for below until one is taken: the stockpile's scans are read once.
        const memo: SlotMemo = { containers: new Map(), empty: null };
        for (; id !== 0; id = next()) {
          if (!takes(id)) continue;
          const slot = store.findSlot(turn.sp, id, memo);
          if (slot === null || 'needContainer' in slot) continue;
          this.leaveNoHome(id);
          index.removeNow(id);
          sortedInsert(this.wants, id);
          this.createHaul(id, turn.sp, slot, jobs);
          break;
        }
      }
    } finally {
      index.thaw();
    }
  }

  /**
   * The waiting goods a stockpile's filter takes, as ascending lists, each of a kind (which tells the goods that have
   * left it since): those of each kind it takes, and the containers with goods it takes. Only for a stockpile whose
   * filter's answer follows from the kind (`acceptsByKind`), not a hospital.
   */
  private takenOf(index: WaitingIndex, sp: EntityId): { readonly lists: (readonly EntityId[])[]; readonly kinds: number[] } {
    const lists: (readonly EntityId[])[] = [];
    const kinds: number[] = [];
    const answers = this.kindAnswers(sp);
    for (const kind of index.kinds()) {
      if (kind < 0) {
        const taken = index.ids(kind).filter((id) => index.holds(id, kind) && this.host.store.accepts(sp, id));
        if (taken.length > 0) {
          lists.push(taken);
          kinds.push(kind);
        }
        continue;
      }
      let ok = answers.get(kind);
      if (ok === false) continue;
      const ids = index.ids(kind);
      if (ok === undefined) {
        const first = ids.find((id) => index.holds(id, kind));
        const it = first === undefined ? undefined : this.core.get(first);
        if (it === undefined) continue;
        ok = this.host.store.filterTakesKind(sp, it);
        answers.set(kind, ok);
      }
      if (!ok) continue;
      lists.push(ids);
      kinds.push(kind);
    }
    return { lists, kinds };
  }

  /**
   * Whether any waiting good might be taken by a stockpile's filter (`store.accepts`): one of a kind the filter takes
   * (`filterTakesKind`, and a hospital's supply count), a container with goods it takes, or one whose place in the index
   * is held back (asked as `takeTurns` asks it). False only when no waiting good would be.
   */
  private mayTakeAny(index: WaitingIndex, sp: EntityId): boolean {
    const store = this.host.store;
    const answers = this.kindAnswers(sp);
    for (const kind of index.kinds()) {
      if (kind < 0) {
        if (index.find(kind, (id) => store.accepts(sp, id)) !== undefined) return true;
        continue;
      }
      if (answers.get(kind) === false) continue;
      const first = index.find(kind, () => true);
      const it = first === undefined ? undefined : this.core.get(first);
      if (it === undefined) continue;
      let ok = answers.get(kind);
      if (ok === undefined) {
        ok = store.filterTakesKind(sp, it);
        answers.set(kind, ok);
      }
      if (ok && store.acceptsKind(sp, it)) return true;
    }
    for (const id of index.heldBack()) {
      if (!sortedHas(this.noHome, id)) continue;
      const it = this.core.get(id);
      if (it !== undefined && (it.flags & ItemFlag.Forbidden) === 0 && store.accepts(sp, id)) return true;
    }
    return false;
  }

  /**
   * A stockpile's filter's answer by an item's kind (`filterTakesKind`), kept while no stockpile and no zone changes: it
   * reads nothing else. For an ordinary stockpile it is `acceptsKind`.
   */
  private kindAnswers(sp: EntityId): Map<number, boolean> {
    const e = this.core.host.entities;
    const key = e.revision(C.Stockpile) + e.revision(C.Zone);
    if (this.kindAnswersKept === null || this.kindAnswersKept.key !== key) this.kindAnswersKept = { key, bySp: new Map() };
    let answers = this.kindAnswersKept.bySp.get(sp);
    if (answers === undefined) {
      answers = new Map();
      this.kindAnswersKept.bySp.set(sp, answers);
    }
    return answers;
  }

  /**
   * 13 § Stockpiles: the terrain or a building changed on these tiles. A stockpile tile among them may have lost its
   * slot or got it back (`groundChanges`), and a haul or dump whose work tile is one of them that no dwarf can stand
   * on any more (a sapling grown into a tree, a wall or a chest built there) is cancelled with `target_invalid`: its
   * slot is released and the item finds another home. That holds wherever the work tile lies (T-864): a haul into a
   * container that has since been moved off the stockpile, or one set aside to a tile in no zone, waits at a tile that
   * is no stockpile tile. A haul into a container a dwarf fills from beside it is not affected.
   */
  groundChanged(tiles: readonly TileIndex[]): void {
    const store = this.host.store;
    const lost = new Set<TileIndex>();
    for (const t of tiles) {
      if (store.stockpileAt(t) !== 0) store.groundChanges += 1;
      if (!store.host.standable(t)) lost.add(t);
    }
    if (lost.size === 0) return;
    const view = this.host.jobsView();
    if (view === null) return;
    for (const job of view.list()) {
      if (job.producer !== 'items' || typeof job.workTile !== 'number' || !lost.has(job.workTile)) continue;
      this.host.jobs().cancel(job.id, 'target_invalid');
    }
  }

  /**
   * 13 § Stockpiles: a haul into a container is worked on the tile the container lay on when the haul chose it. It is
   * stale, claimed or not, once the container no longer lies there on the haul's stockpile, unreserved: it was picked
   * up or moved (to another tile of the stockpile too), its tile left the stockpile, or another job reserved it. Its
   * delivery would leave the item on the ground where the container was. A haul into a container filled from beside
   * it (a built chest, `workTile 'adjacent'`) is not judged here, nor one that is delivering.
   */
  private containerMoved(job: { readonly producer: string; readonly workTile?: unknown; readonly state?: string; readonly data: Readonly<Record<string, unknown>> }): boolean {
    const cId = job.data['container'];
    const tile = job.workTile;
    if (job.producer !== 'items' || typeof cId !== 'number' || cId === 0 || typeof tile !== 'number' || job.state === 'completing') return false;
    const c = this.core.get(cId);
    if (c === undefined || c.carriedBy !== 0 || c.containerId !== 0 || (c.flags & ItemFlag.Reserved) !== 0) return true;
    return this.core.tileOf(cId) !== tile || this.host.store.stockpileAt(tile) !== job.data['stockpile'];
  }

  /** A stockpile went away: the haul jobs bound for it are cancelled. */
  cancelBoundFor(spId: EntityId): void {
    const view = this.host.jobsView();
    if (view === null) return;
    for (const job of view.list()) {
      if (job.producer === 'items' && (job.data['stockpile'] === spId || job.data['aside'] === spId)) this.host.jobs().cancel(job.id, 'target_invalid');
    }
  }
}
