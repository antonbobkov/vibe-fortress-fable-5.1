/**
 * The spatial index.
 *
 * Implements `02-systems/22-pathfinding-and-spatial.md` § Spatial index: per chunk a sorted
 * `EntityId[]` of the entities with a `Position` inside it, plus the queries `at`, `inRadius`,
 * `inBox` and `nearest`. The buckets themselves live on the `ChunkRecord`s of `Map3D`
 * (`data-model.md` § Chunks), so nothing else has to be kept in step with them.
 *
 * Distances are Chebyshev, the metric the A* heuristic and the rest of 22 use.
 */

import { C, type Position } from './components';
import { CHUNK_SIZE } from './constants';
import { NO_ENTITY } from './entities';
import type { EntityKind, EntityStore } from './entities';
import type { Map3D } from './map3d';
import type { ChunkIndex, EntityId, TileIndex } from './types';

export type EntityPredicate = (id: EntityId) => boolean;

const EMPTY: readonly EntityId[] = Object.freeze([]);

const ascending = (a: EntityId, b: EntityId): number => a - b;

/** One kind's entities in one chunk, ascending by id. */
interface KindBucket {
  readonly kind: EntityKind;
  readonly ids: EntityId[];
}

/** Adds `id` to an ascending list, keeping it ascending; nothing when it is there. Allocates nothing. */
function sortedAdd(list: EntityId[], id: EntityId): void {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((list[mid] as number) < id) lo = mid + 1;
    else hi = mid;
  }
  if (list[lo] === id) return;
  for (let k = list.length; k > lo; k -= 1) list[k] = list[k - 1] as EntityId;
  list[lo] = id;
}

/** Removes `id` from an ascending list, when it is there. Allocates nothing. */
function sortedRemove(list: EntityId[], id: EntityId): void {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((list[mid] as number) < id) lo = mid + 1;
    else hi = mid;
  }
  if (list[lo] !== id) return;
  for (let k = lo + 1; k < list.length; k += 1) list[k - 1] = list[k] as EntityId;
  list.length -= 1;
}

/** Chebyshev distance between two tiles of the same map. */
export function chebyshev(map: Map3D, a: TileIndex, b: TileIndex): number {
  const dx = Math.abs(map.xOf(a) - map.xOf(b));
  const dy = Math.abs(map.yOf(a) - map.yOf(b));
  const dz = Math.abs(map.zOf(a) - map.zOf(b));
  return Math.max(dx, dy, dz);
}

export class SpatialIndex {
  private readonly map: Map3D;
  private readonly entities: EntityStore;
  private readonly tiles = new Map<TileIndex, Set<EntityId>>();
  /** Per chunk, its entities of each kind: a kind query reads one list instead of filtering the chunk's. */
  private readonly kinds = new Map<ChunkIndex, KindBucket[]>();

  private index(id: EntityId, tile: TileIndex, add: boolean): void {
    if (!this.map.validIndex(tile)) return;
    if (add) {
      this.tileAdd(id, tile);
      this.kindAdd(this.map.chunkOf(tile), id, this.entities.kind(id));
    } else {
      this.tileRemove(id, tile);
      // Removal can follow entity destruction, when the kind is no longer available.
      this.kindSet(this.map.chunkOf(tile), id, undefined);
    }
  }

  private tileAdd(id: EntityId, tile: TileIndex): void {
    let at = this.tiles.get(tile);
    if (at === undefined) { at = new Set(); this.tiles.set(tile, at); }
    at.add(id);
  }

  private tileRemove(id: EntityId, tile: TileIndex): void {
    const at = this.tiles.get(tile);
    if (at === undefined) return;
    at.delete(id);
    if (at.size === 0) this.tiles.delete(tile);
  }

  /** Puts `id` in its kind's list of `chunk`; nothing for an entity with no kind. */
  private kindAdd(chunk: ChunkIndex, id: EntityId, kind: EntityKind | undefined): void {
    if (kind === undefined) return;
    let buckets = this.kinds.get(chunk);
    if (buckets === undefined) { buckets = []; this.kinds.set(chunk, buckets); }
    for (let k = 0; k < buckets.length; k += 1) {
      const bucket = buckets[k] as KindBucket;
      if (bucket.kind === kind) { sortedAdd(bucket.ids, id); return; }
    }
    buckets.push({ kind, ids: [id] });
  }

