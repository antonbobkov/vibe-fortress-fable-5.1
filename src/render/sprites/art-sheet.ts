/**
 * The art, drawn when it is wanted (`01-architecture/graphical-mode.md` § The sprite atlas).
 *
 * A sheet draws a sprite's frame the first time it is asked for ({@link ArtSheet.frame}) and keeps it: its pixels on
 * square RGBA pages of `SPRITE_PAGE_PX`, its place and size as a {@link FrameRef}. A hall's first picture wants about a
 * hundred of the ten thousand frames there are. {@link ArtSheet.rest} draws the others one at a time, for whoever has a
 * moment to spare: the launch while the game is on its way, the game in what its frames leave. A drawing reads nothing
 * but its arguments, so a frame has the same pixels whenever it is drawn; only where it lies on the pages differs.
 *
 * - **Layers.** A frame is drawn into a {@link LayeredRaster}: its tinted pixels, and the pixels its
 *   drawing paints as `accent` or `glow` (`SpriteDrawContext.paint`) kept apart in two layers of
 *   their own, packed as frames beside it and named by its `FrameRef`'s `accent` and `glow`. The
 *   backends draw a frame tinted, then its accent lit only by the tile's light, then its glow as it is.
 * - **Frames are packed cut.** A frame's page rectangle holds only its drawn pixels: each layer is cut
 *   to the bounds of what it draws before packing, and its `FrameRef` names where that cut lies in
 *   the frame as shown (`cut`). Its size and anchor stay the whole frame's, so whatever places or
 *   measures a frame by them is unchanged.
 * - **Mirrors keep the light on the left.** A drawing that reads a side face's light (`FACE_LIGHT`)
 *   is not simply flipped, which would move the sun with the camera's turn: a two-drawing sprite's
 *   mirror is drawn a second time, with the frame, with the two side lights swapped and then flipped, and a
 *   one-drawing sprite (a symmetric thing) is shown as drawn in every facing. Any other drawing's
 *   mirror is its frame flipped at draw time.
 */

import { SPRITE_PAGE_PX } from '../constants';
import type { Rgb } from '../palette';
import { drawMirrorLit, Raster, STEEP_OBJECT_BASIS, STEEP_TILE_BASIS, tileOrigin, type Point } from './raster';
import { drawnFacings, SPRITES, type SpriteDef, type SpritePaint, type SpriteRegistry } from './registry';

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

/** The bounds of a raster's drawn pixels (any coverage); 0 × 0 at the top left when none is drawn. */
export function drawnBounds(r: Raster): FrameCut {
  const { width, height, data } = r;
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y += 1) {
    const row = y * width * 4 + 3;
    // Its first drawn pixel, and its last from the right as far as the widest row so far.
    let x = 0;
    while (x < width && data[row + x * 4] === 0) x += 1;
    if (x === width) continue;
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    y1 = y;
    for (x = width - 1; x > x1 && data[row + x * 4] === 0;) x -= 1;
    if (x > x1) x1 = x;
  }
  return x1 < 0 ? { x: 0, y: 0, w: 0, h: 0 } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

// ---------- packing ----------

/** A shelf as high as the first picture put on it takes pictures this much lower at most, px, while there is room for another shelf. */
const SHELF_SLACK = 2;

interface Shelf {
  readonly page: number;
  readonly y: number;
  readonly h: number;
  x: number;
}

/** Rectangles put into square pages as they come, on shelves, with a pixel between neighbours: each on the shelf that fits it closest. */
export class ShelfPacker {
  private readonly shelves: Shelf[] = [];
  /** The top of each page's room below its shelves. */
  private readonly free: number[] = [];

  constructor(private readonly side: number) {}

  /** How many pages it has begun. */
  get pages(): number {
    return this.free.length;
  }

  place(w: number, h: number): { readonly page: number; readonly x: number; readonly y: number } {
    if (w > this.side || h > this.side) throw new RangeError(`sprite atlas: a ${w} x ${h} frame does not fit a ${this.side} px page`);
    let best: Shelf | null = null;
    for (const s of this.shelves) if (s.h >= h && s.x + w <= this.side && (best === null || s.h < best.h)) best = s;
    let page = this.free.findIndex((y) => y + h <= this.side);
    if (best === null || (best.h - h > SHELF_SLACK && page >= 0)) {
      if (page < 0) page = this.free.push(0) - 1;
      best = { page, y: this.free[page] as number, h, x: 0 };
      this.free[page] = best.y + h + 1;
      this.shelves.push(best);
    }
    const at = { page: best.page, x: best.x, y: best.y };
    best.x += w + 1;
    return at;
  }
}

// ---------- the sheet ----------

/** A frame as drawn and as shown mirrored. */
export interface FramePair {
  readonly plain: FrameRef;
  readonly mirrored: FrameRef;
}

