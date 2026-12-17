/**
 * Tinted frames on shared page canvases (23 § Graphical mode › Performance;
 * `01-architecture/graphical-mode.md` § Draw lists and backends).
 *
 * The canvas backend draws a tinted frame (a material's or a species' colour, the light step's, a
 * creature's rim, a mirrored frame) from a copy of it tinted once. A copy on a canvas of its own costs a
 * canvas made, its context and its pixels put: 40–100 µs in a software-drawn browser, dozens a frame
 * while creatures walk into new light at 4× or a light step tints every picture again. Here they lie
 * side by side on a few pages ({@link CanvasPages}), written into a copy of each page in memory; the
 * part of each page written since is put on its canvas once, before the frame draws from it (a page
 * drawn from between puts on it waits for them each time). When the pages are full the next one not
 * written this frame is emptied, and what lay on it is tinted again when next asked. A frame is drawn
 * from its place on its page: the same pixels a canvas of its own holds. The shaded diamonds of the
 * fire light and the night veil lie on the same pages ({@link TintSheet.putPixels}).
 */

import type { CanvasFactory } from '@platform/canvas';
import type { Rgb } from '../palette';
import { type TintSource, tintRaster } from '../sprites/tint';
import { CanvasPages, type Page, type PageSpot } from './canvas-pages';

/** A page's side, px, and the pages kept. */
const PAGE_PX = 512;
const PAGES = 6;

/** A page's pixels, RGBA as put, the box written since they were last put on its canvas (`x1` 0: none), and the frames on it. */
interface Copy {
  readonly page: Page;
  readonly pixels: Uint8ClampedArray;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** The frames placed on the page since it was last emptied: their ids and colour keys. */
  readonly held: number[];
}

/** A colour and a rim as one number: the colour's 24 bits, and above them the rim's plus one (0: none). */
const colourKey = (color: Rgb, rim: Rgb | null): number => (rim === null ? 0 : ((rim & 0xffffff) + 1) * 0x1000000) + (color & 0xffffff);

export class TintSheet {
  private readonly pages: CanvasPages;
  private readonly copies: Copy[] = [];
  /** Where each frame lies, by its id and its colour key. */
  private readonly spots = new Map<number, Map<number, PageSpot>>();
  /** Whether a page has pixels written and not yet put. */
  private dirty = false;
  /** How many frames it has tinted. */
  made = 0;

  constructor(factory: CanvasFactory) {
    // A page emptied: its frames forgotten, its copy cleared and put with the next pixels written over it.
    this.pages = new CanvasPages(factory, PAGE_PX, PAGES, (page) => {
      const copy = this.copies[page.n];
      if (copy === undefined) return;
      for (let n = 0; n < copy.held.length; n += 2) this.spots.get(copy.held[n] as number)?.delete(copy.held[n + 1] as number);
      copy.held.length = 0;
      copy.pixels.fill(0);
      copy.x1 = 0;
    });
  }

  /** A new frame: a page written in it is not emptied until the next. */
  nextFrame(): void {
    this.pages.nextFrame();
  }

  /** Where the frame `id` tinted by `color` (its rim by `rim`) lies, or null when it is not held. */
  get(id: number, color: Rgb, rim: Rgb | null): PageSpot | null {
    const spot = this.spots.get(id)?.get(colourKey(color, rim));
    return spot === undefined || !this.pages.holds(spot) ? null : spot;
  }

  /**
   * The frame tinted by `color` (its rim by `rim`) written on a page (put on its canvas at the next
   * {@link flush}); null when there is no room for it this frame.
   */
  put(src: TintSource, color: Rgb, rim: Rgb | null): PageSpot | null {
    const r = tintRaster(src.pixels(), color, rim);
    return this.write(src.id, colourKey(color, rim), r.width, r.height, r.data);
  }

  /**
   * Pixels of the backend's own making (a shaded diamond's), `w × h` RGBA as put, written on a page
   * under `id` (a number no frame has: below zero) and found again by `get(id, 0, null)`; null when
   * there is no room for them this frame.
   */
  putPixels(id: number, w: number, h: number, data: Uint8ClampedArray): PageSpot | null {
    return this.write(id, colourKey(0, null), w, h, data);
  }

  private write(id: number, key: number, w: number, h: number, data: Uint8ClampedArray): PageSpot | null {
    const spot = this.pages.place(w, h);
    if (spot === null) return null;
    this.made += 1;
    const { x, y } = spot;
    const copy = this.copyOf(spot.page);
    const row = w * 4;
    for (let j = 0; j < h; j += 1) copy.pixels.set(data.subarray(j * row, (j + 1) * row), ((y + j) * PAGE_PX + x) * 4);
    if (copy.x1 === 0) {
      copy.x0 = x;
      copy.y0 = y;
      copy.x1 = x + w;
      copy.y1 = y + h;
    } else {
      copy.x0 = Math.min(copy.x0, x);
      copy.y0 = Math.min(copy.y0, y);
      copy.x1 = Math.max(copy.x1, x + w);
      copy.y1 = Math.max(copy.y1, y + h);
    }
    let byColour = this.spots.get(id);
    if (byColour === undefined) this.spots.set(id, (byColour = new Map()));
    byColour.set(key, spot);
    copy.held.push(id, key);
    this.dirty = true;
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
      copy = { page, pixels: new Uint8ClampedArray(PAGE_PX * PAGE_PX * 4), x0: 0, y0: 0, x1: 0, y1: 0, held: [] };
      this.copies[page.n] = copy;
    }
    return copy;
  }

  /** The frames held. */
  get size(): number {
    let n = 0;
    for (const copy of this.copies) if (copy !== undefined) n += copy.held.length / 2;
    return n;
  }

  /** The bytes of the pages: their canvases and their copies. */
  get bytes(): number {
    return this.pages.bytes + this.copies.length * PAGE_PX * PAGE_PX * 4;
  }
}
