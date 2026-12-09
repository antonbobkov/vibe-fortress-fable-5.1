/**
 * The graphical map's renderer: the scene and the camera to a draw list (23 § Graphical mode ›
 * The cut, Draw order, Performance; `01-architecture/graphical-mode.md` § Draw lists and backends).
 *
 * `IsoRenderer.build(frame)` lists the levels the cut draws, bottom to top. Per level: the static
 * layers, one per chunk column in view (built by the layer files' static pass and kept in the
 * {@link LayerCache} until the chunk is render-dirty), then the moving pass over the tiles the cut
 * shows, sorted in painter's order, with the occluders in front of each moving picture drawn again
 * in their own places in that order. Last, the marks.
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
import { ISO_FRAME_MS } from '../constants';
import type { MapMark } from '../map-marks';
import type { Palette, Rgb } from '../palette';
import { SceneLayers } from '../scene/scene';
import type { SceneView } from '../scene/types';
import type { SpriteAtlas } from '../sprites/atlas';
import type { SpriteKey } from '../sprites/keys';
import { SurfaceVariety } from '../surface';
import type { IsoCamera } from './camera';
import { CUT_BLOCK, CUT_SEEN, IsoCut, levelsDrawn, type CutMap } from './cut';
import { boundsOf, type DrawLayer, type DrawList, type DrawLevel, type DrawOp } from './draw-list';
import { layerKey, LayerCache } from './layer-cache';
import { layerEvents } from './layer-events';
import { drawBuildings } from './layers/buildings';
import { drawCreatures } from './layers/creatures';
import { drawEffects, drawStains } from './layers/effects';
import { drawFluids } from './layers/fluids';
import { drawItems } from './layers/items';
import { drawMarks } from './layers/marks';
import { drawOverlays, overlayKey } from './layers/overlays';
import { drawPlants } from './layers/plants';
import { drawTerrain } from './layers/terrain';
import { drawWeather } from './layers/weather';
import { DrawOrder, OCCLUDERS, TileLayer } from './order';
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
   * Whether the ops pushed from now on are occluders: a solid block, a building or a tree, drawn
   * again over a moving picture on a tile behind it (23 › Draw order).
   */
  occluding(on: boolean): void;
}

/** One map layer: called once per tile the cut shows, in each pass. */
export type TileLayerFn = (ctx: LayerContext, tile: LayerTile, pass: LayerPass) => void;

/** The static layers in 23's within-tile order, with their place in it. */
const STATIC_LAYERS: readonly (readonly [TileLayer, TileLayerFn])[] = [
  [TileLayer.Terrain, drawTerrain],
  [TileLayer.Fluid, drawFluids],
  [TileLayer.Overlay, drawOverlays],
  [TileLayer.Item, drawItems],
  [TileLayer.Building, drawBuildings],
  [TileLayer.Plant, drawPlants],
];

/** The moving pass, in the same order (a layer of both passes is called in each). */
const MOVING_LAYERS: readonly (readonly [TileLayer, TileLayerFn])[] = [
  [TileLayer.Fluid, drawFluids],
  [TileLayer.Overlay, drawOverlays],
  [TileLayer.Overlay, drawStains],
  [TileLayer.Item, drawItems],
  [TileLayer.Building, drawBuildings],
  [TileLayer.Plant, drawPlants],
  [TileLayer.Creature, drawCreatures],
  [TileLayer.Projectile, drawEffects],
  [TileLayer.Effect, drawWeather],
];

/** An occluder's op and the tile layer that drew it. */
interface OccluderOp {
  readonly layer: TileLayer;
  readonly op: DrawOp;
}

/** What the cache keeps of a built static layer: the layer, the tiles the cut shows in it, and its occluders by tile. */
interface BuiltLayer {
  readonly key: string;
  readonly version: number;
  readonly layer: DrawLayer;
  readonly tiles: readonly LayerTile[];
  readonly occluders: ReadonlyMap<TileIndex, readonly OccluderOp[]>;
}

export interface IsoRendererOptions {
  readonly registry: Registry;
  readonly palette: Palette;
  readonly atlas: SpriteAtlas;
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
  /** Where ops go: a static layer's list, or the moving pass's keyed list. */
  out: DrawOp[] = [];
  keyed: Keyed[] | null = null;
  key = 0;
  occluderOut: OccluderOp[] | null = null;
  /** The tile layer the static pass is calling, which an occluder op is kept with. */
  layer: TileLayer = TileLayer.Terrain;
  private occlude = false;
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
    const frame = this.atlas.frame(s, o.anim ?? 'idle', tMs, o.facing ?? 0);
    const steps = o.steps ?? tile.steps;
    let tint: Rgb | null = s.tint === 'none' ? null : (s.fg ?? o.tint ?? this.white);
    if (steps > 0) tint = this.palette.dim(tint ?? this.white, steps);
    if (tint === this.white) tint = null;
    // A frame with layers of its own colour carries the light step alone for them.
    const layered = frame.accent !== undefined || frame.glow !== undefined;
    const light = layered ? { light: steps > 0 ? this.palette.dim(this.white, steps) : null } : {};
    this.push({ kind: 'sprite', frame, x, y, tint, ...light, alpha: o.alpha ?? 1 });
  }

  push(op: DrawOp): void {
    if (this.keyed !== null) this.keyed.push({ key: this.key, seq: this.keyed.length, op });
    else this.out.push(op);
    if (this.occlude && this.occluderOut !== null) this.occluderOut.push({ layer: this.layer, op });
  }

  occluding(on: boolean): void {
    this.occlude = on;
  }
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

