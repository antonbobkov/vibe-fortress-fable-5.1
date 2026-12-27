/**
 * The fire light of the graphical map (23 § Graphical mode › The cut, the graphical map's light): a
 * warm pool round each fire; nothing is darkened by it (the underground is never darkened).
 *
 * - **Sources.** A built hearth, a built workshop that works with fire (tag `fire`), a burning
 *   candle stand or a built lantern (tag `light`), a pan of embers on its way to a new hearth (10's
 *   `embers`, by its carrier's tile), and a burning tile (05's `burningTiles`), what
 *   is built of a wood that shines (14's `glowing`) and the trees of the lanternwood grove (03's), each
 *   with its strength and reach ({@link ISO_FIRE_LIGHT}).
 * - **The pool.** From each source a flood over the tiles of its level, 8-connected, within its
 *   reach from the source's middle: the light falls smoothly from the source's strength to nothing
 *   at its reach. A wall (a `Wall` tile) or a door, a closed floodgate or a raised bridge stops it,
 *   and takes {@link ISO_FIRE_LIGHT_WALL} of the light of the tile before it (its faces onto the lit
 *   floor). Sources add as `1 − Π(1 − light)`. A tile's light is kept in whole parts of
 *   {@link ISO_FIRE_LIGHT_PARTS}.
 * - **What it does.** A tile's light is part of its lighting ({@link litSteps}, {@link warmth}):
 *   outdoors at night it lifts the night's steps ({@link ISO_FIRE_LIGHT_NIGHT_LIFT}); and every
 *   picture the tile's lighting dims is warmed by it (`Palette.lit`), by day outdoors only a share
 *   of it. The underground is never darkened, lit or not (T-1183's owner decision: option A). A
 *   floor is not warmed tile by tile: its light is blended across it from its corners
 *   ({@link floorCorners}) and laid over it in the fire's colour, so the pool falls off smoothly;
 *   outdoors at night its lift of the dark is blended so too ({@link nightVeil}).
 * - **The cache.** The light is worked out again only when what it hangs on may have changed: a
 *   building built, changed or removed, a floodgate or bridge moved, a tile a flood reached changed,
 *   a fire started, spread or gone out, a candle brought or burnt out (a job done, a day passed);
 *   the chunks whose tiles' light moved, and those beside such a tile, are marked for their level's layers to be built again
 *   (`LayerCache.markRedraw`). A still frame costs nothing.
 */

import { C } from '@core/components';
import { CHUNK_SIZE } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import {
  DIM_FACTOR,
  ISO_FIRE_LIGHT,
  ISO_FIRE_LIGHT_DAY,
  ISO_FIRE_LIGHT_NIGHT_LIFT,
  ISO_FIRE_LIGHT_PARTS,
  ISO_FIRE_LIGHT_WALL,
} from '../constants';
import { dressOf } from '../scene/dress';
import { type Shade, shadeOf } from './draw-list';
import { type Turn, worldDelta } from './projection';

/** The parts of 14's reader the light reads. */
interface BuildingsLike {
  byTag(tag: string): EntityId[];
  get(id: EntityId): { readonly state: string; readonly origin: TileIndex; readonly footprint: readonly TileIndex[] } | undefined;
  glowing?(): readonly EntityId[];
  pyresBurning?(): readonly EntityId[];
  standCandles?(id: EntityId): { readonly burning: string } | undefined;
  doorAt?(i: TileIndex): boolean;
  blocksSightAt?(i: TileIndex): boolean;
}

/** One source: the tiles it burns on, its strength and its reach. */
export interface LightSource {
  readonly seeds: readonly TileIndex[];
  readonly strength: number;
  readonly reach: number;
}

/** The events after which the light buildings may have changed: one built, changed or removed. */
const BUILDING_EVENTS: ReadonlySet<string> = new Set(['BuildingCompleted', 'BuildingRemoved', 'BuildingStateChanged']);

/** The events after which a candle stand may have lit or gone out (a candle brought by a haul, or burnt out on a day's turn). */
const CANDLE_EVENTS: ReadonlySet<string> = new Set(['JobCompleted', 'DayPassed']);

/** The events after which the burning tiles may have changed. */
const FIRE_EVENTS: ReadonlySet<string> = new Set(['FireStarted', 'FireSpread', 'FireOut']);

/** The events after which the lanternwood grove may have changed: made, or a tree of it felled or blown up. */
const GROVE_EVENTS: ReadonlySet<string> = new Set(['GroveLit', 'TreeFelled', 'Blasted']);

