/**
 * The minimap and the level gauge of graphics mode (24 § Graphical interface › The minimap and the
 * level gauge): two iron-framed boxes over the map view's bottom right, the gauge beside the minimap.
 *
 * The minimap is the view's level seen from above, a tile a square of pixels: each discovered tile in
 * its material's colour (an open tile shows what lies below it, as the map's cut does, dimmed), the view's frame in
 * brass, the fortress's dwarves in their state colours and the hostiles in sight red. The gauge names
 * the view's level and the surface's at the view's centre, with a track from the sky to the deepest
 * level, the surface's tick and a brass marker at the view's level. A click on the minimap centres
 * the view on the tile under it; a click on the gauge's ▲ or ▼, or on its track above or below the
 * marker, steps the level. Both do what the arrows, `Home`, `<` and `>` do. Over them, where the map
 * view has the rows, the camera bar: four buttons that turn the view a quarter left and right and
 * zoom it out and in, as `Ctrl+←`, `Ctrl+→`, `Ctrl+↓` and `Ctrl+↑` do.
 *
 * It is drawn in two passes. {@link Minimap.draw} writes the boxes' cells with the fortress screen's
 * frame (their panels, buttons, numbers and tooltips) and leaves the picture's and the track's cells
 * map holes; after the map painter, {@link Minimap.paint} draws the picture and the track into those
 * holes in pixels, so a tooltip or a dialog over them still covers them. Glyph mode draws neither.
 * Presentation only: it reads the readers and moves the camera as the keys do.
 */

