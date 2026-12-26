/**
 * The sprite atlas (`01-architecture/graphical-mode.md` § The sprite atlas; 23 § Graphical mode ›
 * The sprite atlas, Fallback, Animation and facings).
 *
 * `SpriteAtlas.build` draws every registered frame (every drawn facing, every frame of every
 * animation) once, into square RGBA pages of `SPRITE_PAGE_PX` with a shelf packer, and the glyph
 * fallback of every glyph the content rows use. Nothing is drawn after the build. `resolve` walks a
 * key's fallback chain to the most specific sprite that exists (cached); `frame` picks the frame of
 * an animation at a time and a facing, a mirrored facing being its drawn one flipped. The canvas
 * backend blits from the page canvases, made through a `CanvasFactory`; the raster backend and the
 * tests read the pages' bytes.
 *
 * - **Layers.** A frame is drawn into a {@link LayeredRaster}: its tinted pixels, and the pixels its
 *   drawing paints as `accent` or `glow` (`SpriteDrawContext.paint`) kept apart in two layers of
 *   their own, packed as frames beside it and named by its `FrameRef`'s `accent` and `glow`. The
 *   backends draw a frame tinted, then its accent lit only by the tile's light, then its glow as it is.
 * - **Frames are packed cut.** A frame's page rectangle holds only its drawn pixels: each layer is cut
 *   to the bounds of what it draws before packing, and its `FrameRef` names where that cut lies in
 *   the frame as shown (`cut`). Its size and anchor stay the whole frame's, so whatever places or
 *   measures a frame by them is unchanged; the backends draw the cut at its place, and `pixels`
 *   answers the whole frame.
 * - **Mirrors keep the light on the left.** A drawing that reads a side face's light (`FACE_LIGHT`)
 *   is not simply flipped, which would move the sun with the camera's turn: a two-drawing sprite's
 *   mirror is drawn a second time with the two side lights swapped and then flipped, and a
 *   one-drawing sprite (a symmetric thing) is shown as drawn in every facing. Any other drawing's
 *   mirror is its frame flipped at draw time.
 */

import type { CanvasFactory, CanvasLike } from '@platform/canvas';
import type { Registry } from '@core/registry';
import { glyphChars, type GlyphMask } from '../atlas';
import { ISO_FRAME_MS, SPRITE_PAGE_PX } from '../constants';
import type { Palette, Rgb } from '../palette';
import { GLYPH_SPRITE_ANCHOR, glyphSprite } from './glyph-fallback';
import { CONTENT_NAMESPACES, type ContentNamespace, GENERIC_ITEM_KEY, type SpriteKey, SpriteKeyTable } from './keys';
import { drawMirrorLit, Raster, STEEP_OBJECT_BASIS, STEEP_TILE_BASIS, tileOrigin, type Point } from './raster';
import { drawnFacing, drawnFacings, SPRITES, type SpriteDef, type SpritePaint, type SpriteRegistry } from './registry';
import type { TintSource } from './tint';

/** Where a sprite's art comes from: its own key, a shared key of its chain, the generic item, or its glyph. */
export type SpriteCoverage = 'own' | 'shared' | 'generic' | 'glyph';

/** A key resolved through its chain. */
export interface ResolvedSprite {
  /** The key asked for. */
  readonly key: SpriteKey;
  /** The key whose art is drawn, or null when the glyph is. */
  readonly via: SpriteKey | null;
  readonly coverage: SpriteCoverage;
  readonly def: SpriteDef | null;
  /** The glyph's index in the glyph set (the glyph fallback; `?` for a key with no content row). */
  readonly glyph: number;
  /** The row's own colour, when it names one; null when the material's (or the caller's) colours it. */
  readonly fg: Rgb | null;
  /** How the frames are coloured; the glyph fallback is tinted like a material. */
  readonly tint: SpriteDef['tint'];
}