/** A light building found: its id, its seeds and its light, and whether it lights only while it burns a candle. */
interface Lamp {
  readonly id: EntityId;
  readonly source: LightSource;
  readonly candle: boolean;
}

/** The built light buildings, in a fixed order: hearths, fire workshops, candle stands and lanterns. */
function lamps(readers: ReaderSet): Lamp[] {
  const out: Lamp[] = [];
  if (!readers.has('14')) return out;
  const b = readers.of<BuildingsLike>('14');
  const seen = new Set<EntityId>();
  for (const [tag, light] of [['hearth', ISO_FIRE_LIGHT.hearth], ['fire', ISO_FIRE_LIGHT.workshop], ['light', ISO_FIRE_LIGHT.candle]] as const) {
    for (const id of b.byTag(tag)) {
      if (seen.has(id)) continue;
      seen.add(id);
      const v = b.get(id);
      if (v === undefined || v.state !== 'built') continue;
      out.push({ id, source: { seeds: v.footprint.length > 0 ? v.footprint : [v.origin], strength: light.strength, reach: light.reach }, candle: tag === 'light' && b.standCandles?.(id) !== undefined });
    }
  }
  // 14 § The pyre: one on fire (its `BuildingStateChanged` says when).
  for (const id of b.pyresBurning?.() ?? []) out.push({ id, source: { seeds: b.get(id)?.footprint ?? [], ...ISO_FIRE_LIGHT.pyre }, candle: false });
  // 10 § The harvest evening.
  for (const id of b.byTag('bonfire')) out.push({ id, source: { seeds: b.get(id)?.footprint ?? [], ...ISO_FIRE_LIGHT.harvest }, candle: false });
  // 14 § Candle stands and lanterns: what is built of a wood that shines.
  for (const id of b.glowing?.() ?? []) {
    const v = b.get(id);
    if (seen.has(id) || v === undefined) continue;
    out.push({ id, source: { seeds: v.footprint.length > 0 ? v.footprint : [v.origin], ...ISO_FIRE_LIGHT.glow }, candle: false });
  }
  return out;
}

/** Whether a candle stand burns a candle now. */
function burns(readers: ReaderSet, id: EntityId): boolean {
  return (readers.of<BuildingsLike>('14').standCandles?.(id)?.burning ?? '') !== '';
}

/** The burning tiles as sources. */
function fires(readers: ReaderSet): LightSource[] {
  if (!readers.has('05')) return [];
  const burning = readers.of<{ burningTiles?(): readonly TileIndex[] }>('05').burningTiles?.() ?? [];
  return burning.map((i) => ({ seeds: [i], strength: ISO_FIRE_LIGHT.burning.strength, reach: ISO_FIRE_LIGHT.burning.reach }));
}

/** 03 § The lanternwood grove: its standing trees as sources. */
function grove(readers: ReaderSet): LightSource[] {
  const trees = readers.has('03') ? readers.of<{ lanternGrove?(): readonly TileIndex[] }>('03').lanternGrove?.() ?? [] : [];
  return trees.map((i) => ({ seeds: [i], ...ISO_FIRE_LIGHT.grove }));
}

/** 14 § Carry the hearth: the tile a pan of embers is carried on now, or -1. */
function embersTile(readers: ReaderSet): TileIndex {
  const carrier = readers.has('10') ? readers.of<{ embers?(): { readonly carrierId: EntityId } | null }>('10').embers?.()?.carrierId ?? 0 : 0;
  const at = carrier === 0 ? undefined : readers.entities.get(carrier, C.Position);
  return at === undefined ? -1 : readers.map.index(at.x, at.y, at.z);
}

/**
 * The light sources of the world now, in a fixed order: hearths, fire workshops, candle stands (while
 * one burns a candle) and lanterns, burning tiles.
 */
export function lightSources(readers: ReaderSet): LightSource[] {
  return [...lamps(readers).filter((l) => !l.candle || burns(readers, l.id)).map((l) => l.source), ...fires(readers), ...grove(readers)];
}

/** What {@link lightParts} works out: each tile's light, and the tiles its floods reached (whose change may move it), by level. */
export interface LightLevels {
  readonly parts: Map<number, Uint8Array>;
  readonly reached: Map<number, Uint8Array>;
}

/** One source's flood: its level, the tiles it reached and its light on each. */
interface Flood {
  readonly z: number;
  readonly tiles: Int32Array;
  readonly light: Float32Array;
}