  /** Leaves `id` in `kind`'s list of `chunk` only (in none when `kind` is undefined). */
  private kindSet(chunk: ChunkIndex, id: EntityId, kind: EntityKind | undefined): void {
    const buckets = this.kinds.get(chunk);
    if (buckets !== undefined) {
      for (let k = 0; k < buckets.length; k += 1) {
        const bucket = buckets[k] as KindBucket;
        if (bucket.kind !== kind) sortedRemove(bucket.ids, id);
      }
    }
    this.kindAdd(chunk, id, kind);
  }

  constructor(map: Map3D, entities: EntityStore) {
    this.map = map;
    this.entities = entities;
  }

  /** The tile an entity's `Position` names, or -1 when it has none. */
  tileOf(id: EntityId): TileIndex {
    const p = this.entities.get<Position>(id, C.Position);
    if (p === undefined) return -1;
    if (!this.map.inBounds(p.x, p.y, p.z)) return -1;
    return this.map.index(p.x, p.y, p.z);
  }

  /** Add an entity to the bucket of `tile`'s chunk. Idempotent. */
  insert(id: EntityId, tile: TileIndex): void {
    if (!this.map.validIndex(tile)) return;
    this.map.addEntityToChunk(this.map.chunkOf(tile), id);
    this.index(id, tile, true);
  }

  /** Remove an entity from the bucket of `tile`'s chunk. */
  remove(id: EntityId, tile: TileIndex): void {
    if (!this.map.validIndex(tile)) return;
    this.map.removeEntityFromChunk(this.map.chunkOf(tile), id);
    this.index(id, tile, false);
  }

  /** `spatial.move(id, a, b)` touches two buckets, and only when the chunk differs. */
  move(id: EntityId, from: TileIndex, to: TileIndex): void {
    const a = this.map.validIndex(from) ? this.map.chunkOf(from) : -1;
    const b = this.map.validIndex(to) ? this.map.chunkOf(to) : -1;
    if (a >= 0 && a === b) {
      // Within one chunk the kind lists end as a removal and a re-add would leave them.
      this.tileRemove(id, from);
      this.tileAdd(id, to);
      this.kindSet(a, id, this.entities.kind(id));
      return;
    }
    this.index(id, from, false);
    this.index(id, to, true);
    if (a === b) return;
    if (a >= 0) this.map.removeEntityFromChunk(a, id);
    if (b >= 0) this.map.addEntityToChunk(b, id);
  }

  /** Rebuild every bucket from the entity store; used after a load. */
  rebuild(): void {
    this.tiles.clear();
    this.kinds.clear();
    for (let c = 0; c < this.map.chunkCount; c += 1) {
      const rec = this.map.chunk(c);
      if (rec !== undefined) rec.entities.length = 0;
    }
    const ids = this.entities.with(C.Position);
    for (let k = 0; k < ids.length; k += 1) {
      const id = ids[k] as EntityId;
      const tile = this.tileOf(id);
      if (tile >= 0) this.insert(id, tile);
    }
  }

  /** The entities standing on exactly this tile, ascending by id. */
  at(i: TileIndex): readonly EntityId[] {
    if (!this.map.validIndex(i)) return EMPTY;
    const bucket = this.tiles.get(i);
    if (bucket === undefined || bucket.size === 0) return [];
    const out: EntityId[] = [];
    for (const id of bucket) if (this.tileOf(id) === i) out.push(id);
    return out.sort(ascending);
  }

  /** Whether an entity standing on exactly this tile passes `test`, allocating nothing; the answer does not depend on the bucket's order. */
  someAt(i: TileIndex, test: EntityPredicate): boolean {
    const bucket = this.tiles.get(i);
    if (bucket === undefined || bucket.size === 0) return false;
    for (const id of bucket) if (this.tileOf(id) === i && test(id)) return true;
    return false;
  }

  /** Calls `fn` with each entity standing on exactly this tile, in no set order, allocating nothing. */
  eachAt(i: TileIndex, fn: (id: EntityId) => void): void {
    const bucket = this.tiles.get(i);
    if (bucket === undefined || bucket.size === 0) return;
    for (const id of bucket) if (this.tileOf(id) === i) fn(id);
  }

