/**
 * The graphical map's renderer: the scene and the camera to a draw list (23 § Graphical mode ›
 * The cut, Draw order, Performance; `01-architecture/graphical-mode.md` § Draw lists and backends).
 *
 * `IsoRenderer.build(frame)` lists the levels the cut draws, bottom to top. Per level: the static
 * layers, two per chunk column in view (built by the layer files' static pass and kept in the
 * {@link LayerCache} until the chunk is render-dirty): every chunk's flat pictures, then every
 * chunk's standing ones. Then the moving pass over the tiles the cut shows, sorted in painter's
 * order, with the standing static pictures drawn after each moving picture that overlap it drawn
 * again in their own places in that order, within its box. Last, the marks.
 *
 * The layers are the files of `layers/`, one per kind of picture, called per tile in 23's
 * within-tile order: terrain, fluids, overlays (on the ground), items, buildings, plants, then
 * creatures, effects and weather in the moving pass. Each file owns one function with the
 * {@link TileLayerFn} signature, so a content task fills its file and touches nothing else.
 */

import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import { CHUNK_SIZE } from '@core/constants';
import type { TileIndex } from '@core/types';
import { ISO_FRAME_MS, ISO_LAYER_BUILD_OPS_PER_FRAME, ISO_LAYER_REDRAWS_PER_FRAME } from '../constants';
import type { MapMark } from '../map-marks';
import type { Palette, Rgb } from '../palette';
import { SceneLayers } from '../scene/scene';
import type { SceneView } from '../scene/types';
import type { FrameRef, ResolvedSprite, SpriteAtlas } from '../sprites/atlas';
import type { SpriteKey } from '../sprites/keys';
import { SurfaceVariety } from '../surface';
import type { IsoCamera } from './camera';
import { CUT_BLOCK, CUT_SEEN, IsoCut, levelsDrawn, type CutMap } from './cut';
import { boundsOf, opBounds, sameOp, type Bounds, type DrawLayer, type DrawList, type DrawLevel, type DrawOp } from './draw-list';
import { layerKey, LayerCache, layerPlace } from './layer-cache';
import { layerEvents } from './layer-events';
import { drawBuildings } from './layers/buildings';
import { creatureTiles, drawCreatures } from './layers/creatures';
import { drawEffects, drawStains, effectTiles } from './layers/effects';
import { drawFluids } from './layers/fluids';
import { drawItems, drawItemsOver, movingItemTiles } from './layers/items';
import { drawMarks } from './layers/marks';
import { drawOverlays, overlayKey } from './layers/overlays';
import { drawPlants } from './layers/plants';
import { drawTerrain } from './layers/terrain';
import { drawWeather, weatherTiles } from './layers/weather';
import { DrawOrder, REACH_SIDE_PX, REACH_UP_LEVELS, REDRAW_REACH, TileLayer } from './order';
import { viewDelta, type IsoProjection, type Turn } from './projection';

/** What the painter hands the renderer each frame. */
export interface IsoFrame {
  readonly readers: ReaderSet;
  /** 23's `ViewState`: the overlays, the selected zone, the clock, Reduced motion. */
  readonly view: SceneView;
  /** Placed, sized and turned for this frame. */
  readonly camera: IsoCamera;
  readonly marks: readonly MapMark[];
  /** The presentation clock in ms; 0 with Reduced motion. */
  readonly animMs: number;
}

/** The pass a layer is called in: the static pictures of a chunk's layer, or the moving ones of the frame. */
export type LayerPass = 'static' | 'moving';

/** One tile as the layers see it. */
export interface LayerTile {
  /** The world tile and its level. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** The view tile under the frame's turn. */
  readonly u: number;
  readonly v: number;
  readonly i: TileIndex;
  /** What the cut draws of it (`cut.ts`'s `CUT_*` bits); never 0. */
  readonly mask: number;
  /** World px of the tile's top centre on its floor plane: where a picture's anchor goes. */
  readonly sx: number;
  readonly sy: number;
  /** Its lighting steps (night and fog outdoors), each a `DIM_FACTOR`. */
  readonly steps: number;
}

