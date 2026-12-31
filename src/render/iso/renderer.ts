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
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { ISO_AHEAD_BUILD_MS, ISO_BELOW_LEVEL_STEPS, ISO_BELOW_STEPS_MAX, ISO_CUT_SKY_LEVELS, ISO_FIRE_LIGHT_DAY, ISO_FIRE_LIGHT_PARTS, ISO_FRAME_MS, ISO_HELD_BUILD_MS, ISO_HELD_BUILD_OPS_PER_FRAME, ISO_JUMP_TILES, ISO_LAYER_BEGIN_OPS, ISO_LAYER_BUILD_OPS_PER_FRAME, ISO_LAYER_REDRAWS_PER_FRAME, ISO_LAYER_TINT_OPS, ISO_LEVEL_PX, ISO_LEVELS_BELOW, ISO_SILHOUETTE_MIN_HIDDEN, ISO_TILE_H, ISO_TILE_W, SPRITE_TINT_CACHE } from '../constants';
import type { MapMark } from '../map-marks';
import type { Palette, Rgb } from '../palette';
import { type Mutable, SceneLayers } from '../scene/scene';
import type { SceneView } from '../scene/types';
import type { FrameRef, ResolvedSprite, SpriteAtlas } from '../sprites/atlas';
import type { SpriteKey } from '../sprites/keys';
import { SurfaceVariety } from '../surface';
import { IsoCamera } from './camera';
import { CUT_BLOCK, CUT_SEEN, CUT_SECTION, CUT_U_FACE, CUT_UNDER_SEEN, CUT_UNDISCOVERED, CUT_V_FACE, IsoCut, isBlock, levelsDrawn, type CutMap } from './cut';
import { boundsOf, type FlashArea, opBounds, opBoundsInto, opOverlaps, sameOp, type Bounds, type DrawLayer, type DrawList, type DrawLevel, type DrawOp, type Shade, shadeOf, type SilhouetteOp, type SpriteOp } from './draw-list';
import { ANY_LIGHT, layerKey, LayerCache } from './layer-cache';
import { layerEvents } from './layer-events';
import { FireLight, Lit, litSteps, nightVeil, warmth } from './fire-light';
import { LightShown, nightOf, shareOf, type SkyLight, skyNow, stepsOf } from './light';
import { drawBuildings } from './layers/buildings';
import { beastMarkTiles, damTiles, drawBeastMarks, drawDam, drawNest, drawOreSign, nestTiles, oreSignTiles } from './layers/beast-marks';
import { creatureTiles, drawCreatures } from './layers/creatures';
import { drawDress, dressTiles } from './layers/dress';
import { drawEffects, drawStains, effectTiles } from './layers/effects';
import { drawBlockFire, drawFluids, fluidTiles } from './layers/fluids';
import { drawItems, drawItemsOver, movingItemTiles } from './layers/items';
import { drawMarks } from './layers/marks';
import { drawOverlays, overlayKey, overlayTiles } from './layers/overlays';
import { drawPlants, plantTiles } from './layers/plants';
import { drawTerrain } from './layers/terrain';
import { drawWeather, flashNow, groundY, isGround, weatherTiles } from './layers/weather';
import { pass8Switch } from './look-switch';
import { DrawOrder, REACH_SIDE_PX, REACH_UP_LEVELS, REDRAW_REACH, TileLayer } from './order';
import { ISO_TILE_BASIS, viewDelta, worldDelta, type IsoProjection, type Turn } from './projection';
import { bodySolidBox, hiddenShare, type SilhouettePixels, silhouetteArea, silhouettePixels, solidCount } from './silhouette';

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
  /**
   * The backend has not yet drawn every layer handed to it as `pending` into its keeping: a held
   * view stays held until it has (the canvas backend's `behind`).
   */
  readonly behind?: boolean;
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
  /**
   * Its lighting steps (night, a gloomy day and fog outdoors, in parts of a step: `light.ts`; each
   * lifted by its fire light: `fire-light.ts`; the underground none), each a `DIM_FACTOR`.
   */
  readonly steps: number;
  /** How warm its fire light draws its pictures, in parts of `ISO_FIRE_LIGHT_PARTS` (`Palette.lit`); absent, none. */
  readonly light?: number;
  /**
   * Its floor's fire light, a share of `ISO_FIRE_LIGHT_ADD` at each of its corners (top, right,
   * bottom, left as drawn; by a clear day outdoors `ISO_FIRE_LIGHT_DAY` of it): the floor is drawn
   * unwarmed and this laid over it in the fire's colour (`fire-light.ts`, `floorCorners`); absent, none.
   */
  readonly floorLight?: Shade;
  /**
   * Outdoors at night with fire light at its corners (T-1304), its floor's lift of the dark blended
   * from them (`fire-light.ts`'s `nightVeil`): the floor drawn at `steps` (its brightest corner's), and
   * a black veil shaded by `veil` laid over it; absent, the floor at the tile's `steps`.
   */
  readonly floorNight?: { readonly steps: number; readonly veil: Shade | null };
  /**
   * The lighting steps of its cut top (`CUT_SECTION`, `CUT_UNDER_SEEN`): its steps with no fire light,
   * since a fire's light lights a wall's faces but never the rock its cut stands for; absent, `steps`
   * (set only where its fire light moved them).
   */
  readonly cutSteps?: number;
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
  /** Its fire light's warmth, parts (`LayerTile.light`): the tile's by default, none when `steps` is given. */
  readonly light?: number;
  /** A rim round it: an artifact's gold. */
  readonly rim?: Rgb;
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
  /** Whether the light drawn in has the night's sky (`light.ts`); absent, the scene's. */
  readonly night?: boolean;
  /** The creature Look shows, selected or followed (the frame's `focus` mark), or null. */
  readonly focus?: EntityId | null;
  /** The camera's zoom, a level of `ISO_ZOOM_LEVELS`; absent, 1. */
  readonly zoom?: number;
  /** The palette colour of a material, by registry index. */
  materialColor(index: number): Rgb;
  /** Whether a key has art of its own (not only a glyph fallback). */
  hasArt(key: SpriteKey): boolean;
  /** A sprite with its anchor at world px `(x, y)`, lit as `tile` is. */
  sprite(tile: LayerTile, key: SpriteKey, x: number, y: number, options?: SpriteOptions): void;
  /** `atlas.frame`, kept by sprite, animation, frame and facing (the atlas's answer never changes). */
  frameOf?(s: ResolvedSprite, anim: string, tMs: number, facing: number): FrameRef;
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
   * so a layer that gates its moving pass by its own marks (`'marked'` in `MOVING_LAYERS`, or a
   * {@link MovingTilesFn} that answers `'marked'`) is called there. A mark holds while the layer is
   * cached, so a layer marks only what changes with a render-dirty mark of its chunk.
   */
  moving?(): void;
  /**
   * In the moving pass: the picture just pushed (these frames, anchored at world px `(x, y)`) is a
   * creature to draw as a silhouette in `color` over the pictures in front of it that hide enough of
   * it, or with `always` any of it: the creature Look shows, and a sleeper's `z` (its frames the `z`
   * sprite's, so a sleeper hidden behind a wall still shows it; 23 › Draw order).
   */
  silhouette?(frames: readonly FrameRef[], x: number, y: number, color: Rgb, always?: boolean): void;
}

/** One map layer: called once per tile the cut shows, in each pass. */
export type TileLayerFn = (ctx: LayerContext, tile: LayerTile, pass: LayerPass) => void;

/** Tiles, by index (any level). */
export interface TileSet {
  has(i: TileIndex): boolean;
}

/**
 * Where a moving layer may draw this frame: every tile it would draw on (more is allowed, fewer is
 * not), `'marked'` for the tiles its static pass marked (`LayerContext.moving`), or null for any
 * tile. Called once a frame, before the moving pass, so a layer with memory starts its frame here;
 * the moving pass then calls the layer on those of the cut's tiles alone.
 */
export type MovingTilesFn = (ctx: LayerContext) => TileSet | 'marked' | null;

/**
 * Where the items that lie over their tile's plant stand in the tile's order: after the plant (and
 * a crop), before the creatures (23 › Items). Items on a building's tile keep their place before it.
 */
const ITEMS_OVER = TileLayer.Plant + 0.75;

/** A nest after its tree and a dam's logs on their floor, and a great beast's marks after the creatures of their tile. */
const NEST_IN = TileLayer.Plant + 0.5;
const MARKS_OVER = TileLayer.Creature + 0.5;

/** What a place of a tale is dressed with (`layers/dress.ts`), under the items. */
const DRESS_ON = TileLayer.Overlay + 0.5;

/** The static layers in 23's within-tile order, with their place in it. */
const STATIC_LAYERS: readonly (readonly [number, TileLayerFn])[] = [
  [TileLayer.Terrain, drawTerrain],
  [TileLayer.Fluid, drawFluids],
  [TileLayer.Overlay, drawOverlays],
  [DRESS_ON, drawDress],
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
  [TileLayer.Fluid, drawFluids, fluidTiles],
  [TileLayer.Overlay, drawOverlays, overlayTiles],
  [TileLayer.Overlay, drawStains, effectTiles],
  [TileLayer.Overlay, drawOreSign, oreSignTiles],
  [DRESS_ON, drawDress, dressTiles],
  [TileLayer.Item, drawItems, movingItemTiles],
  [TileLayer.Building, drawBuildings, 'marked'],
  [TileLayer.Plant, drawPlants, plantTiles],
  [NEST_IN, drawNest, nestTiles],
  [NEST_IN, drawDam, damTiles],
  [TileLayer.Creature, drawCreatures, creatureTiles],
  [MARKS_OVER, drawBeastMarks, beastMarkTiles],
  [TileLayer.Projectile, drawEffects, effectTiles],
  [TileLayer.Effect, drawWeather, weatherTiles],
];

/**
 * The moving pass on a block (a block shows its top and faces, and is not among a layer's tiles), in
 * the same order: its flames when it burns, and the effects playing on it.
 */
const BLOCK_LAYERS: readonly (readonly [number, TileLayerFn])[] = [
  [TileLayer.Fluid, (ctx, tile) => drawBlockFire(ctx, tile)],
  [TileLayer.Projectile, drawEffects],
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
  /** The tiles its static pass marked as having moving pictures (`LayerContext.moving`), by the place of the layer that marked them. */
  readonly marked: ReadonlyMap<number, ReadonlySet<TileIndex>>;
  /** The blocks among them (a block alight), which the moving pass visits apart from `tiles`. */
  readonly blocks: readonly LayerTile[];
  /** Its chunk column's version when it was built (`LayerCache.wholeVersion`): the marks of every level, and its level's own that are not of its items alone. */
  readonly column: number;
  /**
   * Where each tile it built lies in its two lists, `SEG` numbers a tile in chunk order: the tile
   * and its cut mask, then in `layer.ops` and again in `flat.ops` the starts of its pictures before
   * its items, of its items, of its pictures between them and the items over its plant, of those,
   * and its end. A layer whose items alone changed is built again from them.
   */
  readonly segs: Int32Array;
  /** Whether no tile of it lies under the sky: its pictures are the same in every light, and it is keyed so. */
  readonly lightless: boolean;
}

/** The views whose chunk columns are kept (a camera still or panned back keeps finding its own). */
const IN_VIEW_KEPT = 64;

/** Numbers per tile in `BuiltLayer.segs`. */
const SEG = 12;

const NO_TILES: ReadonlySet<TileIndex> = new Set();

/** What a pooled keyed op holds while free. */
const NO_OP: DrawOp = { kind: 'line', x0: 0, y0: 0, x1: 0, y1: 0, color: 0, alpha: 0, dash: 0 };

/** No sprite options. */
const NO_OPTIONS: SpriteOptions = {};

/** Whether any layer's static pass marked a tile. */
function anyMarked(marked: ReadonlyMap<number, ReadonlySet<TileIndex>>, i: TileIndex): boolean {
  if (marked.size === 0) return false;
  for (const set of marked.values()) if (set.has(i)) return true;
  return false;
}

export interface IsoRendererOptions {
  readonly registry: Registry;
  readonly palette: Palette;
  readonly atlas: SpriteAtlas;
  /**
   * The moving pass calls every layer on every tile the cut shows, as if none said where it draws, and
   * works out every mover's redraws afresh (the tests' reference).
   */
  readonly everyTile?: boolean;
  /**
   * A turn or a level change whose layers are not built holds the view last drawn while they are
   * built over the next frames, within each frame's budget (the game's painter); without it they
   * are built at once, so every list shows the camera's view (a screenshot, the tests).
   */
  readonly paced?: boolean;
  /**
   * The presentation's clock, ms (the game's painter): a held view's frame then also stops building
   * once it has spent ISO_HELD_BUILD_MS, so a slow machine builds fewer ops a frame. Without it only
   * the ops are counted (the tests).
   */
  readonly clock?: () => number;
  /**
   * The fire light (23 § Graphical mode › The cut): a warm pool round each fire, nothing darkened;
   * `false` draws the light as it was without them (the frame measurement's reference). On by
   * default.
   */
  readonly fireLight?: boolean;
  /**
   * While the view is settled (paced only), the layers of the views a level up and a level down that
   * no layer of their places stands in for are built ahead, within ISO_AHEAD_BUILD_MS a frame, and
   * listed as the frame's `ahead` for the backend to draw: a level change then finds its layers built
   * (the game's painter).
   */
  readonly ahead?: boolean;
}

