/**
 * The snow's coming and going staggered on the graphical map (23 § Graphical mode › Terrain
 * pictures). 06 covers and melts snow by chunk, every exposed tile of a chunk in the same tick
 * (`SnowCoverChanged { chunks }`, with 03's `TilesChanged` naming the tiles in the same batch);
 * drawn at once, a 16 × 16 block of ground would turn white, or green, in one frame. So the
 * renderer remembers, for each chunk it hears change, the tick it changed and each changed tile's
 * old snow, and for `ISO_SNOW_STAGGER_TICKS` after it a tile draws its old snow until its own stage:
 * one of `ISO_SNOW_STAGGER_STAGES`, picked by a hash of its place, the last at the window's end.
 *
 * - **Which tiles.** Of a chunk 06 covered, the tiles 03 changed in that tick that are snowed now
 *   (they had none); of one it melted, the tiles 03 changed in that tick (they had snow).
 * - **Builds.** The chunk's layer on its level is built again whole at each stage's tick (a dirty
 *   poll that reads the calendar's tick, `DirtyMarks.redraw`), and the layer across a chunk edge on
 *   which a tile of that stage lies (its feathered snow edge reaches over it): never every frame.
 * - **Memory.** The renderer's, by its scene, and not saved: a fresh renderer (a load, a screenshot,
 *   a golden) has heard nothing and draws the snow as it lies. Presentation only: 06 and glyph mode
 *   do not change.
 */

import { CHUNK_SIZE } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileFlag } from '@core/map3d';
import type { MapReader } from '@core/readers';
import type { TileIndex } from '@core/types';
import { ISO_SNOW_STAGGER_STAGES, ISO_SNOW_STAGGER_TICKS } from '../constants';
import type { SceneLayers } from '../scene/scene';
import { SceneTerrainFlag, type SceneTerrain } from '../scene/types';
import { registerDirtyPoll } from './layer-cache';
import { registerEventRule } from './layer-events';

/** A tile whose snow is staggered: the snow it had, and the tick it takes its new snow. */
interface Pending {
  readonly snowed: boolean;
  readonly at: number;
}

/**
 * A chunk heard to change: its place, the tick it changed, and per stage (from 1) the chunk edges
 * a tile of that stage lies on (bits: −x, +x, −y, +y), whose neighbours' layers are built again too.
 */
interface Change {
  readonly cx: number;
  readonly cy: number;
  readonly z: number;
  readonly tick: number;
  readonly edges: readonly number[];
  /** The stages whose tick a frame has come to: their layers are marked. */
  done: number;
}

/** One renderer's memory: the map heard on, the staggered tiles and the chunks changed. */
interface Stagger {
  map: MapReader | null;
  readonly tiles: Map<TileIndex, Pending>;
  readonly changes: Change[];
}

const staggers = new WeakMap<object, Stagger>();

function staggerOf(owner: object): Stagger {
  let s = staggers.get(owner);
  if (s === undefined) {
    s = { map: null, tiles: new Map(), changes: [] };
    staggers.set(owner, s);
  }
  return s;
}