import { C } from '@core/components';
import { FLUID_DEEP_LEVEL } from '@core/constants';
import { FLUID_FROZEN_BIT, FLUID_LEVEL_MASK, FLUID_TYPE_BIT, TileFlag, TileKind } from '@core/map3d';
import type { MapReader, ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { CanvasFactory, CanvasLike, Ctx2D } from '@platform/canvas';
import { GLYPH_MAP_HOLE, type Rect } from '@render/cellbuffer';
import { ISO_GRASS_SEASON, ISO_LEVELS_BELOW } from '@render/constants';
import { blend, type Palette, type Rgb } from '@render/palette';
import { SceneLayers } from '@render/scene/scene';
import { CreatureRank } from '@render/scene/types';
import { GUI_GAUGE_COLS, GUI_MINIMAP_COLS, GUI_MINIMAP_MIN_COLS, GUI_MINIMAP_REFRESH_MS } from '../constants';
import type { Strings } from '../strings';
import type { Surface } from '../surface';
import { guiThemeOf, guiUnit } from './theme';
import { Pen } from './widgets';

/** The cells of the two boxes over the map rect. */
export interface MinimapLayout {
  /** The minimap's panel, its frame included. */
  readonly box: Rect;
  /** The picture's cells inside the frame (map holes). */
  readonly picture: Rect;
  /** The level gauge's panel, its frame included. */
  readonly gauge: Rect;
  /** The ▲ button: up a level. */
  readonly up: Rect;
  /** The track's cells (map holes). */
  readonly track: Rect;
  /** The ▼ button: down a level. */
  readonly down: Rect;
  /** The row naming the view's level. */
  readonly level: Rect;
  /** The row naming the surface's level. */
  readonly surface: Rect;
  /** The camera bar over the two boxes, its frame included, or null when the map view has no rows for it. */
  readonly camera: CameraBar | null;
}

/** The camera bar's panel and its four buttons, each `CAMERA_BUTTON_COLS` cells wide. */
export interface CameraBar {
  readonly box: Rect;
  readonly turnLeft: Rect;
  readonly turnRight: Rect;
  readonly zoomOut: Rect;
  readonly zoomIn: Rect;
}

/** A camera bar button's width, cells: its icon in the middle cell. */
const CAMERA_BUTTON_COLS = 3;

/** The camera bar's rows, its frame included. */
const CAMERA_BAR_ROWS = 3;

/** The camera bar's buttons: what each does, its icon and its fallback glyph. */
export const CAMERA_BUTTONS = [
  { id: 'turnLeft', icon: 'icon:camera/turn_left', glyph: '<', tip: 'ui.minimap.turn_left_tip' },
  { id: 'turnRight', icon: 'icon:camera/turn_right', glyph: '>', tip: 'ui.minimap.turn_right_tip' },
  { id: 'zoomOut', icon: 'icon:camera/zoom_out', glyph: '-', tip: 'ui.minimap.zoom_out_tip' },
  { id: 'zoomIn', icon: 'icon:camera/zoom_in', glyph: '+', tip: 'ui.minimap.zoom_in_tip' },
] as const;

/**
 * The camera bar over the boxes of `box` and `gauge`: as wide as the two together, `CAMERA_BAR_ROWS`
 * tall, a row of map between it and them; the turn buttons at its left, the zoom buttons at its right.
 * Null when it would not leave a row of map above it.
 */
function cameraBar(map: Rect, box: Rect, gauge: Rect): CameraBar | null {
  const col = gauge.col;
  const cols = box.col + box.cols - col;
  const row = box.row - 1 - CAMERA_BAR_ROWS;
  if (row < map.row + 1 || cols - 2 < 4 * CAMERA_BUTTON_COLS) return null;
  const inner = row + 1;
  const at = (c: number): Rect => ({ col: c, row: inner, cols: CAMERA_BUTTON_COLS, rows: 1 });
  const right = col + cols - 1;
  return {
    box: { col, row, cols, rows: CAMERA_BAR_ROWS },
    turnLeft: at(col + 1),
    turnRight: at(col + 1 + CAMERA_BUTTON_COLS),
    zoomOut: at(right - 2 * CAMERA_BUTTON_COLS),
    zoomIn: at(right - CAMERA_BUTTON_COLS),
  };
}

/** How much darker the shaded third of the minimap's tiles are. */
const MINIMAP_SHADE = 0.12;

/** How much lighter a building is than its material. */
const MINIMAP_BUILDING_LIGHT = 0.25;

/** The rows of the gauge's inside that are not its track: ▲, ▼, the level and the surface. */
const GAUGE_FIXED_ROWS = 4;

/**
 * The minimap's width inside its frame, cells, at an interface scale `scale` (a cell's size on screen
 * over that of Interface size 1): `GUI_MINIMAP_COLS` at 1; at any other, as many of its cells as keep
 * the picture the size it has at 1 (8 at 1.5, 6 at 2, 14 at 0.875, 16 at 0.75), so large text does
 * not grow it over the map and small text does not shrink it (24 § The minimap and the level gauge).
 */
export function minimapCols(scale = 1): number {
  return scale === 1 ? GUI_MINIMAP_COLS : Math.max(1, Math.round(GUI_MINIMAP_COLS / scale));
}

/**
 * Where the boxes go in a map rect of `map`, for a world `w × h` tiles: the minimap
 * {@link minimapCols} cells wide inside its frame (rows by the world's shape), a cell in from the
 * map's right and bottom edges, the gauge `GUI_GAUGE_COLS` wide and as tall, a cell to its left. A
 * map too small for it is given a smaller minimap, down to `GUI_MINIMAP_MIN_COLS` (or its own width
 * when that is less); smaller still, neither box is drawn.
 */
export function minimapLayout(map: Rect, w: number, h: number, scale = 1): MinimapLayout | null {
  if (w <= 0 || h <= 0) return null;
  const most = minimapCols(scale);
  for (let cols = most; cols >= Math.min(GUI_MINIMAP_MIN_COLS, most); cols -= 1) {
    const rows = Math.max(GAUGE_FIXED_ROWS + 1, Math.round((cols * h) / w));
    const boxCols = cols + 2;
    const boxRows = rows + 2;
    // A cell of the map shows at the right, between the boxes and at the left; a row at the top and bottom.
    if (boxCols + GUI_GAUGE_COLS + 3 > map.cols || boxRows + 2 > map.rows) continue;
    const box = { col: map.col + map.cols - 1 - boxCols, row: map.row + map.rows - 1 - boxRows, cols: boxCols, rows: boxRows };
    const gauge = { col: box.col - 1 - GUI_GAUGE_COLS, row: box.row, cols: GUI_GAUGE_COLS, rows: boxRows };
    const inner = { col: gauge.col + 1, cols: GUI_GAUGE_COLS - 2 };
    const top = gauge.row + 1;
    const bottom = gauge.row + boxRows - 2;
    return {
      box,
      picture: { col: box.col + 1, row: box.row + 1, cols, rows },
      gauge,
      camera: cameraBar(map, box, gauge),
      up: { ...inner, row: top, rows: 1 },
      track: { ...inner, row: top + 1, rows: rows - GAUGE_FIXED_ROWS },
      down: { ...inner, row: bottom - 2, rows: 1 },
      level: { ...inner, row: bottom - 1, rows: 1 },
      surface: { ...inner, row: bottom, rows: 1 },
    };
  }
  return null;
}

/** A rectangle of device px. */
export interface PxBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** The picture inside its cells: `k` px a tile, the whole world, centred. */
export interface PictureGeometry extends PxBox {
  readonly k: number;
}

/** The picture of a `w × h` world in the picture's cells at `cellPx`: the largest whole px a tile that fits, at least 1, centred. */
export function pictureGeometry(picture: Rect, cellPx: number, w: number, h: number): PictureGeometry {
  const pw = picture.cols * cellPx;
  const ph = picture.rows * cellPx;
  const k = Math.max(1, Math.floor(Math.min(pw / w, ph / h)));
  return { k, w: w * k, h: h * k, x: picture.col * cellPx + Math.floor((pw - w * k) / 2), y: picture.row * cellPx + Math.floor((ph - h * k) / 2) };
}

/** The world tile under a px of the picture, or null off it. */
export function pictureTile(g: PictureGeometry, px: number, py: number, w: number, h: number): { x: number; y: number } | null {
  const x = Math.floor((px - g.x) / g.k);
  const y = Math.floor((py - g.y) / g.k);
  return x < 0 || y < 0 || x >= w || y >= h ? null : { x, y };
}

/** The track's marker, px tall, at a cell size. */
function markerPx(cellPx: number): number {
  return Math.max(4, Math.round(cellPx / 2));
}

/** The track's px rect at a cell size: the track's cells. */
function trackBox(track: Rect, cellPx: number): PxBox {
  return { x: track.col * cellPx, y: track.row * cellPx, w: track.cols * cellPx, h: track.rows * cellPx };
}

/** The px row of the middle of the marker at level `z` of `d` (the top level at the track's top). */
export function trackY(t: PxBox, marker: number, z: number, d: number): number {
  const span = Math.max(0, t.h - marker);
  return t.y + Math.floor(marker / 2) + (d <= 1 ? 0 : Math.round(((d - 1 - z) * span) / (d - 1)));
}

/** The level a px row of the track stands for. */
export function trackLevel(t: PxBox, marker: number, py: number, d: number): number {
  const span = Math.max(1, t.h - marker);
  const at = (py - t.y - Math.floor(marker / 2)) / span;
  return Math.max(0, Math.min(d - 1, d - 1 - Math.round(at * (d - 1))));
}

/** A dot on the minimap: a dwarf in its state colour, or a hostile. */
interface Dot {
  readonly x: number;
  readonly y: number;
  readonly colour: string;
  readonly hostile: boolean;
}

/** What the fortress screen hands the minimap each frame. */
export interface MinimapFrame {
  readonly readers: ReaderSet;
  readonly registry: Registry;
  readonly strings: Strings;
  /** Settings' `Minimap` row: off, neither box is drawn. */
  readonly on: boolean;
  /**
   * The interface's scale: a cell's size on screen over that of Interface size 1 (1.5 at Interface
   * size 1.5; 1 at size 2 on a screen of twice the pixel density). Absent, 1.
   */
  readonly scale?: number;
  /** The view's level and the tile at its centre. */
  readonly z: number;
  readonly centre: { readonly x: number; readonly y: number };
  /** The world box of the view's columns, the frame's fallback when the painter has no corners. */
  readonly columns: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number };
}

