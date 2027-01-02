/**
 * Pictures of a game without a browser (`tooling.md` § Screenshots).
 *
 * The compositor fills a cell buffer (glyph, foreground, background per cell) whatever draws it,
 * and the atlas draws a glyph as its 8 × 8 design mask in the foreground colour over the cell's
 * background. A picture does the same on a pixel buffer: each cell's mask, read from the bundled
 * font by `fontGlyphMasks`, stamped at a whole scale, then written as a PNG. Two sources:
 *
 * - {@link mapPicture}: the map of a running headless game, as the fortress screen draws it with
 *   the sidebar shut (what a test's `snapshot` and the script's default mode write);
 * - {@link screenOfSave}: a save loaded into a whole {@link Game} on a canvas that draws nothing,
 *   so the log, the status bar and a panel opened by keys and clicks are there too.
 *
 * And in graphics mode (23 § Graphical mode):
 *
 * - {@link isoMapPicture}: the graphical map of a running game at a camera (centre, level, turn,
 *   zoom), drawn by the iso renderer through the raster backend, as the picture goldens draw it;
 * - {@link screenOfSave} with `display: 'graphics'`: the whole game drawn in graphics mode on a
 *   {@link RasterCanvas}, its map by the game's own map painter, the interface by its painter.
 *
 * Nothing here touches the file system: the callers pass the font's bytes and Node's deflate.
 */

