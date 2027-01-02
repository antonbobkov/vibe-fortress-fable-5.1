/**
 * The Load screen: `04-implementation/ui-screens/menus-and-world.md` § Load and
 * `02-systems/24-ui-and-input.md` § Screens outside the fortress ("**Load**: manual saves and
 * autosaves with thumbnails; `Load`, `Delete` (confirm), `Export`, `Import`"), grouped by kind as
 * `save-format.md` § Snapshots and ids says ("The Load screen groups by kind"). The list is read
 * from the save headers only; no body is inflated to draw it (`persistence.md` § Storage). A save
 * whose header cannot be read is listed as unreadable (`persistence.md` § Failure handling).
 */

import type { KeyPress } from '@platform/input';
import { formatDate, yearOf } from '@core/calendar';
import { base64ToBytes } from '@core/serialize';
import type { CanvasLike } from '@platform/canvas';
import { GLYPH_MAP_HOLE, type Rect } from '@render/cellbuffer';
import { blend, type Rgb } from '@render/palette';
import type { WorldPictureTarget } from '@render/world-map';
import { clickHit, type CellPointer, type Screen } from '../screen';
import type { KeyContext, Keymap } from '../keymap';
import type { Strings } from '../strings';
import type { Surface } from '../surface';
import { button, drawnCols, label } from '../widgets';
import type { ScreenPictures } from './world_map';

/** What the screen shows of one save: its id and the fields of its header it draws. */
export interface SaveListing {
  readonly id: string;
  readonly kind: 'manual' | 'auto' | 'snapshot' | 'final';
  readonly fortress: string;
  readonly tick: number;
  readonly population: number;
  readonly wealth: number;
  readonly thumbnail?: { readonly cols: number; readonly rows: number; readonly cells: string };
  /** A testing fortress (`02` § Testing mode): marked in its row. */
  readonly testing?: boolean;
  /** A final save's end: how its fortress ended (the Finished row says so). */
  readonly end?: 'fell' | 'retired' | 'abandoned';
  /** Set when the header could not be read; the save cannot be loaded. */
  readonly unreadable?: string;
  /** The world it is of: with the fortress's name, which hall. */
  readonly seed?: string;
  /** Whether it loads, where it has been tried (`persistence.md` § A save is proved). */
  readonly proof?: 'good' | 'bad';
  /** When the save was written, unix ms; absent when its record does not say (`persistence.md` § Storage). */
  readonly writtenAt?: number;
}

/**
 * The Load screen's order inside a group, the save written last first, as `Continue` picks it
 * (24 § Main menu): by the time written, a save whose time is not known after those whose time is,
 * then the later game tick, then the larger id.
 */
export function newestFirst(a: SaveListing, b: SaveListing): number {
  const at = a.writtenAt ?? -1;
  const bt = b.writtenAt ?? -1;
  if (at !== bt) return bt - at;
  return b.tick - a.tick || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);
}

/** When a save was written, as its Load row says it: "2026-12-16 14:32:05", in the player's own time zone. */
export function writtenText(unixMs: number): string {
  const d = new Date(unixMs);
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
}

export interface LoadHost {
  saves(): readonly SaveListing[];
  /** The browser is Safari, which deletes the saves of a player who stays away, and has not promised to keep these. */
  forgets?(): boolean;
  load(id: string): void;
  /** Delete after the `c_delete_save` confirmation (the host asks). */
  remove(id: string): void;
  exportSave(id: string): void;
  importSave(): void;
  back(): void;
}

/** `menus-and-world.md` § Load: the group order. */
/** A button along the Load screen's bottom. */
interface LoadButton {
  readonly key: string;
  readonly caption: string;
  readonly press: () => void;
  readonly enabled: boolean;
}

/**
 * The buttons laid out from the second column, two cells apart, over as few rows as hold them
 * inside the panel's right edge: one row on an 80-column grid, two on a narrow one.
 */
export function buttonRows<T extends { readonly key: string; readonly caption: string }>(surface: Surface, buttons: readonly T[]): T[][] {
  const room = surface.cols - 4;
  const rows: T[][] = [];
  let width = 0;
  for (const b of buttons) {
    const n = drawnCols(surface, `[${b.key}] ${b.caption}`);
    const last = rows[rows.length - 1];
    if (last !== undefined && width + 2 + n <= room) {
      last.push(b);
      width += 2 + n;
    } else {
      rows.push([b]);
      width = n;
    }
  }
  return rows;
}