/** What the app hands the pixel pass. */
export interface MinimapPaint {
  readonly palette: Palette;
  readonly createCanvas: CanvasFactory;
  readonly cellPx: number;
  /** The presentation clock, ms: the picture is drawn anew at most every `GUI_MINIMAP_REFRESH_MS`. */
  readonly now: number;
  /** The view's four corners on the floor of its level, in world tiles, in order round the view; null draws the columns' box. */
  readonly corners: readonly { readonly fx: number; readonly fy: number }[] | null;
}

/** A press or move over the boxes: its cell, its button and its canvas px when it has them. */
export interface MinimapPointer {
  readonly col: number;
  readonly row: number;
  readonly button: number;
  readonly px?: number | undefined;
  readonly py?: number | undefined;
}

/** What a press on the boxes does: the camera's moves of the keys. */
export interface MinimapActions {
  centreOn(x: number, y: number): void;
  changeZ(dz: number): void;
  /** The camera bar's turn buttons: a quarter turn, as `Ctrl+←` (−1) and `Ctrl+→` (+1) do. */
  turn?(delta: 1 | -1): void;
  /** The camera bar's zoom buttons: a zoom step about the view's centre, as `Ctrl+↑` (+1) and `Ctrl+↓` (−1) do. */
  zoom?(delta: 1 | -1): void;
}

