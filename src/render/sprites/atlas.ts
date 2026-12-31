/**
 * The sprite atlas (`01-architecture/graphical-mode.md` § The sprite atlas; 23 § Graphical mode ›
 * The sprite atlas, Fallback, Animation and facings).
 *
 * `resolve` walks a key's fallback chain to the most specific sprite that exists (cached); `frame`
 * picks the frame of an animation at a time and a facing, a mirrored facing being its drawn one
 * flipped. The pictures lie on the pages of an {@link ArtSheet}, which draws each when it is first
 * asked for, the glyph fallbacks too; `ahead` draws the rest a step at a time. The canvas backend
 * blits from the page canvases (`pageOf`), made through a `CanvasFactory` and brought up to date when
 * a frame that is not on them yet is drawn from; the raster backend and the tests read the pages'
 * bytes. The backends draw a frame's cut at its place in the frame, and `pixels` answers the whole frame.
 */

import type { CanvasFactory, CanvasLike, Ctx2D } from '@platform/canvas';
import type { Registry } from '@core/registry';
import { glyphChars, type GlyphMask } from '../atlas';
import { ISO_FRAME_MS } from '../constants';
import type { Palette, Rgb } from '../palette';
import { ArtSheet, type FrameRef, numberOf, type Placed } from './art-sheet';
import { GLYPH_SPRITE_ANCHOR, glyphSprite } from './glyph-fallback';
import { CONTENT_NAMESPACES, type ContentNamespace, GENERIC_ITEM_KEY, type SpriteKey, SpriteKeyTable } from './keys';
import { Raster } from './raster';
import { drawnFacing, type SpriteDef, type SpriteRegistry } from './registry';
import type { TintSource } from './tint';

export { ArtSheet, drawnBounds, type FrameCut, type FrameRef, LayeredRaster } from './art-sheet';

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

export interface AtlasBuildOptions {
  /** The glyph set's design masks (the browser atlas's `glyphMasks()`, or `fontGlyphMasks` in Node). */
  readonly masks: readonly GlyphMask[];
  /** The sheet to draw the art on, with what it has already; a new one by default. */
  readonly art?: ArtSheet;
  /** The sprites of a new sheet; the game's registry by default. */
  readonly sprites?: SpriteRegistry;
  /** A new sheet's page side; `SPRITE_PAGE_PX` by default. */
  readonly pagePx?: number;
}

/** What the art has cost so far. */
export interface AtlasStats {
  readonly ms: number;
  readonly bytes: number;
  readonly frames: number;
  readonly pages: number;
  /** Whether every frame has been drawn. */
  readonly whole: boolean;
}

/** A page's canvas, and how many of the page's pictures are on it. */
interface PageCanvas {
  readonly canvas: CanvasLike;
  readonly ctx: Ctx2D;
  put: number;
  /** The number of the last of them (-1: none). */
  last: number;
}

export class SpriteAtlas {
  /** The content rows' keys and chains. */
  readonly keys: SpriteKeyTable;
  /** Where the pictures are drawn. */
  readonly art: ArtSheet;
  private readonly glyphFrames = new Map<number, FrameRef>();
  private readonly resolved = new Map<SpriteKey, ResolvedSprite>();
  private readonly chars: readonly string[];
  private readonly question: number;
  private readonly masks: readonly GlyphMask[];
  private readonly canvasPages: PageCanvas[] = [];

  private constructor(
    registry: Registry,
    private readonly palette: Palette,
    private readonly factory: CanvasFactory | null,
    options: AtlasBuildOptions,
  ) {
    this.art = options.art ?? new ArtSheet(options.sprites, options.pagePx);
    this.masks = options.masks;
    this.keys = new SpriteKeyTable(registry);
    this.chars = glyphChars(registry);
    this.question = Math.max(0, this.chars.indexOf('?'));
  }

  /** The atlas of a registry's rows. Nothing is drawn yet: each frame is when it is asked for. */
  static build(registry: Registry, palette: Palette, factory: CanvasFactory | null, options: AtlasBuildOptions): SpriteAtlas {
    return new SpriteAtlas(registry, palette, factory, options);
  }