/** What stops the light at a tile: a wall, a door, a closed floodgate or raised bridge. */
function stopsOf(readers: ReaderSet): (i: TileIndex) => boolean {
  const map = readers.map;
  const b = readers.has('14') ? readers.of<BuildingsLike>('14') : null;
  return (i) => map.kindAt(i) === TileKind.Wall || (b !== null && ((b.doorAt?.(i) ?? false) || (b.blocksSightAt?.(i) ?? false)));
}

/** A source's flood over its level, 8-connected from its tiles, within its reach; null for a source with no tiles. */
function floodOf(readers: ReaderSet, s: LightSource, stops: (i: TileIndex) => boolean): Flood | null {
  const map = readers.map;
  const plane = map.w * map.h;
  const first = s.seeds[0];
  if (first === undefined) return null;
  const z = Math.floor(first / plane);
  let cx = 0;
  let cy = 0;
  for (const t of s.seeds) {
    cx += t % map.w;
    cy += Math.floor((t % plane) / map.w);
  }
  cx /= s.seeds.length;
  cy /= s.seeds.length;
  const best = new Map<TileIndex, number>();
  const queue: TileIndex[] = [];
  for (const t of s.seeds) {
    best.set(t, s.strength);
    queue.push(t);
  }
  for (let head = 0; head < queue.length; head += 1) {
    const t = queue[head] as TileIndex;
    const x = t % map.w;
    const y = Math.floor((t % plane) / map.w);
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (dx === 0 && dy === 0) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h) continue;
        const n = z * plane + ny * map.w + nx;
        if (best.has(n)) continue;
        const d = Math.max(0, Math.hypot(nx - cx, ny - cy) - 0.5);
        if (d > s.reach) continue;
        const f = 1 - d / s.reach;
        const l = s.strength * f * f * (3 - 2 * f);
        if (stops(n)) {
          best.set(n, l * ISO_FIRE_LIGHT_WALL);
          continue;
        }
        best.set(n, l);
        queue.push(n);
      }
    }
  }
  const tiles = new Int32Array(best.size);
  const light = new Float32Array(best.size);
  let k = 0;
  for (const [t, l] of best) {
    tiles[k] = t;
    light[k] = l;
    k += 1;
  }
  return { z, tiles, light };
}

/** The floods together: each tile's light in parts, `1 − Π(1 − l)`, and the tiles they reached, by level. */
function combine(floods: Iterable<Flood>, plane: number): LightLevels {
  const dark = new Map<number, Float32Array>();
  const reached = new Map<number, Uint8Array>();
  for (const f of floods) {
    let level = dark.get(f.z);
    let touched = reached.get(f.z);
    if (level === undefined || touched === undefined) {
      level = new Float32Array(plane).fill(1);
      touched = new Uint8Array(plane);
      dark.set(f.z, level);
      reached.set(f.z, touched);
    }
    const base = f.z * plane;
    for (let k = 0; k < f.tiles.length; k += 1) {
      const at = (f.tiles[k] as number) - base;
      level[at] = (level[at] as number) * (1 - (f.light[k] as number));
      touched[at] = 1;
    }
  }
  const parts = new Map<number, Uint8Array>();
  for (const [z, level] of dark) {
    const p = new Uint8Array(plane);
    for (let k = 0; k < plane; k += 1) p[k] = Math.round((1 - (level[k] as number)) * ISO_FIRE_LIGHT_PARTS);
    parts.set(z, p);
  }
  return { parts, reached };
}

/**
 * Each tile's light on the levels the sources burn on, in parts of {@link ISO_FIRE_LIGHT_PARTS}: by
 * level, a part per tile of the level (`y * w + x`); and the tiles the floods reached, stopped or not.
 */
export function lightParts(readers: ReaderSet, sources: readonly LightSource[]): LightLevels {
  const stops = stopsOf(readers);
  const floods: Flood[] = [];
  for (const s of sources) {
    const f = floodOf(readers, s, stops);
    if (f !== null) floods.push(f);
  }
  return combine(floods, readers.map.w * readers.map.h);
}

/** A source as text: its tiles, strength and reach (the key of its flood). */
const keyOf = (s: LightSource): string => `${s.seeds.join(',')}:${s.strength}:${s.reach}`;

/**
 * How a tile is lit: as the outdoors (an outdoor tile, a cut top under one), underground (neither it
 * nor a tile beside it on its level outdoor, and not a block under the open sky), or neither (a hill,
 * a cave's mouth: not darkened, not shaded).
 */
