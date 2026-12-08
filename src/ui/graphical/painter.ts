/**
 * The graphical interface's painter (`01-architecture/graphical-mode.md` § Module map; 24 §
 * Graphical interface). In graphics mode it draws a frame's cells in place of the glyph renderer.
 *
 * The cell layout is the glyph mode's (D-256): every word sits in its cell, in the bundled font's
 * glyphs from the same atlas, so nothing a test reads moves. What changes is what lies under the
 * words. The frame is drawn in four passes:
 *
 * 1. each cell's background: black cells as dark stone, panel cells as stone, an inverted cell (the
 *    focus and selection of glyph mode) as brass, any other colour as itself; map holes are left to
 *    the map painter;
 * 2. each mark's graphic, in the order recorded (`widgets.ts`): a panel's slab and iron frame, a
 *    button's plate, a selected row's brass, a bar's trough;
 * 3. the box-drawing rules in the border colour (and a frame mark's) as iron, with rivets at their
 *    corners;
 * 4. every other glyph in its colour, except under a mark that stands for its cells (a bar, a
 *    toggle, a scrollbar, an icon whose key has art), the brackets of a key cap, and a panel's edge,
 *    which its frame replaces.
 *
 * An icon mark draws its key's sprite from the map painter's sprite atlas (23 › The sprite atlas,
 * the key's fallback chain), fitted to its cells and tinted by its first cell's colour when the
 * sprite takes a material's or a species' colour (but the value colour, which names no material);
 * a key that resolves to no art keeps a plinth
 * under its cell's glyph.
 *
 * A cell with no mark is its glyph in its colours on the stone, so a screen whose widgets record no
 * marks yet is complete and readable.
 */

import type { CanvasFactory, CanvasLike, Ctx2D } from '@platform/canvas';
import { GLYPH_MAP_HOLE, isBlankGlyph, type CellBuffer, type Rect } from '@render/cellbuffer';
import type { Palette, Rgb } from '@render/palette';
import type { SpriteAtlas } from '@render/sprites/atlas';
import { Lru, tintRaster } from '@render/sprites/tint';
import type { GlyphMap } from '../surface';
import type { UiMark } from '../ui-marks';
import { GUI_STONE_TILE_PX, GUI_STONE_TILE_ROWS, guiThemeOf, guiUnit, type GuiTheme } from './theme';
import { boxArms, drawIronCell, drawMark, fitIcon, hidesCells, Pen, stonePixels, type Arms, type MarkScene } from './widgets';

/** The glyph sheets the text is drawn from: the glyph atlas of the cell size in effect. */
export interface GlyphSheets {
  readonly cellPx: number;
  sheet(fg: Rgb): unknown;
  sourceX(glyph: number): number;
}

/** Per-cell flags the marks set before anything is drawn. */
const HIDE = 1;
const UNINVERT = 2;
const KEY = 4;
const IRON = 8;
const PANEL_EDGE = 16;

/** How a cell's background is drawn. */
const BG_HOLE = 0;
const BG_STONE_DARK = 1;
const BG_STONE = 2;
const BG_BRASS = 3;
const BG_FLAT = 4;

/** The icons fitted to their cells, by key, colour and size: every icon a screen shows fits. */
const ICON_CACHE = 512;

/** The seeds of the two stones' noise, so they do not repeat each other. */
const STONE_SEED = 7;
const STONE_DARK_SEED = 11;

export class GraphicalUiPainter {
  private readonly pen: Pen;
  /** The arms of each glyph index that is a box-drawing line. */
  private readonly arms: (Arms | null)[];
  private readonly textures = new Map<string, CanvasLike>();
  private flags = new Uint8Array(0);
  private fg = new Int32Array(0);
  private bg = new Int32Array(0);
  private kind = new Uint8Array(0);
  private readonly icons = new Lru<string, CanvasLike>(ICON_CACHE);
  /** Frames drawn since construction. */
  frames = 0;