/** Where a frame's packed pixels lie in the frame as shown, and their size. */
export interface FrameCut {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * A frame in a page: its packed rectangle, the frame's whole size and the tile's top centre within
 * it, and whether it is drawn mirrored. The page holds only the frame's drawn pixels (`cut`); the
 * rest of the frame is transparent.
 */
export interface FrameRef {
  /** Unique per (drawn frame, mirroring): the key of a tinted frame. */
  readonly id: number;
  readonly page: number;
  /** The packed rectangle's top left in its page; its size is `cut`'s. */
  readonly x: number;
  readonly y: number;
  /** The whole frame's size: its sprite's. */
  readonly w: number;
  readonly h: number;
  /** The tile's top centre within the whole frame as it is shown (mirrored with it). */
  readonly anchor: Point;
  /** Where the packed rectangle lies in the whole frame as shown (mirrored with it), and its size; 0 × 0 when nothing is drawn. */
  readonly cut: FrameCut;
  /** Draw the page's rectangle mirrored left to right. */
  readonly flip: boolean;
  /** The frame's accent layer: its own colours, lit as its tile; drawn over it. Absent when it has none. */
  readonly accent?: FrameRef;
  /** The frame's glow layer: its own colours, never darkened; drawn over its accent. Absent when it has none. */
  readonly glow?: FrameRef;
}

/** The paints in the order their layers are drawn, bottom first. */
const PAINTS: readonly SpritePaint[] = ['tinted', 'accent', 'glow'];

/**
 * A frame drawn in layers (23 § Graphical mode › The sprite atlas): the raster itself holds the
 * tinted pixels, and two rasters of its size, made on first use, the accent and the glow. A pixel
 * is written into the layer of the current paint, and covers the layers above it by its coverage
 * (an opaque pixel clears them), so a thing drawn in front of a flame hides it. The outline goes
 * round the pixels of every layer.
 */
export class LayeredRaster extends Raster {
  private readonly over: (Raster | null)[] = [null, null];
  private current = 0;

  /** Set the paint of the pixels drawn from now on; answers the paint it was. */
  readonly paint = (paint: SpritePaint): SpritePaint => {
    const was = PAINTS[this.current] as SpritePaint;
    this.current = PAINTS.indexOf(paint);
    return was;
  };

  /** The layer of a paint, or null when nothing was drawn in it; `tinted` is the raster itself. */
  layer(paint: SpritePaint): Raster | null {
    const k = PAINTS.indexOf(paint);
    return k === 0 ? this : (this.over[k - 1] ?? null);
  }

  override set(x: number, y: number, c: Rgb, alpha = 1): void {
    const k = this.current;
    if (k === 0) {
      super.set(x, y, c, alpha);
      // Nothing drawn in the layers above yet: nothing for this pixel to cover.
      if (this.over[0] === null && this.over[1] === null) return;
    } else {
      let o = this.over[k - 1] ?? null;
      if (o === null) {
        o = new Raster(this.width, this.height);
        this.over[k - 1] = o;
      }
      o.set(x, y, c, alpha);
    }
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.width || y >= this.height || alpha <= 0) return;
    const at = (y * this.width + x) * 4 + 3;
    const keep = Math.max(0, 1 - alpha);
    for (let j = k; j < this.over.length; j += 1) {
      const o = this.over[j];
      if (o === null || o === undefined) continue;
      o.data[at] = Math.round((o.data[at] as number) * keep);
    }
  }

  override alphaAt(x: number, y: number): number {
    let a = super.alphaAt(x, y);
    for (const o of this.over) if (o !== null) a = Math.max(a, o.alphaAt(x, y));
    return a;
  }

  override drawnMask(): Uint8Array {
    const out = super.drawnMask();
    for (const o of this.over) {
      if (o === null) continue;
      const m = o.drawnMask();
      for (let i = 0; i < out.length; i += 1) out[i] = (out[i] as number) | (m[i] as number);
    }
    return out;
  }
}

/** A layer as drawn, and the bounds of its drawn pixels. */
interface CutLayer {
  readonly r: Raster;
  readonly cut: FrameCut;
}

/** One frame's layers: tinted, accent and glow (null when it has none). */
interface FrameLayers {
  readonly tinted: CutLayer;
  readonly accent: CutLayer | null;
  readonly glow: CutLayer | null;
}

const cutLayer = (r: Raster): CutLayer => ({ r, cut: drawnBounds(r) });

/** Draw one frame of a def in its layers; with `mirrored`, its side lights swapped and the result flipped. Answers whether it read a side's light. */
function drawLayers(def: SpriteDef, facing: number, anim: string, frame: number, origin: Point, mirrored: boolean): { layers: FrameLayers; sided: boolean } {
  const r = new LayeredRaster(def.size.w, def.size.h);
  const sided = drawMirrorLit(mirrored, () => def.draw(r, { facing, anim, frame, basis: STEEP_TILE_BASIS, object: STEEP_OBJECT_BASIS, origin, paint: r.paint }));
  const flip = (x: Raster): Raster => (mirrored ? x.flipped() : x);
  // A layer of which nothing shows is none.
  const over = (paint: SpritePaint): CutLayer | null => {
    const x = r.layer(paint);
    return x === null || x.empty() ? null : cutLayer(flip(x));
  };
  return { layers: { tinted: cutLayer(flip(r)), accent: over('accent'), glow: over('glow') }, sided };
}