/** A chunk's layer of a level in the frame: its key and version, how far its middle lies from the view's, and the layer drawn. */
interface Slot {
  readonly cx: number;
  readonly cy: number;
  readonly k: number;
  readonly key: string;
  readonly version: number;
  readonly distance: number;
  /** The light it is drawn in. */
  readonly light: SkyLight;
  /** Its key were it the same in every light (`BuiltLayer.lightless`). */
  readonly bare: string;
  /** The chunk, level, turn, light and view level ({@link layerPlace}), and the layer last built for it, which stands in while this one is built. */
  readonly place: string;
  readonly barePlace: string;
  readonly older: BuiltLayer | undefined;
  layer: BuiltLayer | undefined;
}

/** A chunk column's place on a level under a turn, in a light and in any ({@link ANY_LIGHT}), for a view level: its layer's keys without its overlays'. */
interface LayerNames {
  viewZ: number;
  place: string;
  barePlace: string;
  /** T-1115: the overlays' part of the key last added and the whole key made of them, kept so a frame of the same overlays makes no string (a string made anew is hashed again by each lookup). */
  overlay: string | null;
  full: string;
  bare: string;
  /** Whether its layer was the same in every light when last asked for: which key is asked first. */
  lightless: boolean;
}

/** A view a frame draws or builds for: a camera's turn and level, its cut, and its layers in view by level. */
interface View {
  readonly frame: IsoFrame;
  readonly camera: IsoCamera;
  readonly cut: IsoCut;
  readonly projection: IsoProjection;
  readonly turn: Turn;
  readonly z: number;
  readonly from: number;
  readonly light: SkyLight;
  readonly slots: readonly (readonly Slot[])[];
  /** Its slots with no layer built at their version, nearest the view's centre first. */
  readonly missing: readonly Slot[];
}

/** What a frame has built so far: its layers and the ops drawn for them (an op kept from an older layer is not drawn). */
interface Spent {
  builds: number;
  ops: number;
  /** Whether the layers built are a held view's, drawn by the backend over the frames after: each begun counts ISO_LAYER_BEGIN_OPS ops, and their number is not capped. */
  held?: boolean;
  /** With a clock, the ms of the frame a held build may take where it is not ISO_HELD_BUILD_MS (what is built ahead). */
  readonly ms?: number;
  /** Whether the build begun in an earlier frame went on in this one. */
  resumed?: boolean;
  /** The clock's time when the frame began, ms (with a clock). */
  readonly t0?: number;
}

/** A static layer built a tile at a time over frames: its slot's key, version and place, and the build, which yields the ops it drew for each tile. */
interface PartialBuild {
  readonly key: string;
  readonly version: number;
  readonly place: string;
  readonly steps: Generator<number, BuiltLayer, void>;
}

/** A tile with moving pictures: its view tile, the first place in its order they take, the box they paint, world px, and its creatures to silhouette. */
interface Mover {
  readonly u: number;
  readonly v: number;
  readonly first: number;
  readonly box: Bounds;
  readonly subjects?: readonly Subject[];
}

/**
 * A creature to draw as a silhouette where pictures in front of it hide it: its frames at world px
 * `(x, y)`, its colour, its key in painter's order, and whether it is drawn whatever share is hidden.
 */
interface Subject {
  readonly frames: readonly FrameRef[];
  readonly x: number;
  readonly y: number;
  readonly color: Rgb;
  readonly key: number;
  readonly bounds: Bounds;
  readonly always: boolean;
}

/** The places of the things in a tile's order (items, buildings, plants, the items over a plant): what a creature's silhouette is drawn over. */
function isThing(place: number): boolean {
  return place >= TileLayer.Item && place < TileLayer.Creature;
}

/** Where a silhouette goes after its mask, in painter's order: past every op drawn again at the mask's key, before the moving pictures of the mask's place. */
const SILHOUETTE_AFTER = 0.25;

/**
 * A silhouette over a picture of a level above its creature's (23 › Draw order), waiting for that
 * level's moving pass: the picture's view tile and place in the tile's order, and the op.
 */
interface Above {
  readonly u: number;
  readonly v: number;
  readonly place: number;
  readonly op: SilhouetteOp;
}

/** One picture in front of a creature that its silhouette may be drawn over: its level, tile and place, and the op. */
interface Over {
  readonly k: number;
  readonly u: number;
  readonly v: number;
  readonly place: number;
  readonly key: number;
  readonly op: SilhouetteOp;
}

/**
 * What a mover drew again over its pictures last frame (its standing neighbours' ops, clipped to its
 * box, and its creatures' silhouettes, with their painter's keys; the silhouettes it left for the
 * levels above), and what that followed: its tile, the first place it drew at, its box and its
 * creatures to silhouette. A mover that follows the same, among the same built layers, draws the same.
 */
interface Redrawn {
  readonly u: number;
  readonly v: number;
  readonly first: number;
  readonly box: Bounds;
  readonly subjects: readonly Subject[] | undefined;
  readonly out: readonly { readonly key: number; readonly op: DrawOp }[];
  readonly above: readonly { readonly k: number; readonly a: Above }[];
}

/** A level's movers' redraws of the last frame, by the tile's painter's key, and the built layers of the level and those above it they were made among. */
interface LevelRedraws {
  readonly turn: Turn;
  readonly viewZ: number;
  readonly from: number;
  readonly layers: readonly (readonly BuiltLayer[])[];
  readonly byTile: Map<number, Redrawn[]>;
}

function sameBox(a: Bounds, b: Bounds): boolean {
  return a.x0 === b.x0 && a.y0 === b.y0 && a.x1 === b.x1 && a.y1 === b.y1;
}

function sameSubjects(a: readonly Subject[] | undefined, b: readonly Subject[] | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  if (a.length !== b.length) return false;
  for (let n = 0; n < a.length; n += 1) {
    const p = a[n] as Subject;
    const q = b[n] as Subject;
    if (p.x !== q.x || p.y !== q.y || p.color !== q.color || p.key !== q.key || p.always !== q.always || p.frames.length !== q.frames.length) return false;
    for (let f = 0; f < p.frames.length; f += 1) if (p.frames[f] !== q.frames[f]) return false;
  }
  return true;
}

/** The creature Look shows, from a frame's marks (its `focus` mark), or null. */
function focusOf(marks: readonly MapMark[]): EntityId | null {
  for (const m of marks) if (m.kind === 'focus') return m.id;
  return null;
}

/** A built layer's shown tiles by tile index (`IsoRenderer.tileIndexOf`). */
const tileIndexes = new WeakMap<object, ReadonlyMap<TileIndex, number>>();

/**
 * What an op paints, world px: a sprite's drawn pixels' box (the union of its layers' cuts, each the
 * bounds of the pixels that layer draws: the box of the whole picture's drawn pixels), else its bounds.
 */
function inkBounds(op: DrawOp): Bounds {
  inkInto(op, oneInk);
  return { x0: oneInk[0] as number, y0: oneInk[1] as number, x1: oneInk[2] as number, y1: oneInk[3] as number };
}

const oneInk = new Float64Array(4);

/** {@link inkBounds}' box, its four numbers. */
const ink = new Float64Array(4);

/** One layer of a frame widening the box of its drawn pixels (frame px) in {@link ink}. */
function inkLayer(l: FrameRef | undefined): void {
  if (l === undefined || l.cut.w === 0 || l.cut.h === 0) return;
  ink[0] = Math.min(ink[0] as number, l.cut.x);
  ink[1] = Math.min(ink[1] as number, l.cut.y);
  ink[2] = Math.max(ink[2] as number, l.cut.x + l.cut.w);
  ink[3] = Math.max(ink[3] as number, l.cut.y + l.cut.h);
}

/** {@link inkBounds} written into `out` (`x0, y0, x1, y1`), with nothing made. */
function inkInto(op: DrawOp, out: Float64Array): void {
  if (op.kind !== 'sprite') {
    opBoundsInto(op, out, 0);
    return;
  }
  const f = op.frame;
  ink[0] = Infinity;
  ink[1] = Infinity;
  ink[2] = -Infinity;
  ink[3] = -Infinity;
  inkLayer(f);
  inkLayer(f.accent);
  inkLayer(f.glow);
  // Nothing drawn: an empty box at the frame's far corner.
  if (ink[0] === Infinity) {
    ink[0] = f.w;
    ink[1] = f.h;
    ink[2] = 0;
    ink[3] = 0;
  }
  const left = op.x - f.anchor.x;
  const top = op.y - f.anchor.y;
  out[0] = left + (ink[0] as number);
  out[1] = top + (ink[1] as number);
  out[2] = left + (ink[2] as number);
  out[3] = top + (ink[3] as number);
}

/** The box the keyed ops from `from` on paint, written into `out` (`x0, y0, x1, y1`). */
function boxInto(keyed: readonly Keyed[], from: number, out: Float64Array): void {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let n = from; n < keyed.length; n += 1) {
    inkInto((keyed[n] as Keyed).op, opInk);
    if ((opInk[0] as number) < x0) x0 = opInk[0] as number;
    if ((opInk[1] as number) < y0) y0 = opInk[1] as number;
    if ((opInk[2] as number) > x1) x1 = opInk[2] as number;
    if ((opInk[3] as number) > y1) y1 = opInk[3] as number;
  }
  out[0] = x0;
  out[1] = y0;
  out[2] = x1;
  out[3] = y1;
}

/** One op's ink, and a run of ops' box, as {@link boxInto} works them out. */
const opInk = new Float64Array(4);
const runBox = new Float64Array(4);

/** The box the keyed ops from `from` on paint. */
function boxOf(keyed: readonly Keyed[], from: number): Bounds {
  boxInto(keyed, from, runBox);
  return { x0: runBox[0] as number, y0: runBox[1] as number, x1: runBox[2] as number, y1: runBox[3] as number };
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

/** The moving op with its painter's key and its place among the ops of one key (pooled: {@link Context.keyedOf}). */
interface Keyed {
  key: number;
  seq: number;
  op: DrawOp;
}

/** Painter's order: by key, then by place among the ops of one key. */
const byKeyed = (a: Keyed, b: Keyed): number => a.key - b.key || a.seq - b.seq;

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
  focus: EntityId | null = null;
  night = false;
  zoom = 1;
  /** Where ops go: a static layer's standing and flat lists, or the moving pass's keyed list. */
  out: DrawOp[] = [];
  flatOut: DrawOp[] | null = null;
  keyed: Keyed[] | null = null;
  key = 0;
  /** A tile's standing ops, as the static pass pushes them. */
  standingOut: StandingOp[] | null = null;
  /** The place in the tile's order of the layer the static pass is calling, which a standing op is kept with. */
  layer: number = TileLayer.Terrain;
  /** The moving pass's creatures to silhouette, by the place of their tile in the pass's order, and the tile being called. */
  subjects: Map<number, Subject[]> | null = null;
  ord = 0;
  /** The static pass's tile and the tiles it marked as having moving pictures, by the place of the layer that marked them. */
  tileIndex: TileIndex = 0;
  marked: Map<number, Set<TileIndex>> | null = null;
  private isFlat = false;
  /** The atlas's frames asked for, by sprite, then animation: its frame count and each frame and facing's ref. */
  private readonly frames = new Map<ResolvedSprite, Map<string, { readonly count: number; readonly refs: FrameRef[] }>>();
  /** Whether the static pass is drawing a block's tile. */
  onBlock = false;
  private readonly white: Rgb = 0xffffff;
  /** The moving pass's keyed ops, made once and used again each list ({@link keyedOf}), and how many of them this list has used. */
  private readonly keyedPool: Keyed[] = [];
  private keyedUsed = 0;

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

  sprite(tile: LayerTile, key: SpriteKey, x: number, y: number, o: SpriteOptions = NO_OPTIONS): void {
    const s = this.atlas.resolve(key);
    let tMs = o.tMs ?? 0;
    if (o.variant !== undefined && s.def !== null) {
      const count = s.def.frames[o.anim ?? 'idle'] ?? 1;
      tMs = (((o.variant % count) + count) % count) * ISO_FRAME_MS;
    }
    const frame = this.frameOf(s, o.anim ?? 'idle', tMs, o.facing ?? 0);
    const steps = o.steps ?? tile.steps;
    const warm = o.light ?? (o.steps === undefined ? (tile.light ?? 0) : 0);
    let tint: Rgb | null = s.tint === 'none' ? null : (s.fg ?? o.tint ?? this.white);
    if (steps > 0 || warm > 0) tint = this.palette.lit(tint ?? this.white, steps, warm);
    if (tint === this.white) tint = null;
    // A frame with layers of its own colour carries the light step alone for them (the op made with the field, not spread into it).
    const rim = o.rim === undefined ? {} : { rim: o.rim };
    if (frame.accent !== undefined || frame.glow !== undefined) this.push({ kind: 'sprite', frame, x, y, tint, light: steps > 0 || warm > 0 ? this.palette.lit(this.white, steps, warm) : null, alpha: o.alpha ?? 1, ...rim });
    else this.push({ kind: 'sprite', frame, x, y, tint, alpha: o.alpha ?? 1, ...rim });
  }

  /** `atlas.frame`, kept per sprite and animation by its frame and facing (the atlas's answer never changes). */
  frameOf(s: ResolvedSprite, anim: string, tMs: number, facing: number): FrameRef {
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

  /** A keyed op pushed onto `keyed`, from the pool: a list's keyed ops live until its levels are listed. */
  keyedOf(keyed: Keyed[], key: number, op: DrawOp): void {
    let e = this.keyedPool[this.keyedUsed];
    if (e === undefined) {
      e = { key, seq: keyed.length, op };
      this.keyedPool.push(e);
    } else {
      e.key = key;
      e.seq = keyed.length;
      e.op = op;
    }
    this.keyedUsed += 1;
    keyed.push(e);
  }

  /** A list begun: the pool's keyed ops free again (the last list's levels hold their ops alone). */
  freeKeyed(): void {
    for (let n = 0; n < this.keyedUsed; n += 1) (this.keyedPool[n] as Keyed).op = NO_OP;
    this.keyedUsed = 0;
  }

  push(op: DrawOp): void {
    if (this.keyed !== null) this.keyedOf(this.keyed, this.key, op);
    else if (this.isFlat && this.flatOut !== null) this.flatOut.push(op);
    else {
      this.out.push(op);
      // A see-through picture (a fluid's surface, a planned building) is not drawn again: it would darken itself. On a block it is
      // (a tint on its top): the block under it is drawn again first.
      if (op.alpha === 1 || this.onBlock) this.standingOut?.push({ place: this.layer, op, bounds: inkBounds(op) });
    }
  }

  flat(on: boolean): void {
    this.isFlat = on;
  }

  moving(): void {
    const marked = this.marked;
    if (marked === null) return;
    const set = marked.get(this.layer);
    if (set === undefined) marked.set(this.layer, new Set([this.tileIndex]));
    else set.add(this.tileIndex);
  }

  silhouette(frames: readonly FrameRef[], x: number, y: number, color: Rgb, always = false): void {
    if (this.subjects === null || frames.length === 0) return;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const f of frames) {
      x0 = Math.min(x0, x - f.anchor.x);
      y0 = Math.min(y0, y - f.anchor.y);
      x1 = Math.max(x1, x - f.anchor.x + f.w);
      y1 = Math.max(y1, y - f.anchor.y + f.h);
    }
    const list = this.subjects.get(this.ord);
    const subject: Subject = { frames, x, y, color, key: this.key, bounds: { x0, y0, x1, y1 }, always };
    if (list === undefined) this.subjects.set(this.ord, [subject]);
    else list.push(subject);
  }
}

