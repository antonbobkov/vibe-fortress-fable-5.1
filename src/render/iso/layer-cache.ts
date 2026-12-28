/**
 * The static layers' versions and the layers built (23 § Graphical mode › Performance;
 * `01-architecture/graphical-mode.md` § Draw lists and backends).
 *
 * The graphical map draws the static pictures of each level by chunk: one layer per chunk column
 * `(cx, cy)` of `CHUNK_SIZE` tiles, per level, turn, steady light and view level. Each chunk column
 * has a version, and each chunk of it (the column on one level) a version of its own; a layer's
 * version is the sum of the two. The render-dirty events the compositor listens to (23 § Events
 * consumed) bump the versions of the columns they touch, every level of them, since a tile's change
 * can change what the cut shows below it; a change that shows on its own level only (an item laid
 * down or lifted) bumps that level's chunk alone. A layer whose version moved is built again. A
 * tile's change can change what its four neighbours show (a face toward it, a ramp's high side, the
 * cut through its column), so a tile on a chunk's edge bumps the chunk across that edge too.
 *
 * A map layer whose pictures change on an event of its own (a shrub gathered, a season)
 * registers a {@link DirtyRule} from its file, so no shared list grows with the layers; one whose
 * pictures change with no event (an item hauled) registers a {@link DirtyPoll} that asks the
 * readers once a frame.
 */

import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import { C } from '@core/components';
import { CHUNK_SIZE } from '@core/constants';
import type { EntityId, TileIndex } from '@core/types';
import { pass8Switch } from './look-switch';

/** What a dirty rule may mark. */
export interface DirtyMarks {
  /** A tile changed: its chunk, and the chunk across an edge it lies on. */
  tile(i: TileIndex): void;
  /** A chunk column changed, by chunk coordinates: its layers on every level. */
  chunk(cx: number, cy: number): void;
  /**
   * One level of a chunk column changed in its items alone, and nothing it shows on another level:
   * that level's layer alone, built again from its older one with its items drawn again.
   */
  level(cx: number, cy: number, z: number): void;
  /** One level of a chunk column changed in more than its items, and nothing it shows on another level: that level's layer alone, built whole. */
  redraw(cx: number, cy: number, z: number): void;
  /** A building changed: the chunks round its position, found at the next build. */
  building(id: EntityId): void;
  /** Everything changed (a season, a removed building that is no longer there to find). */
  all(): void;
}

/** Marks what an event makes render-dirty. */
export type DirtyRule = (event: GameEvent, marks: DirtyMarks) => void;

const rules: DirtyRule[] = [];

/** A map layer's own render-dirty events; a layer file calls this at import. */
export function registerDirtyRule(rule: DirtyRule): void {
  rules.push(rule);
}

/**
 * Marks what the readers say changed since this cache last asked: a layer whose pictures change
 * with no event (the items, by 13's `items.renderChangesSince`). Called once a frame, before the
 * layers are looked up.
 */
export type DirtyPoll = (readers: ReaderSet, marks: DirtyMarks) => void;

const polls: ((owner: object | null) => DirtyPoll)[] = [];

/**
 * A map layer's poll of the readers; a layer file calls this at import. `create` makes one poll
 * per cache, so each cache keeps what it last saw (a generation) and a new map starts afresh; it is
 * handed the cache's owner (the renderer's scene), whose memory a layer keeps by it.
 */
export function registerDirtyPoll(create: (owner: object | null) => DirtyPoll): void {
  polls.push(create);
}

const tilesOf = (event: GameEvent, field: string): readonly number[] => {
  const v = event[field];
  return Array.isArray(v) ? (v as number[]) : [];
};

/**
 * The events of 23 § Events consumed that change a static picture: `TilesChanged`,
 * `FluidsChanged` (by chunk), `BuildingStateChanged`, `ZoneChanged`; and those that do the same
 * without being listed there: `TilesDiscovered` (an undiscovered block becomes what it is),
 * `BuildingPlaced`, `BuildingCompleted` and `BuildingRemoved`.
 */
export const BASE_DIRTY_RULES: readonly DirtyRule[] = [
  (e, m) => {
    if (e.type === 'TilesChanged' || e.type === 'TilesDiscovered' || e.type === 'ZoneChanged' || e.type === 'BuildingPlaced') for (const i of tilesOf(e, 'tiles')) m.tile(i);
  },
  (e, m) => {
    if (e.type === 'BuildingStateChanged' || e.type === 'BuildingCompleted') m.building(Number(e['id']));
    if (e.type === 'BuildingRemoved') m.building(Number(e['id']));
  },
];

/** Built layers kept, least recently used first out (a few levels of chunks in view, at two turns). */
const LAYERS_KEPT = 1024;

/** The building's reach round its position, in tiles: a footprint of up to 7 × 7 centred on it. */
const BUILDING_REACH = 3;

/** What the cache keeps: anything built for a key at a version. */
export interface Versioned {
  readonly key: string;
  readonly version: number;
}