export enum Lit {
  Outdoor = 0,
  Underground = 1,
  Exposed = 2,
}

/**
 * A tile's lighting steps with its fire light of `part` parts: outdoors, the outdoors' steps this
 * frame (`sky`: night, gloom, fog) lifted by {@link ISO_FIRE_LIGHT_NIGHT_LIFT} of its light, in
 * sixteenths of a step; else (underground, or neither) none: the underground is never darkened.
 */
export function litSteps(sky: number, lit: Lit, part: number): number {
  if (lit !== Lit.Outdoor || sky <= 0) return 0;
  return Math.round(sky * (1 - ISO_FIRE_LIGHT_NIGHT_LIFT * (part / ISO_FIRE_LIGHT_PARTS)) * 16) / 16;
}

/**
 * An outdoor floor's lift of the night, blended across it from its corners (T-1304), as its warmth
 * is (`floorCorners`): the floor drawn at the steps of its brightest corner (in sixteenths of a step,
 * as {@link litSteps}), and a veil of black laid over it from the corners, each corner's share the
 * dimming the steps of its own light leave over those, `1 − DIM_FACTOR^(s − lo)`. A multiply, so the
 * floor keeps its colours and grain, and the dark falls off smoothly toward the pool's edge, not tile
 * by tile. `parts` are the corners' light (`floorCorners`, as drawn: top, right, bottom, left). The
 * floor's steps are its brightest corner's in whole sixteenths, rounded down; the veil null where it
 * is too faint to draw (an even light); null with no night (`sky` 0).
 */
export function nightVeil(sky: number, parts: readonly number[]): { steps: number; veil: Shade | null } | null {
  if (sky <= 0) return null;
  const at = (k: number): number => sky * (1 - ISO_FIRE_LIGHT_NIGHT_LIFT * ((parts[k] as number) / ISO_FIRE_LIGHT_PARTS));
  const s0 = at(0);
  const s1 = at(1);
  const s2 = at(2);
  const s3 = at(3);
  const lo = Math.floor(Math.min(s0, s1, s2, s3) * 16) / 16;
  // Each share against the steps drawn, so the brightest corner's sixteenth rounded away is in its veil too.
  const share = (s: number): number => Math.max(0, 1 - DIM_FACTOR ** (s - lo));
  return { steps: lo, veil: shadeOf(share(s0), share(s1), share(s2), share(s3)) };
}

/** How warm a tile's pictures are drawn, in parts: its light, but under a clear day's sky (not underground) only {@link ISO_FIRE_LIGHT_DAY} of it. */
export function warmth(sky: number, lit: Lit, part: number): number {
  return lit !== Lit.Underground && sky === 0 ? Math.round(part * ISO_FIRE_LIGHT_DAY) : part;
}

/** What the light marks when a tile's light moves: its chunk's layers on its level. */
export interface LightMarks {
  readonly cols: number;
  markRedraw(cx: number, cy: number, z: number): void;
}

const NO_LIGHTS: readonly LightSource[] = [];

/** One renderer's fire light: each tile's part, worked out again only after the events that may move it. */
export class FireLight {
  private map: unknown = null;
  /** What may have changed since the light was worked out: the light buildings, a candle's burning, the burning tiles, what stops the light. */
  private staleLamps = true;
  private staleCandles = true;
  private staleFires = true;
  private staleGrove = true;
  private staleStops = true;
  private lamps: Lamp[] = [];
  private lit: LightSource[] = [];
  private fires: LightSource[] = [];
  private grove: LightSource[] = [];
  /** 14 § Carry the hearth: the tile the pan of embers was on when last looked, or -1; it moves with its carrier. */
  private embers: TileIndex = -1;
  /** The lights of a tale's place (`scene/dress.ts`). */
  private dressed: readonly LightSource[] = NO_LIGHTS;
  /** The sources the light was last worked out from, as text. */
  private sourcesKey = '';
  private levels: LightLevels = { parts: new Map(), reached: new Map() };
  private plane = 0;
  /** Each source's flood, by its key, kept while nothing it reached changed. */
  private floods = new Map<string, Flood>();
  /** The tiles changed since the light was worked out, within a flood's reach; whether every flood is stale (a door, a floodgate or a bridge may have moved). */
  private readonly changed = new Set<TileIndex>();
  private allStale = true;