/** How a sprite is drawn. */
export interface SpriteOptions {
  /** The animation; a sprite without it shows its `idle` or first. */
  readonly anim?: string;
  /** The frame of the animation: a texture variant (taken modulo the animation's frames). */
  readonly variant?: number;
  /** The time on the animation's clock, ms, for an animated sprite (instead of `variant`). */
  readonly tMs?: number;
  /** 0 … 3: +u, +v, −u, −v. */
  readonly facing?: number;
  /** The colour a `material` or `species` sprite is tinted by; a glyph fallback's row colour wins. */
  readonly tint?: Rgb;
  readonly alpha?: number;
  /** Lighting steps to dim it by; the tile's by default. */
  readonly steps?: number;
}

/** What a layer draws with. */
export interface LayerContext {
  readonly scene: SceneLayers;
  readonly readers: ReaderSet;
  readonly registry: Registry;
  readonly palette: Palette;
  readonly atlas: SpriteAtlas;
  readonly surface: SurfaceVariety;
  readonly projection: IsoProjection;
  readonly turn: Turn;
  /** The view's level and the lowest level the cut draws. */
  readonly viewZ: number;
  readonly fromZ: number;
  readonly animMs: number;
  readonly reducedMotion: boolean;
  /** The palette colour of a material, by registry index. */
  materialColor(index: number): Rgb;
  /** Whether a key has art of its own (not only a glyph fallback). */
  hasArt(key: SpriteKey): boolean;
  /** A sprite with its anchor at world px `(x, y)`, lit as `tile` is. */
  sprite(tile: LayerTile, key: SpriteKey, x: number, y: number, options?: SpriteOptions): void;
  /** An op as it is. */
  push(op: DrawOp): void;
  /**
   * Whether the static ops pushed from now on lie flat on the tile's floor (a floor, the ground
   * under a plant, the sky): the renderer draws every flat picture of a level before its standing
   * ones, so nothing standing is cut by a floor in front of it (23 › Draw order).
   */
  flat(on: boolean): void;
  /**
   * In the static pass: the tile being built has pictures of this layer that the moving pass draws,
   * so a layer that gates its moving pass by these marks (`'marked'` in `MOVING_LAYERS`) is called
   * there. A mark holds while the layer is cached, so a layer marks only what changes with a
   * render-dirty mark of its chunk.
   */
  moving?(): void;
}

/** One map layer: called once per tile the cut shows, in each pass. */
export type TileLayerFn = (ctx: LayerContext, tile: LayerTile, pass: LayerPass) => void;

/** Tiles, by index (any level). */
export interface TileSet {
  has(i: TileIndex): boolean;
}

/**
 * Where a moving layer may draw this frame: every tile it would draw on (more is allowed, fewer is
 * not), or null for any tile. Called once a frame, before the moving pass, so a layer with memory
 * starts its frame here; the moving pass then calls the layer on those of the cut's tiles alone.
 */
export type MovingTilesFn = (ctx: LayerContext) => TileSet | null;

/**
 * Where the items that lie over their tile's plant stand in the tile's order: after the plant (and
 * a crop), before the creatures (23 › Items). Items on a building's tile keep their place before it.
 */
const ITEMS_OVER = TileLayer.Plant + 0.75;

/** The static layers in 23's within-tile order, with their place in it. */
const STATIC_LAYERS: readonly (readonly [number, TileLayerFn])[] = [
  [TileLayer.Terrain, drawTerrain],
  [TileLayer.Fluid, drawFluids],
  [TileLayer.Overlay, drawOverlays],
  [TileLayer.Item, drawItems],
  [TileLayer.Building, drawBuildings],
  [TileLayer.Plant, drawPlants],
  [ITEMS_OVER, drawItemsOver],
];

/**
 * The moving pass, in the same order (a layer of both passes is called in each), each with where it
 * may draw; a layer without one is called on every tile the cut shows.
 */
const MOVING_LAYERS: readonly (readonly [number, TileLayerFn, MovingTilesFn | 'marked' | null])[] = [
  [TileLayer.Fluid, drawFluids, null],
  [TileLayer.Overlay, drawOverlays, null],
  [TileLayer.Overlay, drawStains, effectTiles],
  [TileLayer.Item, drawItems, movingItemTiles],
  [TileLayer.Building, drawBuildings, 'marked'],
  [TileLayer.Plant, drawPlants, null],
  [TileLayer.Creature, drawCreatures, creatureTiles],
  [TileLayer.Projectile, drawEffects, effectTiles],
  [TileLayer.Effect, drawWeather, weatherTiles],
];