type DrawnLayers = ReturnType<typeof drawLayers>;

/** What {@link drawAhead} has drawn and no atlas has taken yet, by sprite and then by {@link aheadKey}. */
const ahead = new WeakMap<SpriteDef, Map<string, DrawnLayers>>();
const aheadKey = (facing: number, anim: string, frame: number, mirrored: boolean): string => `${facing}|${anim}|${frame}|${mirrored ? 1 : 0}`;

/** {@link drawLayers}, or what was drawn ahead for it, taken out. A drawing is the same whenever it is made: it reads nothing but its arguments. */
function layersOf(def: SpriteDef, facing: number, anim: string, frame: number, origin: Point, mirrored: boolean): DrawnLayers {
  const drawn = ahead.get(def);
  const key = aheadKey(facing, anim, frame, mirrored);
  const hit = drawn?.get(key);
  if (hit === undefined) return drawLayers(def, facing, anim, frame, origin, mirrored);
  drawn?.delete(key);
  return hit;
}

/** Every drawn frame of the sprites, in the order an atlas lists them. */
function* framesOf(sprites: SpriteRegistry): Generator<{ readonly def: SpriteDef; readonly facing: number; readonly anim: string; readonly frame: number; readonly origin: Point }> {
  for (const def of sprites.all()) {
    const origin = tileOrigin(def.anchor, STEEP_TILE_BASIS);
    for (const facing of drawnFacings(def.facings)) {
      for (const anim of Object.keys(def.frames).sort()) {
        for (let frame = 0; frame < (def.frames[anim] as number); frame += 1) yield { def, facing, anim, frame, origin };
      }
    }
  }
}

/**
 * Draw the frames of the next atlas before it is built, one at each step: nearly all of a build's time. The launch
 * takes the steps between the frames of the main menu, so that the page never stops for the second or two it all takes.
 */
export function* drawAhead(sprites: SpriteRegistry = SPRITES): Generator<void> {
  for (const { def, facing, anim, frame, origin } of framesOf(sprites)) {
    let drawn = ahead.get(def);
    if (drawn === undefined) ahead.set(def, (drawn = new Map()));
    const plain = drawLayers(def, facing, anim, frame, origin, false);
    drawn.set(aheadKey(facing, anim, frame, false), plain);
    yield;
    if (!plain.sided || def.facings === 1) continue;
    drawn.set(aheadKey(facing, anim, frame, true), drawLayers(def, facing, anim, frame, origin, true));
    yield;
  }
}

export interface AtlasBuildOptions {
  /** The glyph set's design masks (the browser atlas's `glyphMasks()`, or `fontGlyphMasks` in Node). */
  readonly masks: readonly GlyphMask[];
  /** The sprites to draw; the game's registry by default. */
  readonly sprites?: SpriteRegistry;
  /** The page side; `SPRITE_PAGE_PX` by default. */
  readonly pagePx?: number;
}

/** What the build cost. */
export interface AtlasStats {
  readonly ms: number;
  readonly bytes: number;
  readonly frames: number;
  readonly pages: number;
}

/** A drawn frame before packing. */
interface Drawn extends CutLayer {
  readonly key: string;
  readonly anchor: Point;
}

/** What a build makes. */
interface AtlasParts {
  readonly pages: readonly Raster[];
  readonly stats: AtlasStats;
  readonly keys: SpriteKeyTable;
  readonly frames: ReadonlyMap<string, { plain: FrameRef; mirrored: FrameRef }>;
  readonly glyphFrames: ReadonlyMap<number, FrameRef>;
  readonly chars: readonly string[];
  readonly question: number;
}

/** The bounds of a raster's drawn pixels (any coverage); 0 × 0 at the top left when none is drawn. */
export function drawnBounds(r: Raster): FrameCut {
  let x0 = r.width;
  let y0 = r.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < r.height; y += 1) {
    for (let x = 0; x < r.width; x += 1) {
      if ((r.data[(y * r.width + x) * 4 + 3] as number) === 0) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      y1 = y;
    }
  }
  return x1 < 0 ? { x: 0, y: 0, w: 0, h: 0 } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function glyphIndex(chars: readonly string[], question: number, ch: string): number {
  const i = chars.indexOf(ch);
  return i < 0 ? question : i;
}