  constructor(
    private readonly ctx: Ctx2D,
    private readonly palette: Palette,
    private readonly glyphs: GlyphMap,
    private readonly createCanvas: CanvasFactory,
    /** The sprite atlas the icon marks draw from (the map painter's); without one every icon is its glyph on a plinth. */
    private readonly sprites: (() => SpriteAtlas) | null = null,
  ) {
    this.pen = new Pen(ctx, (c) => palette.hex(c));
    this.arms = glyphs.chars.map((ch) => boxArms(ch));
  }

  /** Draw a frame's cells and marks; map holes are left as the map painter painted them. */
  draw(cells: CellBuffer, marks: readonly UiMark[], sheets: GlyphSheets): void {
    const theme = guiThemeOf(this.palette);
    const cell = sheets.cellPx;
    const n = cells.cols * cells.rows;
    if (this.flags.length !== n) {
      this.flags = new Uint8Array(n);
      this.fg = new Int32Array(n);
      this.bg = new Int32Array(n);
      this.kind = new Uint8Array(n);
    } else this.flags.fill(0);
    const stone = this.texture(theme.stone, cell, STONE_SEED);
    const stoneDark = this.texture(theme.stoneDark, cell, STONE_DARK_SEED);
    const scene: MarkScene = {
      pen: this.pen,
      theme,
      cell,
      unit: guiUnit(cell),
      cells,
      stone: (x, y, w, h) => this.tile(stone, x, y, w, h),
      slab: (r) => this.slab(cells, r, cell, stone),
      isRule: (col, row) => this.isRule(cells, col, row),
      isBlank: (col, row) => isBlankGlyph(cells.glyph[row * cells.cols + col] as number),
      icon: (r, key) => this.icon(cells, r, key, cell, theme),
    };

    for (const m of marks) this.flag(cells, m);
    this.colours(cells, theme);
    this.backgrounds(cells, cell, theme, stone, stoneDark);
    for (const m of marks) drawMark(scene, m);
    this.text(cells, scene, sheets);
    this.frames += 1;
  }

  // ---------- pass 0: what the marks say about their cells ----------

  private flag(cells: CellBuffer, m: UiMark): void {
    const r = m.rect;
    if (hidesCells(m) || (m.kind === 'icon' && this.hasArt(m.sprite))) this.set(cells, r, HIDE);
    else if ((m.kind === 'row' && m.selected) || (m.kind === 'button' && m.state === 'hot') || (m.kind === 'tab' && m.active)) this.set(cells, r, UNINVERT);
    else if (m.kind === 'frame') this.set(cells, r, IRON);
    else if (m.kind === 'keycap') {
      this.set(cells, r, KEY);
      // The cap is the brackets: `[` and `]` are not drawn.
      const at = (col: number): number => r.row * cells.cols + col;
      if (this.glyphs.char(cells.glyph[at(r.col)] as number) === '[') this.set(cells, { col: r.col, row: r.row, cols: 1, rows: 1 }, HIDE);
      const end = r.col + r.cols - 1;
      if (this.glyphs.char(cells.glyph[at(end)] as number) === ']') this.set(cells, { col: end, row: r.row, cols: 1, rows: 1 }, HIDE);
    } else if (m.kind === 'panel') {
      this.set(cells, { col: r.col, row: r.row, cols: r.cols, rows: 1 }, PANEL_EDGE);
      this.set(cells, { col: r.col, row: r.row + r.rows - 1, cols: r.cols, rows: 1 }, PANEL_EDGE);
      this.set(cells, { col: r.col, row: r.row, cols: 1, rows: r.rows }, PANEL_EDGE);
      this.set(cells, { col: r.col + r.cols - 1, row: r.row, cols: 1, rows: r.rows }, PANEL_EDGE);
    }
  }

  private set(cells: CellBuffer, r: Rect, flag: number): void {
    const c0 = Math.max(0, r.col);
    const r0 = Math.max(0, r.row);
    const c1 = Math.min(cells.cols, r.col + r.cols);
    const r1 = Math.min(cells.rows, r.row + r.rows);
    for (let row = r0; row < r1; row += 1) {
      for (let col = c0; col < c1; col += 1) {
        const k = row * cells.cols + col;
        this.flags[k] = (this.flags[k] as number) | flag;
      }
    }
  }