  get sprites(): SpriteRegistry {
    return this.art.sprites;
  }

  /** The pages' RGBA bytes: those begun so far. */
  get pages(): readonly Raster[] {
    return this.art.pages;
  }

  get stats(): AtlasStats {
    const { ms, count, pages, pagePx, whole } = this.art;
    return { ms, bytes: pages.length * pagePx * pagePx * 4, frames: count, pages: pages.length, whole };
  }

  /** The frames nobody has asked for drawn a step at a time, and then the page canvases brought up to date, one a step. */
  *ahead(): Generator<void> {
    yield* this.art.rest();
    if (this.factory !== null) yield* this.canvasSteps();
  }

  /** Every frame drawn now. */
  drawAll(): this {
    for (const _step of this.ahead()) { /* At once. */ }
    return this;
  }

  private glyphIndex(ch: string): number {
    const i = this.chars.indexOf(ch);
    return i < 0 ? this.question : i;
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
    if (def === null) return this.glyphFrame(s.glyph);
    const name = def.frames[anim] !== undefined ? anim : def.frames['idle'] !== undefined ? 'idle' : (Object.keys(def.frames).sort()[0] as string);
    const count = def.frames[name] as number;
    const i = Math.floor(Math.max(0, tMs) / ISO_FRAME_MS) % count;
    const { drawn, flip } = drawnFacing(def.facings, facing);
    const pair = this.art.frame(def, drawn, name, i);
    return flip ? pair.mirrored : pair.plain;
  }

  private glyphFrame(glyph: number): FrameRef {
    let ref = this.glyphFrames.get(glyph);
    if (ref === undefined) this.glyphFrames.set(glyph, (ref = this.art.put(glyphSprite(this.masks[glyph] ?? new Uint8Array(0)), GLYPH_SPRITE_ANCHOR)));
    return ref;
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

  /** The canvas of a frame's page, with the frame on it: what the canvas backend blits from. */
  pageOf(ref: FrameRef): CanvasLike {
    const page = this.canvasPages[ref.page];
    return page !== undefined && numberOf(ref) <= page.last ? page.canvas : this.putPage(ref.page);
  }

  /** The pages as canvases, with all that has been drawn. */
  canvases(): readonly CanvasLike[] {
    for (const _page of this.canvasSteps()) { /* At once. */ }
    return this.canvasPages.map((p) => p.canvas);
  }

  /** The page canvases brought up to date, one at each step. */
  private *canvasSteps(): Generator<void> {
    for (let page = 0; page < this.pages.length; page += 1) {
      this.putPage(page);
      yield;
    }
  }

  /** What was drawn on a page since its canvas was last brought up to date put on it, in one box; the canvas made if there is none. */
  private putPage(n: number): CanvasLike {
    if (this.factory === null) throw new Error('sprite atlas: no canvas factory');
    const { pagePx } = this.art;
    let page = this.canvasPages[n];
    if (page === undefined) {
      const canvas = this.factory(pagePx, pagePx);
      const ctx = canvas.getContext('2d');
      if (ctx === null) throw new Error('sprite atlas: no 2d context');
      page = { canvas, ctx, put: 0, last: -1 };
      this.canvasPages[n] = page;
    }
    const placed = this.art.placed[n] as readonly Placed[];
    if (page.put === placed.length) return page.canvas;
    let [x0, y0, x1, y1] = [pagePx, pagePx, 0, 0];
    for (let k = page.put; k < placed.length; k += 1) {
      const p = placed[k] as Placed;
      x0 = Math.min(x0, p.x);
      y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x + p.w);
      y1 = Math.max(y1, p.y + p.h);
      page.last = p.n;
    }
    page.put = placed.length;
    const [w, h] = [x1 - x0, y1 - y0];
    if (w <= 0 || h <= 0) return page.canvas;
    const { data } = this.pages[n] as Raster;
    const image = page.ctx.createImageData(w, h);
    for (let j = 0; j < h; j += 1) {
      const from = ((y0 + j) * pagePx + x0) * 4;
      image.data.set(data.subarray(from, from + w * 4), j * w * 4);
    }
    page.ctx.putImageData(image, x0, y0);
    return page.canvas;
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