/** The world's state this frame, kept from {@link Minimap.draw} for the paint and the clicks. */
interface Shown {
  readonly layout: MinimapLayout;
  readonly readers: ReaderSet;
  readonly map: MapReader;
  readonly z: number;
  readonly surface: number;
  readonly dots: readonly Dot[];
  readonly columns: MinimapFrame['columns'];
}

/** The picture last drawn, kept as a canvas until the level or the palette's colours change or it is `GUI_MINIMAP_REFRESH_MS` old. */
interface Picture {
  readonly map: MapReader;
  readonly z: number;
  readonly k: number;
  /** The palette's `version` it was drawn in (the colorblind setting moves it). */
  readonly colours: number;
  readonly at: number;
  readonly canvas: CanvasLike;
}

export class Minimap {
  private shown: Shown | null = null;
  private scene: SceneLayers | null = null;
  private sceneRegistry: Registry | null = null;
  private picture: Picture | null = null;
  /** The cell size of the last paint, for a press's px. */
  private cellPx = 0;
  /** Whether a left press that began on the picture is held: each move centres the view again. */
  private dragging = false;

  /** The boxes of this frame, or null when none is drawn. */
  layout(): MinimapLayout | null {
    return this.shown?.layout ?? null;
  }

  /**
   * In graphics mode, with the setting on and room in the map rect, write the boxes' cells: their
   * panels, the gauge's buttons and numbers, the tooltips that say in words what the pictures show.
   * The picture's and the track's cells stay map holes for {@link paint}.
   */
  draw(s: Surface, map: Rect, f: MinimapFrame | null): void {
    this.shown = null;
    if (f === null || s.mode !== 'graphics' || !f.on) return;
    const world = f.readers.map;
    const layout = minimapLayout(map, world.w, world.h, f.scale ?? 1);
    if (layout === null) return;
    const t = s.theme;
    const g = (ch: string): number => s.glyphs.index(ch);
    for (const box of [layout.box, layout.gauge, ...(layout.camera === null ? [] : [layout.camera.box])]) {
      s.fill(box, t.panelBg);
      const right = box.col + box.cols - 1;
      const bottom = box.row + box.rows - 1;
      for (let c = box.col + 1; c < right; c += 1) {
        s.put(c, box.row, g('─'), t.border, t.panelBg);
        s.put(c, bottom, g('─'), t.border, t.panelBg);
      }
      for (let r = box.row + 1; r < bottom; r += 1) {
        s.put(box.col, r, g('│'), t.border, t.panelBg);
        s.put(right, r, g('│'), t.border, t.panelBg);
      }
      s.put(box.col, box.row, g('┌'), t.border, t.panelBg);
      s.put(right, box.row, g('┐'), t.border, t.panelBg);
      s.put(box.col, bottom, g('└'), t.border, t.panelBg);
      s.put(right, bottom, g('┘'), t.border, t.panelBg);
      s.mark({ kind: 'panel', rect: box });
    }
    for (const holes of [layout.picture, layout.track]) {
      for (let r = holes.row; r < holes.row + holes.rows; r += 1) {
        for (let c = holes.col; c < holes.col + holes.cols; c += 1) s.put(c, r, GLYPH_MAP_HOLE, t.black, t.black);
      }
    }
    for (const [rect, arrow] of [[layout.up, '▲'], [layout.down, '▼']] as const) {
      s.put(rect.col + Math.floor(rect.cols / 2), rect.row, g(arrow), t.text, t.panelBg);
      s.mark({ kind: 'button', rect, state: 'normal' });
    }
    const bar = layout.camera;
    if (bar !== null) {
      // Each button its plate, its icon in its middle cell (the glyph where the atlas has no art), its tooltip in words with its key.
      for (const b of CAMERA_BUTTONS) {
        const rect = bar[b.id];
        const mid = rect.col + Math.floor(rect.cols / 2);
        s.put(mid, rect.row, g(b.glyph), t.text, t.panelBg);
        s.mark({ kind: 'button', rect, state: 'normal' });
        s.mark({ kind: 'icon', rect: { col: mid, row: rect.row, cols: 1, rows: 1 }, sprite: b.icon });
        s.tooltip(rect, s.keyNames?.(f.strings.get(b.tip)) ?? f.strings.get(b.tip), { box: false });
      }
    }
    const z = f.z;
    const surface = world.columnSurfaceZ(f.centre.x, f.centre.y);
    const width = layout.level.cols;
    s.text(layout.level.col, layout.level.row, String(z).padStart(width).slice(-width), t.text, t.panelBg);
    s.text(layout.surface.col, layout.surface.row, `☼${String(surface).padStart(width - 1).slice(-(width - 1))}`, t.dim, t.panelBg);
    const dots = this.dots(f.readers, f.registry, z);
    const dwarves = dots.filter((d) => !d.hostile).length;
    const relabel = (text: string): string => s.keyNames?.(text) ?? text;
    // The words go to the status row, not to a box over the picture they describe.
    s.tooltip(layout.box, relabel(f.strings.get('ui.minimap.tip', { z, dwarves, hostiles: dots.length - dwarves })), { box: false });
    s.tooltip(layout.gauge, relabel(f.strings.get('ui.minimap.gauge_tip', { z, surface })), { box: false });
    this.shown = { layout, readers: f.readers, map: world, z, surface, dots, columns: f.columns };
  }