/** A layer kept, with when it was last asked for or kept (the cache's count of both). */
interface Kept<T> {
  readonly layer: T;
  used: number;
}

export class LayerCache<T extends Versioned = Versioned> {
  /** Chunk columns along x and y. */
  readonly cols: number;
  readonly rows: number;
  private readonly versions: Uint32Array;
  /** Per chunk column and level, `(z * rows + cy) * cols + cx`: the marks of that level alone, and those of them that are not of its items alone. */
  private readonly levelVersions: Uint32Array;
  private readonly levelRedraws: Uint32Array;
  /**
   * The layers kept by key. T-1115: one asked for is stamped with the count, not moved to the end of
   * the map (a delete and a set each frame for every layer in view); the least recently asked for or
   * kept is the one with the lowest stamp, looked for when one has to go.
   */
  private readonly built = new Map<string, Kept<T>>();
  private used = 0;
  /** The layer last put for each place, and each kept key's place: what stands in for a layer not yet built again. */
  private readonly latest = new Map<string, T>();
  private readonly placeOf = new Map<string, string>();
  private readonly pendingBuildings = new Set<EntityId>();
  private readonly marks: DirtyMarks;
  private readonly polls: readonly DirtyPoll[];

  constructor(
    readonly w: number,
    readonly h: number,
    readonly d = 1,
    owner: object | null = null,
  ) {
    this.cols = Math.ceil(w / CHUNK_SIZE);
    this.rows = Math.ceil(h / CHUNK_SIZE);
    this.versions = new Uint32Array(this.cols * this.rows);
    this.levelVersions = new Uint32Array(this.cols * this.rows * d);
    this.levelRedraws = new Uint32Array(this.cols * this.rows * d);
    this.marks = {
      tile: (i) => this.markTile(i),
      chunk: (cx, cy) => this.markChunk(cx, cy),
      level: (cx, cy, z) => this.markLevel(cx, cy, z),
      redraw: (cx, cy, z) => this.markRedraw(cx, cy, z),
      building: (id) => this.pendingBuildings.add(id),
      all: () => this.markAll(),
    };
    this.polls = polls.map((create) => create(owner));
  }

  /** The version of chunk column `(cx, cy)`: the marks of every level. */
  version(cx: number, cy: number): number {
    return this.versions[cy * this.cols + cx] ?? 0;
  }

  /** The version of the layers of chunk column `(cx, cy)` on level `z`: the column's, plus that level's own marks. */
  levelVersion(cx: number, cy: number, z: number): number {
    return (this.version(cx, cy) + (this.levelVersions[(z * this.rows + cy) * this.cols + cx] ?? 0)) >>> 0;
  }

  /**
   * The version a layer of chunk column `(cx, cy)` on level `z` was built whole at: the column's,
   * plus that level's marks that are not of its items alone. A layer kept at the same is built again
   * from it, its items drawn again.
   */
  wholeVersion(cx: number, cy: number, z: number): number {
    return (this.version(cx, cy) + (this.levelRedraws[(z * this.rows + cy) * this.cols + cx] ?? 0)) >>> 0;
  }

  /** One level of a chunk column changed in more than its items: its layers on that level are built again whole, the column's others are kept. */
  markRedraw(cx: number, cy: number, z: number): void {
    if (cx < 0 || cy < 0 || cx >= this.cols || cy >= this.rows || z < 0 || z >= this.d) return;
    const at = (z * this.rows + cy) * this.cols + cx;
    this.levelRedraws[at] = ((this.levelRedraws[at] ?? 0) + 1) >>> 0;
    this.levelVersions[at] = ((this.levelVersions[at] ?? 0) + 1) >>> 0;
  }

  /** One level of a chunk column changed: its layers on that level are built again, the column's others are kept. */
  markLevel(cx: number, cy: number, z: number): void {
    if (cx < 0 || cy < 0 || cx >= this.cols || cy >= this.rows || z < 0 || z >= this.d) return;
    const at = (z * this.rows + cy) * this.cols + cx;
    this.levelVersions[at] = ((this.levelVersions[at] ?? 0) + 1) >>> 0;
  }

  markChunk(cx: number, cy: number): void {
    if (cx < 0 || cy < 0 || cx >= this.cols || cy >= this.rows) return;
    const at = cy * this.cols + cx;
    this.versions[at] = ((this.versions[at] ?? 0) + 1) >>> 0;
  }