const GROUPS: readonly { kind: SaveListing['kind']; key: string }[] = [
  { kind: 'manual', key: 'ui.load.manual' },
  { kind: 'auto', key: 'ui.load.auto' },
  { kind: 'snapshot', key: 'ui.load.snapshots' },
  { kind: 'final', key: 'ui.load.finished' },
];

/** Decode the thumbnail's base64 `glyph, fg, bg` cells (u16 glyph, i32 fg, i32 bg, little-endian). */
export function decodeThumbnail(cells: string): { glyph: number; fg: number; bg: number }[] {
  const bytes = base64ToBytes(cells);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: { glyph: number; fg: number; bg: number }[] = [];
  for (let at = 0; at + 10 <= bytes.length; at += 10) {
    out.push({ glyph: view.getUint16(at, true), fg: view.getInt32(at + 2, true), bg: view.getInt32(at + 6, true) });
  }
  return out;
}

/** How far a tile's glyph colour is laid over its background in a graphics preview: its ink, not the black around it. */
const PREVIEW_INK = 0.8;

/** How far a glyph over a coloured background (water, a designation) is laid over it in a graphics preview. */
const PREVIEW_INK_ON_COLOUR = 0.5;

/** How much darker the shaded third of a graphics preview's tiles are, as the minimap's. */
const PREVIEW_SHADE = 0.12;

/** The glyphs of ground in a graphics preview: blanks, floors, grass, water and their like. */
const PREVIEW_GROUND = new Set(Array.from(' \u00a0.,\'"`·:;-_~≈░'));

/** How far a ground tile of a graphics preview is drawn toward the mean of the ground around it. */
const PREVIEW_SOFTEN = 0.6;

/** The ground neighbours (of four) a thing needs to be drawn as a dot on the ground, not a tile of its own. */
const PREVIEW_DOT_GROUND = 3;

/** A graphics preview's tiles: each its ground colour, and the colour of the dot on it or −1 for none. */
export interface PreviewTiles {
  readonly ground: Int32Array;
  readonly dot: Int32Array;
}

/**
 * A graphics preview's tiles, one a thumbnail cell, as the minimap colours a tile (24 › Graphical
 * interface › Menus and dialogs). A ground glyph's tile (a blank, a floor, grass, water) is its
 * glyph's colour laid over its background, `PREVIEW_INK` over black and `PREVIEW_INK_ON_COLOUR`
 * over a colour, a blank its background. Any other glyph (a tree, a flower, a creature, a building,
 * a wall) standing alone, with at least `PREVIEW_DOT_GROUND` of its four neighbours ground, is a dot
 * in its own colour on the mean of those neighbours' ground; among other things it is a tile of its
 * colour. A ground tile is drawn `PREVIEW_SOFTEN` of the way toward the mean of the ground tiles
 * around it and itself. A third of the tiles, by a hash of the cell, are a shade darker.
 */