  /**
   * A press on a cell: on either box it is the boxes' (the map under them is not clicked). A left
   * press on the picture centres the view on the tile under it; on ▲ or ▼ it steps the level up or
   * down; on the track it steps the level toward the press. False off the boxes.
   */
  click(p: MinimapPointer, act: MinimapActions): boolean {
    const shown = this.shown;
    this.dragging = false;
    if (shown === null) return false;
    const l = shown.layout;
    const bar = l.camera;
    if (!inside(l.box, p.col, p.row) && !inside(l.gauge, p.col, p.row) && (bar === null || !inside(bar.box, p.col, p.row))) return false;
    if (p.button !== 0) return true;
    if (bar !== null && inside(bar.box, p.col, p.row)) {
      if (inside(bar.turnLeft, p.col, p.row)) act.turn?.(-1);
      else if (inside(bar.turnRight, p.col, p.row)) act.turn?.(1);
      else if (inside(bar.zoomOut, p.col, p.row)) act.zoom?.(-1);
      else if (inside(bar.zoomIn, p.col, p.row)) act.zoom?.(1);
      return true;
    }
    const cell = this.cellPx > 0 ? this.cellPx : 1;
    const px = p.px ?? (p.col + 0.5) * cell;
    const py = p.py ?? (p.row + 0.5) * cell;
    const map = shown.map;
    if (inside(l.picture, p.col, p.row)) {
      const tile = pictureTile(pictureGeometry(l.picture, cell, map.w, map.h), px, py, map.w, map.h);
      if (tile !== null) act.centreOn(tile.x, tile.y);
      this.dragging = true;
    } else if (inside(l.up, p.col, p.row)) act.changeZ(1);
    else if (inside(l.down, p.col, p.row)) act.changeZ(-1);
    else if (inside(l.track, p.col, p.row)) {
      const level = trackLevel(trackBox(l.track, cell), markerPx(cell), py, map.d);
      if (level !== shown.z) act.changeZ(level > shown.z ? 1 : -1);
    }
    return true;
  }

  /**
   * A pointer move while a left press that began on the picture is held: the view centres on the
   * tile under the pointer, the pointer cut to the picture's edge, on the same level. False (and
   * nothing done) when no such press is held.
   */
  drag(p: MinimapPointer, act: MinimapActions): boolean {
    if (!this.dragging) return false;
    const shown = this.shown;
    if (shown === null) {
      this.dragging = false;
      return false;
    }
    const cell = this.cellPx > 0 ? this.cellPx : 1;
    const map = shown.map;
    const g = pictureGeometry(shown.layout.picture, cell, map.w, map.h);
    const px = Math.max(g.x, Math.min(g.x + g.w - 1, p.px ?? (p.col + 0.5) * cell));
    const py = Math.max(g.y, Math.min(g.y + g.h - 1, p.py ?? (p.row + 0.5) * cell));
    const tile = pictureTile(g, px, py, map.w, map.h);
    if (tile !== null) act.centreOn(tile.x, tile.y);
    return true;
  }

  /** The press is released: a drag over the picture ends. True when one was held (the release is the minimap's). */
  release(): boolean {
    const was = this.dragging;
    this.dragging = false;
    return was;
  }