/** A standing static op, its place in its tile's order (the layer that drew it), and what it paints in world px. */
interface StandingOp {
  readonly place: number;
  readonly op: DrawOp;
  readonly bounds: Bounds;
}

/**
 * What the cache keeps of a built static layer: its flat pictures and its standing ones as two
 * layers, the tiles the cut shows in it, and its standing ops by tile.
 */
interface BuiltLayer {
  readonly key: string;
  readonly version: number;
  /** The chunk column, `cy * cols + cx`. */
  readonly chunk: number;
  readonly flat: DrawLayer;
  readonly layer: DrawLayer;
  readonly tiles: readonly LayerTile[];
  readonly standing: ReadonlyMap<TileIndex, readonly StandingOp[]>;
  /** The tiles its static pass marked as having moving pictures (`LayerContext.moving`). */
  readonly marked: ReadonlySet<TileIndex>;
}

export interface IsoRendererOptions {
  readonly registry: Registry;
  readonly palette: Palette;
  readonly atlas: SpriteAtlas;
  /** The moving pass calls every layer on every tile the cut shows, as if none said where it draws (the tests' reference). */
  readonly everyTile?: boolean;
}

/** A chunk's layer of a level in the frame: its key and version, how far its middle lies from the view's, and the layer drawn. */
interface Slot {
  readonly cx: number;
  readonly cy: number;
  readonly k: number;
  readonly key: string;
  readonly version: number;
  readonly distance: number;
  layer: BuiltLayer | undefined;
}

/** A tile with moving pictures: its view tile, the first place in its order they take, and the box they paint, world px. */
interface Mover {
  readonly u: number;
  readonly v: number;
  readonly first: number;
  readonly box: Bounds;
}

/** Each frame's opaque pixels' box, relative to its top left, by atlas and frame id. */
const inkOf = new WeakMap<SpriteAtlas, Map<number, Bounds>>();

/** What an op paints, world px: a sprite's opaque pixels' box, else its bounds. */
function inkBounds(atlas: SpriteAtlas, op: DrawOp): Bounds {
  if (op.kind !== 'sprite') return opBounds(op);
  const f = op.frame;
  let byFrame = inkOf.get(atlas);
  if (byFrame === undefined) {
    byFrame = new Map();
    inkOf.set(atlas, byFrame);
  }
  let ink = byFrame.get(f.id);
  if (ink === undefined) {
    const px = atlas.pixels(f);
    let x0 = px.width;
    let y0 = px.height;
    let x1 = 0;
    let y1 = 0;
    for (let y = 0; y < px.height; y += 1) {
      for (let x = 0; x < px.width; x += 1) {
        if ((px.data[(y * px.width + x) * 4 + 3] as number) === 0) continue;
        if (x < x0) x0 = x;
        if (y < y0) y0 = y;
        if (x + 1 > x1) x1 = x + 1;
        if (y + 1 > y1) y1 = y + 1;
      }
    }
    ink = { x0, y0, x1, y1 };
    byFrame.set(f.id, ink);
  }
  const left = op.x - f.anchor.x;
  const top = op.y - f.anchor.y;
  return { x0: left + ink.x0, y0: top + ink.y0, x1: left + ink.x1, y1: top + ink.y1 };
}

/** The box the keyed ops from `from` on paint. */
function boxOf(atlas: SpriteAtlas, keyed: readonly Keyed[], from: number): Bounds {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let n = from; n < keyed.length; n += 1) {
    const b = inkBounds(atlas, (keyed[n] as Keyed).op);
    if (b.x0 < x0) x0 = b.x0;
    if (b.y0 < y0) y0 = b.y0;
    if (b.x1 > x1) x1 = b.x1;
    if (b.y1 > y1) y1 = b.y1;
  }
  return { x0, y0, x1, y1 };
}

function intersects(a: Bounds, b: Bounds): boolean {
  return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
}