export function previewTiles(cells: readonly { glyph: number; fg: number; bg: number }[], cols: number, char: (glyph: number) => string, black: Rgb): PreviewTiles {
  const rows = Math.ceil(cells.length / cols);
  const isGround = cells.map((c) => c.glyph === 0 || c.glyph === GLYPH_MAP_HOLE || PREVIEW_GROUND.has(char(c.glyph)));
  const tile = (c: { glyph: number; fg: number; bg: number }, ground: boolean): Rgb => {
    if (ground && (c.glyph === 0 || c.glyph === GLYPH_MAP_HOLE || char(c.glyph).trim() === '')) return c.bg;
    return blend(c.bg, c.fg, c.bg === black ? PREVIEW_INK : PREVIEW_INK_ON_COLOUR);
  };
  const own = cells.map((c, i) => tile(c, isGround[i] === true));
  // Ground is softened toward the mean of the ground around it, so a meadow reads as one field and
  // not as a mosaic of its tufts' colours; things keep their own colour.
  const ground = Int32Array.from(own);
  const dot = new Int32Array(cells.length).fill(-1);
  cells.forEach((_, i) => {
    if (isGround[i] !== true) return;
    const x = i % cols;
    const y = Math.floor(i / cols);
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const nx = x + dx;
        const ny = y + dy;
        const j = ny * cols + nx;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows || isGround[j] !== true) continue;
        const c = own[j] as number;
        r += (c >> 16) & 255;
        g += (c >> 8) & 255;
        b += c & 255;
        n += 1;
      }
    }
    ground[i] = blend(own[i] as number, (Math.round(r / n) << 16) | (Math.round(g / n) << 8) | Math.round(b / n), PREVIEW_SOFTEN);
  });
  cells.forEach((c, i) => {
    if (isGround[i] === true) return;
    const x = i % cols;
    const y = Math.floor(i / cols);
    const around: number[] = [];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      const j = ny * cols + nx;
      if (nx >= 0 && ny >= 0 && nx < cols && ny < rows && isGround[j] === true) around.push(ground[j] as number);
    }
    if (around.length < PREVIEW_DOT_GROUND) return;
    const mean = (shift: number): number => Math.round(around.reduce((sum, g) => sum + ((g >> shift) & 255), 0) / around.length);
    ground[i] = (mean(16) << 16) | (mean(8) << 8) | mean(0);
    dot[i] = c.fg;
  });
  ground.forEach((g, i) => {
    const x = i % cols;
    const y = Math.floor(i / cols);
    if (((Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 0) % 3 === 0) ground[i] = blend(g, black, PREVIEW_SHADE);
  });
  return { ground, dot };
}

/** A graphics preview's tile, in quarters of a cell. */
const PREVIEW_TILE_QUARTERS = 3;

/** The cells a graphics preview of a `cols × rows` thumbnail takes: three quarters of a cell a tile. */
export function previewCells(cols: number, rows: number): { cols: number; rows: number } {
  return { cols: Math.ceil((cols * PREVIEW_TILE_QUARTERS) / 4), rows: Math.ceil((rows * PREVIEW_TILE_QUARTERS) / 4) };
}

/** A graphics preview's tile in px at a cell size. */
export function previewTilePx(cellPx: number): number {
  return Math.max(1, Math.floor((cellPx * PREVIEW_TILE_QUARTERS) / 4));
}

/** What a graphics preview paints: the holes it fills and its tiles' colours. */
interface Preview {
  readonly holes: Rect;
  readonly cols: number;
  readonly rows: number;
  readonly tiles: PreviewTiles;
  readonly black: Rgb;
  readonly key: string;
}

/** The framed box of a preview whose save's row is just above `row`. */
function previewBox(thumbnail: NonNullable<SaveListing['thumbnail']>, row: number): Rect {
  const inner = previewCells(thumbnail.cols, thumbnail.rows);
  return { col: 4, row, cols: inner.cols + 2, rows: inner.rows + 2 };
}

export class LoadScreen implements Screen, ScreenPictures {
  readonly id = 'load' as const;

  translatedKeys(): readonly KeyContext[] { return ['load']; }
  captionKeys(): readonly KeyContext[] { return ['load', 'panel']; }
  selected: string | null = null;
  /** Where the chosen save stood in the list when last looked at. */
  private at = 0;
  /** The first entry of the list shown, when there are more than rows. */
  private scroll = 0;
  /** Lines are set apart by a line break. */
  message: string | null = null;
  private last: Surface | null = null;
  /** Graphics mode: the selected save's preview this frame paints, or null. */
  private preview: Preview | null = null;
  /** The last preview's colours, by its thumbnail, and its picture at a cell size. */
  private colourCache: { cells: string; tiles: PreviewTiles } | null = null;
  private canvas: { key: string; cell: number; canvas: CanvasLike } | null = null;

  constructor(
    private readonly host: LoadHost,
    private readonly keymap: Keymap,
    private readonly strings: Strings,
  ) {}

  /** The saves in drawing order: by group, the save written last first inside a group. */
  ordered(): SaveListing[] {
    const all = this.host.saves();
    const out: SaveListing[] = [];
    for (const g of GROUPS) {
      out.push(...all.filter((s) => s.kind === g.kind).sort(newestFirst));
    }
    return out;
  }