  /** After the map painter: the picture and the track, in pixels, into the holes {@link draw} left. */
  paint(ctx: Ctx2D, o: MinimapPaint): void {
    const shown = this.shown;
    if (shown === null) return;
    this.cellPx = o.cellPx;
    const pen = new Pen(ctx, (c) => o.palette.hex(c));
    const theme = guiThemeOf(o.palette);
    const unit = guiUnit(o.cellPx);
    const { layout, map } = shown;
    const p = layout.picture;
    pen.fill(p.col * o.cellPx, p.row * o.cellPx, p.cols * o.cellPx, p.rows * o.cellPx, o.palette.color('undiscovered'));
    const g = pictureGeometry(p, o.cellPx, map.w, map.h);
    const canvas = this.pictureCanvas(shown, g.k, o);
    ctx.drawImage(canvas, 0, 0, g.w, g.h, g.x, g.y, g.w, g.h);
    // The view's frame, then the dots: the dwarves under the hostiles.
    const frame = blend(theme.brass, o.palette.color('text'), 0.35);
    const corners = o.corners ?? boxCorners(shown.columns);
    for (let k = 0; k < corners.length; k += 1) {
      const a = corners[k] as { fx: number; fy: number };
      const b = corners[(k + 1) % corners.length] as { fx: number; fy: number };
      line(pen, g, a.fx, a.fy, b.fx, b.fy, unit, frame);
    }
    const size = Math.max(2, g.k);
    for (const hostile of [false, true]) {
      for (const d of shown.dots) {
        if (d.hostile !== hostile) continue;
        const x = g.x + d.x * g.k + Math.floor((g.k - size) / 2);
        const y = g.y + d.y * g.k + Math.floor((g.k - size) / 2);
        if (hostile) pen.fill(x - unit, y - unit, size + 2 * unit, size + 2 * unit, theme.outline);
        pen.fill(x, y, size, size, o.palette.color(d.colour));
      }
    }
    this.paintTrack(pen, o, shown, unit);
  }

  /** The track: the sky above the surface, the earth darkening to the deepest level, the surface's tick and the marker. */
  private paintTrack(pen: Pen, o: MinimapPaint, shown: Shown, unit: number): void {
    const t = trackBox(shown.layout.track, o.cellPx);
    const theme = guiThemeOf(o.palette);
    const d = shown.map.d;
    const marker = markerPx(o.cellPx);
    const pal = o.palette;
    pen.fill(t.x, t.y, t.w, t.h, theme.stoneDark);
    const trough = Math.max(3, Math.round(o.cellPx * 0.4));
    const tx = t.x + Math.floor((t.w - trough) / 2);
    pen.fill(tx - unit, t.y, trough + 2 * unit, t.h, theme.outline);
    const sky = pal.color('slate_blue');
    const earth = pal.color('cave_umber');
    const deep = pal.color('magma_bg');
    for (let y = t.y; y < t.y + t.h; y += 1) {
      const level = trackLevel(t, marker, y, d);
      const colour = level > shown.surface ? sky : blend(earth, deep, shown.surface <= 0 ? 1 : (shown.surface - level) / shown.surface);
      pen.fill(tx, y, trough, 1, colour);
    }
    const sy = trackY(t, marker, shown.surface, d);
    pen.fill(tx - 2 * unit, sy, trough + 4 * unit, unit, pal.color('grass_green'));
    const my = trackY(t, marker, shown.z, d) - Math.floor(marker / 2);
    const mx = t.x + unit;
    const mw = t.w - 2 * unit;
    pen.fill(mx, my, mw, marker, theme.outline);
    pen.fill(mx + unit, my + unit, mw - 2 * unit, marker - 2 * unit, theme.brass);
    pen.fill(mx + unit, my + unit, mw - 2 * unit, unit, blend(theme.brass, pal.color('text'), 0.5));
  }

  /** The picture of level `z` at `k` px a tile, drawn anew when the level, the size, the world or the palette's colours change, or it is old. */
  private pictureCanvas(shown: Shown, k: number, o: MinimapPaint): CanvasLike {
    const { map, z, readers } = shown;
    const old = this.picture;
    const version = o.palette.version;
    if (old !== null && old.map === map && old.z === z && old.k === k && old.colours === version && o.now >= old.at && o.now - old.at < GUI_MINIMAP_REFRESH_MS) return old.canvas;
    const w = map.w * k;
    const h = map.h * k;
    const canvas = old !== null && old.canvas.width === w && old.canvas.height === h ? old.canvas : o.createCanvas(w, h);
    const ctx = canvas.getContext('2d');
    if (ctx !== null) {
      const image = ctx.createImageData(w, h);
      const scene = this.scene;
      const building = scene === null ? null : (i: number): number | null => scene.buildingIn(readers, i)?.material ?? null;
      const colours = levelColours(map, z, o.palette, this.materialColours(o), building, readers.calendar.season);
      const data = image.data;
      for (let y = 0; y < map.h; y += 1) {
        for (let x = 0; x < map.w; x += 1) {
          const c = colours[y * map.w + x] as number;
          for (let yy = 0; yy < k; yy += 1) {
            let at = ((y * k + yy) * w + x * k) * 4;
            for (let xx = 0; xx < k; xx += 1) {
              data[at] = (c >> 16) & 255;
              data[at + 1] = (c >> 8) & 255;
              data[at + 2] = c & 255;
              data[at + 3] = 255;
              at += 4;
            }
          }
        }
      }
      ctx.putImageData(image, 0, 0);
    }
    this.picture = { map, z, k, colours: version, at: o.now, canvas };
    return canvas;
  }