import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { CanvasFactory, CanvasLike, Ctx2D, ImageDataLike } from '@platform/canvas';
import { glyphChars, type GlyphMask } from '@render/atlas';
import { CellBuffer, isBlankGlyph, type Rect } from '@render/cellbuffer';
import { Compositor } from '@render/compositor';
import { ATLAS_FONT_DESIGN_PX, LOG_ROWS } from '@render/constants';
import { blue, green, Palette, red } from '@render/palette';
import { fontGlyphMasks } from '@render/font-masks';
import { normalizeKey } from '@platform/input';
import { STATUS_ROWS } from '@core/constants';
import { RasterBackend } from '@render/iso/backend-raster';
import { IsoCamera } from '@render/iso/camera';
import { ART_MODULES } from '@render/iso/painter';
import { toTurn } from '@render/iso/projection';
import { IsoRenderer } from '@render/iso/renderer';
import type { DisplayMode } from '@render/map-view';
import { SpriteAtlas } from '@render/sprites/atlas';
import type { Raster } from '@render/sprites/raster';
import { Game } from './game';
// Graphics mode's code from the start: a screenshot in graphics mode switches at once.
import './graphics-kit';
import { C, type Creature, type Position } from '@core/components';
import type { Severity } from '@ui/announcements';
import { MOCK, MOCK_SEATS } from '@ui/panels/mock-quiet';
import { fontMasksByChar, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

/** A rectangle of the map: its top-left tile, its level and its size in tiles. */
export interface PictureView {
  readonly camX: number;
  readonly camY: number;
  readonly z: number;
  readonly cols: number;
  readonly rows: number;
}

/** The view of `cols × rows` tiles centred on (x, y), kept on the map where it fits. */
export function viewAround(readers: ReaderSet, x: number, y: number, z: number, cols: number, rows: number): PictureView {
  const map = readers.map;
  const w = Math.min(cols, map.w);
  const h = Math.min(rows, map.h);
  return {
    camX: Math.max(0, Math.min(map.w - w, x - Math.floor(w / 2))),
    camY: Math.max(0, Math.min(map.h - h, y - Math.floor(h / 2))),
    z,
    cols: w,
    rows: h,
  };
}

/** The cells of a rectangle of a buffer. */
export function cropCells(cells: CellBuffer, rect: Rect): CellBuffer {
  const out = new CellBuffer(rect.cols, rect.rows);
  for (let row = 0; row < rect.rows; row += 1) {
    for (let col = 0; col < rect.cols; col += 1) out.setCell(col, row, cells.get(rect.col + col, rect.row + row));
  }
  return out;
}

/** Buffers stacked top to bottom, each at the left; what a narrower one leaves is black. */
export function stackCells(parts: readonly CellBuffer[]): CellBuffer {
  const out = new CellBuffer(Math.max(0, ...parts.map((p) => p.cols)), parts.reduce((n, p) => n + p.rows, 0));
  let top = 0;
  for (const part of parts) {
    for (let row = 0; row < part.rows; row += 1) {
      for (let col = 0; col < part.cols; col += 1) out.setCell(col, top + row, part.get(col, row));
    }
    top += part.rows;
  }
  return out;
}

/**
 * The map of a view as the fortress screen composes it with the sidebar shut, the default
 * overlays and reduced motion (as every test build draws): the same compositor, cell for cell.
 */
export function mapCells(readers: ReaderSet, registry: Registry, view: PictureView, compositor?: Compositor): CellBuffer {
  const c = compositor ?? new Compositor({ registry, palette: new Palette(registry) });
  const full = c.compose(readers, { camX: view.camX, camY: view.camY, z: view.z, sidebarOpen: false, cursor: null, reducedMotion: true }, view.cols, view.rows + LOG_ROWS + STATUS_ROWS);
  return cropCells(full, c.layout.map);
}

/** An RGB picture: three bytes a pixel, row by row. */
export interface Picture {
  readonly width: number;
  readonly height: number;
  readonly rgb: Uint8Array;
}

/**
 * Stamp each cell's glyph mask in its foreground over its background, `scale` pixels a design
 * pixel (a cell is `8 × scale` pixels square), as the atlas lays out a sheet at that cell size.
 */
export function rasterize(cells: CellBuffer, masks: readonly GlyphMask[], scale = 2): Picture {
  if (!Number.isInteger(scale) || scale < 1) throw new RangeError(`screenshot: bad scale ${scale}`);
  const design = ATLAS_FONT_DESIGN_PX;
  const cellPx = design * scale;
  const width = cells.cols * cellPx;
  const height = cells.rows * cellPx;
  const rgb = new Uint8Array(width * height * 3);
  for (let row = 0; row < cells.rows; row += 1) {
    for (let col = 0; col < cells.cols; col += 1) {
      const i = row * cells.cols + col;
      const glyph = cells.glyph[i] as number;
      const fg = cells.fg[i] as number;
      const bg = cells.bg[i] as number;
      const mask = isBlankGlyph(glyph) ? undefined : masks[glyph];
      for (let py = 0; py < cellPx; py += 1) {
        const dy = Math.floor(py / scale);
        let at = ((row * cellPx + py) * width + col * cellPx) * 3;
        for (let px = 0; px < cellPx; px += 1) {
          const color = mask !== undefined && mask[dy * design + Math.floor(px / scale)] === 1 ? fg : bg;
          rgb[at] = red(color);
          rgb[at + 1] = green(color);
          rgb[at + 2] = blue(color);
          at += 3;
        }
      }
    }
  }
  return { width, height, rgb };
}

/** Raw deflate as zlib wraps it (Node's `zlib.deflateSync`). */
export type Deflate = (data: Uint8Array) => Uint8Array;

const CRC_TABLE = ((): Uint32Array => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

/** The CRC-32 a PNG chunk carries (ISO 3309, as zlib computes it). */
export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) c = (CRC_TABLE[(c ^ (bytes[i] as number)) & 0xff] as number) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** A PNG chunk: its length, its type, its data and the CRC of the type and data. */
export function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let k = 0; k < 4; k += 1) out[4 + k] = type.charCodeAt(k);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/**
 * A PNG of a picture: indexed colour when it has at most 256 colours (a cell picture nearly always
 * does, and it compresses best), else 8-bit RGB. No filtering: runs of one index deflate well.
 */