  private current(): SaveListing | null {
    const list = this.ordered();
    const at = list.findIndex((s) => s.id === this.selected);
    // A chosen save that is gone (deleted): the cursor stays where it was, on the save that took its place.
    this.at = at >= 0 ? at : this.selected === null ? 0 : Math.max(0, Math.min(this.at, list.length - 1));
    const found = list[this.at] ?? null;
    this.selected = found?.id ?? null;
    return found;
  }

  /**
   * "Emberhall · Day 12 of Summer, Year 2 · 23 dwarves · 18,450 ☼ · saved 2026-12-16 14:32:05" (the
   * time written, where the store knows it); a final save says how its
   * fortress ended and that it is a view-only record: "Coldvein Hold · fell in Year 4 (view only)".
   */
  line(s: SaveListing): string {
    if (s.unreadable !== undefined) return this.strings.get('ui.load.unreadable', { id: s.id, reason: s.unreadable });
    const testing = s.testing === true ? ` ${this.strings.get('ui.load.testing_mark')}` : '';
    if (s.kind === 'final') return `${s.fortress}${testing} · ${this.strings.get(`ui.load.end.${s.end ?? (s.population === 0 ? 'fell' : 'retired')}`, { year: yearOf(s.tick) })}`;
    const date = s.kind === 'auto' ? formatDate(s.tick).replace(/^Day \d+ of /, '') : formatDate(s.tick);
    const auto = s.kind === 'auto' ? ` ${this.strings.get('ui.load.auto_mark')}` : '';
    // When it was written, so saves of the same day (or the same tick) can be told apart.
    const written = s.writtenAt === undefined ? '' : ` · ${this.strings.get('ui.load.saved_at', { when: writtenText(s.writtenAt) })}`;
    return `${s.fortress}${testing} · ${date}${auto} · ${this.strings.get('ui.load.dwarves', { n: s.population })} · ${s.wealth.toLocaleString('en-US')} ☼${written}${s.proof === 'bad' ? ` · ${this.strings.get('ui.load.bad_mark')}` : ''}`;
  }

  draw(surface: Surface): void {
    this.last = surface;
    this.preview = null;
    const t = surface.theme;
    const current = this.current();
    let row = 1;
    const title = this.strings.get('ui.load.title');
    // The buttons on the bottom edge's row, and on the row above it too when the grid is too narrow
    // for them on one (a narrow grid, 24 § Graphical interface); the list ends a row higher.
    const buttons = this.buttons(current);
    const lines = buttonRows(surface, buttons);
    const foot = surface.rows - 1 - lines.length;
    // Of saves that there are, and on a row of its own: a message stands above it.
    const forgets = current !== null && this.host.forgets?.() === true;
    const said = this.message?.split('\n') ?? [];
    const end = (forgets ? foot - 1 : foot) - Math.max(0, said.length - 1);
    // 24 § Graphical interface: the screen is a panel, its title on the top edge and its buttons on
    // the bottom edge's row; each save a row, the selected one brass. The edge cells are blank.
    surface.mark({ kind: 'panel', rect: { col: 1, row: 1, cols: Math.max(1, surface.cols - 2), rows: Math.max(1, surface.rows - 1) }, title });
    label(surface, 2, row, title, { fg: t.key });
    row += 1;
    // More saves than rows: the list shows a window of them that holds the chosen one.
    const entries: { readonly save: SaveListing | null; readonly text: string; readonly rows: number }[] = [];
    for (const g of GROUPS) {
      const saves = this.ordered().filter((s) => s.kind === g.kind);
      if (saves.length === 0 && (g.kind === 'snapshot' || g.kind === 'final')) continue;
      entries.push({ save: null, text: this.strings.get(g.key), rows: 1 });
      if (saves.length === 0) entries.push({ save: null, text: `  ${this.strings.get('ui.load.none')}`, rows: 1 });
      for (const s of saves) entries.push({ save: s, text: this.line(s), rows: 1 + (current !== null && s.id === current.id ? this.previewRows(surface, s, end - row) : 0) });
    }
    const room = end - row;
    const at = Math.max(0, entries.findIndex((e) => current !== null && e.save?.id === current.id));
    const rowsOf = (from: number, to: number): number => entries.slice(from, to).reduce((n, e) => n + e.rows, 0);
    if (rowsOf(0, entries.length) <= room) this.scroll = 0;
    // A group's name comes into view with its first save.
    this.scroll = Math.min(this.scroll, entries[at - 1]?.save === null ? at - 1 : at);
    while (this.scroll < at && rowsOf(this.scroll, at + 1) > room) this.scroll += 1;
    while (this.scroll > 0 && rowsOf(this.scroll - 1, entries.length) <= room) this.scroll -= 1;
    for (const { save: s, text: line, rows } of entries.slice(this.scroll)) {
      if (row + rows > end) break;
      if (s === null) {
        surface.text(2, row, line, t.dim);
        row += 1;
        continue;
      }
      const selected = rows > 1 || (current !== null && s.id === current.id);
      surface.mark({ kind: 'row', rect: { col: 2, row, cols: Math.max(0, Math.min(Array.from(line).length, surface.cols - 4)) + 2, rows: 1 }, selected, marked: false });
      if (selected) surface.text(2, row, '▶', t.key);
      const n = label(surface, 4, row, line, { fg: s.unreadable === undefined && s.proof !== 'bad' ? t.text : t.dim, width: surface.cols - 5, keys: false });
      surface.hit({ col: 2, row, cols: n + 2, rows: 1 }, () => {
        this.selected = s.id;
      });
      row += 1;
      if (rows === 1 || s.thumbnail === undefined) continue;
      if (surface.mode === 'graphics') this.markPreview(surface, row, s.thumbnail);
      else {
        const cells = decodeThumbnail(s.thumbnail.cells);
        for (let r = 0; r < s.thumbnail.rows; r += 1) {
          for (let c = 0; c < s.thumbnail.cols; c += 1) {
            const cell = cells[r * s.thumbnail.cols + c];
            if (cell !== undefined) surface.put(4 + c, row + r, cell.glyph, cell.fg, cell.bg);
          }
        }
      }
      row += rows - 1;
    }
    said.forEach((line, k) => label(surface, 4, end + k, line, { fg: t.alert, width: surface.cols - 5, keys: false }));
    if (forgets) label(surface, 4, foot, this.strings.get('ui.load.safari'), { fg: t.text, width: surface.cols - 5, keys: false });
    lines.forEach((line, k) => {
      let c = 2;
      for (const b of line) c += button(surface, c, foot + 1 + k, b.key, b.caption, b.press, { enabled: b.enabled }) + 2;
    });
  }

