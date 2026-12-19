/**
 * The cell buffer and the screen layout.
 *
 * Implements `02-systems/23-rendering.md` § Canvas and cells: "One `<canvas>` ... Cell size
 * `CELL_PX_ZOOM_1 × zoom`", the `cols`/`rows` arithmetic with the zoom step-down rule, and the
 * layout of `24-ui-and-input.md` § Fortress screen layout (map viewport, sidebar, log strip,
 * status bar), expressed as `algorithms/compositor.md` § Layout writes it.
 *
 * A cell is `{ glyph, fg, bg }` (23 § Concepts). The buffer keeps the three fields in parallel
 * typed arrays: the whole screen is rewritten every composed frame, and the compositor's golden
 * files compare it cell by cell.
 */

import {
  CELL_PX_ZOOM_1,
  MIN_VIEW_COLS,
  MIN_VIEW_ROWS,
  SIDEBAR_COLS,
  STATUS_ROWS,
  ZOOM_LEVELS,
} from '@core/constants';
import { AUTO_ZOOM_MIN_COLS, AUTO_ZOOM_MIN_ROWS, GRAPHICS_AUTO_MIN_COLS, GRAPHICS_FINE_ZOOM, GRAPHICS_MIN_VIEW_COLS, GRAPHICS_MIN_VIEW_ROWS, LOG_ROWS } from './constants';
import type { Rgb } from './palette';

/** One screen position. */
export interface Cell {
  readonly glyph: number;
  readonly fg: Rgb;
  readonly bg: Rgb;
}

/**
 * CP437 index 0 and the ASCII space both draw nothing, so the renderer skips them
 * (`algorithms/compositor.md` § draw: "for each cell with glyph != ' '").
 */
export const GLYPH_BLANK = 0;
export const GLYPH_SPACE = 32;

/**
 * The map hole of graphics mode (`01-architecture/graphical-mode.md` § The cell buffer's map hole):
 * the compositor fills the map rectangle with it and the map painter paints those pixels. No glyph
 * has this index, so the renderer draws nothing for it (no background, no glyph) and a row read as
 * text reads it as a space.
 */
export const GLYPH_MAP_HOLE = 0xffff;

export function isBlankGlyph(glyph: number): boolean {
  return glyph === GLYPH_BLANK || glyph === GLYPH_SPACE;
}

export class CellBuffer {
  readonly cols: number;
  readonly rows: number;
  readonly glyph: Uint16Array;
  readonly fg: Int32Array;
  readonly bg: Int32Array;

  constructor(cols: number, rows: number) {
    if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 0 || rows < 0) {
      throw new RangeError(`CellBuffer: bad size ${cols}x${rows}`);
    }
    this.cols = cols;
    this.rows = rows;
    this.glyph = new Uint16Array(cols * rows);
    this.fg = new Int32Array(cols * rows);
    this.bg = new Int32Array(cols * rows);
  }

  get length(): number {
    return this.cols * this.rows;
  }

  index(col: number, row: number): number {
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) {
      throw new RangeError(`CellBuffer: (${col}, ${row}) is outside ${this.cols}x${this.rows}`);
    }
    return row * this.cols + col;
  }

  set(col: number, row: number, glyph: number, fg: Rgb, bg: Rgb): void {
    const i = this.index(col, row);
    this.glyph[i] = glyph;
    this.fg[i] = fg;
    this.bg[i] = bg;
  }

  setCell(col: number, row: number, cell: Cell): void {
    this.set(col, row, cell.glyph, cell.fg, cell.bg);
  }

  get(col: number, row: number): Cell {
    const i = this.index(col, row);
    return { glyph: this.glyph[i] as number, fg: this.fg[i] as number, bg: this.bg[i] as number };
  }

  fill(glyph: number, fg: Rgb, bg: Rgb): void {
    this.glyph.fill(glyph);
    this.fg.fill(fg);
    this.bg.fill(bg);
  }

  /** Cell-for-cell equality; the frame loop keeps two buffers for change detection (23 § State). */
  equals(other: CellBuffer): boolean {
    if (other.cols !== this.cols || other.rows !== this.rows) return false;
    for (let i = 0; i < this.glyph.length; i += 1) {
      if (this.glyph[i] !== other.glyph[i]) return false;
      if (this.fg[i] !== other.fg[i]) return false;
      if (this.bg[i] !== other.bg[i]) return false;
    }
    return true;
  }
}