export function encodePng(picture: Picture, deflate: Deflate): Uint8Array {
  const { width, height, rgb } = picture;
  const colors = new Map<number, number>();
  for (let i = 0; i < rgb.length && colors.size <= 256; i += 3) {
    const c = ((rgb[i] as number) << 16) | ((rgb[i + 1] as number) << 8) | (rgb[i + 2] as number);
    if (!colors.has(c)) colors.set(c, colors.size);
  }
  const indexed = colors.size <= 256;
  const stride = indexed ? width : width * 3;
  const raw = new Uint8Array(height * (stride + 1));
  for (let y = 0; y < height; y += 1) {
    const line = y * (stride + 1);
    if (indexed) {
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 3;
        raw[line + 1 + x] = colors.get(((rgb[i] as number) << 16) | ((rgb[i + 1] as number) << 8) | (rgb[i + 2] as number)) as number;
      }
    } else raw.set(rgb.subarray(y * stride, (y + 1) * stride), line + 1);
  }
  const ihdr = new Uint8Array(13);
  const header = new DataView(ihdr.buffer);
  header.setUint32(0, width);
  header.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = indexed ? 3 : 2;
  const parts: Uint8Array[] = [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr)];
  if (indexed) {
    const plte = new Uint8Array(colors.size * 3);
    for (const [c, k] of [...colors.entries()]) {
      plte[k * 3] = (c >> 16) & 0xff;
      plte[k * 3 + 1] = (c >> 8) & 0xff;
      plte[k * 3 + 2] = c & 0xff;
    }
    parts.push(chunk('PLTE', plte));
  }
  parts.push(chunk('IDAT', deflate(raw)), chunk('IEND', new Uint8Array(0)));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** The glyph masks of the game's glyph set from the bundled font's bytes. */
export function gameGlyphMasks(font: Uint8Array, registry: Registry): GlyphMask[] {
  return fontGlyphMasks(font, glyphChars(registry));
}

/** A PNG of the map of a view (see {@link mapCells}). */
export function mapPicture(readers: ReaderSet, registry: Registry, view: PictureView, masks: readonly GlyphMask[], deflate: Deflate, scale = 2): Uint8Array {
  return encodePng(rasterize(mapCells(readers, registry, view), masks, scale), deflate);
}

// ---------- the graphical map ----------

/** A camera on the graphical map: the tile at the centre, the level, the turn, the zoom and the picture's size in px. */
export interface IsoPictureView {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Quarter turns clockwise, 0 … 3. */
  readonly turn: number;
  /** A level of `ISO_ZOOM_LEVELS`. */
  readonly zoom: number;
  readonly w: number;
  readonly h: number;
}

/** The sprite atlas as the game builds it, every art module loaded, its glyph fallback from the font's masks. */
export function isoSpriteAtlas(registry: Registry, masks: readonly GlyphMask[]): SpriteAtlas {
  void ART_MODULES;
  return SpriteAtlas.build(registry, new Palette(registry), null, { masks });
}

/** A raster as an RGB picture (its coverage dropped: the map's background is opaque). */
export function rasterPicture(r: Raster): Picture {
  const rgb = new Uint8Array(r.width * r.height * 3);
  for (let p = 0, q = 0; p < r.data.length; p += 4, q += 3) {
    rgb[q] = r.data[p] as number;
    rgb[q + 1] = r.data[p + 1] as number;
    rgb[q + 2] = r.data[p + 2] as number;
  }
  return { width: r.width, height: r.height, rgb };
}

/**
 * The graphical map at a camera, with Reduced motion and no marks: the iso renderer's draw list
 * executed by the raster backend into an RGBA buffer, as the picture goldens draw it.
 */
export function isoMapPicture(readers: ReaderSet, registry: Registry, atlas: SpriteAtlas, view: IsoPictureView): Picture {
  const renderer = new IsoRenderer({ registry, palette: new Palette(registry), atlas });
  const camera = new IsoCamera(readers.map);
  camera.resize(view.w, view.h);
  camera.zoom = view.zoom;
  camera.turnBy(toTurn(view.turn));
  camera.centreOn(view.x, view.y, view.z);
  const list = renderer.build({ readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0 });
  return rasterPicture(new RasterBackend(atlas).draw(list));
}

