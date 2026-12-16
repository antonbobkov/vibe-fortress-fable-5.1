/**
 * The renderer: a cell buffer onto a canvas.
 *
 * Implements `02-systems/23-rendering.md` § Canvas and cells ("The frame draws the cells of the cell
 * buffer: fill `bg` rect, then draw the glyph from the atlas for `fg`. Cells with the same `bg` in a
 * run are filled as one rect") and `algorithms/compositor.md`'s `draw(cells)`. A cell that reads as it
 * did in the frame drawn before is not drawn again: the canvas still holds it, so a still screen
 * costs nothing (23 § Canvas and cells, the frame drawn again only where it changed). The first
 * frame, one after the canvas was resized or drawn by another painter (`invalidate`), one of another
 * grid and one with a map hole draw every cell.
 *
 * It knows nothing about the world; `render.draw(cellBuffer)` is its whole interface (23 §
 * Interfaces).
 */

import type { CanvasSurface } from '@platform/canvas';
import { GLYPH_MAP_HOLE, isBlankGlyph, type CellBuffer } from './cellbuffer';
import type { GlyphAtlas } from './atlas';
import type { Palette, Rgb } from './palette';

export interface RendererOptions {
  readonly surface: CanvasSurface;
  readonly atlas: GlyphAtlas;
  readonly palette: Palette;
}

/** The cells the canvas shows, as the last frame drew them, and the canvas they were drawn on. */
interface Drawn {
  readonly cols: number;
  readonly rows: number;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly glyph: Uint16Array;
  readonly fg: Int32Array;
  readonly bg: Int32Array;
}

export class Renderer {
  readonly surface: CanvasSurface;
  readonly atlas: GlyphAtlas;
  readonly palette: Palette;
  private frames = 0;
  private drawn: Drawn | null = null;
  private cellsDrawn = 0;

  constructor(options: RendererOptions) {
    this.surface = options.surface;
    this.atlas = options.atlas;
    this.palette = options.palette;
  }

  /** Frames drawn since construction; the status bar and the tests read it. */
  get frameCount(): number {
    return this.frames;
  }

  /** The cells the last frame drew (filled and blitted), for the draw-count probes. */
  get lastCellsDrawn(): number {
    return this.cellsDrawn;
  }

  /** Something else drew on the canvas: the next frame draws every cell. */
  invalidate(): void {
    this.drawn = null;
  }

  /**
   * `render.draw(cellBuffer)`. A map hole ({@link GLYPH_MAP_HOLE}, graphics mode) is neither cleared,
   * filled nor drawn: the map painter has painted those pixels.
   */
  draw(cells: CellBuffer): void {
    const ctx = this.surface.ctx;
    const cell = this.atlas.cellPx;
    const holes = cells.glyph.includes(GLYPH_MAP_HOLE);
    const last = this.drawn;
    // Only the cells unlike the last frame's are drawn again, on the same canvas and grid.
    const same = !holes && last !== null && last.cols === cells.cols && last.rows === cells.rows &&
      last.widthPx === this.surface.widthPx && last.heightPx === this.surface.heightPx;
    // Every other cell's background is an opaque fill, so a frame with a hole clears nothing.
    if (!holes && !same) ctx.clearRect(0, 0, this.surface.widthPx, this.surface.heightPx);
    const changed = (k: number): boolean => !same || last.glyph[k] !== cells.glyph[k] || last.fg[k] !== cells.fg[k] || last.bg[k] !== cells.bg[k];
    let drawnCells = 0;

    for (let row = 0; row < cells.rows; row += 1) {
      const base = row * cells.cols;
      const y = row * cell;

      // One fillRect per run of equal backgrounds among the cells drawn; a run of holes is not filled.
      let runStart = -1;
      let runColor = 0;
      for (let col = 0; col <= cells.cols; col += 1) {
        const k = base + col;
        const draw = col < cells.cols && changed(k) && !(holes && cells.glyph[k] === GLYPH_MAP_HOLE);
        const color = draw ? (cells.bg[k] as Rgb) : 0;
        if (runStart >= 0 && (!draw || color !== runColor)) {
          ctx.fillStyle = this.palette.hex(runColor);
          ctx.fillRect(runStart * cell, y, (col - runStart) * cell, cell);
          runStart = -1;
        }
        if (draw && runStart < 0) {
          runStart = col;
          runColor = color;
        }
        if (draw) drawnCells += 1;
      }

      // Then the glyphs, one atlas blit each.
      for (let col = 0; col < cells.cols; col += 1) {
        const k = base + col;
        const glyph = cells.glyph[k] as number;
        if (isBlankGlyph(glyph) || glyph === GLYPH_MAP_HOLE || !changed(k)) continue;
        const sheet = this.atlas.sheet(cells.fg[k] as Rgb);
        ctx.drawImage(sheet, this.atlas.sourceX(glyph), 0, cell, cell, col * cell, y, cell, cell);
      }
    }
    // A frame with holes is not kept: the map painter draws under it, and the next frame draws whole.
    if (holes) this.drawn = null;
    else if (same) {
      last.glyph.set(cells.glyph);
      last.fg.set(cells.fg);
      last.bg.set(cells.bg);
    } else {
      this.drawn = {
        cols: cells.cols, rows: cells.rows, widthPx: this.surface.widthPx, heightPx: this.surface.heightPx,
        glyph: Uint16Array.from(cells.glyph), fg: Int32Array.from(cells.fg), bg: Int32Array.from(cells.bg),
      };
    }
    this.cellsDrawn = drawnCells;
    this.frames += 1;
  }
}