/** A rectangle of cells. */
export interface Rect {
  readonly col: number;
  readonly row: number;
  readonly cols: number;
  readonly rows: number;
}

/** The four regions of the fortress screen. */
export interface Layout {
  readonly cols: number;
  readonly rows: number;
  readonly map: Rect;
  readonly sidebar: Rect | null;
  readonly log: Rect;
  readonly status: Rect;
  /**
   * Graphics mode: the sidebar is laid over the map, which keeps the whole width, under the stock
   * bar and as tall as its panel (24 § Fortress screen layout). Omitted or false: beside the map.
   */
  readonly over?: boolean;
}

/**
 * `algorithms/compositor.md` § Layout: `sidebarCols = open ? SIDEBAR_COLS : 0`;
 * `mapCols = cols − sidebarCols`; `mapRows = rows − STATUS_ROWS − LOG_ROWS`. The log strip and the
 * status bar span the full width (24 § Fortress screen layout). `overRows` (graphics mode, a panel
 * short enough to lie over the map): the map keeps every column, and the sidebar is laid over its
 * right edge under the stock bar (the map's top row), `overRows` rows tall.
 */
export function computeLayout(cols: number, rows: number, sidebarOpen: boolean, overRows: number | null = null): Layout {
  const sidebarCols = sidebarOpen ? Math.min(SIDEBAR_COLS, cols) : 0;
  const mapRows = Math.max(0, rows - STATUS_ROWS - LOG_ROWS);
  const log = { col: 0, row: mapRows, cols, rows: Math.min(LOG_ROWS, Math.max(0, rows - STATUS_ROWS)) };
  const status = { col: 0, row: Math.max(0, rows - STATUS_ROWS), cols, rows: Math.min(STATUS_ROWS, rows) };
  if (sidebarOpen && overRows !== null) {
    // The stock bar is the map's top row when the map has two rows or more (`ui/stock-bar.ts`).
    const top = mapRows > 1 ? 1 : 0;
    const sidebar = { col: cols - sidebarCols, row: top, cols: sidebarCols, rows: Math.max(0, Math.min(overRows, mapRows - top)) };
    return { cols, rows, map: { col: 0, row: 0, cols, rows: mapRows }, sidebar, log, status, over: true };
  }
  const mapCols = Math.max(0, cols - sidebarCols);
  return {
    cols,
    rows,
    map: { col: 0, row: 0, cols: mapCols, rows: mapRows },
    sidebar: sidebarOpen ? { col: mapCols, row: 0, cols: sidebarCols, rows: mapRows } : null,
    log,
    status,
  };
}

/** What a canvas of a given pixel size can show at the zoom that fits. */
export interface ViewportFit {
  /** One of `ZOOM_LEVELS`, or `GRAPHICS_FINE_ZOOM` when it was asked for. */
  readonly zoom: number;
  /** `CELL_PX_ZOOM_1 × zoom`. */
  readonly cellPx: number;
  readonly cols: number;
  readonly rows: number;
  /**
   * 1 normally. "Below the smallest zoom the canvas is scaled with CSS (blurry but complete)":
   * the grid stays `MIN_VIEW_COLS × MIN_VIEW_ROWS` and the canvas element is drawn smaller.
   */
  readonly cssScale: number;
}

/**
 * `23` § Canvas and cells, the automatic zoom: the largest level of `ZOOM_LEVELS` that is at least 1
 * and leaves a grid of `AUTO_ZOOM_MIN_COLS` x `AUTO_ZOOM_MIN_ROWS` cells or more, else 1.
 */
export function autoZoom(widthPx: number, heightPx: number): number {
  let best = 1;
  for (const zoom of ZOOM_LEVELS) {
    if (zoom < 1) continue;
    const cellPx = cellPxFor(zoom);
    if (Math.floor(widthPx / cellPx) >= AUTO_ZOOM_MIN_COLS && Math.floor(heightPx / cellPx) >= AUTO_ZOOM_MIN_ROWS) best = zoom;
  }
  return best;
}

/**
 * `23` § Canvas and cells, the automatic zoom in graphics mode (the interface's scale): the largest
 * of `GRAPHICS_FINE_ZOOM` and the levels of 1 or more that leaves a grid of `GRAPHICS_AUTO_MIN_COLS`
 * x `AUTO_ZOOM_MIN_ROWS` cells or more, else 1. 1920 × 1080 draws 14 px cells (137 × 77), 2560 ×
 * 1440 16 px ones, 3840 × 2160 24 px ones; 1280 × 800 and 1600 × 900 keep 16 px. (T-1222 had taken
 * glyph mode's rule, 16 px at 1920 × 1080; the owner found that too large, 2026-12-17.)
 */