/** A rectangle of a picture, in its pixels; what falls outside it is black. */
export function cropPicture(picture: Picture, x: number, y: number, w: number, h: number): Picture {
  const rgb = new Uint8Array(w * h * 3);
  for (let row = 0; row < h; row += 1) {
    const sy = y + row;
    if (sy < 0 || sy >= picture.height) continue;
    for (let col = 0; col < w; col += 1) {
      const sx = x + col;
      if (sx < 0 || sx >= picture.width) continue;
      rgb.set(picture.rgb.subarray((sy * picture.width + sx) * 3, (sy * picture.width + sx) * 3 + 3), (row * w + col) * 3);
    }
  }
  return { width: w, height: h, rgb };
}

/** Pictures stacked top to bottom, each at the left; what a narrower one leaves is black. */
export function stackPictures(parts: readonly Picture[]): Picture {
  const width = Math.max(0, ...parts.map((p) => p.width));
  const height = parts.reduce((n, p) => n + p.height, 0);
  const rgb = new Uint8Array(width * height * 3);
  let top = 0;
  for (const part of parts) {
    for (let row = 0; row < part.height; row += 1) rgb.set(part.rgb.subarray(row * part.width * 3, (row + 1) * part.width * 3), ((top + row) * width) * 3);
    top += part.height;
  }
  return { width, height, rgb };
}

// ---------- a whole screen, from a save ----------

/** A 2D context that draws nothing: the {@link Game}'s own renderer is not what a picture reads. */
class NullCtx implements Ctx2D {
  fillStyle: string | CanvasGradient | CanvasPattern = '#000000';
  globalCompositeOperation = 'source-over';
  font = '';
  textAlign = 'start';
  textBaseline = 'alphabetic';
  imageSmoothingEnabled = false;
  clearRect(): void {}
  fillRect(): void {}
  fillText(): void {}
  measureText(text: string): { width: number } {
    return { width: text.length * ATLAS_FONT_DESIGN_PX };
  }
  getImageData(_sx: number, _sy: number, sw: number, sh: number): ImageDataLike {
    return { width: sw, height: sh, data: new Uint8ClampedArray(sw * sh * 4) };
  }
  createImageData(sw: number, sh: number): ImageDataLike {
    return { width: sw, height: sh, data: new Uint8ClampedArray(sw * sh * 4) };
  }
  putImageData(): void {}
  drawImage(): void {}
}

class NullCanvas implements CanvasLike {
  width: number;
  height: number;
  readonly style = { width: '', height: '' };
  private readonly ctx = new NullCtx();
  constructor(width = 0, height = 0) {
    this.width = width;
    this.height = height;
  }
  getContext(): Ctx2D {
    return this.ctx;
  }
}

/** Canvases that keep nothing: for a game whose cells are read and whose pixels are not. */
export const nullCanvasFactory: CanvasFactory = (width, height) => new NullCanvas(width, height);

export interface ScreenOptions {
  readonly registry?: Registry;
  /** The window in CSS pixels; 1280 × 800 (80 × 50 cells) by default, as the e2e tests use. */
  readonly width?: number;
  readonly height?: number;
  /** Ticks played after the load, so the log fills with what happens. */
  readonly steps?: number;
  /** Where the camera is centred (a tile and its level) before the keys and clicks. */
  readonly centre?: { readonly x: number; readonly y: number; readonly z: number };
  /**
   * Keys pressed in order, in the keymap's spelling or the DOM's (`z`, `Esc` or `Escape`, `↓` or
   * `ArrowDown`); `S-a` is `{ key: 'a', shift: true }`, `C-↑` `{ key: '↑', ctrl: true }`
   * ({@link screenshotKey}). An unknown key name is an error.
   */
  readonly keys?: readonly (string | ScreenshotKey)[];
  /**
   * Map tiles left-clicked after the keys, on the level in view: each pressed at its point in the
   * mode's view (`MapView.screenOf`), the view centred on it first when it is out of view.
   */
  readonly clicks?: readonly { readonly x: number; readonly y: number }[];
  /**
   * Whether hints are shown. Off by default: a save without its `ui` section would raise every
   * first-time hint in the log, over what happened.
   */
  readonly hints?: boolean;
  /**
   * The display mode (23 § Graphical mode); glyphs by default. In graphics mode the game draws on a
   * {@link RasterCanvas} and the result carries its picture; `registry` and `font` are then needed.
   */
  readonly display?: DisplayMode;
  /** The bundled font's bytes, for the raster canvas's text (graphics mode). */
  readonly font?: Uint8Array;
}

