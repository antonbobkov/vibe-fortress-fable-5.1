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
 */

import type { CanvasFactory, CanvasLike } from '@platform/canvas';
import type { Registry } from '@core/registry';
import { glyphChars, type GlyphMask } from '../atlas';
import { ISO_FRAME_MS, SPRITE_PAGE_PX } from '../constants';
import type { Palette, Rgb } from '../palette';
import { GLYPH_SPRITE_ANCHOR, glyphSprite } from './glyph-fallback';
import { CONTENT_NAMESPACES, type ContentNamespace, GENERIC_ITEM_KEY, type SpriteKey, SpriteKeyTable } from './keys';
import { Raster, STEEP_OBJECT_BASIS, STEEP_TILE_BASIS, tileOrigin, type Point } from './raster';
import { drawnFacing, drawnFacings, SPRITES, type SpriteDef, type SpriteRegistry } from './registry';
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

/** A frame in a page: its rectangle, the tile's top centre within it, and whether it is drawn mirrored. */
export interface FrameRef {
  /** Unique per (drawn frame, mirroring): the key of a tinted frame. */
  readonly id: number;
  readonly page: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** The tile's top centre within the frame as it is shown (mirrored with it). */
  readonly anchor: Point;
  /** Draw the page's rectangle mirrored left to right. */
  readonly flip: boolean;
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
interface Drawn {
  readonly key: string;
  readonly r: Raster;
  readonly anchor: Point;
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
  private readonly frames = new Map<string, { plain: FrameRef; mirrored: FrameRef }>();
  private readonly glyphFrames = new Map<number, FrameRef>();
  private readonly resolved = new Map<SpriteKey, ResolvedSprite>();
  private readonly chars: readonly string[];
  private readonly question: number;
  private canvasPages: CanvasLike[] | null = null;

  private constructor(
    readonly sprites: SpriteRegistry,
    private readonly palette: Palette,
    private readonly factory: CanvasFactory | null,
    registry: Registry,
    masks: readonly GlyphMask[],
    pagePx: number,
  ) {
    const start = now();
    this.keys = new SpriteKeyTable(registry);
    this.chars = glyphChars(registry);
    this.question = Math.max(0, this.chars.indexOf('?'));

    const drawn: Drawn[] = [];
    const where: { lookup: string; glyph: number }[] = [];
    for (const def of sprites.all()) {
      const origin = tileOrigin(def.anchor, STEEP_TILE_BASIS);
      for (const facing of drawnFacings(def.facings)) {
        for (const anim of Object.keys(def.frames).sort()) {
          for (let frame = 0; frame < (def.frames[anim] as number); frame += 1) {
            const r = new Raster(def.size.w, def.size.h);
            def.draw(r, { facing, anim, frame, basis: STEEP_TILE_BASIS, object: STEEP_OBJECT_BASIS, origin });
            drawn.push({ key: def.key, r, anchor: def.anchor });
            where.push({ lookup: lookupKey(def.key, facing, anim, frame), glyph: -1 });
          }
        }
      }
    }
    const glyphs = new Set<number>([this.question]);
    for (const key of this.keys.all()) glyphs.add(this.glyphIndex(this.keys.row(key)?.glyph ?? '?'));
    for (const g of Array.from(glyphs).sort((a, b) => a - b)) {
      drawn.push({ key: `glyph:${g}`, r: glyphSprite(masks[g] ?? new Uint8Array(0)), anchor: GLYPH_SPRITE_ANCHOR });
      where.push({ lookup: '', glyph: g });
    }

    const placed = shelfPack(drawn.map((d) => ({ w: d.r.width, h: d.r.height })), pagePx);
    const pageCount = placed.reduce((n, p) => Math.max(n, p.page + 1), drawn.length === 0 ? 0 : 1);
    const pages: Raster[] = [];
    for (let p = 0; p < pageCount; p += 1) pages.push(new Raster(pagePx, pagePx));
    drawn.forEach((d, i) => {
      const at = placed[i] as { page: number; x: number; y: number };
      (pages[at.page] as Raster).blit(d.r, 0, 0, d.r.width, d.r.height, at.x, at.y);
      const plain: FrameRef = { id: i * 2, page: at.page, x: at.x, y: at.y, w: d.r.width, h: d.r.height, anchor: d.anchor, flip: false };
      const w = where[i] as { lookup: string; glyph: number };
      if (w.glyph >= 0) this.glyphFrames.set(w.glyph, plain);
      else this.frames.set(w.lookup, { plain, mirrored: { ...plain, id: i * 2 + 1, anchor: { x: d.r.width - d.anchor.x, y: d.anchor.y }, flip: true } });
    });
    this.pages = pages;
    this.stats = { ms: now() - start, bytes: pageCount * pagePx * pagePx * 4, frames: drawn.length, pages: pageCount };
  }

  /** Draw every registered frame and the glyph fallbacks, once. */
  static build(registry: Registry, palette: Palette, factory: CanvasFactory | null, options: AtlasBuildOptions): SpriteAtlas {
    return new SpriteAtlas(options.sprites ?? SPRITES, palette, factory, registry, options.masks, options.pagePx ?? SPRITE_PAGE_PX);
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
    if (def === null) return this.glyphFrames.get(s.glyph) ?? (this.glyphFrames.get(this.question) as FrameRef);
    const name = def.frames[anim] !== undefined ? anim : def.frames['idle'] !== undefined ? 'idle' : (Object.keys(def.frames).sort()[0] as string);
    const count = def.frames[name] as number;
    const i = Math.floor(Math.max(0, tMs) / ISO_FRAME_MS) % count;
    const { drawn, flip } = drawnFacing(def.facings, facing);
    const pair = this.frames.get(lookupKey(def.key, drawn, name, i));
    if (pair === undefined) throw new Error(`sprite atlas: ${def.key} was not built`);
    return flip ? pair.mirrored : pair.plain;
  }

  /** A frame's pixels as shown (mirrored when it is), untinted. */
  pixels(ref: FrameRef): Raster {
    const r = (this.pages[ref.page] as Raster).crop(ref.x, ref.y, ref.w, ref.h);
    return ref.flip ? r.flipped() : r;
  }

  /** A frame as a tint cache takes it. */
  tintSource(ref: FrameRef): TintSource {
    return { id: ref.id, pixels: () => this.pixels(ref) };
  }

  /** The pages as canvases, made on first use through the factory: what the canvas backend blits from. */
  canvases(): readonly CanvasLike[] {
    if (this.canvasPages !== null) return this.canvasPages;
    if (this.factory === null) throw new Error('sprite atlas: no canvas factory');
    const factory = this.factory;
    this.canvasPages = this.pages.map((page) => {
      const canvas = factory(page.width, page.height);
      const ctx = canvas.getContext('2d');
      if (ctx === null) throw new Error('sprite atlas: no 2d context');
      const image = ctx.createImageData(page.width, page.height);
      image.data.set(page.data);
      ctx.putImageData(image, 0, 0);
      return canvas;
    });
    return this.canvasPages;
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
