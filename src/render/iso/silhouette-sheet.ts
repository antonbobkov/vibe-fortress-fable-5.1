/**
 * Silhouettes' pixels on shared page canvases (23 § Graphical mode › Performance;
 * `01-architecture/graphical-mode.md` § Draw lists and backends).
 *
 * A creature moving behind things makes a new silhouette nearly every frame (its place against the
 * thing in front of it moves a pixel at a time). Each one on a canvas of its own costs a canvas made
 * or cleared, an image made and its pixels put. Here they are written side by side on a few pages
 * ({@link CanvasPages}), into a copy of each page in memory, and each page's part written since is put
 * on its canvas at once, before the frame draws from it: one put a page a frame. A silhouette is drawn
 * from its place on its page, the same pixels a canvas of its own holds.
 */

import type { CanvasFactory } from '@platform/canvas';
import type { Rgb } from '../palette';
import { CanvasPages, type Page, type PageSpot } from './canvas-pages';
import { SILHOUETTE_ALPHA, type SilhouettePixels } from './silhouette';

/** A page's side, px, and the pages kept. */
const PAGE_PX = 256;
const PAGES = 3;

/** A page's pixels, RGBA as put, and the box written since they were last put on its canvas (`x1` 0: none). */
interface Copy {
  readonly page: Page;
  readonly pixels: Uint8ClampedArray;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export class SilhouetteSheet {
  private readonly pages: CanvasPages;
  private readonly copies: Copy[] = [];
  private readonly entries = new Map<string, PageSpot>();
  /** Whether a page has pixels written and not yet put. */
  private dirty = false;

  constructor(factory: CanvasFactory) {
    // A page emptied: its copy cleared, put with the next pixels written over it.
    this.pages = new CanvasPages(factory, PAGE_PX, PAGES, (page) => {
      const copy = this.copies[page.n];
      if (copy === undefined) return;
      copy.pixels.fill(0);
      copy.x1 = 0;
    });
  }

  /** A new frame: a page written in it is not emptied until the next. */
  nextFrame(): void {
    this.pages.nextFrame();
  }

  /** The silhouette kept under `key`, or null. */
  get(key: string): PageSpot | null {
    const spot = this.entries.get(key);
    if (spot === undefined) return null;
    if (this.pages.holds(spot)) return spot;
    this.entries.delete(key);
    return null;
  }

  /**
   * A silhouette's pixels in `color` written under `key` (put on its page's canvas at the next
   * {@link flush}); null when there is no room for it this frame.
   */
  put(key: string, s: SilhouettePixels, color: Rgb): PageSpot | null {
    const spot = this.pages.place(s.w, s.h);
    if (spot === null) return null;
    const { x, y } = spot;
    const copy = this.copyOf(spot.page);
    const r = (color >> 16) & 255;
    const g = (color >> 8) & 255;
    const b = color & 255;
    const px = copy.pixels;
    for (let j = 0; j < s.h; j += 1) {
      for (let i = 0; i < s.w; i += 1) {
        const k = s.px[j * s.w + i] as number;
        const at = ((y + j) * PAGE_PX + x + i) * 4;
        px[at] = r;
        px[at + 1] = g;
        px[at + 2] = b;
        px[at + 3] = SILHOUETTE_ALPHA[k] as number;
      }
    }
    if (copy.x1 === 0) {
      copy.x0 = x;
      copy.y0 = y;
      copy.x1 = x + s.w;
      copy.y1 = y + s.h;
    } else {
      copy.x0 = Math.min(copy.x0, x);
      copy.y0 = Math.min(copy.y0, y);
      copy.x1 = Math.max(copy.x1, x + s.w);
      copy.y1 = Math.max(copy.y1, y + s.h);
    }
    this.dirty = true;
    this.entries.set(key, spot);
    return spot;
  }

  /** The pixels written since the last flush put on their pages' canvases, one put a page. */
  flush(): void {
    if (!this.dirty) return;
    this.dirty = false;
    for (const copy of this.copies) {
      if (copy === undefined || copy.x1 === 0) continue;
      const ctx = copy.page.ctx;
      const w = copy.x1 - copy.x0;
      const h = copy.y1 - copy.y0;
      const image = ctx.createImageData(w, h);
      for (let j = 0; j < h; j += 1) {
        const from = ((copy.y0 + j) * PAGE_PX + copy.x0) * 4;
        image.data.set(copy.pixels.subarray(from, from + w * 4), j * w * 4);
      }
      ctx.putImageData(image, copy.x0, copy.y0);
      copy.x1 = 0;
    }
  }

  private copyOf(page: Page): Copy {
    let copy = this.copies[page.n];
    if (copy === undefined) {
      copy = { page, pixels: new Uint8ClampedArray(PAGE_PX * PAGE_PX * 4), x0: 0, y0: 0, x1: 0, y1: 0 };
      this.copies[page.n] = copy;
    }
    return copy;
  }

  /** The bytes of the pages: their canvases and their copies. */
  get bytes(): number {
    return this.pages.bytes + this.copies.length * PAGE_PX * PAGE_PX * 4;
  }
}