/** A static op to draw again within `box` only: a sprite clipped to it, unless it lies inside it whole. */
function clipped(op: DrawOp, bounds: Bounds, box: Bounds): DrawOp {
  if (op.kind !== 'sprite' || (bounds.x0 >= box.x0 && bounds.y0 >= box.y0 && bounds.x1 <= box.x1 && bounds.y1 <= box.y1)) return op;
  const c = op.clip;
  const clip = c === undefined ? box : { x0: Math.max(c.x0, box.x0), y0: Math.max(c.y0, box.y0), x1: Math.min(c.x1, box.x1), y1: Math.min(c.y1, box.y1) };
  return { ...op, clip };
}

/** The moving op with its painter's key and its place among the ops of one key. */
interface Keyed {
  readonly key: number;
  readonly seq: number;
  readonly op: DrawOp;
}

/** The layer context: the sink the layers push into, switched between a static layer and the moving pass. */
class Context implements LayerContext {
  scene!: SceneLayers;
  readers!: ReaderSet;
  projection!: IsoProjection;
  turn: Turn = 0;
  viewZ = 0;
  fromZ = 0;
  animMs = 0;
  reducedMotion = false;
  /** Where ops go: a static layer's standing and flat lists, or the moving pass's keyed list. */
  out: DrawOp[] = [];
  flatOut: DrawOp[] | null = null;
  keyed: Keyed[] | null = null;
  key = 0;
  /** A tile's standing ops, as the static pass pushes them. */
  standingOut: StandingOp[] | null = null;
  /** The place in the tile's order of the layer the static pass is calling, which a standing op is kept with. */
  layer: number = TileLayer.Terrain;
  /** The static pass's tile and the tiles it marked as having moving pictures. */
  tileIndex: TileIndex = 0;
  marked: Set<TileIndex> | null = null;
  private isFlat = false;
  /** The atlas's frames asked for, by sprite, then animation: its frame count and each frame and facing's ref. */
  private readonly frames = new Map<ResolvedSprite, Map<string, { readonly count: number; readonly refs: FrameRef[] }>>();
  /** Whether the static pass is drawing a block's tile. */
  onBlock = false;
  private readonly white: Rgb = 0xffffff;

  constructor(
    readonly registry: Registry,
    readonly palette: Palette,
    readonly atlas: SpriteAtlas,
    readonly surface: SurfaceVariety,
    private readonly materials: Int32Array,
    private readonly noMaterial: Rgb,
  ) {}

  materialColor(index: number): Rgb {
    const c = this.materials[index];
    return c === undefined || index === 0 ? this.noMaterial : c;
  }

  hasArt(key: SpriteKey): boolean {
    return this.atlas.resolve(key).def !== null;
  }

  sprite(tile: LayerTile, key: SpriteKey, x: number, y: number, o: SpriteOptions = {}): void {
    const s = this.atlas.resolve(key);
    let tMs = o.tMs ?? 0;
    if (o.variant !== undefined && s.def !== null) {
      const count = s.def.frames[o.anim ?? 'idle'] ?? 1;
      tMs = (((o.variant % count) + count) % count) * ISO_FRAME_MS;
    }
    const frame = this.frameOf(s, o.anim ?? 'idle', tMs, o.facing ?? 0);
    const steps = o.steps ?? tile.steps;
    let tint: Rgb | null = s.tint === 'none' ? null : (s.fg ?? o.tint ?? this.white);
    if (steps > 0) tint = this.palette.dim(tint ?? this.white, steps);
    if (tint === this.white) tint = null;
    // A frame with layers of its own colour carries the light step alone for them.
    const layered = frame.accent !== undefined || frame.glow !== undefined;
    const light = layered ? { light: steps > 0 ? this.palette.dim(this.white, steps) : null } : {};
    this.push({ kind: 'sprite', frame, x, y, tint, ...light, alpha: o.alpha ?? 1 });
  }

  /** `atlas.frame`, kept per sprite and animation by its frame and facing (the atlas's answer never changes). */
  private frameOf(s: ResolvedSprite, anim: string, tMs: number, facing: number): FrameRef {
    const def = s.def;
    if (def === null || !(facing === 0 || facing === 1 || facing === 2 || facing === 3)) return this.atlas.frame(s, anim, tMs, facing);
    let byAnim = this.frames.get(s);
    if (byAnim === undefined) {
      byAnim = new Map();
      this.frames.set(s, byAnim);
    }
    let kept = byAnim.get(anim);
    if (kept === undefined) {
      const name = def.frames[anim] !== undefined ? anim : def.frames['idle'] !== undefined ? 'idle' : (Object.keys(def.frames).sort()[0] as string);
      kept = { count: def.frames[name] as number, refs: [] };
      byAnim.set(anim, kept);
    }
    const at = (Math.floor(Math.max(0, tMs) / ISO_FRAME_MS) % kept.count) * 4 + facing;
    let ref = kept.refs[at];
    if (ref === undefined) {
      ref = this.atlas.frame(s, anim, tMs, facing);
      kept.refs[at] = ref;
    }
    return ref;
  }

