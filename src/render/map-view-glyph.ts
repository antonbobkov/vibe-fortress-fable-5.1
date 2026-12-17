/**
 * The glyph mode's {@link MapView} (`01-architecture/graphical-mode.md` § `MapPainter` and
 * `MapView`): the map is the grid of cells of the map rect, one tile a cell, on the view's level.
 *
 * It works over the glyph camera of `UiState` (`camX`, `camY`: the view's top-left tile, and `z`)
 * and the map rect in cells, and does exactly what the fortress screen and the app did with them
 * before there was a second mode: the tile under a cell, the centre, the pan and its clamp
 * ("the camera is clamped so the viewport never shows outside the map", 23 § Camera), the
 * cursor's scroll margin and Look's follow box. Presentation only.
 */

import type { EntityId } from '@core/types';
import type { MapView, TilePoint } from './map-view';

/** The glyph camera: `UiState`'s `camX`, `camY` (the view's top-left tile) and `z`. */
export interface GlyphCameraState {
  camX: number;
  camY: number;
  z: number;
}

/** A rectangle of cells. */
export interface CellRect {
  readonly col: number;
  readonly row: number;
  readonly cols: number;
  readonly rows: number;
}

export interface GlyphViewSource {
  /** The camera the view reads and moves. */
  readonly cam: GlyphCameraState;
  /** The map rect, in cells. */
  rect(): CellRect;
  /** A cell's side, device px. */
  cellPx(): number;
  /** The map's size; null before a world. */
  size(): { readonly w: number; readonly h: number; readonly d: number } | null;
  /** `Ctrl` + wheel and `Ctrl+↑↓` in glyph mode: one cell zoom step (the app's). */
  zoomCells?(delta: 1 | -1): void;
  /**
   * The rows at the map rect's top that something drawn over the map covers (the stock bar, 24 §
   * Fortress screen layout): the camera may stand that many rows north of the map, the rows above it
   * drawn as the void, so the map's first row can sit just under them (T-1209). None when absent.
   */
  coveredTop?(): number;
}

/**
 * The glyph camera on one axis clamped to a map `extent` wide in a view of `size` cells: from `-before`
 * (the rows a bar over the view's top covers, which the camera may stand north of the map) to the
 * last place that still shows the map's far edge. `centred`: a map narrower than the view stands in
 * its middle (the columns: 23 § Viewport and camera), the void shared on its two sides.
 */
export function clampCam(cam: number, size: number, extent: number, before = 0, centred = false): number {
  if (centred && extent < size) return -Math.floor((size - extent) / 2);
  const lo = 0 - before;
  return Math.max(lo, Math.min(Math.max(lo, extent - size), cam));
}

/**
 * The follow box (24 § Inspection) on one axis: the camera moves only as far as it must to keep `pos`
 * inside the middle half of a view of `size` cells, clamped to a map `extent` wide (`before`: as
 * {@link clampCam}).
 */
export function followBox(pos: number, cam: number, size: number, extent: number, before = 0, centred = false): number {
  const margin = Math.floor(size / 4);
  const lo = cam + margin;
  const hi = cam + size - 1 - margin;
  const moved = pos < lo ? cam - (lo - pos) : pos > hi ? cam + (pos - hi) : cam;
  return clampCam(moved, size, extent, before, centred);
}

export class GlyphMapView implements MapView {
  readonly mode = 'glyphs' as const;

  constructor(private readonly source: GlyphViewSource) {}

  tileAt(px: number, py: number): TilePoint | null {
    const cell = Math.max(1, this.source.cellPx());
    return this.tileAtCell(Math.floor(px / cell), Math.floor(py / cell));
  }

  tileAtCell(col: number, row: number): TilePoint | null {
    const r = this.source.rect();
    if (col < r.col || row < r.row || col >= r.col + r.cols || row >= r.row + r.rows) return null;
    const cam = this.source.cam;
    const p = { x: cam.camX + col - r.col, y: cam.camY + row - r.row, z: cam.z };
    const size = this.source.size();
    if (size === null) return null;
    return p.x >= 0 && p.y >= 0 && p.z >= 0 && p.x < size.w && p.y < size.h && p.z < size.d ? p : null;
  }