/** A key the screenshot presses, with the modifiers held. */
export interface ScreenshotKey {
  readonly key: string;
  readonly shift?: boolean;
  readonly ctrl?: boolean;
}

/** The named keys the keymap knows (24 § Keyboard), besides the single characters. */
const NAMED_KEYS: ReadonlySet<string> = new Set([
  'Esc', '←', '→', '↑', '↓', 'Enter', 'Tab', 'Space', 'Backspace', 'Delete', 'Home', 'End', 'PageUp', 'PageDown', 'Insert',
  ...Array.from({ length: 12 }, (_, k) => `F${k + 1}`),
]);

/**
 * A key of the screenshot's `--keys`: `C-` before it holds `Ctrl` and `S-` holds `Shift`, in either
 * order (`C-S-↓`); the key in the keymap's spelling or the DOM's (`Escape`, `ArrowDown`), which
 * `normalizeKey` turns into the keymap's. A name that is neither a single character nor a key the
 * keymap names throws, naming it.
 */
export function screenshotKey(spec: string | ScreenshotKey): Required<ScreenshotKey> {
  let shift = typeof spec === 'string' ? false : spec.shift === true;
  let ctrl = typeof spec === 'string' ? false : spec.ctrl === true;
  let key = typeof spec === 'string' ? spec : spec.key;
  if (typeof spec === 'string') {
    for (;;) {
      if (key.length > 2 && key.startsWith('S-')) shift = true;
      else if (key.length > 2 && key.startsWith('C-')) ctrl = true;
      else break;
      key = key.slice(2);
    }
  }
  key = normalizeKey(key);
  if (Array.from(key).length !== 1 && !NAMED_KEYS.has(key)) throw new Error(`screenshot: unknown key "${typeof spec === 'string' ? spec : spec.key}"`);
  return { key, shift, ctrl };
}

/**
 * The screen a save shows: loaded paused into a whole game, played, centred, keys and clicks. In
 * graphics mode `picture` is the canvas the game drew, at its own pixels (a cell is `cellPx` px).
 */
export async function screenOfSave(blob: Uint8Array, options: ScreenOptions = {}): Promise<{ cells: CellBuffer; map: Rect; game: Game; picture?: Picture; cellPx: number }> {
  let raster: RasterCanvas | null = null;
  let createCanvas: CanvasFactory = nullCanvasFactory;
  if (options.display === 'graphics') {
    if (options.registry === undefined || options.font === undefined) throw new Error('screenshot: graphics mode needs the registry and the font');
    const masks = fontMasksByChar(options.font, options.registry);
    raster = new RasterCanvas(1, 1, masks);
    createCanvas = rasterCanvasFactory(masks);
  }
  const game = new Game({
    canvas: raster ?? new NullCanvas(),
    seed: 'screenshot',
    ...(options.registry === undefined ? {} : { registry: options.registry }),
    createCanvas,
    devicePixelRatio: 1,
    width: options.width ?? 1280,
    height: options.height ?? 800,
    reducedMotion: true,
  });
  if (raster !== null) game.startDisplay('graphics');
  if (options.hints !== true) game.changeSettings({ hints: false });
  game.enterLoaded(await game.host.load(blob));
  if ((options.steps ?? 0) > 0) game.host.step(options.steps as number);
  mockScene(game);
  if (options.centre !== undefined) game.centerOn(options.centre.x, options.centre.y, options.centre.z);
  renderSettled(game);
  const keys = (options.keys ?? []).map(screenshotKey);
  for (const press of keys) {
    game.handleKey({ key: press.key, repeat: false, shift: press.shift, ctrl: press.ctrl, alt: false, meta: false });
  }
  // A click picks from the picture the keys led to (a creature by the boxes the last frame drew).
  if (keys.length > 0 && (options.clicks ?? []).length > 0) renderSettled(game);
  for (const tile of options.clicks ?? []) {
    // The tile's point in the mode's view: the cell's centre in glyph mode, the diamond's on the floor in graphics.
    const p = { x: tile.x, y: tile.y, z: game.ui.z };
    let at = game.mapView.screenOf(p);
    if (at === null || underBoxes(game, at)) {
      game.mapView.centreOn(p);
      renderSettled(game);
      at = game.mapView.screenOf(p);
    }
    if (at === null) throw new Error(`screenshot: the tile ${tile.x},${tile.y} is not on the map`);
    const css = game.cssPx(at.x, at.y);
    const action = { x: css.x, y: css.y, button: 0, shift: false, ctrl: false, alt: false, meta: false };
    game.pointerDown(action);
    game.pointerUp(action);
  }
  renderSettled(game);
  const cells = game.cellBuffer();
  if (cells === null) throw new Error('screenshot: the game drew no screen');
  const cellPx = game.atlas.cellPx;
  return { cells, map: game.compositor.layout.map, game, cellPx, ...(raster === null ? {} : { picture: raster.picture() }) };
}