  push(op: DrawOp): void {
    if (this.keyed !== null) this.keyed.push({ key: this.key, seq: this.keyed.length, op });
    else if (this.isFlat && this.flatOut !== null) this.flatOut.push(op);
    else {
      this.out.push(op);
      // A see-through picture (a fluid's surface, a planned building) is not drawn again: it would darken itself. On a block it is
      // (a tint on its top): the block under it is drawn again first.
      if (op.alpha === 1 || this.onBlock) this.standingOut?.push({ place: this.layer, op, bounds: inkBounds(this.atlas, op) });
    }
  }

  flat(on: boolean): void {
    this.isFlat = on;
  }

  moving(): void {
    this.marked?.add(this.tileIndex);
  }
}

/** Whether two lists of ops draw the same. */
function sameOps(a: readonly DrawOp[], b: readonly DrawOp[]): boolean {
  if (a.length !== b.length) return false;
  for (let n = 0; n < a.length; n += 1) if (!sameOp(a[n] as DrawOp, b[n] as DrawOp)) return false;
  return true;
}

/** The local tiles of a chunk in painter's order under each turn (a turn orders every chunk alike). */
const chunkOrders = new Map<Turn, readonly (readonly [number, number])[]>();

function chunkOrder(turn: Turn): readonly (readonly [number, number])[] {
  const hit = chunkOrders.get(turn);
  if (hit !== undefined) return hit;
  const out: [number, number, number, number][] = [];
  for (let dy = 0; dy < CHUNK_SIZE; dy += 1) {
    for (let dx = 0; dx < CHUNK_SIZE; dx += 1) {
      // The view step of a local offset; the chunk's own place adds the same to every tile.
      const { du, dv } = viewDelta(dx, dy, turn);
      out.push([dx, dy, du + dv, du]);
    }
  }
  out.sort((a, b) => a[2] - b[2] || a[3] - b[3]);
  const order = out.map(([dx, dy]) => [dx, dy] as const);
  chunkOrders.set(turn, order);
  return order;
}

export class IsoRenderer {
  readonly scene: SceneLayers;
  private readonly ctx: Context;
  private cache: LayerCache<BuiltLayer> | null = null;
  private cut: IsoCut | null = null;
  private map: CutMap | null = null;
  private order: DrawOrder | null = null;
  private readonly background: Rgb;
  private readonly everyTile: boolean;
  /** Where each moving layer may draw this frame, by its place in `MOVING_LAYERS`; null: any tile. */
  private where: (TileSet | null)[] = MOVING_LAYERS.map(() => null);

  constructor(options: IsoRendererOptions) {
    const { registry, palette } = options;
    this.everyTile = options.everyTile === true;
    this.scene = new SceneLayers(registry);
    const materials = registry.table<{ id: string; color: string }>('materials');
    const colors = new Int32Array(materials.ids().length + 1);
    for (const id of materials.ids()) colors[materials.index(id)] = palette.color((materials.byId(id) as { color: string }).color);
    this.ctx = new Context(registry, palette, options.atlas, new SurfaceVariety(registry, palette), colors, palette.color('gray'));
    this.background = palette.color('abyss');
  }

  /** The layer cache of the map last drawn (null before the first frame). */
  get layers(): LayerCache<BuiltLayer> | null {
    return this.cache;
  }

  /** Render-dirty marks and the scene's flashes. */
  onEvents(events: readonly GameEvent[], animFrame = 0): void {
    this.cache?.onEvents(events);
    this.scene.onEvents(events, animFrame);
    layerEvents(this.scene, events);
  }

  /** Forget every built layer (a new world). */
  reset(): void {
    this.cache = null;
    this.cut = null;
    this.map = null;
  }