  creatureAt(_px: number, _py: number): EntityId | null {
    return null;
  }

  screenOf(p: TilePoint): { x: number; y: number } | null {
    const r = this.source.rect();
    const cam = this.source.cam;
    const col = r.col + p.x - cam.camX;
    const row = r.row + p.y - cam.camY;
    if (p.z !== cam.z || col < r.col || row < r.row || col >= r.col + r.cols || row >= r.row + r.rows) return null;
    const cell = this.source.cellPx();
    return { x: (col + 0.5) * cell, y: (row + 0.5) * cell };
  }

  centre(): TilePoint {
    const r = this.source.rect();
    const cam = this.source.cam;
    return { x: cam.camX + Math.floor(r.cols / 2), y: cam.camY + Math.floor(r.rows / 2), z: cam.z };
  }

  centreOn(p: TilePoint): void {
    const r = this.source.rect();
    const cam = this.source.cam;
    cam.camX = p.x - Math.floor(r.cols / 2);
    cam.camY = p.y - Math.floor(r.rows / 2);
    cam.z = p.z;
    this.clamp();
  }

  pan(dx: number, dy: number): void {
    this.source.cam.camX += dx;
    this.source.cam.camY += dy;
    this.clamp();
  }

  panPx(dx: number, dy: number): void {
    const cell = Math.max(1, this.source.cellPx());
    this.pan(-Math.trunc(dx / cell), -Math.trunc(dy / cell));
  }

  changeZ(dz: number): void {
    const size = this.source.size();
    const cam = this.source.cam;
    cam.z = size === null ? cam.z + dz : Math.max(0, Math.min(size.d - 1, cam.z + dz));
  }

  zoom(delta: 1 | -1): void {
    this.source.zoomCells?.(delta);
  }

  turn(_delta: 1 | -1): void {
    // The glyph map has one way up.
  }

  columns(): { x0: number; y0: number; x1: number; y1: number } {
    const r = this.source.rect();
    const cam = this.source.cam;
    return { x0: cam.camX, y0: cam.camY, x1: cam.camX + r.cols - 1, y1: cam.camY + r.rows - 1 };
  }

  cursorStep(dx: number, dy: number): { dx: number; dy: number } {
    return { dx, dy };
  }

  marginPan(p: TilePoint, margin: number): { dx: number; dy: number } {
    const r = this.source.rect();
    const cam = this.source.cam;
    const edge = (v: number, size: number): number => (v < margin ? v - margin : v > size - 1 - margin ? v - (size - 1 - margin) : 0);
    return { dx: edge(p.x - cam.camX, r.cols), dy: edge(p.y - cam.camY, r.rows) };
  }

  follow(p: TilePoint): void {
    const r = this.source.rect();
    const cam = this.source.cam;
    const size = this.source.size();
    if (size !== null) {
      cam.camX = followBox(p.x, cam.camX, r.cols, size.w, 0, true);
      cam.camY = followBox(p.y, cam.camY, r.rows, size.h, this.coveredTop());
    }
    cam.z = p.z;
  }

  reveal(p: TilePoint, margin: number): boolean {
    const r = this.source.rect();
    const cam = this.source.cam;
    const col = p.x - cam.camX;
    if (p.z !== cam.z || (col >= margin && col < r.cols - margin)) return false;
    const was = cam.camX;
    cam.camX = p.x - Math.floor(r.cols / 2);
    this.clamp();
    return cam.camX !== was;
  }

  /**
   * "The camera is clamped so the viewport never shows outside the map", but for the rows a bar
   * covers at the view's top, which may lie north of the map (T-1209); nothing before a world.
   */
  clamp(): void {
    const size = this.source.size();
    if (size === null) return;
    const r = this.source.rect();
    const cam = this.source.cam;
    cam.camX = clampCam(cam.camX, r.cols, size.w, 0, true);
    cam.camY = clampCam(cam.camY, r.rows, size.h, this.coveredTop());
  }

  /** The rows a bar covers at the map rect's top (`GlyphViewSource.coveredTop`). */
  private coveredTop(): number {
    return Math.max(0, this.source.coveredTop?.() ?? 0);
  }
}