const now = (): number => (typeof performance === 'undefined' ? 0 : performance.now());

function lookupKey(key: SpriteKey, drawn: number, anim: string, frame: number): string {
  return `${key}|${drawn}|${anim}|${frame}`;
}

/** Shelf-pack rectangles, tallest first, into square pages with a pixel between neighbours. */
export function shelfPack(sizes: readonly { w: number; h: number }[], pagePx: number): { page: number; x: number; y: number }[] {
  const order = sizes.map((_s, i) => i).sort((a, b) => (sizes[b] as { h: number }).h - (sizes[a] as { h: number }).h || a - b);
  const out: { page: number; x: number; y: number }[] = new Array(sizes.length);
  let page = 0;
  let x = 0;
  let y = 0;
  let shelf = 0;
  for (const i of order) {
    const { w, h } = sizes[i] as { w: number; h: number };
    if (w > pagePx || h > pagePx) throw new RangeError(`sprite atlas: a ${w} x ${h} frame does not fit a ${pagePx} px page`);
    if (x + w > pagePx) {
      x = 0;
      y += shelf + 1;
      shelf = 0;
    }
    if (y + h > pagePx) {
      page += 1;
      x = 0;
      y = 0;
      shelf = 0;
    }
    out[i] = { page, x, y };
    x += w + 1;
    shelf = Math.max(shelf, h);
  }
  return out;
}

export class SpriteAtlas {
  /** The pages' RGBA bytes. */
  readonly pages: readonly Raster[];
  readonly stats: AtlasStats;
  /** The content rows' keys and chains. */
  readonly keys: SpriteKeyTable;
  private readonly frames: AtlasParts['frames'];
  private readonly glyphFrames: AtlasParts['glyphFrames'];
  private readonly resolved = new Map<SpriteKey, ResolvedSprite>();
  private readonly chars: readonly string[];
  private readonly question: number;
  private readonly canvasPages: CanvasLike[] = [];

  private constructor(
    readonly sprites: SpriteRegistry,
    private readonly palette: Palette,
    private readonly factory: CanvasFactory | null,
    parts: AtlasParts,
  ) {
    this.pages = parts.pages;
    this.stats = parts.stats;
    this.keys = parts.keys;
    this.frames = parts.frames;
    this.glyphFrames = parts.glyphFrames;
    this.chars = parts.chars;
    this.question = parts.question;
  }