  build(frame: IsoFrame): DrawList {
    const { readers, camera } = frame;
    const map = readers.map;
    if (this.map !== map || this.cache === null || this.cut === null || this.order === null) {
      this.map = map;
      this.cache = new LayerCache<BuiltLayer>(map.w, map.h, map.d);
      this.cut = new IsoCut(map);
      this.order = new DrawOrder(map.w, map.h);
    }
    const cache = this.cache;
    const cut = this.cut;
    const order = this.order;
    const scene = this.scene;
    scene.beginFrame(readers, frame.view);
    cache.resolve(readers);
    const ctx = this.ctx;
    ctx.surface.setBiome(scene.biome);
    ctx.scene = scene;
    ctx.readers = readers;
    ctx.turn = camera.turn;
    ctx.projection = camera.projection;
    ctx.viewZ = camera.z;
    ctx.animMs = frame.animMs;
    ctx.reducedMotion = frame.view.reducedMotion === true;
    cut.setView(camera.z, camera.turn);
    const { from, to } = levelsDrawn(camera.z);
    ctx.fromZ = from;

    const origin = camera.origin();
    const zoom = camera.zoom;
    const view = { x0: -origin.x / zoom, y0: -origin.y / zoom, x1: (camera.viewW - origin.x) / zoom, y1: (camera.viewH - origin.y) / zoom };
    const night = scene.daylight ? 0 : scene.weather === 'storm' ? 2 : 1;
    const light = night * 2 + (scene.weather === 'fog' ? 1 : 0);
    // Each layer's tiles once a frame: one asked for two of its parts answers once.
    const asked = new Map<MovingTilesFn, TileSet | null>();
    this.where = MOVING_LAYERS.map(([, , where]) => {
      if (where === null || where === 'marked' || this.everyTile) return null;
      if (!asked.has(where)) asked.set(where, where(ctx));
      return asked.get(where) ?? null;
    });

    // Every level's layers in view: the kept ones, then the missing ones nearest the view's centre
    // first, at most ISO_LAYER_REDRAWS_PER_FRAME (and ISO_LAYER_BUILD_OPS_PER_FRAME ops past the
    // first) built a frame where an older layer of the place stands in (a light step, a chunk
    // marked dirty); one with none is built at once.
    const plan: Slot[][] = [];
    const missing: Slot[] = [];
    for (let k = from; k <= to; k += 1) {
      const slots: Slot[] = [];
      for (const [cx, cy, distance] of this.chunksInView(camera.projection, k, view)) {
        const version = cache.levelVersion(cx, cy, k);
        const key = layerKey(cx, cy, k, camera.turn, light, camera.z) + overlayKey(frame, cx, cy, k);
        const slot: Slot = { cx, cy, k, key, version, distance, layer: cache.get(key, version) };
        if (slot.layer === undefined) missing.push(slot);
        slots.push(slot);
      }
      plan.push(slots);
    }
    missing.sort((a, b) => a.distance - b.distance);
    let builds = 0;
    let ops = 0;
    for (const slot of missing) {
      const place = layerPlace(slot.cx, slot.cy, slot.k, camera.turn, camera.z);
      const older = cache.standIn(place);
      // An older layer's ops tell what building this one again costs.
      const cost = older === undefined ? 0 : older.flat.ops.length + older.layer.ops.length;
      if (older !== undefined && builds > 0 && (builds >= ISO_LAYER_REDRAWS_PER_FRAME || ops + cost > ISO_LAYER_BUILD_OPS_PER_FRAME)) {
        slot.layer = older;
        continue;
      }
      slot.layer = this.buildLayer(slot.cx, slot.cy, slot.k, slot.key, slot.version);
      cache.put(slot.layer, place);
      builds += 1;
      ops += slot.layer.flat.ops.length + slot.layer.layer.ops.length;
    }
    const levels: DrawLevel[] = plan.map((slots, n) => this.level(from + n, slots.map((s) => s.layer as BuiltLayer), order));

    // The marks, over everything.
    ctx.keyed = null;
    ctx.out = [];
    ctx.standingOut = null;
    drawMarks(ctx, frame.marks);
    return { viewW: camera.viewW, viewH: camera.viewH, originX: origin.x, originY: origin.y, zoom, background: this.background, levels, top: ctx.out };
  }

