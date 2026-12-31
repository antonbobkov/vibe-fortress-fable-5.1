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
 * 4. every other glyph in its colour, from the atlas's lettering (each letter two pixels shorter
 *    than its cell, so rows of text do not touch), except under a mark that stands for its cells (a bar, a
 *    toggle, a scrollbar, an icon whose key has art), the brackets of a key cap, the `S-` of a Shift
 *    key's cap (`[S-s]`: the Shift sign `icon:key/shift` over those cells, its letter a capital), and
 *    a panel's edge, which its frame replaces.
 *
 * An icon mark draws its key's sprite from the map painter's sprite atlas (23 › The sprite atlas,
 * the key's fallback chain), fitted to its cells and tinted by its first cell's colour when the
 * sprite takes a material's or a species' colour (but the value colour, which names no material):
 * its own layer tinted, its accent and glow layers over it in their own colours. A key that
 * resolves to no art keeps a plinth under its cell's glyph.
 *
 * A cell with no mark is its glyph in its colours on the stone, so a screen whose widgets record no
 * marks yet is complete and readable.
 *
 * With the pointer's cell (24 › Marks), the button, tab or row under it is lit, and a button under a
 * held primary button is sunk, its words a unit lower. Two washes are drawn apart from the cells:
 * {@link GraphicalUiPainter.underlay} lays a `vignette` mark over the map's picture before anything
 * is drawn over it, and {@link GraphicalUiPainter.dim} darkens the whole canvas under a dialog.
 */

import type { CanvasFactory, CanvasLike, Ctx2D } from '@platform/canvas';
import { ISO_FRAME_MS } from '@render/constants';
import { GLYPH_MAP_HOLE, isBlankGlyph, type CellBuffer, type Rect } from '@render/cellbuffer';
import type { Palette, Rgb } from '@render/palette';
import type { FrameRef, SpriteAtlas } from '@render/sprites/atlas';
import type { Raster } from '@render/sprites/raster';
import { Lru, tintRaster } from '@render/sprites/tint';
import type { GlyphMap } from '../surface';
import type { IconLayer, UiMark, UiPointer } from '../ui-marks';
import { GUI_ALERT_EDGE_ALPHA, GUI_DIM_ALPHA, GUI_FADED_ICON_ALPHA, GUI_STONE_TILE_PX, GUI_STONE_TILE_ROWS, GUI_UNIT_CELL_PX, guiThemeOf, guiUnit, type GuiTheme } from './theme';
import { boxArms, cardColour, drawIronCell, drawMark, drawnMarks, drawTooltipFrame, fitIcon, hidesCells, hoveredMark, Pen, stonePixels, within, type Arms, type MarkScene } from './widgets';

/** The glyph sheets the text is drawn from: the glyph atlas of the cell size in effect. */
export interface GlyphSheets {
  readonly cellPx: number;
  sheet(fg: Rgb): unknown;
  sourceX(glyph: number): number;
  /** The same glyphs laid out as lettering (23 › Atlas), which the words are drawn from; absent, these. */
  lettering?(): GlyphSheets;
}

/** Per-cell flags the marks set before anything is drawn. */
const HIDE = 1;
const UNINVERT = 2;
const KEY = 4;
const IRON = 8;
const PANEL_EDGE = 16;
const SUNK = 32;
const INSIDE = 64;
/** The letter of a Shift key's cap (`[S-s]`): drawn in upper case, a quarter cell to the left, after the Shift sign. */
const SHIFTED = 128;

/** The Shift sign a key cap draws for the `S-` of its key (24 › Marks, Key cap). */
export const SHIFT_SIGN = 'icon:key/shift';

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
  /** The glyph index of each glyph index's upper case (itself when it has none in the font). */
  private readonly upper: number[];
  private readonly textures = new Map<string, CanvasLike>();
  private flags = new Uint8Array(0);
  private fg = new Int32Array(0);
  private bg = new Int32Array(0);
  private kind = new Uint8Array(0);
  private readonly icons = new Lru<string, CanvasLike>(ICON_CACHE);
  /** See-through colour canvases (a 1 × 1 tint, an edge's ramp), by colour, alpha and size. */
  private readonly tints = new Lru<string, CanvasLike>(ICON_CACHE);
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
    this.upper = glyphs.chars.map((ch, k) => {
      const up = ch.toUpperCase();
      return up === ch || Array.from(up).length !== 1 || glyphs.index(up) === glyphs.unknown ? k : glyphs.index(up);
    });
  }

  /**
   * Draw a frame's cells and marks; map holes are left as the map painter painted them. With the
   * pointer, what is under it is lit and a button pressed under it sunk; without (the picture
   * goldens), nothing is. `seeThrough` (a dialog over the dimmed fortress): a blank black cell
   * outside every panel is left as it is, like a hole, so what is under the frame shows there. A key
   * cap recorded inside a toggle's cells is not drawn (`drawnMarks`).
   */
  draw(cells: CellBuffer, recorded: readonly UiMark[], sheets: GlyphSheets, pointer: UiPointer | null = null, seeThrough = false): void {
    const marks = drawnMarks(recorded);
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
    const hot = pointer === null ? null : hoveredMark(marks, pointer.col, pointer.row);
    const sunk = pointer !== null && pointer.down && hot !== null && hot.kind === 'button' ? hot.rect : null;
    const scene: MarkScene = {
      pen: this.pen,
      createCanvas: this.createCanvas,
      theme,
      cell,
      unit: guiUnit(cell),
      cells,
      stone: (x, y, w, h) => this.tile(stone, x, y, w, h),
      slab: (r) => this.slab(cells, r, cell, stone),
      ground: (r) => this.backgrounds(cells, cell, theme, stone, stoneDark, r),
      isRule: (col, row) => this.isRule(cells, col, row),
      isBlank: (col, row) => isBlankGlyph(cells.glyph[row * cells.cols + col] as number),
      icon: (r, key, anim, over, faded) => this.icon(cells, r, key, cell, theme, anim, over, faded),
      hot,
      sunk,
      wash: (x, y, w, h, c, alpha) => this.wash(x, y, w, h, c, alpha),
      isLit: (col, row) => col >= 0 && row >= 0 && col < cells.cols && row < cells.rows && (this.kind[row * cells.cols + col] === BG_BRASS || this.kind[row * cells.cols + col] === BG_FLAT),
    };

    for (const m of marks) this.flag(cells, m);
    if (sunk !== null) this.set(cells, sunk, SUNK);
    if (seeThrough) for (const m of marks) if (m.kind === 'panel') this.set(cells, m.rect, INSIDE);
    this.colours(cells, theme, seeThrough);
    this.backgrounds(cells, cell, theme, stone, stoneDark);
    // A tooltip box's frame waits for the marks drawn inside it (a dropdown's rows, the brass of its
    // highlighted one), so it is never cut by them; the first mark outside it, or the end, draws it.
    let framed: Rect | null = null;
    for (const m of marks) {
      if (framed !== null && !within(m.rect, framed)) {
        drawTooltipFrame(scene, framed);
        framed = null;
      }
      drawMark(scene, m);
      if (m.kind === 'keycap') this.shiftSign(cells, m.rect, cell, theme);
      if (m.kind === 'tooltip') framed = m.rect;
    }
    if (framed !== null) drawTooltipFrame(scene, framed);
    this.text(cells, scene, sheets);
    this.frames += 1;
  }

  // ---------- pass 0: what the marks say about their cells ----------

  private flag(cells: CellBuffer, m: UiMark): void {
    const r = m.rect;
    // A box over what was drawn before it: the marks before it say nothing about its cells.
    if (m.kind === 'cover' || m.kind === 'tooltip') this.clear(cells, r);
    else if (hidesCells(m) || (m.kind === 'icon' && this.hasArt(m.sprite))) this.set(cells, r, HIDE);
    else if ((m.kind === 'row' && m.selected) || (m.kind === 'button' && m.state === 'hot') || (m.kind === 'tab' && m.active)) this.set(cells, r, UNINVERT);
    else if (m.kind === 'frame') this.set(cells, r, IRON);
    else if (m.kind === 'keycap') {
      this.set(cells, r, KEY);
      // The cap is the brackets: `[` and `]` are not drawn.
      const at = (col: number): number => r.row * cells.cols + col;
      if (this.glyphs.char(cells.glyph[at(r.col)] as number) === '[') this.set(cells, { col: r.col, row: r.row, cols: 1, rows: 1 }, HIDE);
      const end = r.col + r.cols - 1;
      if (this.glyphs.char(cells.glyph[at(end)] as number) === ']') this.set(cells, { col: end, row: r.row, cols: 1, rows: 1 }, HIDE);
      // A Shift key's `S-` is the Shift sign, drawn over those two cells, and its letter a capital.
      if (this.isShiftCap(cells, r) && this.hasArt(SHIFT_SIGN)) {
        this.set(cells, { col: r.col + 1, row: r.row, cols: 2, rows: 1 }, HIDE);
        this.set(cells, { col: r.col + 3, row: r.row, cols: 1, rows: 1 }, SHIFTED);
      }
    } else if (m.kind === 'field') {
      // The trough is the field: its brackets and its `_` fill are not drawn, the value and the caret are.
      const at = (col: number): number => r.row * cells.cols + col;
      const one = (col: number): Rect => ({ col, row: r.row, cols: 1, rows: 1 });
      const end = r.col + r.cols - 1;
      if (this.glyphs.char(cells.glyph[at(r.col)] as number) === '[') this.set(cells, one(r.col), HIDE);
      if (this.glyphs.char(cells.glyph[at(end)] as number) === ']') this.set(cells, one(end), HIDE);
      for (let col = Math.max(r.col, end - 1 - m.fill); col < end - 1; col += 1) {
        if (this.glyphs.char(cells.glyph[at(col)] as number) === '_') this.set(cells, one(col), HIDE);
      }
    } else if (m.kind === 'panel') {
      this.set(cells, { col: r.col, row: r.row, cols: r.cols, rows: 1 }, PANEL_EDGE);
      this.set(cells, { col: r.col, row: r.row + r.rows - 1, cols: r.cols, rows: 1 }, PANEL_EDGE);
      this.set(cells, { col: r.col, row: r.row, cols: 1, rows: r.rows }, PANEL_EDGE);
      this.set(cells, { col: r.col + r.cols - 1, row: r.row, cols: 1, rows: r.rows }, PANEL_EDGE);
    }
  }

  /** Whether a key cap's cells read `[S-x]`: a Shift key as captions write one, `x` any one character. */
  private isShiftCap(cells: CellBuffer, r: Rect): boolean {
    if (r.cols !== 5 || r.rows !== 1 || r.col < 0 || r.row < 0 || r.row >= cells.rows || r.col + 5 > cells.cols) return false;
    const at = r.row * cells.cols + r.col;
    const ch = (k: number): string => this.glyphs.char(cells.glyph[at + k] as number);
    return ch(0) === '[' && ch(1) === 'S' && ch(2) === '-' && !isBlankGlyph(cells.glyph[at + 3] as number) && ch(4) === ']';
  }

  private clear(cells: CellBuffer, r: Rect): void {
    for (let row = Math.max(0, r.row); row < Math.min(cells.rows, r.row + r.rows); row += 1) {
      const c0 = row * cells.cols + Math.max(0, r.col);
      this.flags.fill(0, c0, row * cells.cols + Math.min(cells.cols, r.col + r.cols));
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
  private colours(cells: CellBuffer, t: GuiTheme, seeThrough: boolean): void {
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
      const clear = seeThrough && bg === t.black && isBlankGlyph(glyph) && !((this.flags[k] as number) & INSIDE);
      this.kind[k] = glyph === GLYPH_MAP_HOLE || clear ? BG_HOLE
        : bg === t.black ? BG_STONE_DARK
          : bg === t.panelBg ? BG_STONE
            : bg === t.text ? BG_BRASS
              : BG_FLAT;
    }
  }

  /** Each cell's background, in runs; within `only` when given (a `cover` mark's cells drawn again). */
  private backgrounds(cells: CellBuffer, cell: number, t: GuiTheme, stone: CanvasLike, stoneDark: CanvasLike, only: Rect | null = null): void {
    const c0 = only === null ? 0 : Math.max(0, only.col);
    const c1 = only === null ? cells.cols : Math.min(cells.cols, only.col + only.cols);
    const r0 = only === null ? 0 : Math.max(0, only.row);
    const r1 = only === null ? cells.rows : Math.min(cells.rows, only.row + only.rows);
    for (let row = r0; row < r1; row += 1) {
      const base = row * cells.cols;
      let start = c0;
      for (let col = c0 + 1; col <= c1; col += 1) {
        const a = base + start;
        const kind = this.kind[a] as number;
        const same = col < c1 && this.kind[base + col] === kind && (kind !== BG_FLAT || this.bg[base + col] === this.bg[a]);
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

  private text(cells: CellBuffer, scene: MarkScene, glyphs: GlyphSheets): void {
    const sheets = glyphs.lettering?.() ?? glyphs;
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
        const colour = keyColour(t, flags, fg);
        // A pressed button's words sit a unit lower, as its plate is sunk.
        const dy = flags & SUNK ? scene.unit : 0;
        // A Shift key's letter is a capital, drawn closer to the Shift sign before it.
        const shifted = (flags & SHIFTED) !== 0;
        const drawn = shifted ? (this.upper[glyph] ?? glyph) : glyph;
        const dx = shifted ? -Math.floor(cell / 4) : 0;
        this.ctx.drawImage(sheets.sheet(colour), sheets.sourceX(drawn), 0, cell, cell - dy, col * cell + dx, row * cell + dy, cell, cell - dy);
      }
    }
  }

  private isRule(cells: CellBuffer, col: number, row: number): boolean {
    return (this.arms[cells.glyph[row * cells.cols + col] as number] ?? null) !== null;
  }

  // ---------- washes ----------

  /**
   * The `vignette` marks over the map's picture, before the minimap's picture and the cells: each a
   * wash of its tone strongest (`GUI_ALERT_EDGE_ALPHA`) at its rect's four edges and gone `depth`
   * cells in, falling off as the square of the distance. Called by the app right after the map
   * painter; whatever the interface draws over the map covers it.
   */
  underlay(marks: readonly UiMark[], cellPx: number): void {
    const theme = guiThemeOf(this.palette);
    for (const m of marks) {
      if (m.kind !== 'vignette') continue;
      const x = m.rect.col * cellPx;
      const y = m.rect.row * cellPx;
      const w = m.rect.cols * cellPx;
      const h = m.rect.rows * cellPx;
      const depth = Math.max(1, Math.min(Math.floor(Math.min(w, h) / 2), m.depth * cellPx));
      const colour = cardColour(theme, m.tone);
      this.ctx.drawImage(this.ramp(colour, depth, 'left'), 0, 0, depth, 1, x, y, depth, h);
      this.ctx.drawImage(this.ramp(colour, depth, 'right'), 0, 0, depth, 1, x + w - depth, y, depth, h);
      this.ctx.drawImage(this.ramp(colour, depth, 'top'), 0, 0, 1, depth, x, y, w, depth);
      this.ctx.drawImage(this.ramp(colour, depth, 'bottom'), 0, 0, 1, depth, x, y + h - depth, w, depth);
    }
  }

  /**
   * The canvas's pixels past the last cell (a window that is not a whole number of cells: a strip
   * at the right and the bottom) as the dark stone of the status bar's cells, not black (24 ›
   * Graphical interface). `w × h` is the canvas, `cols × rows` the grid of `cellPx` cells.
   */
  margins(w: number, h: number, cols: number, rows: number, cellPx: number): void {
    const gw = cols * cellPx;
    const gh = rows * cellPx;
    if (gw >= w && gh >= h) return;
    const stoneDark = this.texture(guiThemeOf(this.palette).stoneDark, cellPx, STONE_DARK_SEED);
    if (gw < w) this.tile(stoneDark, gw, 0, w - gw, h);
    if (gh < h) this.tile(stoneDark, 0, gh, gw, h - gh);
  }

  /** The whole frame of `w × h` px darkened by a black wash of `GUI_DIM_ALPHA` (the fortress under a dialog). */
  dim(w: number, h: number): void {
    this.wash(0, 0, w, h, 0x000000, GUI_DIM_ALPHA);
  }

  /** A see-through wash of a colour over a px rectangle: a 1 × 1 canvas of that colour and alpha, stretched. */
  private wash(x: number, y: number, w: number, h: number, c: Rgb, alpha: number): void {
    if (w <= 0 || h <= 0) return;
    const a = Math.max(0, Math.min(255, Math.round(alpha * 255)));
    const name = `${c}|${a}`;
    let canvas = this.tints.get(name);
    if (canvas === undefined) {
      canvas = this.createCanvas(1, 1);
      const ctx = canvas.getContext('2d');
      if (ctx !== null) {
        const image = ctx.createImageData(1, 1);
        image.data.set([(c >> 16) & 255, (c >> 8) & 255, c & 255, a]);
        ctx.putImageData(image, 0, 0);
      }
      this.tints.set(name, canvas);
    }
    this.ctx.drawImage(canvas, 0, 0, 1, 1, x, y, w, h);
  }

  /** An edge's ramp: `depth` px of a colour, `GUI_ALERT_EDGE_ALPHA` at the edge it faces fading to nothing. */
  private ramp(c: Rgb, depth: number, edge: 'left' | 'right' | 'top' | 'bottom'): CanvasLike {
    const name = `${c}|${depth}|${edge}`;
    const found = this.tints.get(name);
    if (found !== undefined) return found;
    const across = edge === 'left' || edge === 'right';
    const canvas = this.createCanvas(across ? depth : 1, across ? 1 : depth);
    const ctx = canvas.getContext('2d');
    if (ctx !== null) {
      const image = ctx.createImageData(across ? depth : 1, across ? 1 : depth);
      for (let i = 0; i < depth; i += 1) {
        // i px in from the edge; the ramp's first px is the edge for left and top, its last for right and bottom.
        const k = edge === 'left' || edge === 'top' ? i : depth - 1 - i;
        const f = 1 - i / depth;
        image.data.set([(c >> 16) & 255, (c >> 8) & 255, c & 255, Math.round(255 * GUI_ALERT_EDGE_ALPHA * f * f)], k * 4);
      }
      ctx.putImageData(image, 0, 0);
    }
    this.tints.set(name, canvas);
    return canvas;
  }

  // ---------- icons ----------

  /**
   * A Shift key cap's sign (`[S-s]`, flagged by `flag`): `icon:key/shift` a cell square, centred over
   * the cells of its `S-`, in the colour its letter is drawn in, sunk with it under a pressed button.
   */
  private shiftSign(cells: CellBuffer, r: Rect, cell: number, theme: GuiTheme): void {
    const k = r.row * cells.cols + r.col + 3;
    const flags = (this.flags[k] ?? 0) as number;
    if (!(flags & SHIFTED) || this.sprites === null) return;
    const colour = keyColour(theme, flags, this.fg[k] as number);
    const dy = flags & SUNK ? guiUnit(cell) : 0;
    const name = `${SHIFT_SIGN}|${colour}|${cell}`;
    let canvas = this.icons.get(name);
    if (canvas === undefined) {
      const atlas = this.sprites();
      const fitted = fitIcon(tintedIcon(atlas, atlas.frame(atlas.resolve(SHIFT_SIGN), 'idle', 0, 0), colour), cell, cell, cell / GUI_UNIT_CELL_PX);
      canvas = this.createCanvas(cell, cell);
      const ctx = canvas.getContext('2d');
      if (ctx !== null) {
        const image = ctx.createImageData(fitted.width, fitted.height);
        image.data.set(fitted.data);
        ctx.putImageData(image, 0, 0);
      }
      this.icons.set(name, canvas);
    }
    this.ctx.drawImage(canvas, 0, 0, cell, cell - dy, (r.col + 1) * cell + Math.floor(cell / 2), r.row * cell + dy, cell, cell - dy);
  }

  /** Whether an icon's key resolves to a sprite of the atlas (its own or its chain's), not to its glyph. */
  hasArt(key: string): boolean {
    if (this.sprites === null) return false;
    try {
      return this.sprites().resolve(key).coverage !== 'glyph';
    } catch {
      return false;
    }
  }

  /**
   * Draw an icon mark's sprite fitted to its cells, the sprites `over` it laid on its frame anchor to
   * anchor first, each in its own colour; false when its key has no art.
   */
  private icon(cells: CellBuffer, r: Rect, key: string, cell: number, theme: GuiTheme, anim = 'idle', over: readonly IconLayer[] = [], faded = false): boolean {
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
    const layers = over.filter((layer) => this.hasArt(layer.sprite));
    const name = `${key}|${faded ? 1 : 0}|${anim}|${colour}|${w}x${h}${layers.map((layer) => `|${layer.sprite}:${layer.anim ?? 'idle'}:${layer.frame ?? 0}:${layer.tint}`).join('')}`;
    let canvas = this.icons.get(name);
    if (canvas === undefined) {
      const ref = atlas.frame(sprite, anim, 0, 0);
      const picture = tinted ? tintedIcon(atlas, ref, colour) : atlas.pixels(ref);
      for (const layer of layers) {
        const on = atlas.resolve(layer.sprite);
        const top = atlas.frame(on, layer.anim ?? 'idle', (layer.frame ?? 0) * ISO_FRAME_MS, 0);
        picture.draw(on.tint !== 'none' ? tintedIcon(atlas, top, layer.tint) : atlas.pixels(top), ref.anchor.x - top.anchor.x, ref.anchor.y - top.anchor.y);
      }
      const fitted = fitIcon(picture, w, h, cell / GUI_UNIT_CELL_PX);
      canvas = this.createCanvas(Math.max(1, w), Math.max(1, h));
      const ctx = canvas.getContext('2d');
      if (ctx !== null) {
        const image = ctx.createImageData(fitted.width, fitted.height);
        image.data.set(fitted.data);
        if (faded) for (let k = 3; k < image.data.length; k += 4) image.data[k] = Math.round((image.data[k] as number) * GUI_FADED_ICON_ALPHA);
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

/**
 * A frame tinted as the map tints it (23 › The sprite atlas): its own layer by the colour, then its
 * accent and glow layers over it in their own colours, untinted (the interface has no night).
 */
function tintedIcon(atlas: SpriteAtlas, ref: FrameRef, colour: Rgb): Raster {
  const out = tintRaster(atlas.layerPixels(ref), colour);
  if (ref.accent !== undefined) out.draw(atlas.layerPixels(ref.accent), 0, 0);
  if (ref.glow !== undefined) out.draw(atlas.layerPixels(ref.glow), 0, 0);
  return out;
}

/** The colour a cell's glyph is drawn in: a key cap's in lantern, but a dim one's. */
function keyColour(t: GuiTheme, flags: number, fg: Rgb): Rgb {
  return flags & KEY && fg !== t.dim ? t.lantern : fg;
}

function luma(c: Rgb): number {
  return 0.299 * ((c >> 16) & 255) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255);
}