  /** The buttons along the bottom, left to right. */
  private buttons(current: SaveListing | null): LoadButton[] {
    const readable = current !== null && current.unreadable === undefined;
    return [
      { key: 'Enter', caption: this.strings.get('ui.load.load'), press: () => this.activate(), enabled: readable },
      { key: 'x', caption: this.strings.get('ui.load.delete'), press: () => this.remove(), enabled: current !== null },
      { key: 'e', caption: this.strings.get('ui.load.export'), press: () => this.exportSelected(), enabled: current !== null },
      { key: 'i', caption: this.strings.get('ui.load.import'), press: () => this.host.importSave(), enabled: true },
      { key: 'Esc', caption: this.strings.get('ui.load.back'), press: () => this.host.back(), enabled: true },
    ];
  }

  /** The rows the chosen save's preview takes under its row: none without one, or when `room` rows do not hold it. */
  private previewRows(surface: Surface, s: SaveListing, room: number): number {
    if (s.thumbnail === undefined) return 0;
    if (surface.mode !== 'graphics') return s.thumbnail.rows + 1 < room ? s.thumbnail.rows : 0;
    const box = previewBox(s.thumbnail, 0);
    return box.rows + 1 < room && box.col + box.cols <= surface.cols - 1 ? box.rows : 0;
  }

  /**
   * Graphics mode: the selected save's preview under its row, a picture in a framed box (24 ›
   * Graphical interface › Menus and dialogs): its cells left holes, which {@link paintPictures}
   * fills.
   */
  private markPreview(surface: Surface, row: number, thumbnail: NonNullable<SaveListing['thumbnail']>): void {
    const box = previewBox(thumbnail, row);
    const inner = { cols: box.cols - 2, rows: box.rows - 2 };
    const t = surface.theme;
    surface.fill(box, t.panelBg);
    surface.mark({ kind: 'panel', rect: box });
    const holes: Rect = { col: box.col + 1, row: box.row + 1, cols: inner.cols, rows: inner.rows };
    for (let r = holes.row; r < holes.row + holes.rows; r += 1) {
      for (let c = holes.col; c < holes.col + holes.cols; c += 1) surface.put(c, r, GLYPH_MAP_HOLE, t.black, t.black);
    }
    let cached = this.colourCache;
    if (cached === null || cached.cells !== thumbnail.cells) {
      cached = { cells: thumbnail.cells, tiles: previewTiles(decodeThumbnail(thumbnail.cells), thumbnail.cols, (glyph) => surface.glyphs.char(glyph), t.black) };
      this.colourCache = cached;
    }
    this.preview = { holes, cols: thumbnail.cols, rows: thumbnail.rows, tiles: cached.tiles, black: t.black, key: thumbnail.cells };
  }