/** A tile's stage, 1 … ISO_SNOW_STAGGER_STAGES, by a hash of its place. */
export function snowStage(x: number, y: number, z: number): number {
  let h = Math.imul(x + 1, 0x27d4eb2d) ^ Math.imul(y + 1, 0x165667b1) ^ Math.imul(z + 1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  return 1 + ((h >>> 0) % ISO_SNOW_STAGGER_STAGES);
}

/** The tick a tile of `stage` takes its new snow, for a chunk changed at `tick`. */
export function stageTick(tick: number, stage: number): number {
  return tick + Math.round((stage * ISO_SNOW_STAGGER_TICKS) / ISO_SNOW_STAGGER_STAGES);
}

/** The edges of a chunk a tile lies on: bits −x, +x, −y, +y. */
function edgesOf(x: number, y: number, map: MapReader): number {
  const lx = x % CHUNK_SIZE;
  const ly = y % CHUNK_SIZE;
  return (lx === 0 ? 1 : 0) | (lx === CHUNK_SIZE - 1 || x === map.w - 1 ? 2 : 0) | (ly === 0 ? 4 : 0) | (ly === CHUNK_SIZE - 1 || y === map.h - 1 ? 8 : 0);
}

/** Hear 06's snow changes: each changed tile's old snow, and its chunk's stages. */
export function hearSnow(scene: SceneLayers, events: readonly GameEvent[]): void {
  let chunks: readonly number[] | null = null;
  for (const e of events) if (e.type === 'SnowCoverChanged' && Array.isArray(e['chunks'])) chunks = [...(chunks ?? []), ...(e['chunks'] as number[])];
  if (chunks === null) return;
  const readers = scene.readers;
  // Before the first frame nothing is drawn: the snow is drawn as it lies.
  if (readers === null) return;
  const map = readers.map;
  const st = staggerOf(scene);
  if (st.map !== map) {
    st.map = map;
    st.tiles.clear();
    st.changes.length = 0;
  }
  const tick = readers.calendar.tick;
  // What has settled is forgotten; a chunk only once a frame has marked its last stage. At eight ticks a frame
  // the next hour's snow may be heard with no frame since then, and with the glyph map up there is none for days.
  for (const [i, p] of st.tiles) if (p.at <= tick) st.tiles.delete(i);
  for (let n = st.changes.length - 1; n >= 0; n -= 1) if ((st.changes[n] as Change).done === ISO_SNOW_STAGGER_STAGES) st.changes.splice(n, 1);
  const changed = new Set<TileIndex>();
  for (const e of events) if (e.type === 'TilesChanged' && Array.isArray(e['tiles'])) for (const i of e['tiles'] as number[]) changed.add(i);
  const cols = Math.ceil(map.w / CHUNK_SIZE);
  const perLevel = cols * Math.ceil(map.h / CHUNK_SIZE);
  for (const c of new Set(chunks)) {
    const z = Math.floor(c / perLevel);
    const cx = (c % perLevel) % cols;
    const cy = Math.floor((c % perLevel) / cols);
    const tiles: TileIndex[] = [];
    let covered = false;
    for (let y = cy * CHUNK_SIZE; y < Math.min(map.h, (cy + 1) * CHUNK_SIZE); y += 1) {
      for (let x = cx * CHUNK_SIZE; x < Math.min(map.w, (cx + 1) * CHUNK_SIZE); x += 1) {
        const i = map.index(x, y, z);
        if (!changed.has(i)) continue;
        tiles.push(i);
        if ((map.flagsAt(i) & TileFlag.Snow) !== 0) covered = true;
      }
    }
    const edges = new Array<number>(ISO_SNOW_STAGGER_STAGES + 1).fill(0);
    for (const i of tiles) {
      const snowed = (map.flagsAt(i) & TileFlag.Snow) !== 0;
      // Covered: the tiles snowed now had none; melted: every tile changed had snow.
      if (covered && !snowed) continue;
      const x = i % map.w;
      const y = Math.floor(i / map.w) % map.h;
      const stage = snowStage(x, y, z);
      st.tiles.set(i, { snowed: !covered, at: stageTick(tick, stage) });
      edges[stage] = (edges[stage] as number) | edgesOf(x, y, map);
    }
    // One change a chunk: what an earlier one still owes the chunks beside it is owed with this one's first stage.
    const old = st.changes.findIndex((ch) => ch.cx === cx && ch.cy === cy && ch.z === z);
    if (old >= 0) for (const e of (st.changes.splice(old, 1)[0] as Change).edges) edges[1] = (edges[1] as number) | e;
    st.changes.push({ cx, cy, z, tick, edges, done: 0 });
  }
}

registerEventRule(hearSnow);

/**
 * At each stage's tick, the changed chunks' layers on their level built again whole, and those
 * across the edges a tile of that stage lies on. A scene has one cache, which marks each stage once.
 */
registerDirtyPoll((owner) => {
  return (readers, marks) => {
    if (owner === null) return;
    const st = staggers.get(owner);
    if (st === undefined || st.changes.length === 0 || st.map !== readers.map) return;
    const tick = readers.calendar.tick;
    for (const ch of st.changes) {
      const { done } = ch;
      let stage = done;
      while (stage < ISO_SNOW_STAGGER_STAGES && stageTick(ch.tick, stage + 1) <= tick) stage += 1;
      if (stage === done) continue;
      ch.done = stage;
      marks.redraw(ch.cx, ch.cy, ch.z);
      let edges = 0;
      for (let s = done + 1; s <= stage; s += 1) edges |= ch.edges[s] as number;
      if ((edges & 1) !== 0) marks.redraw(ch.cx - 1, ch.cy, ch.z);
      if ((edges & 2) !== 0) marks.redraw(ch.cx + 1, ch.cy, ch.z);
      if ((edges & 4) !== 0) marks.redraw(ch.cx, ch.cy - 1, ch.z);
      if ((edges & 8) !== 0) marks.redraw(ch.cx, ch.cy + 1, ch.z);
    }
  };
});

/** The snow a tile shows now: its old snow until its stage's tick, else null (as it lies). */
function pendingSnow(scene: SceneLayers, map: MapReader, i: TileIndex, tick: number): boolean | null {
  const st = staggers.get(scene);
  if (st === undefined || st.map !== map || st.tiles.size === 0) return null;
  const p = st.tiles.get(i);
  return p === undefined || p.at <= tick ? null : p.snowed;
}

/** A tile's 03 flags with the snow it shows now (`TileFlag.Snow`). */
export function shownTileFlags(scene: SceneLayers, map: MapReader, i: TileIndex, tick: number, flags: number): number {
  const snowed = pendingSnow(scene, map, i, tick);
  if (snowed === null) return flags;
  return snowed ? flags | TileFlag.Snow : flags & ~TileFlag.Snow;
}

/** A tile's terrain with the snow it shows now (`SceneTerrainFlag.Snow`): the same record unless it is staggered. */
export function shownTerrain(scene: SceneLayers, map: MapReader, i: TileIndex, tick: number, t: SceneTerrain): SceneTerrain {
  const snowed = pendingSnow(scene, map, i, tick);
  if (snowed === null || snowed === ((t.flags & SceneTerrainFlag.Snow) !== 0)) return t;
  return { ...t, flags: snowed ? t.flags | SceneTerrainFlag.Snow : t.flags & ~SceneTerrainFlag.Snow };
}

/** The tiles a renderer's scene draws with staggered snow, with the snow they had and their tick (for the tests). */
export function staggeredSnow(scene: SceneLayers): ReadonlyMap<TileIndex, { readonly snowed: boolean; readonly at: number }> {
  return staggers.get(scene)?.tiles ?? new Map();
}