  /** Each material's colour in the palette as it is now (the colorblind setting changes it), by registry index (index 0, no material, grey). */
  private materialColours(o: MinimapPaint): Int32Array {
    const registry = this.sceneRegistry;
    const rows = registry?.table<{ id: string; color: string }>('materials');
    const ids = rows?.ids() ?? [];
    const out = new Int32Array(ids.length + 1).fill(o.palette.color('gray'));
    for (const id of ids) {
      const row = rows?.byId(id);
      if (row !== undefined && o.palette.has(row.color)) out[rows?.index(id) ?? 0] = o.palette.color(row.color);
    }
    out[0] = o.palette.color('gray');
    return out;
  }

  /**
   * The dots of level `z`: each fortress dwarf in its state colour and each hostile (not hidden, on a
   * discovered tile or spotted) whose tile is the one the picture shows for its column: on the level,
   * or seen through the open air above it.
   */
  private dots(readers: ReaderSet, registry: Registry, z: number): Dot[] {
    if (this.scene === null || this.sceneRegistry !== registry) {
      this.scene = new SceneLayers(registry);
      this.sceneRegistry = registry;
    }
    const scene = this.scene;
    const map = readers.map;
    const out: Dot[] = [];
    for (const id of readers.entities.with(C.Creature, C.Position)) {
      const pos = readers.entities.get(id, C.Position);
      if (pos === undefined || !seenFrom(map, pos.x, pos.y, pos.z, z)) continue;
      const rank = scene.rankOf(readers, id);
      if (rank === CreatureRank.Dwarf) out.push({ x: pos.x, y: pos.y, colour: `dwarf_${scene.stateKey(readers, id)}`, hostile: false });
      else if (rank === CreatureRank.Hostile) {
        const h = readers.entities.get(id, C.Hostile);
        const spotted = h?.spotted === true;
        if (h?.stealthed === true && !spotted) continue;
        if (!spotted && (map.flagsAt(map.index(pos.x, pos.y, pos.z)) & TileFlag.Discovered) === 0) continue;
        out.push({ x: pos.x, y: pos.y, colour: 'hostile', hostile: true });
      }
    }
    return out;
  }
}

function inside(r: Rect, col: number, row: number): boolean {
  return col >= r.col && row >= r.row && col < r.col + r.cols && row < r.row + r.rows;
}

/** Whether a creature at `(x, y, cz)` is what the picture of level `z` shows of its column: on it, or under open air within the levels seen below. */
function seenFrom(map: MapReader, x: number, y: number, cz: number, z: number): boolean {
  if (cz > z || z - cz > ISO_LEVELS_BELOW || !map.inBounds(x, y, cz)) return false;
  for (let level = z; level > cz; level -= 1) {
    const i = map.index(x, y, level);
    if (map.kindAt(i) !== TileKind.Open || map.fluidLevelAt(i) > 0) return false;
  }
  return true;
}

/**
 * The colour of each column of level `z`, row by row: an undiscovered tile dark; a discovered one by
 * what is on it ({@link tileColour}); an open one the first thing below it within
 * `ISO_LEVELS_BELOW` levels (the map's cut), dimmed a step, else the sky outdoors and the abyss indoors.
 */