  /** {@link build} a frame at a time: a launch rests between the steps, so that the page goes on answering. */
  static *steps(registry: Registry, palette: Palette, factory: CanvasFactory | null, options: AtlasBuildOptions): Generator<void, SpriteAtlas> {
    const sprites = options.sprites ?? SPRITES;
    const pagePx = options.pagePx ?? SPRITE_PAGE_PX;
    const { masks } = options;
    let start = now();
    let ms = 0;
    // What it cost is the work's time, without the rests.
    function* rest(): Generator<void> {
      ms += now() - start;
      yield;
      start = now();
    }
    const keys = new SpriteKeyTable(registry);
    const chars = glyphChars(registry);
    const question = Math.max(0, chars.indexOf('?'));

    const drawn: Drawn[] = [];
    // Each frame: where its layers are among `drawn`, and those of its relit mirror when it has one.
    interface Placed {
      readonly lookup: string;
      readonly plain: readonly [number, number, number];
      /** Its mirror: the frame flipped, the frame as drawn (a one-drawing sprite lit by side), or a relit drawing. */
      readonly mirror: 'flip' | 'same' | readonly [number, number, number];
    }
    const frames: Placed[] = [];
    const glyphAt = new Map<number, number>();
    const add = (key: string, layer: CutLayer | null, anchor: Point): number => {
      if (layer === null) return -1;
      drawn.push({ key, anchor, ...layer });
      return drawn.length - 1;
    };
    const addLayers = (key: string, l: FrameLayers, anchor: Point): readonly [number, number, number] => [add(key, l.tinted, anchor), add(key, l.accent, anchor), add(key, l.glow, anchor)];
    for (const { def, facing, anim, frame, origin } of framesOf(sprites)) {
      const plain = layersOf(def, facing, anim, frame, origin, false);
      const at = addLayers(def.key, plain.layers, def.anchor);
      const mirrorAnchor = { x: def.size.w - def.anchor.x, y: def.anchor.y };
      const mirror = !plain.sided ? 'flip' : def.facings === 1 ? 'same' : addLayers(def.key, layersOf(def, facing, anim, frame, origin, true).layers, mirrorAnchor);
      frames.push({ lookup: lookupKey(def.key, facing, anim, frame), plain: at, mirror });
      yield* rest();
    }
    const glyphs = new Set<number>([question]);
    for (const key of keys.all()) glyphs.add(glyphIndex(chars, question, keys.row(key)?.glyph ?? '?'));
    yield* rest();
    for (const g of Array.from(glyphs).sort((a, b) => a - b)) glyphAt.set(g, add(`glyph:${g}`, cutLayer(glyphSprite(masks[g] ?? new Uint8Array(0))), GLYPH_SPRITE_ANCHOR));
    yield* rest();

    const placed = shelfPack(drawn.map((d) => ({ w: d.cut.w, h: d.cut.h })), pagePx);
    const pageCount = placed.reduce((n, p) => Math.max(n, p.page + 1), drawn.length === 0 ? 0 : 1);
    const pages: Raster[] = [];
    for (let p = 0; p < pageCount; p += 1) pages.push(new Raster(pagePx, pagePx));
    yield* rest();
    for (const [i, d] of drawn.entries()) {
      const at = placed[i] as { page: number; x: number; y: number };
      (pages[at.page] as Raster).blit(d.r, d.cut.x, d.cut.y, d.cut.w, d.cut.h, at.x, at.y);
      yield* rest();
    }
    // A drawn frame's ref: id 2i as drawn, 2i + 1 flipped at draw time.
    const ref = (i: number, flip: boolean): FrameRef => {
      const d = drawn[i] as Drawn;
      const at = placed[i] as { page: number; x: number; y: number };
      const anchor = flip ? { x: d.r.width - d.anchor.x, y: d.anchor.y } : d.anchor;
      const cut = flip ? { ...d.cut, x: d.r.width - d.cut.x - d.cut.w } : d.cut;
      return { id: i * 2 + (flip ? 1 : 0), page: at.page, x: at.x, y: at.y, w: d.r.width, h: d.r.height, anchor, cut, flip };
    };
    const withLayers = (l: readonly [number, number, number], flip: boolean): FrameRef => {
      const base = ref(l[0], flip);
      const accent = l[1] < 0 ? undefined : ref(l[1], flip);
      const glow = l[2] < 0 ? undefined : ref(l[2], flip);
      return { ...base, ...(accent === undefined ? {} : { accent }), ...(glow === undefined ? {} : { glow }) };
    };
    const refs = new Map<string, { plain: FrameRef; mirrored: FrameRef }>();
    for (const f of frames) {
      const plain = withLayers(f.plain, false);
      const mirrored = f.mirror === 'flip' ? withLayers(f.plain, true) : f.mirror === 'same' ? plain : withLayers(f.mirror, false);
      refs.set(f.lookup, { plain, mirrored });
    }
    const glyphFrames = new Map([...glyphAt].map(([g, i]) => [g, ref(i, false)] as const));
    ms += now() - start;
    return new SpriteAtlas(sprites, palette, factory, { pages, stats: { ms, bytes: pageCount * pagePx * pagePx * 4, frames: drawn.length, pages: pageCount }, keys, frames: refs, glyphFrames, chars, question });
  }

  /** Draw every registered frame and the glyph fallbacks, once. */
  static build(registry: Registry, palette: Palette, factory: CanvasFactory | null, options: AtlasBuildOptions): SpriteAtlas {
    const steps = SpriteAtlas.steps(registry, palette, factory, options);
    for (;;) {
      const step = steps.next();
      if (step.done === true) return step.value;
    }
  }

  private glyphIndex(ch: string): number {
    return glyphIndex(this.chars, this.question, ch);
  }

  /** The most specific sprite of a key's chain that has art, or its row's glyph; cached. */
  resolve(key: SpriteKey): ResolvedSprite {
    const hit = this.resolved.get(key);
    if (hit !== undefined) return hit;
    const row = this.keys.row(key);
    let out: ResolvedSprite | null = null;
    for (const k of this.keys.chain(key)) {
      const def = this.sprites.get(k);
      if (def === undefined) continue;
      const coverage: SpriteCoverage = k === key ? 'own' : k === GENERIC_ITEM_KEY ? 'generic' : 'shared';
      out = { key, via: k, coverage, def, glyph: this.glyphIndex(row?.glyph ?? '?'), fg: this.colorOf(row?.fg ?? null), tint: def.tint };
      break;
    }
    out ??= { key, via: null, coverage: 'glyph', def: null, glyph: this.glyphIndex(row?.glyph ?? '?'), fg: this.colorOf(row?.fg ?? null), tint: 'material' };
    this.resolved.set(key, out);
    return out;
  }