  // ---------- pass 1: the colours in effect, and the backgrounds ----------

  /** Each cell's colours: a selected, hot or active mark's cells un-inverted (its plate is the selection now). */
  private colours(cells: CellBuffer, t: GuiTheme): void {
    const n = cells.cols * cells.rows;
    for (let k = 0; k < n; k += 1) {
      let fg = cells.fg[k] as number;
      let bg = cells.bg[k] as number;
      if ((this.flags[k] as number) & UNINVERT && luma(bg) > luma(fg)) {
        const swap = fg;
        fg = bg;
        bg = swap;
      }
      this.fg[k] = fg;
      this.bg[k] = bg;
      const glyph = cells.glyph[k] as number;
      this.kind[k] = glyph === GLYPH_MAP_HOLE ? BG_HOLE
        : bg === t.black ? BG_STONE_DARK
          : bg === t.panelBg ? BG_STONE
            : bg === t.text ? BG_BRASS
              : BG_FLAT;
    }
  }

  private backgrounds(cells: CellBuffer, cell: number, t: GuiTheme, stone: CanvasLike, stoneDark: CanvasLike): void {
    for (let row = 0; row < cells.rows; row += 1) {
      const base = row * cells.cols;
      let start = 0;
      for (let col = 1; col <= cells.cols; col += 1) {
        const a = base + start;
        const kind = this.kind[a] as number;
        const same = col < cells.cols && this.kind[base + col] === kind && (kind !== BG_FLAT || this.bg[base + col] === this.bg[a]);
        if (same) continue;
        const x = start * cell;
        const w = (col - start) * cell;
        const y = row * cell;
        if (kind === BG_STONE_DARK) this.tile(stoneDark, x, y, w, cell);
        else if (kind === BG_STONE) this.tile(stone, x, y, w, cell);
        else if (kind === BG_BRASS) this.pen.fill(x, y, w, cell, t.brass);
        else if (kind === BG_FLAT) this.pen.fill(x, y, w, cell, this.bg[a] as number);
        start = col;
      }
    }
  }

  /** A panel's stone over the stone cells of a rectangle, in runs. */
  private slab(cells: CellBuffer, r: Rect, cell: number, stone: CanvasLike): void {
    const c0 = Math.max(0, r.col);
    const c1 = Math.min(cells.cols, r.col + r.cols);
    for (let row = Math.max(0, r.row); row < Math.min(cells.rows, r.row + r.rows); row += 1) {
      let start = -1;
      for (let col = c0; col <= c1; col += 1) {
        const kind = col < c1 ? (this.kind[row * cells.cols + col] as number) : BG_HOLE;
        const isStone = kind === BG_STONE || kind === BG_STONE_DARK;
        if (isStone && start < 0) start = col;
        if (!isStone && start >= 0) {
          this.tile(stone, start * cell, row * cell, (col - start) * cell, cell);
          start = -1;
        }
      }
    }
  }

  // ---------- pass 3 and 4: iron rules and glyphs ----------

  private text(cells: CellBuffer, scene: MarkScene, sheets: GlyphSheets): void {
    const cell = sheets.cellPx;
    const t = scene.theme;
    for (let row = 0; row < cells.rows; row += 1) {
      for (let col = 0; col < cells.cols; col += 1) {
        const k = row * cells.cols + col;
        const glyph = cells.glyph[k] as number;
        if (glyph === GLYPH_MAP_HOLE || isBlankGlyph(glyph)) continue;
        const flags = this.flags[k] as number;
        if (flags & HIDE) continue;
        const fg = this.fg[k] as number;
        const arms = this.arms[glyph] ?? null;
        if (arms !== null && (flags & IRON || fg === t.border)) {
          if (!(flags & PANEL_EDGE)) drawIronCell(scene, col, row, arms);
          continue;
        }
        const colour = flags & KEY && fg !== t.dim ? t.lantern : fg;
        this.ctx.drawImage(sheets.sheet(colour), sheets.sourceX(glyph), 0, cell, cell, col * cell, row * cell, cell, cell);
      }
    }
  }