  /** The events of a batch: any that may move a light makes it looked at again at the next frame. */
  onEvents(events: readonly GameEvent[]): void {
    for (const e of events) {
      const t = e.type;
      if (BUILDING_EVENTS.has(t)) {
        this.staleLamps = true;
        // A door built or gone, a floodgate or bridge moved.
        this.staleStops = true;
        this.allStale = true;
      } else if (CANDLE_EVENTS.has(t)) this.staleCandles = true;
      else if (FIRE_EVENTS.has(t)) this.staleFires = true;
      else if (GROVE_EVENTS.has(t)) this.staleGrove = true;
      else if (t === 'MechanismToggled') {
        this.staleStops = true;
        this.allStale = true;
      } else if (t === 'TilesChanged') this.reaches(e['tiles']);
    }
  }

  /** The tiles an event names that lie where a light's flood reached, kept for their floods to be flooded again. */
  private reaches(tiles: unknown): void {
    if (this.allStale || !Array.isArray(tiles) || this.levels.reached.size === 0 || this.plane === 0) return;
    for (const i of tiles as number[]) {
      const z = Math.floor(i / this.plane);
      if (this.levels.reached.get(z)?.[i - z * this.plane] !== 1) continue;
      this.changed.add(i);
      this.staleStops = true;
    }
  }

  /** Worked out afresh at the next frame (a new map, every layer forgotten). */
  reset(): void {
    this.map = null;
    this.staleLamps = true;
    this.staleCandles = true;
    this.staleFires = true;
    this.staleGrove = true;
    this.staleStops = true;
    this.lamps = [];
    this.lit = [];
    this.fires = [];
    this.grove = [];
    this.dressed = NO_LIGHTS;
    this.sourcesKey = '';
    this.levels = { parts: new Map(), reached: new Map() };
    this.floods.clear();
    this.changed.clear();
    this.allStale = true;
  }

  /**
   * Once a frame, before the layers are looked up: when the light may have moved, the sources found
   * again, and when they or what stops their light changed, the light worked out again and the
   * chunks whose tiles' light moved marked.
   */
  update(readers: ReaderSet, marks: LightMarks): void {
    if (this.map !== readers.map) {
      this.reset();
      this.map = readers.map;
    }
    const map = readers.map;
    this.plane = map.w * map.h;
    const embers = embersTile(readers);
    const moved = embers !== this.embers;
    this.embers = embers;
    const dressed = dressOf(readers)?.lights() ?? NO_LIGHTS;
    if (dressed !== this.dressed) {
      this.dressed = dressed;
      this.staleFires = true;
    }
    if (!this.staleLamps && !this.staleCandles && !this.staleFires && !this.staleGrove && !this.staleStops && !moved) return;
    if (this.staleLamps) this.lamps = lamps(readers);
    if (this.staleLamps || this.staleCandles) this.lit = this.lamps.filter((l) => !l.candle || burns(readers, l.id)).map((l) => l.source);
    if (this.staleFires) this.fires = fires(readers);
    if (this.staleGrove) this.grove = grove(readers);
    const stops = this.staleStops;
    this.staleLamps = false;
    this.staleCandles = false;
    this.staleFires = false;
    this.staleGrove = false;
    this.staleStops = false;
    const sources = [...this.lit, ...this.fires, ...this.grove, ...this.dressed, ...(embers < 0 ? [] : [{ seeds: [embers], ...ISO_FIRE_LIGHT.embers }])];
    const keys = sources.map(keyOf);
    const key = keys.join(';');
    if (key === this.sourcesKey && !stops) return;
    this.sourcesKey = key;
    // The floods kept are those of the sources still burning that reached none of the tiles changed.
    if (this.allStale) this.floods.clear();
    else if (this.changed.size > 0) {
      for (const [k, f] of this.floods) {
        for (const t of f.tiles) {
          if (!this.changed.has(t)) continue;
          this.floods.delete(k);
          break;
        }
      }
    }
    this.allStale = false;
    this.changed.clear();
    const stop = stopsOf(readers);
    const kept = new Map<string, Flood>();
    for (let n = 0; n < sources.length; n += 1) {
      const k = keys[n] as string;
      if (kept.has(k)) continue;
      const f = this.floods.get(k) ?? floodOf(readers, sources[n] as LightSource, stop);
      if (f !== null) kept.set(k, f);
    }
    this.floods = kept;
    const next = combine(kept.values(), map.w * map.h);
    const plane = this.plane;
    const was = this.levels.parts;
    for (const z of new Set([...was.keys(), ...next.parts.keys()])) {
      const a = was.get(z);
      const b = next.parts.get(z);
      const marked = new Set<number>();
      for (let k = 0; k < plane; k += 1) {
        if ((a?.[k] ?? 0) === (b?.[k] ?? 0)) continue;
        // Its chunk's, and those of the tiles beside it, whose floors' corners blend its light.
        const x = k % map.w;
        const y = Math.floor(k / map.w);
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h) continue;
            const cx = Math.floor(nx / CHUNK_SIZE);
            const cy = Math.floor(ny / CHUNK_SIZE);
            const c = cy * marks.cols + cx;
            if (marked.has(c)) continue;
            marked.add(c);
            marks.markRedraw(cx, cy, z);
          }
        }
      }
    }
    this.levels = next;
  }

  /** A tile's fire light, in parts of {@link ISO_FIRE_LIGHT_PARTS}; `plane` is the map's tiles a level. */
  at(i: TileIndex, plane: number): number {
    const parts = this.levels.parts;
    if (parts.size === 0) return 0;
    const z = Math.floor(i / plane);
    return parts.get(z)?.[i - z * plane] ?? 0;
  }

  /**
   * The fire light at a floor tile's four corners under a turn (top, right, bottom, left as drawn),
   * in parts, into `out`: at each the mean of the light of the four tiles round it, leaving out walls
   * and the map's edge ({@link floorCorners}). False, with `out` untouched, when no tile round it is
   * lit.
   */
  corners(map: MapLike, x: number, y: number, z: number, turn: Turn, out: number[]): boolean {
    const level = this.levels.parts.get(z);
    if (level === undefined) return false;
    return floorCorners(map, level, x, y, z, turn, out);
  }
}