  private colorOf(id: string | null): Rgb | null {
    return id !== null && this.palette.has(id) ? this.palette.color(id) : null;
  }

  /**
   * The frame of `anim` at `tMs` (a frame every `ISO_FRAME_MS`, looping) in `facing` (0 … 3: +u,
   * +v, −u, −v). An animation the sprite lacks shows its `idle`, or its first. The glyph has one frame.
   */
  frame(s: ResolvedSprite, anim: string, tMs: number, facing: number): FrameRef {
    const def = s.def;
    if (def === null) return this.glyphFrames.get(s.glyph) ?? (this.glyphFrames.get(this.question) as FrameRef);
    const name = def.frames[anim] !== undefined ? anim : def.frames['idle'] !== undefined ? 'idle' : (Object.keys(def.frames).sort()[0] as string);
    const count = def.frames[name] as number;
    const i = Math.floor(Math.max(0, tMs) / ISO_FRAME_MS) % count;
    const { drawn, flip } = drawnFacing(def.facings, facing);
    const pair = this.frames.get(lookupKey(def.key, drawn, name, i));
    if (pair === undefined) throw new Error(`sprite atlas: ${def.key} was not built`);
    return flip ? pair.mirrored : pair.plain;
  }

  /** A frame's whole picture as shown (mirrored when it is), untinted, at its sprite's size: its pixels with its accent and glow layers over them. */
  pixels(ref: FrameRef): Raster {
    const r = this.layerPixels(ref);
    if (ref.accent !== undefined) r.draw(this.packedPixels(ref.accent), ref.accent.cut.x, ref.accent.cut.y);
    if (ref.glow !== undefined) r.draw(this.packedPixels(ref.glow), ref.glow.cut.x, ref.glow.cut.y);
    return r;
  }

  /** One layer's whole picture as shown (mirrored when it is), untinted, at its sprite's size, without the layers drawn over it. */
  layerPixels(ref: FrameRef): Raster {
    const r = new Raster(ref.w, ref.h);
    const packed = this.packedPixels(ref);
    r.blit(packed, 0, 0, packed.width, packed.height, ref.cut.x, ref.cut.y);
    return r;
  }

  /** One layer's packed pixels as shown (mirrored when it is), untinted: its `cut`, what a backend draws and tints. */
  packedPixels(ref: FrameRef): Raster {
    const r = (this.pages[ref.page] as Raster).crop(ref.x, ref.y, ref.cut.w, ref.cut.h);
    return ref.flip ? r.flipped() : r;
  }

  /** A frame's layer as a tint cache takes it: its packed pixels. */
  tintSource(ref: FrameRef): TintSource {
    return { id: ref.id, pixels: () => this.packedPixels(ref) };
  }

  /** The pages as canvases, made on first use through the factory: what the canvas backend blits from. */
  canvases(): readonly CanvasLike[] {
    for (const _page of this.canvasSteps()) { /* At once. */ }
    return this.canvasPages;
  }

  /** The canvases made ahead of their first use, one at each step. */
  *canvasSteps(): Generator<void> {
    if (this.factory === null) throw new Error('sprite atlas: no canvas factory');
    const factory = this.factory;
    for (const page of this.pages.slice(this.canvasPages.length)) {
      const canvas = factory(page.width, page.height);
      const ctx = canvas.getContext('2d');
      if (ctx === null) throw new Error('sprite atlas: no 2d context');
      const image = ctx.createImageData(page.width, page.height);
      image.data.set(page.data);
      ctx.putImageData(image, 0, 0);
      this.canvasPages.push(canvas);
      yield;
    }
  }

  /** The palette's colours have changed: the rows' own are read again. */
  recolour(): void {
    this.resolved.clear();
  }

  /** How the rows of the four main tables are drawn: art of their own, shared, generic, or their glyph. */
  coverage(): Record<ContentNamespace, Record<SpriteCoverage, number>> {
    const out = {} as Record<ContentNamespace, Record<SpriteCoverage, number>>;
    for (const ns of CONTENT_NAMESPACES) {
      const counts: Record<SpriteCoverage, number> = { own: 0, shared: 0, generic: 0, glyph: 0 };
      for (const key of this.keys.keys(ns)) counts[this.resolve(key).coverage] += 1;
      out[ns] = counts;
    }
    return out;
  }
}