export function levelColours(map: MapReader, z: number, palette: Palette, materials: Int32Array, building: ((i: number) => number | null) | null = null, season = 0): Int32Array {
  const out = new Int32Array(map.w * map.h);
  const undiscovered = palette.color('undiscovered');
  const sky = palette.color('sky_day');
  const abyss = palette.color('abyss');
  for (let y = 0; y < map.h; y += 1) {
    for (let x = 0; x < map.w; x += 1) {
      let colour = undiscovered;
      const top = map.index(x, y, z);
      if ((map.flagsAt(top) & TileFlag.Discovered) !== 0) {
        colour = map.isOutdoor(top) ? sky : abyss;
        for (let k = 0; k <= ISO_LEVELS_BELOW && z - k >= 0; k += 1) {
          const i = map.index(x, y, z - k);
          const own = tileColour(map, i, palette, materials, building, season);
          if (own === null) continue;
          colour = k === 0 ? own : palette.dim(own, 1);
          // A third of the tiles a shade darker, by a hash of the column: the ground is not one flat colour.
          if (((Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 0) % 3 === 0) colour = blend(colour, abyss, MINIMAP_SHADE);
          break;
        }
      }
      out[y * map.w + x] = colour;
    }
  }
  return out;
}

/**
 * A tile's own colour on the minimap, or null for open air: a fluid's; a building's material's, lit a
 * little so a workshop stands out from its floor; a plant's; a floor's cover (outdoor grass in its
 * season's colour, {@link grassInSeason}); else its material's (a wall darker).
 */
export function tileColour(map: MapReader, i: number, palette: Palette, materials: Int32Array, building: ((i: number) => number | null) | null = null, season = 0): Rgb | null {
  const fluid = map.fluidAt(i);
  if ((fluid & FLUID_LEVEL_MASK) > 0) {
    if ((fluid & FLUID_FROZEN_BIT) !== 0) return palette.color('ice_blue');
    return palette.color((fluid & FLUID_TYPE_BIT) !== 0 ? 'magma_7' : (fluid & FLUID_LEVEL_MASK) >= FLUID_DEEP_LEVEL ? 'water_3' : 'water_2');
  }
  const built = building?.(i) ?? null;
  if (built !== null) return blend(materials[built] ?? (materials[0] as number), palette.color('text'), MINIMAP_BUILDING_LIGHT);
  const kind = map.kindAt(i);
  const material = materials[map.materialAt(i)] ?? (materials[0] as number);
  const flags = map.flagsAt(i);
  switch (kind) {
    case TileKind.Open: return null;
    case TileKind.Wall: return palette.dim(material, 2);
    case TileKind.Fortification: return palette.dim(material, 1);
    case TileKind.Tree: return palette.color('forest_green');
    case TileKind.Shrub:
    case TileKind.Sapling: return palette.color('grass_deep');
    case TileKind.Boulder: return material;
    case TileKind.Floor:
    case TileKind.Ramp:
    case TileKind.StairsUp:
    case TileKind.StairsDown:
    case TileKind.StairsUpDown:
      if ((flags & TileFlag.Snow) !== 0) return palette.color('snow_white');
      if ((flags & TileFlag.Grass) !== 0) return map.isOutdoor(i) ? grassInSeason(palette, season) : palette.color('grass_green');
      if ((flags & TileFlag.Ash) !== 0) return palette.color('ash_gray');
      if ((flags & TileFlag.Mud) !== 0) return palette.color('mud_brown');
      return material;
  }
}

/**
 * The minimap's outdoor grass in a season (0 spring … 3 winter): `grass_green` leaning toward the
 * season's colour of `ISO_GRASS_SEASON` by its share, as the map's grass does; spring and summer's
 * as it is.
 */
export function grassInSeason(palette: Palette, season: number): Rgb {
  const green = palette.color('grass_green');
  const s = ISO_GRASS_SEASON[season] ?? null;
  return s === null ? green : blend(green, s.color, s.alpha);
}

/** The four corners of a columns' box, in world tiles, round the box. */
function boxCorners(c: MinimapFrame['columns']): { fx: number; fy: number }[] {
  if (c.x1 < c.x0 || c.y1 < c.y0) return [];
  return [{ fx: c.x0, fy: c.y0 }, { fx: c.x1 + 1, fy: c.y0 }, { fx: c.x1 + 1, fy: c.y1 + 1 }, { fx: c.x0, fy: c.y1 + 1 }];
}

/** A line between two world points on the picture, `t` px thick, cut to the picture. */
function line(pen: Pen, g: PictureGeometry, ax: number, ay: number, bx: number, by: number, t: number, colour: Rgb): void {
  const x0 = g.x + ax * g.k;
  const y0 = g.y + ay * g.k;
  const x1 = g.x + bx * g.k;
  const y1 = g.y + by * g.k;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let s = 0; s <= steps; s += 1) {
    const x = Math.round(x0 + ((x1 - x0) * s) / steps - t / 2);
    const y = Math.round(y0 + ((y1 - y0) * s) / steps - t / 2);
    const cx = Math.max(g.x, x);
    const cy = Math.max(g.y, y);
    const w = Math.min(g.x + g.w, x + t) - cx;
    const h = Math.min(g.y + g.h, y + t) - cy;
    if (w > 0 && h > 0) pen.fill(cx, cy, w, h, colour);
  }
}