  /** How many entities this tile's bucket holds: at least as many as stand on the tile. */
  bucketSize(i: TileIndex): number {
    return this.tiles.get(i)?.size ?? 0;
  }

  /**
   * How many of this tile's entities pass `test`, stopping at nothing and allocating nothing: the mover
   * asks on every tick of every walk (22 § Crowding). The count does not depend on the bucket's order.
   */
  countAt(i: TileIndex, test: (id: EntityId) => boolean): number {
    const bucket = this.tiles.get(i);
    if (bucket === undefined || bucket.size === 0) return 0;
    let n = 0;
    for (const id of bucket) if (this.tileOf(id) === i && test(id)) n += 1;
    return n;
  }

  /**
   * Entities whose position lies in the inclusive box spanned by two tiles, ascending by id.
   * The scan visits the chunks the box touches and filters by the real position.
   */
  inBox(from: TileIndex, to: TileIndex, predicate?: EntityPredicate, ofKind?: EntityKind): readonly EntityId[] {
    if (!this.map.validIndex(from) || !this.map.validIndex(to)) return EMPTY;
    const x0 = Math.min(this.map.xOf(from), this.map.xOf(to));
    const x1 = Math.max(this.map.xOf(from), this.map.xOf(to));
    const y0 = Math.min(this.map.yOf(from), this.map.yOf(to));
    const y1 = Math.max(this.map.yOf(from), this.map.yOf(to));
    const z0 = Math.min(this.map.zOf(from), this.map.zOf(to));
    const z1 = Math.max(this.map.zOf(from), this.map.zOf(to));
    return this.collect(x0, y0, z0, x1, y1, z1, predicate, undefined, ofKind);
  }

  /**
   * Entities within Chebyshev radius `r` of tile `i`, ascending by id. With `kind` only the chunks' lists of that
   * kind are read; `ofKind` keeps only the entities whose kind it is now.
   */
  inRadius(i: TileIndex, r: number, predicate?: EntityPredicate, kind?: EntityKind, ofKind?: EntityKind): readonly EntityId[] {
    if (!this.map.validIndex(i) || r < 0) return EMPTY;
    const x = this.map.xOf(i);
    const y = this.map.yOf(i);
    const z = this.map.zOf(i);
    return this.collect(x - r, y - r, z - r, x + r, y + r, z + r, predicate, kind, ofKind);
  }

  /**
   * Entities within Chebyshev radius `r` of tile `i` horizontally and `levels` levels of it (0: its own level),
   * ascending by id: `inRadius` less the levels farther off, read from those levels' chunks alone (T-1436: the
   * threat scan's, the soldiers' and the animals' questions, which look on a level or two).
   */
  onLevel(i: TileIndex, r: number, kind?: EntityKind, levels = 0): readonly EntityId[] {
    if (!this.map.validIndex(i) || r < 0) return EMPTY;
    const x = this.map.xOf(i);
    const y = this.map.yOf(i);
    const z = this.map.zOf(i);
    const dz = Math.max(0, Math.min(levels, r));
    return this.collect(x - r, y - r, z - dz, x + r, y + r, z + dz, undefined, kind, kind);
  }