/** World px a picture may reach above its tile's floor plane (a tree into the level above), and to its sides. */
const REACH_UP_LEVELS = 3;
const REACH_SIDE_PX = 24;

export class IsoRenderer {
  readonly scene: SceneLayers;
  private readonly ctx: Context;
  private cache: LayerCache<BuiltLayer> | null = null;
  private cut: IsoCut | null = null;
  private map: CutMap | null = null;
  private order: DrawOrder | null = null;
  private readonly background: Rgb;

  constructor(options: IsoRendererOptions) {
    const { registry, palette } = options;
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
      this.cache = new LayerCache<BuiltLayer>(map.w, map.h);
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

    const levels: DrawLevel[] = [];
    for (let k = from; k <= to; k += 1) {
      const built: BuiltLayer[] = [];
      for (const [cx, cy] of this.chunksInView(camera.projection, k, view)) {
        const version = cache.version(cx, cy);
        const key = layerKey(cx, cy, k, camera.turn, light, camera.z) + overlayKey(frame, cx, cy, k);
        let layer = cache.get(key, version);
        if (layer === undefined) {
          layer = this.buildLayer(cx, cy, k, key, version);
          cache.put(layer);
        }
        built.push(layer);
      }
      levels.push(this.level(k, built, order));
    }

    // The marks, over everything.
    ctx.keyed = null;
    ctx.out = [];
    ctx.occluderOut = null;
    drawMarks(ctx, frame.marks);
    return { viewW: camera.viewW, viewH: camera.viewH, originX: origin.x, originY: origin.y, zoom, background: this.background, levels, top: ctx.out };
  }

  /**
   * The chunk columns whose pictures on level `k` may reach the view, in painter's order of their
   * nearest corner (`u + v`, then `u`): a chunk's pictures never cover those of a chunk after it.
   */
  private chunksInView(proj: IsoProjection, k: number, view: { x0: number; y0: number; x1: number; y1: number }): (readonly [number, number])[] {
    const cache = this.cache as LayerCache<BuiltLayer>;
    const out: [number, number, number, number][] = [];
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
        out.push([cx, cy, nu + nv, nu]);
      }
    }
    out.sort((a, b) => a[2] - b[2] || a[3] - b[3]);
    return out.map(([cx, cy]) => [cx, cy] as const);
  }

  /** The static layer of one chunk column on level `k`: every tile the cut shows, in painter's order, each through the static layers. */
  private buildLayer(cx: number, cy: number, k: number, key: string, version: number): BuiltLayer {
    const ctx = this.ctx;
    const cut = this.cut as IsoCut;
    const map = ctx.readers.map;
    const proj = ctx.projection;
    const ops: DrawOp[] = [];
    const tiles: LayerTile[] = [];
    const occluders = new Map<TileIndex, OccluderOp[]>();
    ctx.keyed = null;
    ctx.out = ops;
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
      const occ: OccluderOp[] = [];
      ctx.occluderOut = occ;
      for (const [layerId, layer] of STATIC_LAYERS) {
        ctx.occluding(false);
        ctx.layer = layerId;
        layer(ctx, tile, 'static');
      }
      ctx.occluding(false);
      if (occ.length > 0) occluders.set(i, occ);
      if ((mask & CUT_SEEN) !== 0 && (mask & CUT_BLOCK) === 0) tiles.push(tile);
    }
    ctx.occluderOut = null;
    return { key, version, layer: { key, version, ops, bounds: boundsOf(ops) }, tiles, occluders };
  }

  /**
   * A level of the list: its static layers, then the moving pass over its shown tiles with the
   * occluders in front of each moving picture, each tile's once, keyed into painter's order where
   * its tile layer stands. A moving picture behind an occluder is drawn before it and covered; one
   * in front of it, or on its tile in a later layer, is drawn after it.
   */
  private level(k: number, built: readonly BuiltLayer[], order: DrawOrder): DrawLevel {
    const ctx = this.ctx;
    const keyed: Keyed[] = [];
    ctx.keyed = keyed;
    ctx.occluderOut = null;
    const movers = new Set<number>();
    for (const b of built) {
      for (const tile of b.tiles) {
        const before = keyed.length;
        for (const [layerId, layer] of MOVING_LAYERS) {
          ctx.key = order.thing(tile.u, tile.v, k, layerId);
          layer(ctx, tile, 'moving');
        }
        if (keyed.length > before) movers.add(tile.u * 65536 + tile.v);
      }
    }
    ctx.keyed = null;
    if (movers.size > 0) {
      const byTile = new Map<number, readonly OccluderOp[]>();
      for (const b of built) for (const [i, ops] of b.occluders) byTile.set(i, ops);
      const proj = ctx.projection;
      const map = ctx.readers.map;
      const front = new Map<number, readonly [number, number]>();
      for (const m of movers) {
        const u = Math.floor(m / 65536);
        const v = m % 65536;
        for (const o of OCCLUDERS) {
          const fu = u + o.du;
          const fv = v + o.dv;
          if (!proj.inView(fu, fv)) continue;
          const w = proj.worldOf(fu, fv);
          front.set(map.index(w.x, w.y, k), [fu, fv]);
        }
      }
      // Half a step before its layer's key: where the static pass drew it, before the tile's moving pictures of that layer.
      for (const [i, [fu, fv]] of front) {
        for (const { layer, op } of byTile.get(i) ?? []) keyed.push({ key: order.thing(fu, fv, k, layer) - 0.5, seq: keyed.length, op });
      }
    }
    keyed.sort((a, b) => a.key - b.key || a.seq - b.seq);
    const moving = keyed.map((e) => e.op);
    return { z: k, layers: built.map((b) => b.layer), moving, occluders: [] };
  }
}