  /**
   * The chunk columns whose pictures on level `k` may reach the view, in painter's order of their
   * nearest corner (`u + v`, then `u`): a chunk's pictures never cover those of a chunk after it.
   */
  private chunksInView(proj: IsoProjection, k: number, view: { x0: number; y0: number; x1: number; y1: number }): (readonly [number, number, number])[] {
    const cache = this.cache as LayerCache<BuiltLayer>;
    const out: [number, number, number, number, number][] = [];
    const mx = (view.x0 + view.x1) / 2;
    const my = (view.y0 + view.y1) / 2;
    for (let cy = 0; cy < cache.rows; cy += 1) {
      for (let cx = 0; cx < cache.cols; cx += 1) {
        const x0 = cx * CHUNK_SIZE;
        const y0 = cy * CHUNK_SIZE;
        const x1 = Math.min(proj.w, x0 + CHUNK_SIZE);
        const y1 = Math.min(proj.h, y0 + CHUNK_SIZE);
        let bx0 = Infinity;
        let by0 = Infinity;
        let bx1 = -Infinity;
        let by1 = -Infinity;
        let nu = Infinity;
        let nv = Infinity;
        for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]] as const) {
          const p = proj.viewOfC(x, y);
          nu = Math.min(nu, p.u);
          nv = Math.min(nv, p.v);
          for (const h of [k, k + REACH_UP_LEVELS]) {
            const s = proj.projectView(p.u, p.v, h);
            bx0 = Math.min(bx0, s.sx);
            bx1 = Math.max(bx1, s.sx);
            by0 = Math.min(by0, s.sy);
            by1 = Math.max(by1, s.sy);
          }
        }
        if (bx1 + REACH_SIDE_PX < view.x0 || bx0 - REACH_SIDE_PX > view.x1 || by1 < view.y0 || by0 > view.y1) continue;
        out.push([cx, cy, nu + nv, nu, ((bx0 + bx1) / 2 - mx) ** 2 + ((by0 + by1) / 2 - my) ** 2]);
      }
    }
    out.sort((a, b) => a[2] - b[2] || a[3] - b[3]);
    return out.map(([cx, cy, , , d]) => [cx, cy, d] as const);
  }

  /** The static layer of one chunk column on level `k`: every tile the cut shows, in painter's order, each through the static layers. */
  private buildLayer(cx: number, cy: number, k: number, key: string, version: number): BuiltLayer {
    const ctx = this.ctx;
    const cut = this.cut as IsoCut;
    const map = ctx.readers.map;
    const proj = ctx.projection;
    const ops: DrawOp[] = [];
    const flats: DrawOp[] = [];
    const tiles: LayerTile[] = [];
    const standing = new Map<TileIndex, StandingOp[]>();
    const marked = new Set<TileIndex>();
    ctx.marked = marked;
    ctx.keyed = null;
    ctx.out = ops;
    ctx.flatOut = flats;
    for (const [dx, dy] of chunkOrder(ctx.turn)) {
      const x = cx * CHUNK_SIZE + dx;
      const y = cy * CHUNK_SIZE + dy;
      if (x >= map.w || y >= map.h) continue;
      const mask = cut.mask(x, y, k);
      if (mask === 0) continue;
      const i = map.index(x, y, k);
      const { u, v } = proj.viewOf(x, y);
      const p = proj.projectView(u + 0.5, v + 0.5, k);
      const light = this.scene.lighting(i);
      const tile: LayerTile = { x, y, z: k, u, v, i, mask, sx: p.sx, sy: p.sy, steps: light.night + light.fog };
      const own: StandingOp[] = [];
      ctx.standingOut = own;
      ctx.tileIndex = i;
      ctx.onBlock = (mask & CUT_BLOCK) !== 0;
      for (const [layerId, layer] of STATIC_LAYERS) {
        ctx.flat(false);
        ctx.layer = layerId;
        layer(ctx, tile, 'static');
      }
      ctx.flat(false);
      if (own.length > 0) standing.set(i, own);
      if ((mask & CUT_SEEN) !== 0 && (mask & CUT_BLOCK) === 0) tiles.push(tile);
    }
    ctx.standingOut = null;
    ctx.flatOut = null;
    ctx.marked = null;
    const flatKey = `flat:${key}`;
    // Flat pictures that came out as they were (an item moved on the chunk's floors) keep their layer
    // and its version, so a backend keeps what it drew of them.
    const old = (this.cache as LayerCache<BuiltLayer>).peek(key);
    const flat = old !== undefined && sameOps(old.flat.ops, flats) ? old.flat : { key: flatKey, version, ops: flats, bounds: boundsOf(flats) };
    return { key, version, chunk: cy * (this.cache as LayerCache<BuiltLayer>).cols + cx, flat, layer: { key, version, ops, bounds: boundsOf(ops) }, tiles, standing, marked };
  }

  /**
   * A level of the list: its static layers (every chunk's flat pictures, then every chunk's standing
   * ones), then the moving pass over its shown tiles, sorted into painter's order. Among the moving
   * pictures, each standing static picture drawn after a tile's moving pictures (on a tile in front,
   * or on its own tile in a later layer) that overlaps them on the screen is drawn again, keyed
   * where it stands in painter's order and clipped to the moving pictures' box. So within that box
   * everything is drawn in painter's order: a moving picture behind a static one is covered by it,
   * one in front of it is drawn over it; and outside the box nothing changes.
   */
  private level(k: number, built: readonly BuiltLayer[], order: DrawOrder): DrawLevel {
    const ctx = this.ctx;
    const keyed: Keyed[] = [];
    ctx.keyed = keyed;
    ctx.standingOut = null;
    const movers: Mover[] = [];
    const where = this.where;
    for (const b of built) {
      for (const tile of b.tiles) {
        const before = keyed.length;
        let first = Infinity;
        const at = order.tile(tile.u, tile.v, k);
        for (let l = 0; l < MOVING_LAYERS.length; l += 1) {
          const [place, layer, gate] = MOVING_LAYERS[l] as (typeof MOVING_LAYERS)[number];
          const set = gate === 'marked' && !this.everyTile ? b.marked : where[l];
          if (set !== null && set !== undefined && !set.has(tile.i)) continue;
          const n = keyed.length;
          ctx.key = at + place;
          layer(ctx, tile, 'moving');
          if (keyed.length > n && place < first) first = place;
        }
        if (keyed.length > before) movers.push({ u: tile.u, v: tile.v, first, box: boxOf(ctx.atlas, keyed, before) });
      }
    }
    ctx.keyed = null;
    if (movers.length > 0) {
      const proj = ctx.projection;
      const map = ctx.readers.map;
      const cols = (this.cache as LayerCache<BuiltLayer>).cols;
      const byChunk = new Map<number, BuiltLayer>();
      for (const b of built) byChunk.set(b.chunk, b);
      const standingAt = (x: number, y: number): readonly StandingOp[] | undefined => byChunk.get(Math.floor(y / CHUNK_SIZE) * cols + Math.floor(x / CHUNK_SIZE))?.standing.get(map.index(x, y, k));
      const redraw = (u: number, v: number, ops: readonly StandingOp[] | undefined, after: number, box: Bounds): void => {
        if (ops === undefined) return;
        // Half a step before its place: where the static pass drew it, before the tile's moving pictures of that layer.
        for (const { place, op, bounds } of ops) {
          if (place > after && intersects(bounds, box)) keyed.push({ key: order.tile(u, v, k) + place - 0.5, seq: keyed.length, op: clipped(op, bounds, box) });
        }
      };
      for (const m of movers) {
        const own = proj.worldOf(m.u, m.v);
        redraw(m.u, m.v, standingAt(own.x, own.y), m.first, m.box);
        for (const o of REDRAW_REACH) {
          const fu = m.u + o.du;
          const fv = m.v + o.dv;
          if (!proj.inView(fu, fv)) continue;
          const w = proj.worldOf(fu, fv);
          redraw(fu, fv, standingAt(w.x, w.y), -Infinity, m.box);
        }
      }
    }
    keyed.sort((a, b) => a.key - b.key || a.seq - b.seq);
    const moving = keyed.map((e) => e.op);
    // Every chunk's flat pictures, then every chunk's standing ones: a floor never cuts what stands behind it, across a seam too.
    return { z: k, layers: [...built.map((b) => b.flat), ...built.map((b) => b.layer)], moving };
  }
}