/** The parts of the map {@link floorCorners} reads. */
export interface MapLike {
  readonly w: number;
  readonly h: number;
  kindAt(i: TileIndex): TileKind;
}

/**
 * A floor tile's fire light at its four corners under a turn (top, right, bottom, left as drawn), in
 * parts, into `out`, from its level's light (`level`, a part per tile, `y * w + x`): at each corner
 * the mean of the four tiles round it, a wall's (its faces' light) and the map's edge left out, so
 * the light runs smoothly over a floor and its edge stays as bright as the floor beside it. False,
 * with `out` untouched, when no tile round it is lit.
 */
export function floorCorners(map: MapLike, level: Uint8Array, x: number, y: number, z: number, turn: Turn, out: number[]): boolean {
  // The light of the 3 × 3 view tiles round it (−1 … +1 along u and v), a wall's or one off the map as −1.
  const steps = RING_STEPS[turn] as Int8Array;
  let any = false;
  for (let k = 0; k < 9; k += 1) {
    const nx = x + (steps[k * 2] as number);
    const ny = y + (steps[k * 2 + 1] as number);
    let l = -1;
    if (nx >= 0 && ny >= 0 && nx < map.w && ny < map.h && map.kindAt((z * map.h + ny) * map.w + nx) !== TileKind.Wall) {
      l = level[ny * map.w + nx] as number;
      if (l > 0) any = true;
    }
    ring[k] = l;
  }
  if (!any) return false;
  out[0] = cornerOfRing(0, 0);
  out[1] = cornerOfRing(1, 0);
  out[2] = cornerOfRing(1, 1);
  out[3] = cornerOfRing(0, 1);
  return true;
}

/** The light of the 3 × 3 view tiles round the floor {@link floorCorners} reads, −1 for none (u along, then v). */
const ring = new Float64Array(9);

/** By turn, the world steps to the 3 × 3 view tiles round a tile (−1 … +1 along u, then v), x and y each. */
const RING_STEPS: readonly Int8Array[] = ([0, 1, 2, 3] as const).map((turn) => {
  const out = new Int8Array(18);
  for (let b = 0; b < 3; b += 1) {
    for (let a = 0; a < 3; a += 1) {
      const d = worldDelta(a - 1, b - 1, turn);
      out[(b * 3 + a) * 2] = d.dx;
      out[(b * 3 + a) * 2 + 1] = d.dy;
    }
  }
  return out;
});

/** The corner `(a, b)` (0 or 1 along u and v) of the floor in the ring's middle: the mean of the tiles a − 1 … a, b − 1 … b of it that have light to give. */
function cornerOfRing(a: number, b: number): number {
  let sum = 0;
  let n = 0;
  for (let q = b; q <= b + 1; q += 1) {
    for (let p = a; p <= a + 1; p += 1) {
      const l = ring[q * 3 + p] as number;
      if (l < 0) continue;
      sum += l;
      n += 1;
    }
  }
  return n === 0 ? 0 : sum / n;
}