export function graphicsAutoZoom(widthPx: number, heightPx: number): number {
  let best = 1;
  for (const zoom of [GRAPHICS_FINE_ZOOM, ...ZOOM_LEVELS.filter((z) => z >= 1)]) {
    const cellPx = cellPxFor(zoom);
    if (Math.floor(widthPx / cellPx) >= GRAPHICS_AUTO_MIN_COLS && Math.floor(heightPx / cellPx) >= AUTO_ZOOM_MIN_ROWS) best = zoom;
  }
  return best;
}

export function cellPxFor(zoom: number): number {
  return Math.round(CELL_PX_ZOOM_1 * zoom);
}

/**
 * `23` § Canvas and cells: the device pixels a window's CSS size is fitted over. The browser gives
 * the window's size in whole CSS pixels, rounded at a browser zoom (a 1280 px screen at 175 % is
 * 731 CSS px, 1279.25 device px), so the size times the ratio is rounded and a grid short of it by
 * less than one CSS pixel still counts as fitting: the browser's zoom never costs a zoom step.
 */
export function fitPx(cssSize: number, dpr: number): number {
  return Math.round(cssSize * dpr) + Math.max(0, Math.ceil(dpr) - 1);
}

/**
 * `23` § Canvas and cells: the least canvas, in device pixels, at which a level is shown and not
 * stepped down: its least grid of cells (the large-text grid in graphics mode at 1 or more).
 */
export function leastCanvasPx(zoom: number, graphics: boolean): { width: number; height: number } {
  const cellPx = cellPxFor(zoom);
  const large = graphics && zoom >= 1;
  return { width: (large ? GRAPHICS_MIN_VIEW_COLS : MIN_VIEW_COLS) * cellPx, height: (large ? GRAPHICS_MIN_VIEW_ROWS : MIN_VIEW_ROWS) * cellPx };
}

/**
 * `23` § Canvas and cells: "`cols = floor(canvasWidth / cellPx)`, `rows = floor(canvasHeight /
 * cellPx)`. If `cols < MIN_VIEW_COLS` or `rows < MIN_VIEW_ROWS`, the zoom steps down to the next
 * available level; below the smallest zoom the canvas is scaled with CSS".
 *
 * In graphics mode a level of 1 or more keeps the smaller least grid of large text,
 * `GRAPHICS_MIN_VIEW_COLS` × `GRAPHICS_MIN_VIEW_ROWS`: an Interface size above the window's fit
 * shows fewer cells, larger, rather than stepping down (24 § Accessibility and comfort).
 *
 * The test is over the canvas grid, not the map rectangle; see docs/04-implementation/ui-screens/fortress-screen.md § Layout.
 */
export function computeViewport(widthPx: number, heightPx: number, requestedZoom: number, graphics = false): ViewportFit {
  // `GRAPHICS_FINE_ZOOM` is asked for, never stepped to: it steps down to 0.75 as the levels do.
  const levels: readonly number[] = requestedZoom === GRAPHICS_FINE_ZOOM ? [...ZOOM_LEVELS.filter((z) => z < GRAPHICS_FINE_ZOOM), GRAPHICS_FINE_ZOOM] : ZOOM_LEVELS;
  let at = levels.indexOf(requestedZoom);
  if (at < 0) at = levels.indexOf(1);
  for (;;) {
    const zoom = levels[at] as number;
    const cellPx = cellPxFor(zoom);
    const cols = Math.floor(widthPx / cellPx);
    const rows = Math.floor(heightPx / cellPx);
    const large = graphics && zoom >= 1;
    if (cols >= (large ? GRAPHICS_MIN_VIEW_COLS : MIN_VIEW_COLS) && rows >= (large ? GRAPHICS_MIN_VIEW_ROWS : MIN_VIEW_ROWS)) {
      return { zoom, cellPx, cols, rows, cssScale: 1 };
    }
    if (at === 0) {
      const cssScale = Math.min(
        widthPx / (MIN_VIEW_COLS * cellPx),
        heightPx / (MIN_VIEW_ROWS * cellPx),
        1,
      );
      return { zoom, cellPx, cols: MIN_VIEW_COLS, rows: MIN_VIEW_ROWS, cssScale };
    }
    at -= 1;
  }
}