/** Where a picture was put on a page, and the frame's number. */
export interface Placed {
  readonly n: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * What a hall shows from its first picture on, by the keys' namespaces, in the order {@link ArtSheet.rest} draws them;
 * after these the rest, the creatures last: a hall sees few kinds of them, one at a time.
 */
const FIRST: readonly string[] = ['tile', 'fluid', 'icon', 'plant', 'plant-kind', 'fx', 'dwarf', 'gear', 'carry', 'tool', 'item', 'item-cat', 'pile', 'mark', 'building-tag', 'building'];
const LAST: readonly string[] = ['body', 'creature', 'creature-young'];

const turnOf = (key: string): number => {
  const ns = key.slice(0, key.indexOf(':'));
  const first = FIRST.indexOf(ns);
  return first >= 0 ? first : FIRST.length + 1 + LAST.indexOf(ns);
};

const lookupOf = (def: SpriteDef, facing: number, anim: string, frame: number): string => `${def.key}|${facing}|${anim}|${frame}`;

const now = (): number => (typeof performance === 'undefined' ? 0 : performance.now());

export class ArtSheet {
  /** The pages' RGBA bytes, and what lies on each in the order it was put there. */
  readonly pages: Raster[] = [];
  readonly placed: Placed[][] = [];
  /** What the drawing has cost so far, ms, and the pictures drawn: a frame's layers each count. */
  ms = 0;
  count = 0;
  /** Whether every frame of the sprites has been drawn. */
  whole = false;
  private readonly packer: ShelfPacker;
  private readonly frames = new Map<string, FramePair>();

  constructor(readonly sprites: SpriteRegistry = SPRITES, readonly pagePx = SPRITE_PAGE_PX) {
    this.packer = new ShelfPacker(pagePx);
  }

  /** The frame `frame` of `anim` in the drawn facing `facing`: drawn now if it has not been. */
  frame(def: SpriteDef, facing: number, anim: string, frame: number): FramePair {
    const lookup = lookupOf(def, facing, anim, frame);
    const drawn = this.frames.get(lookup);
    if (drawn !== undefined) return drawn;
    const start = now();
    const origin = tileOrigin(def.anchor, STEEP_TILE_BASIS);
    const plain = drawLayers(def, facing, anim, frame, origin, false);
    const at = this.putLayers(plain.layers, def.anchor);
    let mirrored: FrameRef;
    if (!plain.sided) mirrored = flippedRef(at);
    else if (def.facings === 1) mirrored = at;
    else mirrored = this.putLayers(drawLayers(def, facing, anim, frame, origin, true).layers, { x: def.size.w - def.anchor.x, y: def.anchor.y });
    const pair = { plain: at, mirrored };
    this.frames.set(lookup, pair);
    this.ms += now() - start;
    return pair;
  }

  /** Draw every frame that has not been drawn, one at each step. */
  *rest(): Generator<void> {
    if (this.whole) return;
    const defs = this.sprites.all().map((def) => ({ def, turn: turnOf(def.key) })).sort((a, b) => a.turn - b.turn);
    for (const { def } of defs) {
      for (const facing of drawnFacings(def.facings)) {
        for (const anim of Object.keys(def.frames).sort()) {
          for (let frame = 0; frame < (def.frames[anim] as number); frame += 1) {
            if (this.frames.has(lookupOf(def, facing, anim, frame))) continue;
            this.frame(def, facing, anim, frame);
            yield;
          }
        }
      }
    }
    this.whole = true;
  }

  /** Keep a picture that is no sprite's (a glyph on its plinth). */
  put(r: Raster, anchor: Point): FrameRef {
    return this.putLayer(cutLayer(r), anchor);
  }

  private putLayers(l: FrameLayers, anchor: Point): FrameRef {
    const base = this.putLayer(l.tinted, anchor);
    const accent = l.accent === null ? {} : { accent: this.putLayer(l.accent, anchor) };
    const glow = l.glow === null ? {} : { glow: this.putLayer(l.glow, anchor) };
    return { ...base, ...accent, ...glow };
  }

  private putLayer({ r, cut }: CutLayer, anchor: Point): FrameRef {
    const { page, x, y } = this.packer.place(cut.w, cut.h);
    while (this.pages.length < this.packer.pages) {
      this.pages.push(new Raster(this.pagePx, this.pagePx));
      this.placed.push([]);
    }
    (this.pages[page] as Raster).blit(r, cut.x, cut.y, cut.w, cut.h, x, y);
    const n = this.count;
    this.count += 1;
    (this.placed[page] as Placed[]).push({ n, x, y, w: cut.w, h: cut.h });
    return { id: frameId(n, false), page, x, y, w: r.width, h: r.height, anchor, cut, flip: false };
  }
}

/** A frame's id: twice its number, and one more for the frame flipped as it is shown. */
const frameId = (n: number, flip: boolean): number => n * 2 + (flip ? 1 : 0);

/** The number of the picture a frame is on its page: {@link Placed.n}. */
export const numberOf = (ref: FrameRef): number => ref.id >> 1;

/** A frame flipped as it is shown, each layer from the same place on its page. */
function flippedRef(f: FrameRef): FrameRef {
  return {
    ...f,
    id: frameId(numberOf(f), true),
    anchor: { x: f.w - f.anchor.x, y: f.anchor.y },
    cut: { ...f.cut, x: f.w - f.cut.x - f.cut.w },
    flip: true,
    ...(f.accent === undefined ? {} : { accent: flippedRef(f.accent) }),
    ...(f.glow === undefined ? {} : { glow: flippedRef(f.glow) }),
  };
}