  private isRule(cells: CellBuffer, col: number, row: number): boolean {
    return (this.arms[cells.glyph[row * cells.cols + col] as number] ?? null) !== null;
  }

  // ---------- icons ----------

  /** Whether an icon's key resolves to a sprite of the atlas (its own or its chain's), not to its glyph. */
  hasArt(key: string): boolean {
    if (this.sprites === null) return false;
    try {
      return this.sprites().resolve(key).coverage !== 'glyph';
    } catch {
      return false;
    }
  }

  /** Draw an icon mark's sprite fitted to its cells; false when its key has no art. */
  private icon(cells: CellBuffer, r: Rect, key: string, cell: number, theme: GuiTheme): boolean {
    if (!this.hasArt(key) || this.sprites === null) return false;
    const atlas = this.sprites();
    const sprite = atlas.resolve(key);
    const w = r.cols * cell;
    const h = r.rows * cell;
    const at = Math.max(0, Math.min(cells.cols * cells.rows - 1, r.row * cells.cols + r.col));
    // A picture in greys takes its cell's colour (its material's or its row's); a cell in the value
    // colour names no material (a recipe's "any wood"), and the picture keeps its greys.
    const cellColour = this.fg[at] as number;
    const tinted = sprite.tint !== 'none' && cellColour !== theme.value;
    const colour = tinted ? cellColour : -1;
    const name = `${key}|${colour}|${w}x${h}`;
    let canvas = this.icons.get(name);
    if (canvas === undefined) {
      const pixels = atlas.pixels(atlas.frame(sprite, 'idle', 0, 0));
      const fitted = fitIcon(tinted ? tintRaster(pixels, colour) : pixels, w, h);
      canvas = this.createCanvas(Math.max(1, w), Math.max(1, h));
      const ctx = canvas.getContext('2d');
      if (ctx !== null) {
        const image = ctx.createImageData(fitted.width, fitted.height);
        image.data.set(fitted.data);
        ctx.putImageData(image, 0, 0);
      }
      this.icons.set(name, canvas);
    }
    this.ctx.drawImage(canvas, 0, 0, w, h, r.col * cell, r.row * cell, w, h);
    return true;
  }

  // ---------- stone ----------

  /** The stone texture of a colour at a cell size: `GUI_STONE_TILE_PX` wide, `GUI_STONE_TILE_ROWS` cells tall. */
  private texture(c: Rgb, cell: number, seed: number): CanvasLike {
    const key = `${c}:${cell}`;
    const found = this.textures.get(key);
    if (found !== undefined) return found;
    const w = GUI_STONE_TILE_PX;
    const h = cell * GUI_STONE_TILE_ROWS;
    const canvas = this.createCanvas(w, h);
    // A canvas with no 2D context (none in practice) stays blank: the cells' text still draws.
    const ctx = canvas.getContext('2d');
    if (ctx !== null) {
      const image = ctx.createImageData(w, h);
      image.data.set(stonePixels(c, w, h, seed));
      ctx.putImageData(image, 0, 0);
    }
    this.textures.set(key, canvas);
    return canvas;
  }

  /** Fill a px rectangle with a texture repeated from the screen's origin. */
  private tile(tex: CanvasLike, x: number, y: number, w: number, h: number): void {
    for (let yy = y; yy < y + h;) {
      const sy = yy % tex.height;
      const hh = Math.min(tex.height - sy, y + h - yy);
      for (let xx = x; xx < x + w;) {
        const sx = xx % tex.width;
        const ww = Math.min(tex.width - sx, x + w - xx);
        this.ctx.drawImage(tex, sx, sy, ww, hh, xx, yy, ww, hh);
        xx += ww;
      }
      yy += hh;
    }
  }
}

function luma(c: Rgb): number {
  return 0.299 * ((c >> 16) & 255) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255);
}
