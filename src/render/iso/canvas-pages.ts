/**
 * Small pictures side by side on a few shared page canvases (23 § Graphical mode › Performance;
 * `01-architecture/graphical-mode.md` § Draw lists and backends).
 *
 * A browser makes a canvas slowly, and the first clear of a new one costs more than drawing on it, so
 * pictures made by the dozen a frame (a creature's silhouette, its layers drawn as one) are placed on
 * shelves of a few pages instead, each shelf as high as its pictures rounded up. When the pages are
 * full, the next is emptied (unless it was placed on this frame) and filled again: what lay on it is
 * gone, and a {@link PageSpot} from before says so.
 */

import type { CanvasFactory, CanvasLike, Ctx2D } from '@platform/canvas';
import { pixelSwitch } from './look-switch';

/** The step a shelf's height is rounded up to, px. */
const SHELF_STEP = 8;

/**
 * The columns a page's top shelf leaves clear at its left: no picture lies at a page's top-left
 * pixel. A browser (Chrome) blends a picture drawn at less than full opacity, unscaled, from a
 * canvas's top-left pixel on another path than from anywhere else, rounding some pixels the other
 * way; two backends' pages hold a picture at different places, so the composed frame and the one
 * drawn op by op would differ by one there (T-1160).
 */
export const ORIGIN_SKIP = 1;

interface Shelf {
  readonly y: number;
  readonly h: number;
  x: number;
}

/** A page: its canvas and context, and how many times it was emptied. */
export interface Page {
  readonly n: number;
  readonly canvas: CanvasLike;
  readonly ctx: Ctx2D;
  gen: number;
}

interface PageRoom extends Page {
  readonly shelves: Shelf[];
  /** The top of the room below its shelves. */
  free: number;
  /** The last frame something was placed on it. */
  frame: number;
}

/** Where a picture lies: its page, the page's emptyings when it was placed, its top left there. */
export interface PageSpot {
  readonly page: Page;
  readonly gen: number;
  readonly x: number;
  readonly y: number;
}

export class CanvasPages {
  private readonly pages: PageRoom[] = [];
  /** The page being filled. */
  private at = 0;
  private frame = 0;

  /** `onEmpty` is told of a page emptied, before anything is placed on it again. */
  constructor(
    private readonly factory: CanvasFactory,
    private readonly side: number,
    private readonly count: number,
    private readonly onEmpty: (page: Page) => void = () => undefined,
  ) {}

  /** A new frame: a page placed on in it is not emptied until the next. */
  nextFrame(): void {
    this.frame += 1;
  }

  /** Whether what was placed at `spot` is there still. */
  holds(spot: PageSpot): boolean {
    return spot.page.gen === spot.gen;
  }

  /** Room for a box `w × h` (narrower than a page): on the page being filled, else the next (made, or emptied when not placed on this frame); null when there is none. */
  place(w: number, h: number): PageSpot | null {
    if (w + ORIGIN_SKIP > this.side || h > this.side || w <= 0 || h <= 0) return null;
    const sh = Math.ceil(h / SHELF_STEP) * SHELF_STEP;
    for (let tries = 0; tries <= this.count; tries += 1) {
      const page = this.pages[this.at] ?? this.made();
      for (const shelf of page.shelves) {
        if (shelf.h !== sh || shelf.x + w > this.side) continue;
        const x = shelf.x;
        shelf.x += w;
        page.frame = this.frame;
        return { page, gen: page.gen, x, y: shelf.y };
      }
      // The top shelf begins one pixel in: nothing lies at a page's top left (see ORIGIN_SKIP).
      const x = page.free === 0 && !pixelSwitch.off ? ORIGIN_SKIP : 0;
      if (page.free + sh <= this.side) {
        const shelf: Shelf = { y: page.free, h: sh, x: x + w };
        page.shelves.push(shelf);
        page.free += sh;
        page.frame = this.frame;
        return { page, gen: page.gen, x, y: shelf.y };
      }
      this.at = (this.at + 1) % this.count;
      const next = this.pages[this.at];
      if (next === undefined) continue;
      if (next.frame === this.frame) return null;
      next.gen += 1;
      next.shelves.length = 0;
      next.free = 0;
      this.onEmpty(next);
    }
    return null;
  }

  private made(): PageRoom {
    const canvas = this.factory(this.side, this.side);
    const ctx = canvas.getContext('2d');
    if (ctx === null) throw new Error('canvas pages: no 2d context');
    const page: PageRoom = { n: this.at, canvas, ctx, gen: 0, shelves: [], free: 0, frame: -1 };
    this.pages[this.at] = page;
    return page;
  }

  /** The bytes of the pages' canvases. */
  get bytes(): number {
    return this.pages.length * this.side * this.side * 4;
  }
}