/** The lights a view is drawn in: its own, and the one it passes to. */
const lightsOf = (view: View, over: View | null): string => `${view.light},${over?.light ?? ''}`;

/** The layers a list draws, those of the light laid over it too. */
function drawnLayers(list: DrawList): Set<DrawLayer> {
  const of = new Set<DrawLayer>();
  for (const level of list.levels) for (const layer of level.layers) of.add(layer);
  for (const level of list.over?.list.levels ?? []) for (const layer of level.layers) of.add(layer);
  return of;
}

/** A built layer's ops, flat and standing. */
const opsOf = (b: BuiltLayer): number => b.flat.ops.length + b.layer.ops.length;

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
  /** The cut of the view the camera asks for, and of the view held while its layers are built. */
  private cut: IsoCut | null = null;
  private heldCut: IsoCut | null = null;
  /** The cut the static pass is building with. */
  private building: IsoCut | null = null;
  private map: CutMap | null = null;
  private order: DrawOrder | null = null;
  private readonly background: Rgb;
  private readonly everyTile: boolean;
  private readonly paced: boolean;
  private readonly clock: (() => number) | null;
  /** Where each moving layer may draw this frame, by its place in `MOVING_LAYERS`; null: any tile; `'marked'`: the tiles its static pass marked. */
  private where: (TileSet | 'marked' | null)[] = MOVING_LAYERS.map(() => null);
  private isSettled = false;
  /** The tiles the effects play on this frame. */
  private effectTiles: ReadonlySet<TileIndex> | null = null;
  /** The turn and level of the view the last frame drew. */
  private shown: { readonly turn: Turn; readonly z: number } | null = null;
  /** The camera's centre at the last frame, tiles. */
  private centre: { readonly fx: number; readonly fy: number } | null = null;
  /** The camera of a held view: the frame's, at the held view's turn and level. */
  private heldCamera: IsoCamera | null = null;
  /** The layer whose build a frame's budget ran out in, which the next frame goes on with. */
  private partial: PartialBuild | null = null;
  /**
   * The held-back view (turn and level) and the places of its layers that were an older version when it was asked for: built again
   * before it is shown, once each. A level left for a while is old in most of its chunks, and shown as it was it changed to what it
   * is chunk by chunk, half of it still old a third of a second later.
   */
  private renewing: { readonly of: string; readonly places: Set<string> } | null = null;
  /** The light shown, and the one it passes to (`light.ts`). */
  private readonly sun = new LightShown();
  /** The outdoor tiles' lighting steps in the light being drawn: night or a gloomy day, and fog ({@link useLight}). */
  private outdoor = 0;
  /** Whether the tile last lit ({@link lit}) is lit by the sky: its pictures change with the light. */
  private underSky = false;
  /** The view and light whose every layer was handed to the backend before the light passes to it. */
  private readied: string | null = null;
  /** The fire light, or null when the renderer draws none (`IsoRendererOptions.fireLight`). */
  private readonly fire: FireLight | null;
  /** A floor's corners' light, in parts, as {@link FireLight.corners} gives them. */
  private readonly cornerParts: number[] = [0, 0, 0, 0];
  /** While a flash frame's levels are listed: the outdoor tiles' pictures (`DrawList.flash`); null on other frames. */
  private flashAreas: FlashArea[] | null = null;
  /** While a frame's levels are listed: each drawn level's built layers by chunk, from the lowest, and the lowest's level. */
  private levelChunks: Map<number, BuiltLayer>[] = [];
  private levelFrom = 0;
  /** While a frame's levels are listed: the silhouettes over the pictures of a level above their creature's, by that level. */
  private readonly above = new Map<number, Above[]>();
  /** While a frame's levels are listed: each drawn level's built layers, from the lowest. */
  private levelBuilt: readonly (readonly BuiltLayer[])[] = [];
  /** While a frame's levels are listed: the view (world px, a pixel round it); a moving picture wholly outside it is left out. */
  private viewBox: Bounds = { x0: -Infinity, y0: -Infinity, x1: Infinity, y1: Infinity };
  /** The movers' redraws of the last frame, by level, in each light it was drawn in; and those of the light being listed. */
  private readonly redrawsBy = new Map<SkyLight, Map<number, LevelRedraws>>();
  private redraws = new Map<number, LevelRedraws>();
  /**
   * The tinted frames the static layers built have asked for (each frame's colours, by its id), as
   * many as the canvas backend's tint cache keeps (then forgotten), and how many of those the tile
   * last built asked for first: each counts ISO_LAYER_TINT_OPS in a paced frame's budget.
   */
  private readonly tintsSeen = new Map<number, Set<number>>();
  private tintsCount = 0;
  private stepTints = 0;
  /**
   * The ops of the tiles a paced frame built whose tinted frames were asked for first: handed with the
   * frame's list as `warm`, so the backend makes them in the frames the layer is built over, not all in
   * the frame it is first drawn.
   */
  private firstTinted: DrawOp[] = [];
  /** Each chunk column's layer keys and place by level and turn, in each light asked for, for the view level last asked ({@link namesOf}). */
  private readonly names = new Map<SkyLight, Map<number, LayerNames>>();
  /** The chunk columns found in view, by turn, level and view box, for the map drawn. */
  private readonly inView = new Map<string, readonly (readonly [number, number, number])[]>();
  /** The list last built and the turn and level of the view it drew: a held view's frames draw it as it was. */
  private last: { readonly list: DrawList; readonly turn: Turn; readonly z: number; readonly lights: string } | null = null;
  /**
   * The turn and level of the held-back view whose list was handed to the backend as `next` (null: none while it is held), and
   * of the one whose list was handed again once the backend had made the first ready: its moving pictures as they are now.
   */
  private nextOf: string | null = null;
  private freshOf: string | null = null;
  /** Whether settled frames build the views a level up and down ahead ({@link IsoRendererOptions.ahead}). */
  private readonly ahead: boolean;
  /** The cut and the camera the views built ahead are built with, and the build a settled frame's budget ran out in. */
  private aheadCut: IsoCut | null = null;
  private aheadCamera: IsoCamera | null = null;
  private aheadPartial: PartialBuild | null = null;
  /** The view (turn, level, light, place and size) whose views a level up and down were last found built: no more to build ahead for it. */
  private aheadDone: string | null = null;
  /** The way the level last changed (+1 up, −1 down): that way's view is built ahead first. */
  private lastDz = -1;
  /** Frames in a row that were settled with nothing to build, make ready or draw: none is built ahead in the first (the frame that shows a view). */
  private quiet = 0;
  /**
   * The key of the layer last built for each chunk column, level and turn (any light, view level or
   * overlays): a layer built whose pictures come out as that one's shares its flat and standing lists
   * with it (its keys too), so a backend that keeps what it drew of that one draws nothing for it.
   */
  private readonly siblings = new Map<number, string>();

  constructor(options: IsoRendererOptions) {
    const { registry, palette } = options;
    this.everyTile = options.everyTile === true;
    this.paced = options.paced === true;
    this.ahead = this.paced && options.ahead === true;
    this.clock = options.clock ?? null;
    this.fire = options.fireLight === false ? null : new FireLight();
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

  /** The turn and level of the view the last frame drew (null before the first frame): the camera's, unless its view is held. */
  get drawnView(): { readonly turn: Turn; readonly z: number } | null {
    return this.shown;
  }

  /** Whether the last list drew the camera's view with every layer at its version (none held, none standing in for a newer one). */
  get settled(): boolean {
    return this.isSettled;
  }

  /** Render-dirty marks and the scene's flashes. */
  onEvents(events: readonly GameEvent[], animFrame = 0): void {
    this.cache?.onEvents(events);
    this.fire?.onEvents(events);
    this.scene.onEvents(events, animFrame);
    layerEvents(this.scene, events);
  }

  /**
   * Render-dirty marks for a command given while time is paused: the tiles it names and the events
   * it has queued. Its events are delivered with the next tick (and heard then, flashes and all);
   * until then the layers would show its tiles as they were.
   */
  markPaused(tiles: readonly TileIndex[], pending: readonly GameEvent[]): void {
    const cache = this.cache;
    if (cache === null) return;
    for (const i of tiles) cache.markTile(i);
    cache.onEvents(pending);
    this.fire?.onEvents(pending);
  }

  /** Forget every built layer (a new world). */
  reset(): void {
    this.cache = null;
    this.fire?.reset();
    this.sun.reset();
    this.redrawsBy.clear();
    this.partial = null;
    this.cut = null;
    this.heldCut = null;
    this.map = null;
    this.shown = null;
    this.last = null;
    this.nextOf = null;
    this.freshOf = null;
    this.forgetAhead();
  }

  /** Forget what was built ahead (a new map, or every layer forgotten). */
  private forgetAhead(): void {
    this.aheadCut = null;
    this.aheadPartial = null;
    this.aheadDone = null;
    this.siblings.clear();
  }

  build(frame: IsoFrame): DrawList {
    const { readers, camera } = frame;
    const map = readers.map;
    if (this.map !== map || this.cache === null || this.cut === null || this.heldCut === null || this.order === null) {
      this.map = map;
      this.cache = new LayerCache<BuiltLayer>(map.w, map.h, map.d, this.scene);
      this.cut = new IsoCut(map);
      this.heldCut = new IsoCut(map);
      this.order = new DrawOrder(map.w, map.h);
      this.inView.clear();
      this.names.clear();
      this.redrawsBy.clear();
      this.sun.reset();
      this.readied = null;
      this.shown = null;
      this.partial = null;
      this.last = null;
      this.nextOf = null;
      this.freshOf = null;
      this.forgetAhead();
    }
    const cache = this.cache;
    const scene = this.scene;
    scene.beginFrame(readers, frame.view);
    cache.resolve(readers);
    this.fire?.update(readers, cache);
    const ctx = this.ctx;
    ctx.surface.setBiome(scene.biome);
    ctx.scene = scene;
    ctx.readers = readers;
    ctx.animMs = frame.animMs;
    ctx.reducedMotion = frame.view.reducedMotion === true;
    ctx.focus = focusOf(frame.marks);
    ctx.zoom = camera.zoom;
    // The outdoors' light: a steady one, a key of the layers; or two, the view drawn in both and the one it passes to (dusk, dawn,
    // a change of the weather) laid over the other, at a share that grows frame by frame (T-1832).
    const sky = skyNow(readers, scene.daylight, scene.weather, ctx.reducedMotion);
    const sun = this.sun;
    sun.aim(sky, !this.paced || ctx.reducedMotion);
    const light = sun.from as SkyLight;
    const toward = sun.to;
    const passing = toward !== null && sun.t > 0;

    // The view the camera asks for. A turn or a level change whose layers are not all built as the world is when it is asked for (an
    // older one of a level seen before is what it was then), or not all drawn by the backend yet, holds the view last drawn while they
    // are built, nearest the view's centre first, within the frame's budget; then the new view is drawn.
    const spent: Spent = this.clock === null ? { builds: 0, ops: 0 } : { builds: 0, ops: 0, t0: this.clock() };
    const pending: DrawLayer[] = [];
    const going = this.partial;
    const want = this.viewOf(frame, camera, this.cut, light);
    const wantOver = toward === null ? null : this.viewOf(frame, camera, this.cut, toward);
    let drawn = want;
    let over = passing ? wantOver : null;
    const held = this.shown;
    if (held !== null && held.z !== camera.z) this.lastDz = camera.z > held.z ? 1 : -1;
    const wanted = `${want.turn},${want.z}`;
    const missing = over === null ? want.missing : [...want.missing, ...over.missing];
    const changing = this.paced && held !== null && (held.turn !== want.turn || held.z !== want.z);
    if (!changing) this.renewing = null;
    else if (this.renewing?.of !== wanted) this.renewing = { of: wanted, places: new Set(missing.filter((s) => s.older !== undefined).map((s) => s.place)) };
    const renewing = this.renewing?.places;
    // A jump to another place and level is drawn at once, whole: held, the old level would be shown at the new place.
    const was = this.centre;
    const far = was !== null && Math.max(Math.abs(camera.fx - was.fx), Math.abs(camera.fy - was.fy)) > ISO_JUMP_TILES;
    const jumped = changing && far;
    // A jump on one level: what it brings into view (not among the layers last drawn) is drawn as it is now, not as it was when last seen.
    const lastDrawn = far && !changing && this.last !== null ? drawnLayers(this.last.list) : null;
    this.centre = { fx: camera.fx, fy: camera.fy };
    let atOnce = jumped;
    const lacking = this.partialFirst(missing.filter((s) => s.older === undefined || renewing?.has(s.place) === true), changing);
    let next: DrawList | undefined;
    let nextShows = false;
    let frozen: DrawList | null = null;
    // Held too until the new view's list has been handed to the backend (`next`), made ready, handed again and made ready again.
    if (changing && !jumped && (lacking.length > 0 || frame.behind === true || this.freshOf !== wanted)) {
      const heldCamera = this.heldCameraOf(camera, held);
      const heldFrame = { ...frame, camera: heldCamera };
      const old = this.viewOf(heldFrame, heldCamera, this.heldCut, light);
      const oldOver = over === null ? null : this.viewOf(heldFrame, heldCamera, this.heldCut, over.light);
      // Held only when the held view is whole from what is kept (a jump elsewhere is built at once).
      if (old.missing.every((s) => s.older !== undefined) && oldOver?.missing.every((s) => s.older !== undefined) !== false) {
        if (lacking.length > 0) {
          this.use(want);
          spent.held = true;
          for (const slot of lacking) {
            if (!this.budgetLeft(spent)) break;
            const built = this.buildPaced(slot, spent);
            if (built === null) break;
            renewing?.delete(slot.place);
            pending.push(built.flat, built.layer);
          }
          spent.held = false;
        } else if (this.nextOf !== wanted || frame.behind !== true) {
          // Every layer of the new view built: its list, for the backend to make ready what the frame that shows it draws (each
          // layer's older one standing in where it has one); once that is ready, its list again, its moving pictures as they are
          // now, for the frame drawn ahead from it, so the frame that shows the view draws again only what moved since.
          for (const slot of want.missing) slot.layer ??= slot.older;
          for (const slot of over?.missing ?? []) slot.layer ??= slot.older;
          next = this.listed(want, over, frame);
          nextShows = this.nextOf === wanted;
          if (nextShows) this.freshOf = wanted;
          this.nextOf = wanted;
        }
        drawn = old;
        over = oldOver;
        frozen = this.frozenFor(old, over);
      } else atOnce = true;
    }
    if (drawn === want) {
      this.nextOf = null;
      this.freshOf = null;
    }

    // The drawn view's layers: the kept ones, then the missing ones nearest the view's centre first.
    // One with an older layer of its place to stand in (a light step, a chunk marked dirty) is built
    // within the frame's budget, ISO_LAYER_REDRAWS_PER_FRAME layers and ISO_LAYER_BUILD_OPS_PER_FRAME
    // ops drawn, a large one over several frames, the older layer drawn meanwhile; one with none (the
    // first frame, a pan) is built at once, and so is every one a jump brings into view. A held view drawn at the place of the list last
    // drawn is that list as it was (its layers and moving pictures), only its marks drawn again.
    this.use(drawn);
    let settled = drawn === want;
    let list: DrawList;
    if (frozen !== null) {
      const top = this.marksOf(frame);
      list = { ...frozen, top, ...(frozen.over === undefined ? {} : { over: { ...frozen.over, list: { ...frozen.over.list, top } } }) };
    }
    else {
      for (const slot of this.partialFirst(over === null ? drawn.missing : [...drawn.missing, ...over.missing])) {
        if (slot.layer !== undefined) continue;
        const older = slot.older;
        if (this.paced && older !== undefined && !atOnce && lastDrawn?.has(older.layer) !== false) {
          const built = this.budgetLeft(spent) ? this.buildPaced(slot, spent) : null;
          if (built === null) {
            slot.layer = older;
            settled = false;
          }
          continue;
        }
        this.buildSlot(slot, spent);
      }
      list = this.listed(drawn, over, frame);
    }
    // A build begun for a layer no longer wanted is dropped.
    if (this.partial === going && going !== null && !spent.resumed) this.partial = null;
    this.shown = { turn: drawn.turn, z: drawn.z };
    this.last = { list, turn: drawn.turn, z: drawn.z, lights: lightsOf(drawn, over) };
    const warm = this.firstTinted;
    if (warm.length > 0) this.firstTinted = [];
    // The light the view is about to pass to: its layers built and its frame drawn out of sight, a little a frame, and only then does
    // the light move, so none of it changes before the rest can.
    let ready = passing;
    const spareMs = sun.spare(ISO_AHEAD_BUILD_MS, ISO_HELD_BUILD_MS);
    if (toward === null || passing) this.readied = null;
    if (!passing && wantOver !== null && drawn === want && frozen === null) {
      const name = `${wanted},${wantOver.light}`;
      if (this.readied === name) ready = frame.behind !== true;
      else if (this.buildOut(wantOver, spareMs, pending) && pending.length === 0) {
        this.readied = name;
        for (const level of wantOver.slots) for (const slot of level) pending.push((slot.layer as BuiltLayer).flat, (slot.layer as BuiltLayer).layer);
        next = this.listOf(wantOver, frame);
        nextShows = true;
      }
    }
    sun.advance(sky, frame.animMs, ready);
    this.isSettled = settled && sun.settled(sky);
    // A settled frame's spare time, from the second in a row and with no light waited for (whose half-built layer it would let go): the views a level up and down built ahead, and listed for the backend to draw.
    const quiet = this.ahead && (toward === null || passing) && settled && drawn === want && frozen === null && spent.builds === 0 && pending.length === 0 && next === undefined && warm.length === 0 && frame.behind !== true && this.partial === null;
    this.quiet = quiet ? this.quiet + 1 : 0;
    if (!passing && toward !== null) list = { ...list, toward, towardMs: spareMs };
    if (this.quiet > 1) return { ...list, ahead: this.buildAhead(frame, camera, toward ?? light, sky.coming) };
    return pending.length === 0 && next === undefined && warm.length === 0
      ? list
      : { ...list, ...(pending.length > 0 ? { pending } : {}), ...(next === undefined ? {} : nextShows ? { next, nextShows } : { next }), ...(warm.length > 0 ? { warm } : {}) };
  }

  /**
   * The layers a view lacks built out of sight within `ms` of a frame, whatever else the frame has
   * built (some frames always build something), and put in `out`: whether it has them all, an older one
   * standing in where there is one.
   */
  private buildOut(view: View, ms: number, out: DrawLayer[]): boolean {
    const todo = view.missing.filter((s) => s.older === undefined);
    for (const slot of view.missing) slot.layer ??= slot.older;
    if (todo.length === 0) return true;
    const spent: Spent = this.clock === null ? { builds: 0, ops: 0, held: true, ms } : { builds: 0, ops: 0, held: true, ms, t0: this.clock() };
    this.buildAheadOf(view, todo, spent, out);
    return todo.every((s) => s.layer !== undefined);
  }

  /** Layers of a view not shown built within what is `spent` of a frame, going on with the one last begun so. */
  private buildAheadOf(view: View, todo: readonly Slot[], spent: Spent, out: DrawLayer[]): void {
    const partial = this.partial;
    this.use(view);
    this.partial = this.aheadPartial;
    for (const slot of this.partialFirst(todo)) {
      if (!this.budgetLeft(spent)) break;
      const built = this.buildPaced(slot, spent);
      if (built === null) break;
      out.push(built.flat, built.layer);
    }
    this.aheadPartial = this.partial;
    this.partial = partial;
  }

  /**
   * The layers of the views a level up and a level down (the way the level last changed first) that
   * no layer of their places stands in for, built a tile at a time within ISO_AHEAD_BUILD_MS (a step at
   * least; with no clock ISO_HELD_BUILD_OPS_PER_FRAME ops), nearest the view's centre first, going on in the next
   * settled frame: the layers finished in this one. Before them, in the hours before dusk or dawn, those
   * of the view itself in the light it will pass to (`coming`). Once all are found built for the camera's
   * view, nothing more is asked until it changes.
   */
  private buildAhead(frame: IsoFrame, camera: IsoCamera, light: SkyLight, coming: SkyLight | null): DrawLayer[] {
    const out: DrawLayer[] = [];
    const map = this.map as CutMap;
    const origin = camera.origin();
    const done = `${camera.turn},${camera.z},${light},${coming ?? ''},${camera.zoom},${camera.viewW},${camera.viewH},${origin.x},${origin.y}`;
    if (this.aheadDone === done) return out;
    const spent: Spent = this.clock === null ? { builds: 0, ops: 0, held: true, ms: ISO_AHEAD_BUILD_MS } : { builds: 0, ops: 0, held: true, ms: ISO_AHEAD_BUILD_MS, t0: this.clock() };
    this.aheadCut ??= new IsoCut(map);
    let left = false;
    const views: (readonly [number, SkyLight])[] = this.lastDz > 0 ? [[1, light], [-1, light]] : [[-1, light], [1, light]];
    if (coming !== null && coming !== light) views.unshift([0, coming]);
    for (const [dz, at] of views) {
      const z = camera.z + dz;
      if (z < 0 || z >= map.d) continue;
      const c = this.aheadCameraOf(camera, z);
      const view = this.viewOf({ ...frame, camera: c }, c, this.aheadCut, at);
      const todo = view.missing.filter((s) => s.older === undefined);
      if (todo.length === 0) continue;
      left = true;
      if (!this.budgetLeft(spent)) break;
      this.buildAheadOf(view, todo, spent, out);
    }
    if (!left) this.aheadDone = done;
    return out;
  }

  /** A camera at the frame's camera's centre, size, zoom and turn, on level `z`: a view built ahead. */
  private aheadCameraOf(camera: IsoCamera, z: number): IsoCamera {
    let c = this.aheadCamera;
    if (c === null || c.map !== camera.map) {
      c = new IsoCamera(camera.map);
      this.aheadCamera = c;
    }
    c.fx = camera.fx;
    c.fy = camera.fy;
    c.zoom = camera.zoom;
    c.resize(camera.viewW, camera.viewH);
    c.turn = camera.turn;
    c.z = z;
    return c;
  }

  /**
   * A view's list, and while the light passes, the same view in the light it goes to (`over`), laid over
   * it at the passage's share: but for a view no light changes (every layer of it the same in both).
   */
  private listed(view: View, over: View | null, frame: IsoFrame): DrawList {
    for (const light of this.redrawsBy.keys()) if (light !== view.light && light !== over?.light) this.redrawsBy.delete(light);
    const list = this.listOf(view, frame);
    if (over === null || view.slots.every((level, n) => level.every((s, c) => s.layer === over.slots[n]?.[c]?.layer))) return list;
    return { ...list, over: { list: this.listOf(over, frame), share: this.shareNow() } };
  }

  /** The share the light being passed to is laid over the other at, this frame. */
  private shareNow(): number {
    const { from, to, t } = this.sun;
    return from === null || to === null ? 0 : shareOf(from, to, t);
  }

  /** A view's list in its light: its levels (each with its moving pass) and the marks; every slot of the view has its layer. */
  private listOf(view: View, frame: IsoFrame): DrawList {
    const ctx = this.ctx;
    this.use(view);
    let redraws = this.redrawsBy.get(view.light);
    if (redraws === undefined) {
      redraws = new Map();
      this.redrawsBy.set(view.light, redraws);
    }
    this.redraws = redraws;
    // Each layer's tiles once a frame: one asked for two of its parts answers once.
    ctx.freeKeyed();
    const asked = new Map<MovingTilesFn, TileSet | 'marked' | null>();
    for (let l = 0; l < MOVING_LAYERS.length; l += 1) {
      const where = (MOVING_LAYERS[l] as (typeof MOVING_LAYERS)[number])[2];
      if (where === null) this.where[l] = null;
      else if (where === 'marked') this.where[l] = this.everyTile ? null : 'marked';
      else {
        if (!asked.has(where)) asked.set(where, where(ctx));
        this.where[l] = this.everyTile ? null : (asked.get(where) ?? null);
      }
    }
    this.effectTiles = (asked.get(effectTiles) as ReadonlySet<TileIndex> | null | undefined) ?? null;
    const order = this.order as DrawOrder;
    const layersOf = view.slots.map((slots) => slots.map((s) => s.layer as BuiltLayer));
    this.levelChunks = layersOf.map((built) => {
      const byChunk = new Map<number, BuiltLayer>();
      for (const b of built) byChunk.set(b.chunk, b);
      return byChunk;
    });
    this.levelBuilt = layersOf;
    this.levelFrom = view.from;
    this.above.clear();
    const cam = view.camera;
    const o = cam.origin();
    this.viewBox = { x0: -o.x / cam.zoom - 1, y0: -o.y / cam.zoom - 1, x1: (cam.viewW - o.x) / cam.zoom + 1, y1: (cam.viewH - o.y) / cam.zoom + 1 };
    this.flashAreas = flashNow(ctx) ? [] : null;
    const levels: DrawLevel[] = layersOf.map((built, n) => this.level(view.from + n, built, order));
    const flash = this.flashAreas;
    this.flashAreas = null;
    for (const k of this.redraws.keys()) if (k < view.from || k >= view.from + layersOf.length) this.redraws.delete(k);
    this.levelChunks = [];
    this.levelBuilt = [];
    this.above.clear();
    const dc = view.camera;
    const origin = dc.origin();
    const list: DrawList = { viewW: dc.viewW, viewH: dc.viewH, originX: origin.x, originY: origin.y, zoom: dc.zoom, background: this.background, levels, top: this.marksOf(frame), light: view.light };
    return flash !== null && flash.length > 0 ? { ...list, flash } : list;
  }

  /** The marks, over everything, drawn in the view the context is set to. */
  private marksOf(frame: IsoFrame): DrawOp[] {
    const ctx = this.ctx;
    ctx.keyed = null;
    ctx.out = [];
    ctx.standingOut = null;
    drawMarks(ctx, frame.marks);
    return ctx.out;
  }

  /**
   * The list last drawn, when it drew this view at the same place, size and zoom: a held view is
   * drawn as it was while the new one is made ready (its moving pictures still), so a held frame
   * spends its time on the new view; while the light passes it goes on passing. Its pending layers and
   * next list are not its own.
   */
  private frozenFor(view: View, over: View | null): DrawList | null {
    const last = this.last;
    if (last === null || last.turn !== view.turn || last.z !== view.z || last.lights !== lightsOf(view, over)) return null;
    const l = last.list;
    const c = view.camera;
    const origin = c.origin();
    if (l.originX !== origin.x || l.originY !== origin.y || l.zoom !== c.zoom || l.viewW !== c.viewW || l.viewH !== c.viewH) return null;
    const still = (d: DrawList): DrawList => ({ viewW: d.viewW, viewH: d.viewH, originX: d.originX, originY: d.originY, zoom: d.zoom, background: d.background, levels: d.levels, top: d.top, ...(d.light === undefined ? {} : { light: d.light }) });
    return l.over === undefined ? still(l) : { ...still(l), over: { list: still(l.over.list), share: this.shareNow() } };
  }

  /** A camera at the frame's camera's centre, size and zoom, with the held view's turn and level. */
  private heldCameraOf(camera: IsoCamera, held: { readonly turn: Turn; readonly z: number }): IsoCamera {
    let c = this.heldCamera;
    if (c === null || c.map !== camera.map) {
      c = new IsoCamera(camera.map);
      this.heldCamera = c;
    }
    c.fx = camera.fx;
    c.fy = camera.fy;
    c.zoom = camera.zoom;
    c.resize(camera.viewW, camera.viewH);
    c.turn = held.turn;
    c.z = held.z;
    return c;
  }

  /** A view's layers in view, each with its kept layer at its version, or the older one of its place. */
  private viewOf(frame: IsoFrame, camera: IsoCamera, cut: IsoCut, light: SkyLight): View {
    let named = this.names.get(light);
    if (named === undefined) {
      named = new Map();
      this.names.set(light, named);
    }
    const cache = this.cache as LayerCache<BuiltLayer>;
    cut.setView(camera.z, camera.turn);
    const { from, to } = levelsDrawn(camera.z);
    const origin = camera.origin();
    const zoom = camera.zoom;
    const rect = { x0: -origin.x / zoom, y0: -origin.y / zoom, x1: (camera.viewW - origin.x) / zoom, y1: (camera.viewH - origin.y) / zoom };
    const slots: Slot[][] = [];
    const missing: Slot[] = [];
    for (let k = from; k <= to; k += 1) {
      const level: Slot[] = [];
      const inView = this.chunksInView(camera.projection, k, rect);
      // Index loops, not destructured: a destructured element is iterated, which makes objects every frame.
      for (let c = 0; c < inView.length; c += 1) {
        const chunk = inView[c] as readonly [number, number, number];
        const cx = chunk[0];
        const cy = chunk[1];
        const distance = chunk[2];
        const version = cache.levelVersion(cx, cy, k);
        const names = this.namesOf(named, cx, cy, k, camera.turn, light, camera.z);
        const overlay = overlayKey(frame, cx, cy, k);
        if (names.overlay !== overlay) {
          names.overlay = overlay;
          names.full = names.place + overlay;
          names.bare = names.barePlace + overlay;
        }
        const key = pass8Switch.keysOff ? names.place + overlay : names.full;
        // One with nothing under the sky is kept once for every light.
        let layer = cache.get(names.lightless ? names.bare : key, version);
        if (layer === undefined) {
          layer = cache.get(names.lightless ? key : names.bare, version);
          if (layer !== undefined) names.lightless = !names.lightless;
        }
        const { place, barePlace } = names;
        const slot: Slot = { cx, cy, k, key, version, distance, light, bare: names.bare, place, barePlace, older: layer === undefined ? (cache.standIn(place) ?? cache.standIn(barePlace)) : undefined, layer };
        if (layer === undefined) missing.push(slot);
        level.push(slot);
      }
      slots.push(level);
    }
    missing.sort((a, b) => a.distance - b.distance);
    return { frame, camera, cut, projection: camera.projection, turn: camera.turn, z: camera.z, from, light, slots, missing };
  }

  /**
   * A chunk column's place on level `k` under a turn, light and view level, its layer's key but its
   * overlays': kept by column, level and turn (`named`, the light's), so a frame of the same view makes no strings.
   */
  private namesOf(named: Map<number, LayerNames>, cx: number, cy: number, k: number, turn: Turn, light: SkyLight, viewZ: number): LayerNames {
    const cache = this.cache as LayerCache<BuiltLayer>;
    // Kept by depth below the view's level too, so the views built ahead do not make the view's names again.
    const at = (((k * 4 + turn) * cache.rows + cy) * cache.cols + cx) * (ISO_LEVELS_BELOW + 1) + Math.max(0, Math.min(ISO_LEVELS_BELOW, viewZ - k));
    let n = named.get(at);
    if (n === undefined || n.viewZ !== viewZ) {
      n = { viewZ, place: layerKey(cx, cy, k, turn, light, viewZ), barePlace: layerKey(cx, cy, k, turn, ANY_LIGHT, viewZ), overlay: null, full: '', bare: '', lightless: n?.lightless ?? false };
      named.set(at, n);
    }
    return n;
  }

  /** The light the pictures are drawn in from here on. */
  private useLight(light: SkyLight): void {
    this.outdoor = stepsOf(light);
    this.ctx.night = nightOf(light);
  }

  /** The context and the static pass set to a view, in its light. */
  private use(view: View): void {
    const ctx = this.ctx;
    ctx.turn = view.turn;
    ctx.projection = view.projection;
    ctx.viewZ = view.z;
    ctx.fromZ = view.from;
    this.building = view.cut;
    this.useLight(view.light);
  }

  /** Keep a layer built for a slot, as the one that stands in at its place: one that no light changes at its place in every light. */
  private keep(slot: Slot, built: BuiltLayer): void {
    const cache = this.cache as LayerCache<BuiltLayer>;
    slot.layer = built;
    if (!built.lightless) cache.dropPlace(slot.barePlace);
    cache.put(built, built.lightless ? slot.barePlace : slot.place);
  }

  /** Build a slot's layer, keep it and count it. */
  private buildSlot(slot: Slot, spent: Spent): BuiltLayer {
    const mark = this.firstTinted.length;
    this.useLight(slot.light);
    const built = this.buildLayer(slot);
    // Built at once and drawn in this frame: its tinted frames are made as it is drawn.
    this.firstTinted.length = mark;
    this.keep(slot, built);
    spent.builds += 1;
    spent.ops += opsOf(built);
    return built;
  }

  /**
   * Whether the frame may build more: fewer than ISO_LAYER_REDRAWS_PER_FRAME layers, ISO_LAYER_BUILD_OPS_PER_FRAME ops drawn; a
   * held view's frame (its picture drawn as it was) builds the new view's layers, as many as fit in ISO_HELD_BUILD_MS on the game's
   * clock, or without one in ISO_HELD_BUILD_OPS_PER_FRAME.
   */
  private budgetLeft(spent: Spent): boolean {
    return spent.held === true ? !this.heldSpent(spent) : spent.builds < ISO_LAYER_REDRAWS_PER_FRAME && spent.ops < ISO_LAYER_BUILD_OPS_PER_FRAME;
  }

  /** Whether a held view's frame has spent ISO_HELD_BUILD_MS, past its first step of a build (each frame builds some); with no clock, its ops. */
  private heldSpent(spent: Spent): boolean {
    if (this.clock === null || spent.t0 === undefined) return spent.ops >= ISO_HELD_BUILD_OPS_PER_FRAME;
    return spent.ops > 0 && this.clock() - spent.t0 >= (spent.ms ?? ISO_HELD_BUILD_MS);
  }

  /** Slots with the one whose build an earlier frame began first (it goes on before another begins); `held`, a held view's, at whatever version it began. */
  private partialFirst(slots: readonly Slot[], held = false): readonly Slot[] {
    const p = this.partial;
    if (p === null) return slots;
    const at = slots.findIndex((s) => s.key === p.key && (held || s.version === p.version) && s.place === p.place);
    return at <= 0 ? slots : [slots[at] as Slot, ...slots.slice(0, at), ...slots.slice(at + 1)];
  }

  /**
   * Build a slot's layer a tile at a time until the frame's ops run out, going on with the build an
   * earlier frame began for it: the layer, kept and counted, once built; null while it goes on. A held
   * view's build goes on though its chunk changed since, and is kept at the version it began at: begun
   * again at each change, one beside flowing water might never end, and hold the view with it.
   */
  private buildPaced(slot: Slot, spent: Spent): BuiltLayer | null {
    this.useLight(slot.light);
    let p = this.partial;
    if (p !== null && p.key === slot.key && (p.version === slot.version || spent.held === true) && p.place === slot.place) spent.resumed = true;
    else {
      p = { key: slot.key, version: slot.version, place: slot.place, steps: this.layerSteps(slot.cx, slot.cy, slot.k, slot.key, slot.version, slot.bare) };
      if (spent.held === true) spent.ops += ISO_LAYER_BEGIN_OPS;
    }
    this.partial = null;
    spent.builds += 1;
    for (;;) {
      const step = p.steps.next();
      if (step.done === true) {
        const built = step.value;
        this.keep(slot, built);
        return built;
      }
      // A held view's layers are drawn by the backend over the frames after, its tinted frames weighed there.
      if (spent.held === true) this.firstTinted.length = 0;
      spent.ops += step.value + (spent.held === true ? 0 : ISO_LAYER_TINT_OPS * this.stepTints);
      if (spent.held === true ? this.heldSpent(spent) : spent.ops >= ISO_LAYER_BUILD_OPS_PER_FRAME) {
        this.partial = p;
        // The context let go of the build's lists until it goes on.
        const ctx = this.ctx;
        ctx.marked = null;
        ctx.flatOut = null;
        ctx.standingOut = null;
        ctx.out = [];
        return null;
      }
    }
  }

  /**
   * The chunk columns whose pictures on level `k` may reach the view, in painter's order of their
   * nearest corner (`u + v`, then `u`): a chunk's pictures never cover those of a chunk after it.
   */
  private chunksInView(proj: IsoProjection, k: number, view: { x0: number; y0: number; x1: number; y1: number }): readonly (readonly [number, number, number])[] {
    const memoKey = `${proj.turn},${k},${view.x0},${view.y0},${view.x1},${view.y1}`;
    const hit = this.inView.get(memoKey);
    if (hit !== undefined) return hit;
    if (this.inView.size >= IN_VIEW_KEPT) this.inView.clear();
    const found = this.findChunksInView(proj, k, view);
    this.inView.set(memoKey, found);
    return found;
  }

  private findChunksInView(proj: IsoProjection, k: number, view: { x0: number; y0: number; x1: number; y1: number }): (readonly [number, number, number])[] {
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

  /**
   * The static layer of one chunk column on level `k`: every tile the cut shows, in painter's order,
   * each through the static layers. A layer kept for the same key whose chunk column has not changed
   * since (its level's items alone have: 13's render-dirty signal) is built again from it: each
   * tile's pictures before, between and after its items as they were, its items drawn again.
   */
  private buildLayer(slot: Slot): BuiltLayer {
    const steps = this.layerSteps(slot.cx, slot.cy, slot.k, slot.key, slot.version, slot.bare);
    for (;;) {
      const step = steps.next();
      if (step.done === true) return step.value;
    }
  }

  /**
   * {@link buildLayer} a tile at a time: after each tile it yields the ops it drew for it (not those
   * kept from the old layer), and it may go on in a later frame of the same view and light. One with no
   * tile under the sky is keyed by `bare`, the same in every light.
   */
  private *layerSteps(cx: number, cy: number, k: number, lit: string, version: number, bare: string): Generator<number, BuiltLayer, void> {
    const ctx = this.ctx;
    const cut = this.building as IsoCut;
    const cache = this.cache as LayerCache<BuiltLayer>;
    const map = ctx.readers.map;
    const proj = ctx.projection;
    const column = cache.wholeVersion(cx, cy, k);
    const kept = cache.peek(lit) ?? cache.peek(bare);
    let lightless = true;
    const old = kept !== undefined && kept.column === column && kept.version !== version ? kept : undefined;
    const oldOps = old?.layer.ops;
    const oldFlats = old?.flat.ops;
    const ops: DrawOp[] = [];
    const flats: DrawOp[] = [];
    const tiles: LayerTile[] = [];
    const blocks: LayerTile[] = [];
    const standing = new Map<TileIndex, StandingOp[]>();
    const marked = new Map<number, Set<TileIndex>>();
    const segs: number[] = [];
    ctx.marked = marked;
    ctx.keyed = null;
    ctx.out = ops;
    ctx.flatOut = flats;
    let n = 0;
    const copy = (from: readonly DrawOp[], to: DrawOp[], a: number, b: number): void => {
      for (let p = a; p < b; p += 1) to.push(from[p] as DrawOp);
    };
    const local = chunkOrder(ctx.turn);
    for (let t = 0; t < local.length; t += 1) {
      const d = local[t] as readonly [number, number];
      const x = cx * CHUNK_SIZE + d[0];
      const y = cy * CHUNK_SIZE + d[1];
      if (x >= map.w || y >= map.h) continue;
      const mask = cut.mask(x, y, k);
      if (mask === 0) continue;
      const opsBefore = ops.length + flats.length;
      const opsAt = ops.length;
      const flatsAt = flats.length;
      let copied = 0;
      const i = map.index(x, y, k);
      const { u, v } = proj.viewOf(x, y);
      const p = proj.projectView(u + 0.5, v + 0.5, k);
      const tile: LayerTile = this.lit({ x, y, z: k, u, v, i, mask, sx: p.sx, sy: p.sy, steps: 0 });
      if (this.underSky) lightless = false;
      const own: StandingOp[] = [];
      ctx.standingOut = own;
      ctx.tileIndex = i;
      ctx.onBlock = (mask & CUT_BLOCK) !== 0;
      const at = segs.length;
      segs.push(i, mask, ops.length, 0, 0, 0, 0, flats.length, 0, 0, 0, 0);
      const s = n * SEG;
      if (old !== undefined && oldOps !== undefined && oldFlats !== undefined && old.segs[s] === i && old.segs[s + 1] === mask) {
        // Items-only: the tile's other pictures as they were, its items drawn again.
        const was = old.standing.get(i) ?? [];
        const seg = (m: number): number => old.segs[s + m] as number;
        copied = seg(3) - seg(2) + seg(8) - seg(7) + seg(5) - seg(4) + seg(10) - seg(9);
        copy(oldOps, ops, seg(2), seg(3));
        copy(oldFlats, flats, seg(7), seg(8));
        for (const st of was) if (st.place < TileLayer.Item) own.push(st);
        segs[at + 3] = ops.length;
        segs[at + 8] = flats.length;
        this.staticLayer(tile, TileLayer.Item, drawItems);
        segs[at + 4] = ops.length;
        segs[at + 9] = flats.length;
        copy(oldOps, ops, seg(4), seg(5));
        copy(oldFlats, flats, seg(9), seg(10));
        for (const st of was) if (st.place > TileLayer.Item && st.place < ITEMS_OVER) own.push(st);
        segs[at + 5] = ops.length;
        segs[at + 10] = flats.length;
        this.staticLayer(tile, ITEMS_OVER, drawItemsOver);
        for (const [place, set] of old.marked) {
          if (!set.has(i)) continue;
          const to = marked.get(place);
          if (to === undefined) marked.set(place, new Set([i]));
          else to.add(i);
        }
      } else {
        for (let sl = 0; sl < STATIC_LAYERS.length; sl += 1) {
          const layerId = (STATIC_LAYERS[sl] as (typeof STATIC_LAYERS)[number])[0];
          const layer = (STATIC_LAYERS[sl] as (typeof STATIC_LAYERS)[number])[1];
          if (layerId === TileLayer.Item) {
            segs[at + 3] = ops.length;
            segs[at + 8] = flats.length;
          }
          this.staticLayer(tile, layerId, layer);
          if (layerId === TileLayer.Item) {
            segs[at + 4] = ops.length;
            segs[at + 9] = flats.length;
          } else if (layerId === TileLayer.Plant) {
            segs[at + 5] = ops.length;
            segs[at + 10] = flats.length;
          }
        }
      }
      segs[at + 6] = ops.length;
      segs[at + 11] = flats.length;
      n += 1;
      if (own.length > 0) standing.set(i, own);
      if ((mask & CUT_SEEN) !== 0 && (mask & CUT_BLOCK) === 0) tiles.push(tile);
      else if ((mask & CUT_BLOCK) !== 0 && anyMarked(marked, i)) blocks.push(tile);
      this.stepTints = this.tintsAskedFirst(ops, opsAt) + this.tintsAskedFirst(flats, flatsAt);
      yield ops.length + flats.length - opsBefore - copied;
      // Going on, perhaps in a later frame: the context back on this build's lists.
      ctx.marked = marked;
      ctx.keyed = null;
      ctx.out = ops;
      ctx.flatOut = flats;
    }
    ctx.standingOut = null;
    ctx.flatOut = null;
    ctx.marked = null;
    const key = lightless ? bare : lit;
    const flatKey = `flat:${key}`;
    // Flat pictures that came out as they were (an item moved on the chunk's floors) keep their layer
    // and its version, so a backend keeps what it drew of them.
    // Pictures that came out as those of the layer last built for the same chunk column, level and turn
    // under another key (another view level, light step or overlays: a level's layers below the view
    // are most often the same from the levels next to it) share its lists, and their keys.
    const at = ((k * 4 + ctx.turn) * cache.rows + cy) * cache.cols + cx;
    const siblingKey = this.siblings.get(at);
    const sibling = siblingKey !== undefined && siblingKey !== key ? cache.peek(siblingKey) : undefined;
    this.siblings.set(at, key);
    const flat =
      kept !== undefined && sameOps(kept.flat.ops, flats)
        ? kept.flat
        : sibling !== undefined && sameOps(sibling.flat.ops, flats)
          ? sibling.flat
          : { key: flatKey, version, ops: flats, bounds: boundsOf(flats) };
    const layer = sibling !== undefined && sameOps(sibling.layer.ops, ops) ? sibling.layer : { key, version, ops, bounds: boundsOf(ops) };
    return { key, version, chunk: cy * cache.cols + cx, flat, layer, tiles, standing, marked, blocks, column, segs: Int32Array.from(segs), lightless };
  }

  /** The tinted frames the ops from `from` on ask for (as the canvas backend draws them) that no layer built has asked for before. */
  private tintsAskedFirst(ops: readonly DrawOp[], from: number): number {
    let first = 0;
    for (let n = from; n < ops.length; n += 1) {
      const op = ops[n] as DrawOp;
      if (op.kind !== 'sprite') continue;
      const f = op.frame;
      let mine = this.tintAskedFirst(f, op.tint, op.rim ?? null);
      if (f.accent !== undefined) mine += this.tintAskedFirst(f.accent, op.light === undefined ? op.tint : op.light, null);
      if (f.glow !== undefined) mine += this.tintAskedFirst(f.glow, op.light === undefined ? op.tint : null, null);
      if (mine > 0) this.firstTinted.push(op);
      first += mine;
    }
    return first;
  }

  /** 1 when a layer of a frame drawn tinted (or mirrored) is asked for first, else 0 (a rim's colour is not told apart). */
  private tintAskedFirst(f: FrameRef, tint: Rgb | null, rim: Rgb | null): number {
    if (f.cut.w === 0 || f.cut.h === 0 || (tint === null && rim === null && !f.flip)) return 0;
    const color = (tint ?? 0xffffff) & 0xffffff;
    let seen = this.tintsSeen.get(f.id);
    if (seen?.has(color) === true) return 0;
    if (this.tintsCount >= SPRITE_TINT_CACHE) {
      this.tintsSeen.clear();
      this.tintsCount = 0;
      seen = undefined;
    }
    if (seen === undefined) {
      seen = new Set();
      this.tintsSeen.set(f.id, seen);
    }
    seen.add(color);
    this.tintsCount += 1;
    return 1;
  }

  /**
   * Whether a tile is lit as the outdoors: an outdoor tile, and a cut top (a discovered block's, or
   * an undiscovered one's drawn in the material of the block above) whose column, walked up through
   * blocks (an undiscovered tile counts as one, so a hidden cave gives nothing away), reaches an
   * outdoor tile within `ISO_CUT_SKY_LEVELS` levels: a hill one or two levels tall cut by the view's
   * level darkens with the land round it. A cut under a hall's floor, or deeper under the ground, does not.
   */
  private outdoorTile(i: TileIndex, mask: number): boolean {
    const map = this.ctx.readers.map;
    if (map.isOutdoor(i)) return true;
    if ((mask & (CUT_SECTION | CUT_UNDER_SEEN)) === 0 && !this.scene.mound(i)) return false;
    const plane = map.w * map.h;
    const end = plane * map.d;
    let a = i;
    for (let n = 0; n < ISO_CUT_SKY_LEVELS; n += 1) {
      a += plane;
      if (a >= end) return false;
      if (map.isOutdoor(a)) return true;
      if (!isBlock(map, a)) return false;
    }
    return false;
  }

  /**
   * A tile with its lighting (`steps`, `light`) set ({@link litHere}), and a tile below the view's
   * level darkened by its depth as well: `ISO_BELOW_LEVEL_STEPS` for each level down, at most
   * `ISO_BELOW_STEPS_MAX` (23 § Graphical mode › The cut), so lower ground reads as lower.
   */
  private lit(tile: Mutable<LayerTile>): LayerTile {
    this.litHere(tile);
    const down = this.ctx.viewZ - tile.z;
    if (down <= 0) return tile;
    const d = Math.min(ISO_BELOW_STEPS_MAX, down * ISO_BELOW_LEVEL_STEPS);
    tile.steps += d;
    if (tile.cutSteps !== undefined) tile.cutSteps += d;
    if (tile.floorNight !== undefined) tile.floorNight = { ...tile.floorNight, steps: tile.floorNight.steps + d };
    return tile;
  }

  /**
   * A tile's lighting where it stands: an outdoor one ({@link outdoorTile}) the outdoors' steps, the
   * underground none; with the fire light, each lifted and warmed by the tile's light
   * (`fire-light.ts`), the underground never darkened; a cut top's own steps (`cutSteps`) those with
   * no fire light.
   */
  private litHere(tile: Mutable<LayerTile>): LayerTile {
    const outdoor = this.outdoorTile(tile.i, tile.mask);
    const fire = this.fire;
    this.underSky = outdoor;
    if (fire === null) {
      tile.steps = outdoor ? this.outdoor : 0;
      return tile;
    }
    const map = this.ctx.readers.map;
    const plane = map.w * map.h;
    const i = tile.i;
    let how = Lit.Outdoor;
    if (!outdoor) {
      // Underground unless one beside it on its level lies under the open sky (a cave's mouth, a hill's side), or it is a
      // block with the open sky over it (a hill); a room's floor under the ground is underground, whatever is above.
      const x = tile.x;
      const y = tile.y;
      const exposed = (map.kindAt(i) === TileKind.Wall && i + plane < plane * map.d && map.isOutdoor(i + plane))
        || (x > 0 && map.isOutdoor(i - 1)) || (x + 1 < map.w && map.isOutdoor(i + 1))
        || (y > 0 && map.isOutdoor(i - map.w)) || (y + 1 < map.h && map.isOutdoor(i + map.w));
      how = exposed ? Lit.Exposed : Lit.Underground;
      this.underSky = exposed;
    }
    const part = fire.at(i, plane);
    tile.steps = litSteps(this.outdoor, how, part);
    const warm = warmth(this.outdoor, how, part);
    if (warm > 0) tile.light = warm;
    // A floor's light, blended from its corners (by a clear day outdoors a share of it, as `warmth`).
    if (fire.corners(map, tile.x, tile.y, tile.z, this.ctx.turn, this.cornerParts)) {
      const k = (how !== Lit.Underground && this.outdoor === 0 ? ISO_FIRE_LIGHT_DAY : 1) / ISO_FIRE_LIGHT_PARTS;
      const c = this.cornerParts;
      const shade = shadeOf((c[0] as number) * k, (c[1] as number) * k, (c[2] as number) * k, (c[3] as number) * k);
      if (shade !== null) tile.floorLight = shade;
      if (how === Lit.Outdoor) {
        const night = nightVeil(this.outdoor, c);
        if (night !== null) tile.floorNight = night;
      }
    }
    // A cut top keeps the shade it would have with no fire light, as the rock beyond the lit hall's ring.
    if (part > 0 && (tile.mask & (CUT_SECTION | CUT_UNDER_SEEN)) !== 0) tile.cutSteps = litSteps(this.outdoor, how, 0);
    return tile;
  }

  /** One static layer called on a tile, its standing ops kept at its place in the tile's order. */
  private staticLayer(tile: LayerTile, place: number, layer: TileLayerFn): void {
    const ctx = this.ctx;
    ctx.flat(false);
    ctx.layer = place;
    layer(ctx, tile, 'static');
    ctx.flat(false);
  }

  /**
   * The blocks of level `k` with moving pictures: those the static pass marked (a block alight) and
   * those the effects play on this frame, each once, the marked first.
   */
  private movingBlocks(k: number, built: readonly BuiltLayer[]): LayerTile[] {
    const out: LayerTile[] = [];
    const seen = new Set<TileIndex>();
    for (const b of built) {
      for (const tile of b.blocks) {
        out.push(tile);
        seen.add(tile.i);
      }
    }
    const effects = this.effectTiles;
    if (effects === null || effects.size === 0) return out;
    const map = this.ctx.readers.map;
    const cut = this.building as IsoCut;
    const proj = this.ctx.projection;
    const plane = map.w * map.h;
    for (const i of effects) {
      if (Math.floor(i / plane) !== k || seen.has(i)) continue;
      const x = i % map.w;
      const y = Math.floor(i / map.w) % map.h;
      const mask = cut.mask(x, y, k);
      if ((mask & CUT_BLOCK) === 0) continue;
      const { u, v } = proj.viewOf(x, y);
      const p = proj.projectView(u + 0.5, v + 0.5, k);
      out.push(this.lit({ x, y, z: k, u, v, i, mask, sx: p.sx, sy: p.sy, steps: 0 }));
      seen.add(i);
    }
    return out;
  }

  /**
   * The moving pass over a level's shown tiles: each moving layer called on the tiles it may draw
   * on, its ops keyed by their place in painter's order; the tiles that drew, in the tiles' order.
   * The layers that may draw anywhere are called tile by tile in one pass; a layer that names its
   * tiles (or whose static pass marked them) is called on those alone, after it. The list is sorted
   * by key afterwards, so when a layer is called does not move its ops, but for two layers of one
   * place on a tile, kept in their order by their calls': when one that names its tiles comes before
   * one of its place that may draw anywhere, every layer is asked tile by tile in its order instead.
   */
  private movingTiles(k: number, built: readonly BuiltLayer[], order: DrawOrder, keyed: Keyed[]): Mover[] {
    const ctx = this.ctx;
    const where = this.where;
    const anywhere: number[] = [];
    const named: number[] = [];
    let interleaved = false;
    for (let l = 0; l < MOVING_LAYERS.length; l += 1) {
      const place = (MOVING_LAYERS[l] as (typeof MOVING_LAYERS)[number])[0];
      if (where[l] !== null) named.push(l);
      else {
        anywhere.push(l);
        if (named.some((m) => (MOVING_LAYERS[m] as (typeof MOVING_LAYERS)[number])[0] === place)) interleaved = true;
      }
    }
    if (interleaved) {
      anywhere.splice(0, anywhere.length, ...MOVING_LAYERS.map((_, l) => l));
      named.length = 0;
    }
    // Per tile in the tiles' order: the first place it drew at and the box it drew in.
    const starts: number[] = [];
    let count = 0;
    for (const b of built) {
      starts.push(count);
      count += b.tiles.length;
    }
    const firsts = new Map<number, number>();
    const boxes = new Map<number, { x0: number; y0: number; x1: number; y1: number }>();
    const call = (tile: LayerTile, ord: number, at: number, l: number): void => {
      const place = (MOVING_LAYERS[l] as (typeof MOVING_LAYERS)[number])[0];
      const layer = (MOVING_LAYERS[l] as (typeof MOVING_LAYERS)[number])[1];
      const n = keyed.length;
      ctx.key = at + place;
      ctx.ord = ord;
      layer(ctx, tile, 'moving');
      if (keyed.length === n) return;
      // A film on its tile's own surface (a shaded diamond: the mere's mist) stands behind nothing, so nothing is drawn again over it.
      if (keyed.slice(n).every((e) => e.op.kind === 'diamond' && e.op.shade !== undefined)) return;
      if (place < (firsts.get(ord) ?? Infinity)) firsts.set(ord, place);
      boxInto(keyed, n, runBox);
      const was = boxes.get(ord);
      if (was === undefined) boxes.set(ord, { x0: runBox[0] as number, y0: runBox[1] as number, x1: runBox[2] as number, y1: runBox[3] as number });
      else {
        // Widened in place: the tile's box is its own until its mover is made.
        was.x0 = Math.min(was.x0, runBox[0] as number);
        was.y0 = Math.min(was.y0, runBox[1] as number);
        was.x1 = Math.max(was.x1, runBox[2] as number);
        was.y1 = Math.max(was.y1, runBox[3] as number);
      }
    };
    for (let bi = 0; anywhere.length > 0 && bi < built.length; bi += 1) {
      const b = built[bi] as BuiltLayer;
      const start = starts[bi] as number;
      for (let t = 0; t < b.tiles.length; t += 1) {
        const tile = b.tiles[t] as LayerTile;
        const at = order.tile(tile.u, tile.v, k);
        for (let a = 0; a < anywhere.length; a += 1) {
          const l = anywhere[a] as number;
          const w = where[l];
          const set = w === 'marked' ? b.marked.get((MOVING_LAYERS[l] as (typeof MOVING_LAYERS)[number])[0]) : w;
          if (w !== null && (set === undefined || set === null || !set.has(tile.i))) continue;
          call(tile, start + t, at, l);
        }
      }
    }
    if (named.length > 0) {
      const map = ctx.readers.map;
      const plane = map.w * map.h;
      const cols = (this.cache as LayerCache<BuiltLayer>).cols;
      const byChunk = new Map<number, number>();
      for (let bi = 0; bi < built.length; bi += 1) byChunk.set((built[bi] as BuiltLayer).chunk, bi);
      // A layer's tiles are visited in the tiles' order, as the pass over every tile visits them.
      const ords: number[] = [];
      const visit = (bi: number, i: TileIndex): void => {
        const t = this.tileIndexOf(built[bi] as BuiltLayer).get(i);
        if (t !== undefined) ords.push((starts[bi] as number) + t);
      };
      for (const l of named) {
        ords.length = 0;
        const place = (MOVING_LAYERS[l] as (typeof MOVING_LAYERS)[number])[0];
        const set = where[l];
        const keys = set === 'marked' || set === null || set === undefined ? undefined : (set as { keys?: () => Iterable<TileIndex> }).keys;
        if (set === 'marked') {
          for (let bi = 0; bi < built.length; bi += 1) for (const i of (built[bi] as BuiltLayer).marked.get(place) ?? NO_TILES) visit(bi, i);
        } else if (typeof keys !== 'function') {
          // A set that answers only whether it holds a tile: asked tile by tile.
          for (let bi = 0; bi < built.length; bi += 1) for (const tile of (built[bi] as BuiltLayer).tiles) if ((set as TileSet).has(tile.i)) visit(bi, tile.i);
        } else {
          for (const i of keys.call(set)) {
            if (Math.floor(i / plane) !== k) continue;
            const x = i % map.w;
            const y = Math.floor(i / map.w) % map.h;
            const bi = byChunk.get(Math.floor(y / CHUNK_SIZE) * cols + Math.floor(x / CHUNK_SIZE));
            if (bi !== undefined) visit(bi, i);
          }
        }
        ords.sort((p, q) => p - q);
        let bi = 0;
        for (const ord of ords) {
          while (bi + 1 < built.length && (starts[bi + 1] as number) <= ord) bi += 1;
          const tile = (built[bi] as BuiltLayer).tiles[ord - (starts[bi] as number)] as LayerTile;
          call(tile, ord, order.tile(tile.u, tile.v, k), l);
        }
      }
    }
    const movers: Mover[] = [];
    const ords = [...boxes.keys()].sort((a, b) => a - b);
    let bi = 0;
    for (const ord of ords) {
      while (bi + 1 < built.length && (starts[bi + 1] as number) <= ord) bi += 1;
      const tile = (built[bi] as BuiltLayer).tiles[ord - (starts[bi] as number)] as LayerTile;
      const subjects = ctx.subjects?.get(ord);
      const box = boxes.get(ord) as Bounds;
      movers.push(subjects === undefined ? { u: tile.u, v: tile.v, first: firsts.get(ord) as number, box } : { u: tile.u, v: tile.v, first: firsts.get(ord) as number, box, subjects });
    }
    return movers;
  }

  /**
   * The silhouettes of a tile's creatures (23 › Draw order): each thing drawn again over a creature,
   * after it in painter's order, and each standing picture of a level above it (its terrain and its
   * things) covers some of its pixels; when they hide `ISO_SILHOUETTE_MIN_HIDDEN` of it or more (any
   * of it, for the creature Look shows and a sleeper's `z`), its silhouette is drawn over each of them, just after it, so
   * whatever stands in front of that picture still covers the silhouette. One over a level above
   * waits for that level's moving pass.
   */
  private silhouettes(k: number, subjects: readonly Subject[], things: readonly { key: number; op: SpriteOp }[], keyed: Keyed[], aboveOut: { k: number; a: Above }[]): void {
    const atlas = this.ctx.atlas;
    for (const s of subjects) {
      const may: Over[] = [];
      for (const t of things) {
        if (t.key <= s.key || !intersects(opBounds(t.op), s.bounds)) continue;
        may.push({ k, u: 0, v: 0, place: 0, key: t.key, op: { kind: 'silhouette', frames: s.frames, x: s.x, y: s.y, mask: t.op, color: s.color, alpha: 1 } });
      }
      this.overAbove(k, s, may);
      if (may.length === 0) continue;
      // T-1115: their boxes' areas are as many pixels as they may hide; short of the share, none is worked out.
      if (!s.always) {
        const body = bodySolidBox(atlas, s.frames);
        let most = 0;
        for (const o of may) most += silhouetteArea(atlas, o.op, body);
        if (most < ISO_SILHOUETTE_MIN_HIDDEN * solidCount(atlas, s.frames)) continue;
      }
      const over: Over[] = [];
      const pxs: SilhouettePixels[] = [];
      for (const o of may) {
        const px = silhouettePixels(atlas, o.op);
        if (px.count === 0) continue;
        over.push(o);
        pxs.push(px);
      }
      if (over.length === 0) continue;
      if (!s.always && hiddenShare(atlas, s.frames, pxs) < ISO_SILHOUETTE_MIN_HIDDEN) continue;
      for (const o of over) {
        if (o.k === k) {
          this.ctx.keyedOf(keyed, o.key + SILHOUETTE_AFTER, o.op);
          continue;
        }
        aboveOut.push({ k: o.k, a: { u: o.u, v: o.v, place: o.place, op: o.op } });
      }
    }
  }

  /** A silhouette left for the moving pass of level `k`, above its creature's. */
  private addAbove(k: number, a: Above): void {
    const list = this.above.get(k);
    if (list === undefined) this.above.set(k, [a]);
    else list.push(a);
  }

  /**
   * The redraws kept for level `k` when they were made among the same built layers of it and of the
   * levels above it, in the same view; otherwise none.
   */
  private redrawsOf(k: number): Map<number, Redrawn[]> {
    const kept = this.redraws.get(k);
    const ctx = this.ctx;
    const layers = this.levelBuilt;
    const at = k - this.levelFrom;
    if (kept === undefined || kept.turn !== ctx.turn || kept.viewZ !== ctx.viewZ || kept.from !== this.levelFrom || kept.layers.length !== layers.length - at) return new Map();
    for (let n = at; n < layers.length; n += 1) {
      const a = kept.layers[n - at] as readonly BuiltLayer[];
      const b = layers[n] as readonly BuiltLayer[];
      if (a.length !== b.length) return new Map();
      for (let j = 0; j < a.length; j += 1) if (a[j] !== b[j]) return new Map();
    }
    return kept.byTile;
  }

  /**
   * The standing pictures of the levels drawn above level `k` that cover a creature of it: the
   * terrain (a hill's block, a ramp, a wall) and the things (items, buildings, plants), opaque, on
   * every tile whose pictures may reach its box; each with the silhouette it would draw over it.
   */
  private overAbove(k: number, s: Subject, out: Over[]): void {
    const chunks = this.levelChunks;
    const top = this.levelFrom + chunks.length - 1;
    if (k >= top) return;
    const ctx = this.ctx;
    const proj = ctx.projection;
    const map = ctx.readers.map;
    const cols = (this.cache as LayerCache<BuiltLayer>).cols;
    const order = this.order as DrawOrder;
    const b = s.bounds;
    const halfW = ISO_TILE_BASIS.ax;
    const halfH = ISO_TILE_BASIS.ay;
    // A tile's standing pictures lie within its diamond, REACH_UP_LEVELS levels above it and
    // REACH_SIDE_PX to each side: the centres of the tiles that may reach the creature's box.
    const cx0 = b.x0 - halfW - REACH_SIDE_PX;
    const cx1 = b.x1 + halfW + REACH_SIDE_PX;
    const cy0 = b.y0 - halfH;
    const cy1 = b.y1 + halfH - REACH_UP_LEVELS * ISO_TILE_BASIS.cy;
    for (let j = k + 1; j <= top; j += 1) {
      const byChunk = chunks[j - this.levelFrom] as Map<number, BuiltLayer>;
      let u0 = Infinity;
      let u1 = -Infinity;
      let v0 = Infinity;
      let v1 = -Infinity;
      for (let corner = 0; corner < 4; corner += 1) {
        const p = proj.unprojectView(corner % 2 === 0 ? cx0 : cx1, corner < 2 ? cy0 : cy1, j);
        u0 = Math.min(u0, p.u);
        u1 = Math.max(u1, p.u);
        v0 = Math.min(v0, p.v);
        v1 = Math.max(v1, p.v);
      }
      for (let u = Math.floor(u0 - 0.5); u <= Math.ceil(u1); u += 1) {
        for (let v = Math.floor(v0 - 0.5); v <= Math.ceil(v1); v += 1) {
          if (!proj.inView(u, v)) continue;
          const c = proj.projectView(u + 0.5, v + 0.5, j);
          if (c.sx <= cx0 || c.sx >= cx1 || c.sy <= cy0 || c.sy >= cy1) continue;
          const w = proj.worldOf(u, v);
          const ops = byChunk.get(Math.floor(w.y / CHUNK_SIZE) * cols + Math.floor(w.x / CHUNK_SIZE))?.standing.get(map.index(w.x, w.y, j));
          if (ops === undefined) continue;
          for (const { place, op, bounds } of ops) {
            if (op.kind !== 'sprite' || op.alpha !== 1 || !(place === TileLayer.Terrain || isThing(place)) || !intersects(bounds, b)) continue;
            const sil: SilhouetteOp = { kind: 'silhouette', frames: s.frames, x: s.x, y: s.y, mask: op, color: s.color, alpha: 1 };
            out.push({ k: j, u, v, place, key: order.tile(u, v, j) + place - 0.5, op: sil });
          }
        }
      }
    }
  }

  /** A built layer's shown tiles by tile index: where each lies in its `tiles`. */
  private tileIndexOf(b: BuiltLayer): ReadonlyMap<TileIndex, number> {
    let m = tileIndexes.get(b);
    if (m === undefined) {
      m = new Map(b.tiles.map((t, n) => [t.i, n]));
      tileIndexes.set(b, m);
    }
    return m;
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
  /**
   * A flash frame's outdoor pictures on a level (`DrawList.flash`), in painter's order: each ground
   * tile in view (the weather's), its ground's diamond and the box of its standing pictures and its
   * moving ones; and each block drawn (T-1288), its whole picture lit when it stands under the sky
   * (its tile above outdoor, or a face it shows toward an outdoor tile: a wall's top and sides; or a
   * cut top lit as the outdoors, a hill's, {@link outdoorTile}), else covering what lies behind it,
   * so a wall is lit whole or not at all and never in wedges.
   */
  private flashOf(k: number, order: DrawOrder, built: readonly BuiltLayer[], movers: readonly Mover[], out: FlashArea[]): void {
    const ctx = this.ctx;
    const moved = new Map<string, Bounds>();
    for (const m of movers) {
      const key = `${m.u},${m.v}`;
      const was = moved.get(key);
      moved.set(key, was === undefined ? m.box : { x0: Math.min(was.x0, m.box.x0), y0: Math.min(was.y0, m.box.y0), x1: Math.max(was.x1, m.box.x1), y1: Math.max(was.y1, m.box.y1) });
    }
    const view = this.viewBox;
    const keyed: { key: number; area: FlashArea }[] = [];
    const map = ctx.readers.map;
    const cut = this.building as IsoCut;
    const proj = ctx.projection;
    const cols = (this.cache as LayerCache<BuiltLayer>).cols;
    const du = worldDelta(1, 0, ctx.turn);
    const dv = worldDelta(0, 1, ctx.turn);
    const outdoor = (x: number, y: number, z: number): boolean => map.inBounds(x, y, z) && map.isOutdoor(map.index(x, y, z));
    for (const b of built) {
      // The chunk's blocks.
      const bx = (b.chunk % cols) * CHUNK_SIZE;
      const by = Math.floor(b.chunk / cols) * CHUNK_SIZE;
      for (let y = by; y < Math.min(by + CHUNK_SIZE, map.h); y += 1) {
        for (let x = bx; x < Math.min(bx + CHUNK_SIZE, map.w); x += 1) {
          const mask = cut.mask(x, y, k);
          if ((mask & CUT_BLOCK) === 0) continue;
          const { u, v } = proj.viewOf(x, y);
          const p = proj.projectView(u + 0.5, v + 0.5, k);
          if (p.sx + ISO_TILE_W / 2 < view.x0 || p.sx - ISO_TILE_W / 2 > view.x1 || p.sy + ISO_TILE_H / 2 < view.y0 || p.sy - ISO_LEVEL_PX - ISO_TILE_H / 2 > view.y1) continue;
          const sky = ((mask & CUT_UNDISCOVERED) === 0 || (mask & CUT_UNDER_SEEN) !== 0) && (this.outdoorTile(map.index(x, y, k), mask) || outdoor(x, y, k + 1)
            || ((mask & CUT_U_FACE) !== 0 && outdoor(x + du.dx, y + du.dy, k))
            || ((mask & CUT_V_FACE) !== 0 && outdoor(x + dv.dx, y + dv.dy, k)));
          keyed.push({ key: order.tile(u, v, k), area: { x: p.sx, y: p.sy, box: null, lift: ISO_LEVEL_PX, lit: sky } });
        }
      }
      for (const tile of b.tiles) {
        if (!isGround(ctx, tile.i)) continue;
        let box: Bounds | null = moved.get(`${tile.u},${tile.v}`) ?? null;
        for (const st of b.standing.get(tile.i) ?? []) {
          const s = st.bounds;
          box = box === null ? s : { x0: Math.min(box.x0, s.x0), y0: Math.min(box.y0, s.y0), x1: Math.max(box.x1, s.x1), y1: Math.max(box.y1, s.y1) };
        }
        const y = groundY(ctx, tile);
        const x0 = Math.min(tile.sx - ISO_TILE_W / 2, box?.x0 ?? Infinity);
        const y0 = Math.min(y - ISO_TILE_H / 2, box?.y0 ?? Infinity);
        const x1 = Math.max(tile.sx + ISO_TILE_W / 2, box?.x1 ?? -Infinity);
        const y1 = Math.max(y + ISO_TILE_H / 2, box?.y1 ?? -Infinity);
        if (x1 < view.x0 || x0 > view.x1 || y1 < view.y0 || y0 > view.y1) continue;
        keyed.push({ key: order.tile(tile.u, tile.v, k), area: { x: tile.sx, y, box } });
      }
    }
    // Laid in painter's order, so a block in front covers or lights what it stands over, as drawn.
    keyed.sort((a, c) => a.key - c.key);
    for (const e of keyed) out.push(e.area);
  }

  private level(k: number, built: readonly BuiltLayer[], order: DrawOrder): DrawLevel {
    const ctx = this.ctx;
    const keyed: Keyed[] = [];
    ctx.keyed = keyed;
    ctx.standingOut = null;
    ctx.subjects = new Map();
    const movers: Mover[] = this.movingTiles(k, built, order, keyed);
    ctx.subjects = null;
    // The blocks with moving pictures, which the tiles above leave out: a block alight (its static
    // pass marked it), and a block an effect plays on (a blast at a wall that stands).
    for (const tile of this.movingBlocks(k, built)) {
      const before = keyed.length;
      let first = Infinity;
      const at = order.tile(tile.u, tile.v, k);
      for (let bl = 0; bl < BLOCK_LAYERS.length; bl += 1) {
        const place = (BLOCK_LAYERS[bl] as (typeof BLOCK_LAYERS)[number])[0];
        const draw = (BLOCK_LAYERS[bl] as (typeof BLOCK_LAYERS)[number])[1];
        const n = keyed.length;
        ctx.key = at + place;
        draw(ctx, tile, 'moving');
        if (keyed.length > n && place < first) first = place;
      }
      if (keyed.length > before) movers.push({ u: tile.u, v: tile.v, first, box: boxOf(keyed, before) });
    }
    if (this.flashAreas !== null) this.flashOf(k, order, built, movers, this.flashAreas);
    // The silhouettes of the creatures below over this level's pictures: each just after its picture,
    // and what stands in front of that picture drawn again over it, as over any moving picture.
    for (const a of this.above.get(k) ?? []) {
      ctx.keyedOf(keyed, order.tile(a.u, a.v, k) + a.place - 0.5 + SILHOUETTE_AFTER, a.op);
      movers.push({ u: a.u, v: a.v, first: a.place, box: opBounds(a.op) });
    }
    ctx.keyed = null;
    if (movers.length > 0) {
      const proj = ctx.projection;
      const map = ctx.readers.map;
      const cols = (this.cache as LayerCache<BuiltLayer>).cols;
      const byChunk = new Map<number, BuiltLayer>();
      for (const b of built) byChunk.set(b.chunk, b);
      const standingAt = (x: number, y: number): readonly StandingOp[] | undefined => byChunk.get(Math.floor(y / CHUNK_SIZE) * cols + Math.floor(x / CHUNK_SIZE))?.standing.get(map.index(x, y, k));
      // The things drawn again over a mover's creatures to silhouette, each with its key.
      const things: { key: number; op: SpriteOp }[] = [];
      // A mover that follows what it followed last frame, among the same built layers, draws again what it drew then.
      const kept = this.everyTile ? new Map<number, Redrawn[]>() : this.redrawsOf(k);
      const made = new Map<number, Redrawn[]>();
      const redraw = (u: number, v: number, ops: readonly StandingOp[] | undefined, after: number, m: Mover): void => {
        if (ops === undefined) return;
        const box = m.box;
        // Half a step before its place: where the static pass drew it, before the tile's moving pictures of that layer.
        for (const { place, op, bounds } of ops) {
          if (!(place > after && intersects(bounds, box))) continue;
          const key = order.tile(u, v, k) + place - 0.5;
          const again = clipped(op, bounds, box);
          ctx.keyedOf(keyed, key, again);
          if (m.subjects !== undefined && again.kind === 'sprite' && isThing(place)) things.push({ key, op: again });
        }
      };
      for (const m of movers) {
        // A mover wholly outside the view: what it draws again lies within its box, its silhouettes within its creatures' pictures.
        if (!intersects(m.box, this.viewBox)) continue;
        const tileKey = order.tile(m.u, m.v, k);
        let r = kept.get(tileKey)?.find((e) => e.u === m.u && e.v === m.v && e.first === m.first && sameBox(e.box, m.box) && sameSubjects(e.subjects, m.subjects));
        if (r !== undefined) {
          for (const e of r.out) ctx.keyedOf(keyed, e.key, e.op);
        } else {
          things.length = 0;
          const start = keyed.length;
          const own = proj.worldOf(m.u, m.v);
          redraw(m.u, m.v, standingAt(own.x, own.y), m.first, m);
          for (const o of REDRAW_REACH) {
            const fu = m.u + o.du;
            const fv = m.v + o.dv;
            if (!proj.inView(fu, fv)) continue;
            const w = proj.worldOf(fu, fv);
            redraw(fu, fv, standingAt(w.x, w.y), -Infinity, m);
          }
          const above: { k: number; a: Above }[] = [];
          if (m.subjects !== undefined) this.silhouettes(k, m.subjects, things, keyed, above);
          const out: { key: number; op: DrawOp }[] = [];
          for (let n = start; n < keyed.length; n += 1) out.push({ key: (keyed[n] as Keyed).key, op: (keyed[n] as Keyed).op });
          r = { u: m.u, v: m.v, first: m.first, box: m.box, subjects: m.subjects, out, above };
        }
        for (const a of r.above) this.addAbove(a.k, a.a);
        const list = made.get(tileKey);
        if (list === undefined) made.set(tileKey, [r]);
        else list.push(r);
      }
      this.redraws.set(k, { turn: ctx.turn, viewZ: ctx.viewZ, from: this.levelFrom, layers: this.levelBuilt.slice(k - this.levelFrom), byTile: made });
    } else this.redraws.delete(k);
    // The moving pictures wholly outside the view are left out: the layers were asked on their tiles all the same (they remember what they drew).
    const view = this.viewBox;
    let kept = 0;
    for (let n = 0; n < keyed.length; n += 1) {
      const e = keyed[n] as Keyed;
      if (opOverlaps(e.op, view)) keyed[kept++] = e;
    }
    keyed.length = kept;
    keyed.sort(byKeyed);
    const moving: DrawOp[] = new Array<DrawOp>(kept);
    for (let n = 0; n < kept; n += 1) moving[n] = (keyed[n] as Keyed).op;
    // Every chunk's flat pictures, then every chunk's standing ones: a floor never cuts what stands behind it, across a seam too.
    return { z: k, layers: [...built.map((b) => b.flat), ...built.map((b) => b.layer)], moving };
  }
}
