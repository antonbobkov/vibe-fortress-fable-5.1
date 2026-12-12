/**
 * Silhouettes' pixels on shared page canvases (23 § Graphical mode › Performance;
 * `01-architecture/graphical-mode.md` § Draw lists and backends).
 *
 * A creature moving behind things makes a new silhouette nearly every frame (its place against the
 * thing in front of it moves a pixel at a time). Each one on a canvas of its own costs a canvas made
 * or cleared, an image made and its pixels put, and a browser makes a canvas slowly. Here they are
 * written side by side, shelf by shelf, into a copy in memory of a few page canvases, and each page's
 * part written since is put on its canvas at once, before the frame draws from it: one put a page a
 * frame. When the pages are full, the oldest is cleared and filled again; the silhouettes on it are
 * made again when next drawn. A silhouette is drawn from its place on its page, the same pixels a
 * canvas of its own holds.
 */

import type { CanvasFactory, CanvasLike, Ctx2D } from '@platform/canvas';
import type { Rgb } from '../palette';
import { SILHOUETTE_ALPHA, type SilhouettePixels } from './silhouette';

/** A page's side, px; the pages kept; the step a shelf's height is rounded up to, px. */
const PAGE_PX = 512;
const PAGES = 2;
const SHELF_STEP = 8;

/** Where a silhouette's pixels lie: its canvas and its top left there. */
export interface SheetSpot {
  readonly canvas: CanvasLike;
  readonly x: number;
  readonly y: number;
}

interface Shelf {
  readonly y: number;
  readonly h: number;
  x: number;
}

interface Page {
  readonly canvas: CanvasLike;
  readonly ctx: Ctx2D;
  /** Its pixels, RGBA as put. */
  readonly pixels: Uint8ClampedArray;
  /** How many times it was cleared: a silhouette written before is gone. */
  gen: number;
  readonly shelves: Shelf[];
  /** The top of the room below its shelves. */
  free: number;
  /** The box written since it was last put on its canvas (`x1` 0: none). */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** The last frame a silhouette was written on it. */
  frame: number;
}

interface Entry {
  readonly page: Page;
  readonly gen: number;
  readonly spot: SheetSpot;
}

export class SilhouetteSheet {
  private readonly pages: Page[] = [];
  /** The page being filled. */
  private at = 0;
  private readonly entries = new Map<string, Entry>();
  private frame = 0;
  /** Whether a page has pixels written and not yet put. */
  private dirty = false;

  constructor(private readonly factory: CanvasFactory) {}

  /** A new frame: a page written in it is not cleared until the next. */
  nextFrame(): void {
    this.frame += 1;
  }

  /** The silhouette kept under `key`, or null. */
  get(key: string): SheetSpot | null {
    const e = this.entries.get(key);
    if (e === undefined) return null;
    if (e.gen === e.page.gen) return e.spot;
    this.entries.delete(key);
    return null;
  }

  /**
   * A silhouette's pixels in `color` written under `key` (put on its page's canvas at the next
   * {@link flush}); null when there is no room for it this frame (a box larger than a page, or every
   * page written this frame).
   */
  put(key: string, s: SilhouettePixels, color: Rgb): SheetSpot | null {
    const place = this.room(s.w, s.h);
    if (place === null) return null;
    const { page, x, y } = place;
    const r = (color >> 16) & 255;
    const g = (color >> 8) & 255;
    const b = color & 255;
    const px = page.pixels;
    for (let j = 0; j < s.h; j += 1) {
      for (let i = 0; i < s.w; i += 1) {
        const k = s.px[j * s.w + i] as number;
        if (k === 0) continue;
        const at = ((y + j) * PAGE_PX + x + i) * 4;
        px[at] = r;
        px[at + 1] = g;
        px[at + 2] = b;
        px[at + 3] = SILHOUETTE_ALPHA[k] as number;
      }
    }
    if (page.x1 === 0) {
      page.x0 = x;
      page.y0 = y;
      page.x1 = x + s.w;
      page.y1 = y + s.h;
    } else {
      page.x0 = Math.min(page.x0, x);
      page.y0 = Math.min(page.y0, y);
      page.x1 = Math.max(page.x1, x + s.w);
      page.y1 = Math.max(page.y1, y + s.h);
    }
    page.frame = this.frame;
    this.dirty = true;
    const spot: SheetSpot = { canvas: page.canvas, x, y };
    this.entries.set(key, { page, gen: page.gen, spot });
    return spot;
  }

  /** The pixels written since the last flush put on their pages' canvases, one put a page. */
  flush(): void {
    if (!this.dirty) return;
    this.dirty = false;
    for (const page of this.pages) {
      if (page.x1 === 0) continue;
      const w = page.x1 - page.x0;
      const h = page.y1 - page.y0;
      const image = page.ctx.createImageData(w, h);
      for (let j = 0; j < h; j += 1) {
        const from = ((page.y0 + j) * PAGE_PX + page.x0) * 4;
        image.data.set(page.pixels.subarray(from, from + w * 4), j * w * 4);
      }
      page.ctx.putImageData(image, page.x0, page.y0);
      page.x1 = 0;
    }
  }

  /** Room for a box `w × h`: on the page being filled, else the next (made, or cleared when not written this frame). */
  private room(w: number, h: number): { readonly page: Page; readonly x: number; readonly y: number } | null {
    if (w > PAGE_PX || h > PAGE_PX || w === 0 || h === 0) return null;
    const sh = Math.ceil(h / SHELF_STEP) * SHELF_STEP;
    for (let tries = 0; tries <= PAGES; tries += 1) {
      const page = this.pages[this.at] ?? this.made();
      for (const shelf of page.shelves) {
        if (shelf.h !== sh || shelf.x + w > PAGE_PX) continue;
        const x = shelf.x;
        shelf.x += w;
        return { page, x, y: shelf.y };
      }
      if (page.free + sh <= PAGE_PX) {
        const shelf: Shelf = { y: page.free, h: sh, x: w };
        page.shelves.push(shelf);
        page.free += sh;
        return { page, x: 0, y: shelf.y };
      }
      this.at = (this.at + 1) % PAGES;
      const next = this.pages[this.at];
      if (next === undefined) continue;
      if (next.frame === this.frame) return null;
      this.clear(next);
    }
    return null;
  }

  private made(): Page {
    const canvas = this.factory(PAGE_PX, PAGE_PX);
    const ctx = canvas.getContext('2d');
    if (ctx === null) throw new Error('silhouette sheet: no 2d context');
    const page: Page = { canvas, ctx, pixels: new Uint8ClampedArray(PAGE_PX * PAGE_PX * 4), gen: 0, shelves: [], free: 0, x0: 0, y0: 0, x1: 0, y1: 0, frame: -1 };
    this.pages[this.at] = page;
    return page;
  }

  /** A page emptied for new silhouettes: those on it are gone, its pixels cleared (put with the next written over them). */
  private clear(page: Page): void {
    page.gen += 1;
    page.shelves.length = 0;
    page.free = 0;
    page.pixels.fill(0);
    page.x1 = 0;
  }

  /** The bytes of the pages: their canvases and their copies. */
  get bytes(): number {
    return this.pages.length * PAGE_PX * PAGE_PX * 8;
  }
}