/** SCRATCH (t-quiet-days-mockups-code): the line of the log, and who sits at the lesson. */
function mockScene(game: Game): void {
  const line: Record<string, [Severity, string]> = {
    winter: ['alert', '4 of 18 dwarves have little to do until spring. Choose work for them: [u] [f].'],
    lesson: ['note', 'Varin Forgebeard has learned Masonry 1 from Ragnvald Runeward.'],
    wish: ['alert', 'The Thane has two new wishes: a Royal hearth hall or a smooth bedroom. Choose one: [u] [f].'],
  };
  const said = line[MOCK];
  if (said === undefined) return;
  game.fortress.log.append(said[0], said[1], game.host.readers.calendar.tick);
  if (MOCK !== 'lesson') return;
  const host = (game.host as unknown as { game: NonNullable<unknown> & { world: { entities: import("@core/entities").EntityStore }; spatial: { rebuild(): void } } }).game;
  const at = (name: string, x: number, y: number): void => {
    const store = host.world.entities;
    const id = [...store.with(C.Creature)].find((one) => store.get<Creature>(one, C.Creature)?.name === name);
    const p = id === undefined ? undefined : store.get<Position>(id, C.Position);
    if (p !== undefined && id !== undefined) store.add(id, C.Position, { x, y, z: 23 });
    else throw new Error(`no ${name}`);
    host.spatial.rebuild();
  };
  for (const [name, x, y] of LESSON) at(name, x, y);
}
const LESSON: readonly (readonly [string, number, number])[] = JSON.parse(MOCK_SEATS) as [string, number, number][];

/** The most frames {@link renderSettled} draws: a level's layers are built over a few frames of the painter's budget. */
export const SCREEN_SETTLE_FRAMES = 240;

/**
 * Render the game until its map draws its view whole, at most {@link SCREEN_SETTLE_FRAMES} frames:
 * in graphics mode a level or a turn changed by a key holds the old view's picture while the new
 * one's layers are built over the next frames (23 § Graphical mode › Performance), as the browser,
 * which draws every frame, shows for a frame or so; one picture taken at once would keep the old.
 */
export function renderSettled(game: Game): void {
  game.render();
  for (let n = 1; n < SCREEN_SETTLE_FRAMES && !game.mapSettled(); n += 1) game.render();
}

/** Whether a device px lies under the minimap or the level gauge (graphics mode), whose boxes take a press there. */
function underBoxes(game: Game, at: { x: number; y: number }): boolean {
  const l = game.fortress.minimap.layout();
  if (l === null) return false;
  const col = Math.floor(at.x / game.atlas.cellPx);
  const row = Math.floor(at.y / game.atlas.cellPx);
  return [l.box, l.gauge, ...(l.camera === null ? [] : [l.camera.box])].some((r) => col >= r.col && row >= r.row && col < r.col + r.cols && row < r.row + r.rows);
}