  /**
   * The box's entities, ascending by id: the chunks the box touches, each list read by index, filtered by the real
   * position, `ofKind` and `predicate`. Allocates only the result.
   */
  private collect(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    predicate?: EntityPredicate,
    kind?: EntityKind,
    ofKind?: EntityKind,
  ): readonly EntityId[] {
    const map = this.map;
    const cx0 = Math.max(0, Math.floor(x0 / CHUNK_SIZE));
    const cx1 = Math.min(map.chunksPerRow - 1, Math.floor(x1 / CHUNK_SIZE));
    const cy0 = Math.max(0, Math.floor(y0 / CHUNK_SIZE));
    const cy1 = Math.min(map.chunksPerCol - 1, Math.floor(y1 / CHUNK_SIZE));
    const zz0 = Math.max(0, z0);
    const zz1 = Math.min(map.d - 1, z1);
    const out: EntityId[] = [];
    for (let z = zz0; z <= zz1; z += 1) {
      for (let cy = cy0; cy <= cy1; cy += 1) {
        for (let cx = cx0; cx <= cx1; cx += 1) {
          const chunk = map.chunkAt(cx, cy, z);
          const rec = map.chunk(chunk);
          if (rec === undefined) continue;
          const ids = kind === undefined ? rec.entities : this.kindList(chunk, kind);
          if (ids === undefined) continue;
          for (let k = 0; k < ids.length; k += 1) {
            const id = ids[k] as EntityId;
            const p = this.entities.get<Position>(id, C.Position);
            if (p === undefined) continue;
            if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1 || p.z < z0 || p.z > z1) continue;
            if (ofKind !== undefined && this.entities.kind(id) !== ofKind) continue;
            if (predicate !== undefined && !predicate(id)) continue;
            out.push(id);
          }
        }
      }
    }
    out.sort(ascending);
    // An entity listed in two chunks (a bucket left behind) is answered once.
    let n = 0;
    for (let k = 0; k < out.length; k += 1) {
      const id = out[k] as EntityId;
      if (n === 0 || out[n - 1] !== id) { out[n] = id; n += 1; }
    }
    out.length = n;
    return out;
  }

  private kindList(chunk: ChunkIndex, kind: EntityKind): readonly EntityId[] | undefined {
    const buckets = this.kinds.get(chunk);
    if (buckets === undefined) return undefined;
    for (let k = 0; k < buckets.length; k += 1) {
      const bucket = buckets[k] as KindBucket;
      if (bucket.kind === kind) return bucket.ids;
    }
    return undefined;
  }

  /**
   * The matching entity closest to `i` within `maxRadius`, ties broken by the lower id;
   * {@link NO_ENTITY} when there is none.
   */
  nearest(i: TileIndex, predicate: EntityPredicate, maxRadius: number): EntityId {
    const candidates = this.inRadius(i, maxRadius, predicate);
    let best: EntityId = NO_ENTITY;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let k = 0; k < candidates.length; k += 1) {
      const id = candidates[k] as EntityId;
      const tile = this.tileOf(id);
      if (tile < 0) continue;
      const d = chebyshev(this.map, i, tile);
      if (d < bestDistance) {
        bestDistance = d;
        best = id;
      }
    }
    return best;
  }

  /** `readers.spatial` of `22` § Interfaces. */
  reader(): SpatialIndexReader {
    return {
      at: (i) => this.at(i),
      someAt: (i, predicate) => this.someAt(i, predicate),
      eachAt: (i, fn) => this.eachAt(i, fn),
      inRadius: (i, r, kind) => this.inRadius(i, r, undefined, kind, kind),
      onLevel: (i, r, kind, levels) => this.onLevel(i, r, kind, levels),
      inBox: (a, b, kind) => this.inBox(a, b, undefined, kind),
      nearest: (i, predicate, maxRadius) => this.nearest(i, predicate, maxRadius),
      inRadiusWhere: (i, r, predicate) => this.inRadius(i, r, predicate),
      inBoxWhere: (a, b, predicate) => this.inBox(a, b, predicate),
    };
  }
}

/** The shape `readers.spatial` exposes. */
export interface SpatialIndexReader {
  at(i: TileIndex): readonly EntityId[];
  /** Whether an entity on the tile passes the predicate, allocating nothing. */
  someAt(i: TileIndex, predicate: EntityPredicate): boolean;
  /** Each entity on the tile, in no set order, allocating nothing. */
  eachAt(i: TileIndex, fn: (id: EntityId) => void): void;
  inRadius(i: TileIndex, r: number, kind?: EntityKind): readonly EntityId[];
  /** `inRadius` on `i`'s level only, or within `levels` levels of it. */
  onLevel(i: TileIndex, r: number, kind?: EntityKind, levels?: number): readonly EntityId[];
  inBox(from: TileIndex, to: TileIndex, kind?: EntityKind): readonly EntityId[];
  nearest(i: TileIndex, predicate: EntityPredicate, maxRadius: number): EntityId;
  inRadiusWhere(i: TileIndex, r: number, predicate: EntityPredicate): readonly EntityId[];
  inBoxWhere(from: TileIndex, to: TileIndex, predicate: EntityPredicate): readonly EntityId[];
}