  /** A tile changed: its chunk, and each chunk across an edge it lies on (each counted once). */
  markTile(i: TileIndex): void {
    const x = i % this.w;
    const y = Math.floor(i / this.w) % this.h;
    const cx = Math.floor(x / CHUNK_SIZE);
    const cy = Math.floor(y / CHUNK_SIZE);
    this.markChunk(cx, cy);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
      const nx = Math.floor((x + dx) / CHUNK_SIZE);
      const ny = Math.floor((y + dy) / CHUNK_SIZE);
      if (nx !== cx || ny !== cy) this.markChunk(nx, ny);
    }
  }

  markAll(): void {
    for (let k = 0; k < this.versions.length; k += 1) this.versions[k] = ((this.versions[k] ?? 0) + 1) >>> 0;
  }

  /** The render-dirty marks of a batch of events. */
  onEvents(events: readonly GameEvent[]): void {
    for (const e of events) {
      if (e.type === 'FluidsChanged') {
        for (const c of tilesOf(e, 'chunks')) {
          const col = c % (this.cols * this.rows);
          this.markChunk(col % this.cols, Math.floor(col / this.cols));
        }
      }
      for (const rule of BASE_DIRTY_RULES) rule(e, this.marks);
      for (const rule of rules) rule(e, this.marks);
    }
  }

  /**
   * The polls of the readers, then the buildings marked since the last frame: the chunks round each
   * one's position, or everything when one is gone.
   */
  resolve(readers: ReaderSet): void {
    for (const poll of this.polls) poll(readers, this.marks);
    if (this.pendingBuildings.size === 0) return;
    for (const id of this.pendingBuildings) {
      const pos = readers.entities.alive(id) ? readers.entities.get(id, C.Position) : undefined;
      if (pos === undefined) {
        this.markAll();
        break;
      }
      const cx0 = Math.floor((pos.x - BUILDING_REACH) / CHUNK_SIZE);
      const cx1 = Math.floor((pos.x + BUILDING_REACH) / CHUNK_SIZE);
      const cy0 = Math.floor((pos.y - BUILDING_REACH) / CHUNK_SIZE);
      const cy1 = Math.floor((pos.y + BUILDING_REACH) / CHUNK_SIZE);
      for (let cy = cy0; cy <= cy1; cy += 1) for (let cx = cx0; cx <= cx1; cx += 1) this.markChunk(cx, cy);
    }
    this.pendingBuildings.clear();
  }

  /** The layer built for `key`, if it is still at `version`. */
  get(key: string, version: number): T | undefined {
    const hit = this.built.get(key);
    if (hit === undefined || hit.layer.version !== version) return undefined;
    this.used += 1;
    hit.used = this.used;
    if (pass8Switch.keysOff) {
      this.built.delete(key);
      this.built.set(key, hit);
    }
    return hit.layer;
  }

  /**
   * Keep a layer built for its key at its version, and as the latest of its `place` (the chunk and
   * level under one turn, light and view level: {@link layerPlace}), which {@link standIn} gives.
   */
  put(layer: T, place?: string): void {
    this.built.delete(layer.key);
    this.used += 1;
    this.built.set(layer.key, { layer, used: this.used });
    if (place !== undefined) {
      this.latest.set(place, layer);
      this.placeOf.set(layer.key, place);
    }
    if (this.built.size > LAYERS_KEPT) {
      const oldest = pass8Switch.keysOff ? this.built.keys().next().value : this.leastUsed();
      if (oldest !== undefined) this.forget(oldest);
    }
  }

  /** The key of the layer least recently asked for or kept. */
  private leastUsed(): string | undefined {
    let key: string | undefined;
    let least = Infinity;
    for (const [k, e] of this.built) {
      if (e.used >= least) continue;
      least = e.used;
      key = k;
    }
    return key;
  }

  /** The layer kept for `key` at whatever version, without touching its place in the queue. */
  peek(key: string): T | undefined {
    return this.built.get(key)?.layer;
  }

  /** The layer last built for a place under any key and version, while it is kept: drawn until the place's layer is built again. */
  standIn(place: string): T | undefined {
    return this.latest.get(place);
  }

  /** Forget which layer stands in for a place (a chunk whose layer was one for every light and is not any more). */
  dropPlace(place: string): void {
    this.latest.delete(place);
  }

  private forget(key: string): void {
    const layer = this.built.get(key)?.layer;
    this.built.delete(key);
    const place = this.placeOf.get(key);
    this.placeOf.delete(key);
    if (place !== undefined && layer !== undefined && this.latest.get(place) === layer) this.latest.delete(place);
  }

  /** Layers kept. */
  get size(): number {
    return this.built.size;
  }
}

/** The light of a layer that no light changes (no tile of it lies outdoors): it is one for them all. */
export const ANY_LIGHT = -1;

/**
 * Where a static layer lies, and in which light: the chunk column, the level, the turn, the light and
 * the view's level. Layers of one place differ only in what they show there (a tile changed, the
 * overlays), so one stands in for another while it is built. One in another light never does: a level
 * seen by day and opened at night would show its day (T-1832).
 */
export function layerPlace(cx: number, cy: number, level: number, turn: number, light: number, viewZ: number): string {
  return `${cx},${cy},${level},${turn},${light},${viewZ}`;
}

/** The key of a static layer but its overlays' part: its place. */
export const layerKey = layerPlace;