  /** Graphics mode: the preview's picture in its holes, three quarters of a cell a tile, centred, on black. */
  paintPictures(target: WorldPictureTarget): void {
    const p = this.preview;
    const cell = target.cellPx;
    if (p === null || cell <= 0) return;
    const w = p.holes.cols * cell;
    const h = p.holes.rows * cell;
    let held = this.canvas;
    if (held === null || held.key !== p.key || held.cell !== cell) {
      const k = previewTilePx(cell);
      const x0 = Math.floor((w - p.cols * k) / 2);
      const y0 = Math.floor((h - p.rows * k) / 2);
      // A dot is half a tile square, at least 2 px, centred on its tile.
      const d = Math.min(k, Math.max(2, Math.round(k / 2)));
      const d0 = Math.floor((k - d) / 2);
      const canvas = held !== null && held.canvas.width === w && held.canvas.height === h ? held.canvas : target.createCanvas(w, h);
      const ctx = canvas.getContext('2d');
      if (ctx !== null) {
        const image = ctx.createImageData(w, h);
        const data = image.data;
        for (let y = 0; y < h; y += 1) {
          for (let x = 0; x < w; x += 1) {
            const tx = Math.floor((x - x0) / k);
            const ty = Math.floor((y - y0) / k);
            const inside = x >= x0 && y >= y0 && tx < p.cols && ty < p.rows;
            let c = p.black;
            if (inside) {
              const i = ty * p.cols + tx;
              const dot = p.tiles.dot[i] as number;
              const ix = x - x0 - tx * k - d0;
              const iy = y - y0 - ty * k - d0;
              c = dot >= 0 && ix >= 0 && iy >= 0 && ix < d && iy < d ? dot : (p.tiles.ground[i] as number);
            }
            const at = (y * w + x) * 4;
            data[at] = (c >> 16) & 255;
            data[at + 1] = (c >> 8) & 255;
            data[at + 2] = c & 255;
            data[at + 3] = 255;
          }
        }
        ctx.putImageData(image, 0, 0);
      }
      held = { key: p.key, cell, canvas };
      this.canvas = held;
    }
    target.ctx.drawImage(held.canvas, 0, 0, w, h, p.holes.col * cell, p.holes.row * cell, w, h);
  }

  setMessage(msg: string | null): void {
    this.message = msg;
  }

  activate(): void {
    const s = this.current();
    if (s !== null && s.unreadable === undefined) this.host.load(s.id);
  }

  remove(): void {
    const s = this.current();
    if (s !== null) this.host.remove(s.id);
  }

  exportSelected(): void {
    const s = this.current();
    if (s !== null) this.host.exportSave(s.id);
  }

  move(delta: number): void {
    const list = this.ordered();
    if (list.length === 0) return;
    const at = Math.max(0, list.findIndex((s) => s.id === this.selected));
    this.selected = (list[(at + delta + list.length) % list.length] as SaveListing).id;
  }

  key(press: KeyPress): boolean {
    if (press.key === 'Esc') {
      this.host.back();
      return true;
    }
    const action = this.keymap.resolve('panel', press);
    if (action === null) return false;
    switch (action.id) {
      case 'select':
        this.move(action.arg === '↑' ? -1 : 1);
        return true;
      case 'activate':
        this.activate();
        return true;
      case 'accelerator':
        if (action.arg === 'x') this.remove();
        else if (action.arg === 'e') this.exportSelected();
        else if (action.arg === 'i') this.host.importSave();
        else return false;
        return true;
      default:
        return false;
    }
  }

  pointerDown(p: CellPointer): void {
    clickHit(this.last, p);
  }
}
